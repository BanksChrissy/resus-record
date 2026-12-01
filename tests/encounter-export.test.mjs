import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {inflateSync} from 'node:zlib';
import {exportPDF} from '../export.mjs';

const PDFLib=createRequire(import.meta.url)('../pdf-lib.min.js');
const time=Date.parse('2026-11-30T12:00:00Z');
const event=(id,type,data,t=time)=>({id,type,t,entered:t,data});
function fixture(){
 const medication=event('medication-source','Medication',{Drug:'Example medication',Status:'Ordered','Ordered dose / rate':'Explicit entered order','Quick entry':'Yes','Details reviewed':'No'});
 const investigation=event('test-source','Lab / investigation',{'Test / investigation':'Example investigation','Investigation status':'Result available',Result:'Explicit result'});
 const original=event('procedure-source','Treatment worksheet',{Worksheet:'Procedure','Worksheet status':'In progress','Care status':'Not recorded',Attempts:[{'Attempt number':'1',Observation:'OLD ORIGINAL OBSERVATION'}]});
 const replacement={...original.data,'Worksheet status':'Completed',Attempts:[{'Attempt number':'1',Observation:'Explicit attempt observation'},{'Attempt number':'2',Observation:'Another explicit observation'}],Reassessments:[{Time:'2026-11-30T12:03',Findings:'Explicit reassessment'}],'Linked records':['medication-source','test-source'],'Quick entry':'Yes','Documenter ID':'internal-documenter'};
 const correction={...event('audit-change','Correction',{Reason:'Revise documented observation'},time+1000),target:original.id,replacement,correctedTime:original.t,voided:false};
 const handoff=event('reviewed-handoff','Handoff summary',{'Reviewed handoff':'Clinician reviewed these exact words.','Linked records':['procedure-source'],'Reviewed at':'2026-11-30T12:05:00Z'},time+300000);
 return {run:{Mode:'Adult','Run name / number':'Export mode check'},start:time,end:null,team:[],events:[medication,investigation,original,correction,handoff],handoffDraft:'UNREVIEWED HANDOFF DRAFT',eventDrafts:{'medication-source':{'Actual dose / rate':'DRAFT DOSE'}},flowDrafts:{},vitalsDraft:{},worksheetDrafts:{},doseDrafts:{},medEntryDraft:{},narrativeDraft:''};
}
async function render(state,mode){
 const beforeWindow=globalThis.window,beforeDocument=globalThis.document;
 globalThis.window={PDFLib};globalThis.document={createElement:()=>({getContext:()=>({measureText:()=>{throw Error('Unexpected unsupported text in PDF export-mode fixture');}})})};
 try{
  const bytes=await exportPDF(state,undefined,mode?{mode}:undefined),pdf=await PDFLib.PDFDocument.load(bytes),chunks=[];
  for(const [,object] of pdf.context.enumerateIndirectObjects()){
   if(!(object instanceof PDFLib.PDFRawStream))continue;
   let content=Buffer.from(object.getContents());if(String(object.dict.get(PDFLib.PDFName.of('Filter'))).includes('FlateDecode'))content=inflateSync(content);
   for(const [,hex] of content.toString('latin1').matchAll(/<([\da-f]+)>\s*Tj/gi))chunks.push(Buffer.from(hex,'hex').toString('latin1'));
  }
  return {text:chunks.join('\n').replace(/\s+/g,' '),bytes,pages:pdf.getPageCount()};
 }finally{if(beforeWindow===undefined)delete globalThis.window;else globalThis.window=beforeWindow;if(beforeDocument===undefined)delete globalThis.document;else globalThis.document=beforeDocument;}
}

test('clinical is the default PDF and excludes technical flags, outdated edits and unrecorded draft contents',async()=>{
 const state=fixture(),before=structuredClone(state),{text}=await render(state);
 for(const phrase of ['Reviewed handoff','Clinical timeline - effective entries','Explicit attempt observation','Another explicit observation','Explicit reassessment','Care status: Not recorded','Status: Ordered','Clinician reviewed these exact words.','Unfinished documentation'])assert.ok(text.includes(phrase),phrase);
 for(const phrase of ['Amendment audit trail','OLD ORIGINAL OBSERVATION','Quick entry:','Documenter ID:','UNREVIEWED HANDOFF DRAFT','DRAFT DOSE','[object Object]'])assert.ok(!text.includes(phrase),phrase);
 assert.ok(!text.includes('Care status: Performed'));assert.ok(text.includes('No administered medication recorded.'));
 assert.deepEqual(state,before);
});

test('full PDF preserves original corrections and labels saved drafts separately from clinical facts',async()=>{
 const {text}=await render(fixture(),'full');
 for(const phrase of ['Amendment audit trail','Original recorded fields:','OLD ORIGINAL OBSERVATION','Replacement fields:','Explicit attempt observation','Unrecorded drafts - not clinical facts','UNREVIEWED HANDOFF DRAFT','DRAFT DOSE'])assert.ok(text.includes(phrase),phrase);
 assert.ok(!text.includes('[object Object]'));assert.ok(!text.includes('Documenter ID:'));
 const linked=text.split('Linked records:')[1];assert.ok(linked.includes('Example medication'));assert.ok(linked.includes('Example investigation'));
 assert.ok(text.includes('[E1]'));assert.ok(text.includes('[E2]'));
});

