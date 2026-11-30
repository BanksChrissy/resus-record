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