test('handoff PDF includes reviewed wording and source facts without a full timeline or unreviewed prose',async()=>{
 const {text}=await render(fixture(),'handoff');
 assert.ok(text.includes('Reviewed handoff wording'));assert.ok(text.includes('Clinician reviewed these exact words.'));
 assert.ok(text.includes('Status: Ordered'));assert.ok(text.includes('Care status: Not recorded'));
 assert.ok(text.includes('Unfinished documentation'));assert.ok(text.includes('Result available'));
 assert.ok(!text.includes('Clinical timeline - effective entries'));assert.ok(!text.includes('Amendment audit trail'));
 assert.ok(!text.includes('UNREVIEWED HANDOFF DRAFT'));assert.ok(!text.includes('DRAFT DOSE'));
});

test('assessment exports preserve distinct exam times, effective scores, original audit and unrecorded raw drafts',async()=>{
 const state=fixture(),original=event('nihss-source','NIHSS assessment',{'NIHSS total':'8','Assessment context':'OUTDATED SCALE ORIGINAL','Assessment time':'2026-11-30T12:00:00Z','Assessment time status':'Recorded'},time+360000);
 const replacement={...original.data,'NIHSS total':'2','Assessment context':'LATEST TIMED SCALE EXAM','Assessment time':'2026-11-30T12:04:00Z'};
 state.events.push(
  event('legacy-vitals','Vitals',{'GCS total':'13','NIHSS total':'4'},time-60000),
  event('latest-vitals','Vitals',{'Heart rate (beats/min)':'90'},time+120000),
  original,
  {...event('nihss-amendment','Correction',{Reason:'Correct recorded assessment'},time+380000),target:original.id,replacement,correctedTime:original.t,voided:false},
  event('nihss-late-entry','NIHSS assessment',{'NIHSS total':'7','Assessment context':'OLDER EXAM ENTERED LATER','Assessment time':'2026-11-30T12:01:00Z','Assessment time status':'Recorded'},time+420000),
  event('nihss-untimed','NIHSS assessment',{'NIHSS total':'9','Assessment context':'UNTIMED SCALE EXAM','Assessment time status':'Not recorded'},time+480000),
  event('mse-source','Mental status examination',{'Speech':'Explicit MSE speech observation','MSE documentation status':'Complete','Assessment time':'2026-11-30T12:03:00Z'},time+540000)
 );
 state.flowDrafts['NIHSS assessment']={'Assessment context':'UNRECORDED SCALE DRAFT','NIHSS total':'1e'};
 const before=structuredClone(state),clinical=(await render(state,'clinical')).text,full=(await render(state,'full')).text,handoff=(await render(state,'handoff')).text;
 for(const phrase of ['LATEST TIMED SCALE EXAM','NIHSS total: 2','Assessment time: 2026-11-30T12:04:00Z','UNTIMED SCALE EXAM','Assessment time status: Not recorded','Explicit MSE speech observation']){
  assert.ok(clinical.includes(phrase),phrase);assert.ok(handoff.includes(phrase),phrase);
 }
 assert.ok(clinical.includes('OLDER EXAM ENTERED LATER'));assert.ok(clinical.includes('GCS total: 13'));
 assert.ok(!clinical.includes('OUTDATED SCALE ORIGINAL'));assert.ok(!clinical.includes('UNRECORDED SCALE DRAFT'));
 assert.ok(!handoff.includes('OLDER EXAM ENTERED LATER'));assert.ok(!handoff.includes('OUTDATED SCALE ORIGINAL'));assert.ok(!handoff.includes('UNRECORDED SCALE DRAFT'));
 assert.ok(!handoff.includes('GCS total: 13'),'no score is carried into the latest unrelated vital set');
 assert.ok(handoff.includes('assessment time not recorded'));assert.ok(handoff.includes('Latest assessment tool records'));
 for(const phrase of ['Amendment audit trail','OUTDATED SCALE ORIGINAL','Replacement fields:','LATEST TIMED SCALE EXAM','Unrecorded drafts - not clinical facts','UNRECORDED SCALE DRAFT','1e'])assert.ok(full.includes(phrase),phrase);
 assert.deepEqual(state,before);
});

test('all PDF modes retain optional differential codes, free text and uncertainty with the original selection in full audit only',async()=>{
 const state=fixture(),original=event('problem-source','Clinical problem',{'Problem / working differential':'Breathlessness after exertion',Status:'Under evaluation','ICD-10-CM code':'R05.9','ICD-10-CM description':'Original selected description','ICD-10-CM catalogue':'Supplied FY2027 list'});
 const replacement={...original.data,'ICD-10-CM code':'R06.02','ICD-10-CM description':'Shortness of breath','Clinician interpretation / rationale':'Differential remains under evaluation'};
 state.events.push(original,{...event('problem-correction','Correction',{Reason:'Revise optional code'},time+60000),target:original.id,replacement,correctedTime:original.t,voided:false},event('uncoded-problem','Clinical problem',{'Problem / working differential':'Free-text alternative without a code',Status:'Suspected'},time+120000));
 const before=structuredClone(state),clinical=(await render(state,'clinical')).text,handoff=(await render(state,'handoff')).text,full=(await render(state,'full')).text;
 for(const output of [clinical,handoff,full]){
  for(const phrase of ['Breathlessness after exertion','Status: Under evaluation','ICD-10-CM code: R06.02','ICD-10-CM description: Shortness of breath','ICD-10-CM catalogue: Supplied FY2027 list','Differential remains under evaluation','Free-text alternative without a code','Status: Suspected'])assert.ok(output.includes(phrase),phrase);
  assert.ok(!output.includes('Status: Confirmed'));
 }
 for(const output of [clinical,handoff]){
  assert.ok(!output.includes('R05.9'));assert.ok(!output.includes('Original selected description'));
 }
 const audit=full.split('Amendment audit trail')[1];
 for(const phrase of ['ICD-10-CM code: R05.9','Original selected description','ICD-10-CM code: R06.02','Revise optional code'])assert.ok(audit.includes(phrase),phrase);
 assert.deepEqual(state,before);
});
