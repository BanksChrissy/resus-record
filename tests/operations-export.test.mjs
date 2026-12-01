import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {inflateSync} from 'node:zlib';
import {operationsSheetTypes} from '../operations-catalogue.mjs';
import {POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyDocumentationGaps} from '../policy-variance.mjs';
import {normalizeTreatmentWorksheet,readTreatmentWorksheetForm,treatmentWorksheetHasDetails} from '../treatment-sheet.mjs';
import {effectiveEvents,buildHandoffSummary,unfinishedItems,createEncounterBackup,validateEncounterBackup} from '../encounter-workflow.mjs';
import {timelineCategory,timelineEventLabel,timelineEventSummary,filterTimelineEvents,eventDetailHTML,vitalTrendModel} from '../timeline-ui.mjs';
import {linkedRecordsHTML} from '../record-editor.mjs';
import {exportPDF} from '../export.mjs';

const START=Date.parse('2026-11-30T10:00:00Z');
const NOW=Date.parse('2026-12-01T12:00:00Z');
const metadata={'Worksheet created by':'SIMULATED RECORDER','Documenter ID':'recorder-synthetic','Recorder initials':'TEST'};
const event=(id,type,data,offset=0)=>({id,type,data,t:START+offset,entered:START+offset,mode:'Adult'});

function fromForm(kind,fields,{rows=[],links=[],original=metadata}={}){
 const entries=[['Worksheet',kind],...Object.entries(fields),['__linked-records','1'],...links.map(id=>['linked-record',id])];
 if(rows.length){
  entries.push(['__rows:Contact attempts','1']);
  for(const row of rows)for(const [key,value] of Object.entries(row))entries.push([`Contact attempts[${row.id}][${key}]`,value]);
 }
 return normalizeTreatmentWorksheet(kind,readTreatmentWorksheetForm(entries),original,{now:NOW});
}

function fixture(){
 const medication=event('med-source','Medication',{Drug:'Fentanyl',Status:'Prepared','Administration time status':'Not recorded','Linked records':[]});
 const procedure=event('procedure-source','Treatment worksheet',normalizeTreatmentWorksheet('Vascular access',{'Care status':'Planned'},metadata),1000);
 const communications=event('comm-sheet','Operations worksheet',fromForm('Communications',{
  'Communication status':'Attempted','Contact role':'Medical control','Communication method':'Radio',
  'Contact time':'2026-11-30T10:01:00','Contact / service':'SIMULATED TELEMETRY',
  'Information communicated':'ORIGINAL COMMUNICATION ACCOUNT','Request / question':'SIMULATED REQUEST',
  'Advice / order received':'SIMULATED COMMUNICATION RESPONSE','Read-back status':'Read back; clarification needed'
 },{links:['procedure-source']}),2000);
 const amendedCommunication=normalizeTreatmentWorksheet('Communications',{
  'Communication status':'Connected','Information communicated':'AMENDED COMMUNICATION ACCOUNT','Worksheet status':'Completed'
 },communications.data,{now:NOW});
 const correction={...event('comm-correction','Correction',{'Original event':'Operations worksheet',Reason:'Synthetic clarification'},7000),target:communications.id,replacement:amendedCommunication,correctedTime:communications.t,voided:false};
 const variance=event('variance-sheet','Operations worksheet',fromForm(POLICY_VARIANCE,{
  'Worksheet status':'Completed','Situation':'Clinical / operational variance','Action status':'Modified','Medical control status':'Advice received',
  'Brief factual account / rationale':'SIMULATED RESOURCE VARIANCE','Policy / protocol and section':'SIMULATED POLICY SECTION',
  'Ordering / consulting physician':'SIMULATED CONSULTANT','Physician facility / service':'SIMULATED CONSULTATION SERVICE',
  'Order / advice time':'2026-11-30T10:03:00','Consultation timing':'Before action',
  'Exact order / advice received':'SIMULATED ADVICE RETAINED','Order read-back':'Clarification requested',
  'Actual action time':'2026-11-30T10:04:00','Acting clinician / role':'SIMULATED CLINICIAN',
  'Action actually taken':'SIMULATED MODIFIED ACTION','Patient response / observed findings':'SIMULATED OBSERVED RESPONSE',
  'Provider OEMSTS notification':'Pending','Physician OEMSTS notification':'Pending',
  'Protocol deviation form status':'Pending','QI referral status':'Pending'
 },{links:['procedure-source','med-source','med-source'],rows:[
  {id:'contact-one',Time:'2026-11-30T10:02:00','Contact / role':'SIMULATED FIRST CONTACT',Method:'Radio',Result:'No answer','Request / response':'SIMULATED UNANSWERED REQUEST'},
  {id:'contact-two',Time:'2026-11-30T10:03:00','Contact / role':'SIMULATED CONSULTANT',Method:'Telephone',Result:'Advice received','Request / response':'SIMULATED CONTACT RESPONSE','Recorded communication reference':'SIMULATED CALL REFERENCE'}
 ]}),3000);
 const controlled=event('controlled-sheet','Operations worksheet',fromForm(CONTROLLED_RECONCILIATION,{
  'Worksheet status':'Completed','Medication / product':'Fentanyl','Waste status':'Completed',
  'Witness presence':'In person / face-to-face','Volume comparison result':'Both parties agree',
  'Brief factual account / concern':'SIMULATED WASTE ACCOUNT','Administering provider':'SIMULATED PROVIDER',
  'Witness name':'SIMULATED WITNESS','Witness role':'On-duty operations supervisor',
  'Vial presented to witness':'Confirmed','Remainder drawn or syringe volume compared in person':'Confirmed',
  'Available vial volume (mL)':'2','Administered volume (mL)':'0','Remaining / waste volume (mL)':'2','Other accounted volume (mL)':'0',
  'Actual waste time':'2026-11-30T10:06:00','Approved medication disposal container':'Used',
  'Waste location / disposal device':'SIMULATED DISPOSAL DEVICE','ePCR administration documentation':'Pending',
  'Witness signature in ePCR':'Not obtained','Approved controlled-substance tracking entry':'Pending',
  'Operations supervisor notification':'Attempted; not reached','Operations supervisor / contact':'SIMULATED SUPERVISOR'
 },{links:['med-source']}),4000);
 const worksheetDrafts={
  [controlled.id]:{'Available vial volume (mL)':'1..2','Brief factual account / concern':'RAW UNSAVED QUANTITY ACCOUNT'},
  [variance.id]:{'Contact attempts':[{id:'contact-two',Time:'2026-99-99T30:70','Request / response':'RAW UNSAVED CONTACT ACCOUNT'}]}
 };
 return {run:{'Run name / number':'SYNTHETIC OPERATIONS EXPORT',Mode:'Adult','Weight (kg)':'80','Weight basis':'Estimated'},start:START,end:null,team:[],events:[medication,procedure,communications,variance,controlled,correction],worksheetDrafts};
}

test('operations, consultation rows and witness details survive real form serialization and validated JSON backup restoration',()=>{
 const state=fixture(),original=structuredClone(state),backup=createEncounterBackup(state,{now:NOW}),restored=validateEncounterBackup(JSON.stringify(backup));
 assert.deepEqual(restored,state);
 assert.notEqual(restored.events,state.events);
 const events=effectiveEvents(restored.events),communication=events.find(item=>item.id==='comm-sheet'),variance=events.find(item=>item.id==='variance-sheet'),controlled=events.find(item=>item.id==='controlled-sheet');
 assert.equal(communication.data['Information communicated'],'AMENDED COMMUNICATION ACCOUNT');
 assert.equal(communication.data['Communication status'],'Connected');
 assert.equal(communication.t,START+2000);
 assert.equal(restored.events.find(item=>item.id==='comm-sheet').data['Information communicated'],'ORIGINAL COMMUNICATION ACCOUNT');
 assert.deepEqual(variance.data['Linked records'],['procedure-source','med-source']);
 assert.equal(variance.data['Actual action time'],'2026-11-30T10:04:00');
 assert.equal(variance.data['Action actually taken'],'SIMULATED MODIFIED ACTION');
 assert.deepEqual(variance.data['Contact attempts'].map(row=>[row.id,row.Time,row.Result]),[
  ['contact-one','2026-11-30T10:02:00','No answer'],['contact-two','2026-11-30T10:03:00','Advice received']
 ]);
 assert.equal(variance.data['Contact attempts'][1]['Recorded communication reference'],'SIMULATED CALL REFERENCE');
 assert.equal(controlled.data['Witness name'],'SIMULATED WITNESS');
 assert.equal(controlled.data['Witness role'],'On-duty operations supervisor');
 assert.equal(controlled.data['Actual waste time'],'2026-11-30T10:06:00');
 assert.equal(controlled.data['Administered volume (mL)'],'0');
 assert.equal(controlled.data['Worksheet created by'],metadata['Worksheet created by']);
 assert.equal(controlled.data['Documenter ID'],metadata['Documenter ID']);
 assert.equal(restored.worksheetDrafts['controlled-sheet']['Available vial volume (mL)'],'1..2');
 assert.equal(restored.worksheetDrafts['variance-sheet']['Contact attempts'][0].Time,'2026-99-99T30:70');
 assert.throws(()=>normalizeTreatmentWorksheet(CONTROLLED_RECONCILIATION,restored.worksheetDrafts[controlled.id],controlled.data,{now:NOW}),/valid available vial volume/i);
 assert.throws(()=>normalizeTreatmentWorksheet(POLICY_VARIANCE,restored.worksheetDrafts[variance.id],variance.data,{now:NOW}),/valid time/i);
 assert.deepEqual(state,original);
});

test('operations timeline and handoff retain effective facts and resolve linked record names',()=>{
 const state=fixture(),events=effectiveEvents(state.events),operations=events.filter(item=>item.type==='Operations worksheet');
 assert.deepEqual(filterTimelineEvents(events,{filter:'operations'}).map(item=>item.id),operations.map(item=>item.id));
 for(const item of operations){
  assert.equal(timelineCategory(item),'operations');
  assert.equal(timelineEventLabel(item),item.data.Worksheet);
  assert.match(timelineEventSummary(item),/Documentation complete/);
  assert.doesNotMatch(timelineEventSummary(item),/Care: Not recorded/);
 }
 assert.match(timelineEventSummary(operations.find(item=>item.id==='comm-sheet')),/Connected/);
 assert.match(timelineEventSummary(operations.find(item=>item.id==='variance-sheet')),/Modified/);
 const handoff=buildHandoffSummary(state,events),section=handoff.sections.find(section=>section.id==='operations');
 assert.equal(section.items.length,3);
 assert.ok(!handoff.sections.find(section=>section.id==='treatment')?.items.some(item=>item.sourceId==='variance-sheet'));
 const fields=id=>Object.fromEntries(section.items.find(item=>item.sourceId===id).fields.map(field=>[field.label,field.value]));
 assert.equal(fields('comm-sheet')['Information communicated'],'AMENDED COMMUNICATION ACCOUNT');
 assert.equal(fields('variance-sheet')['Actual action time'],'2026-11-30T10:04:00');
 assert.equal(fields('variance-sheet')['Contact attempts'][0]['Contact / role'],'SIMULATED FIRST CONTACT');
 assert.equal(fields('controlled-sheet')['Witness name'],'SIMULATED WITNESS');
 assert.equal(fields('controlled-sheet')['Witness signature in ePCR'],'Not obtained');
 assert.deepEqual(fields('variance-sheet')['Linked records'],['procedure-source','med-source']);
 assert.ok(!JSON.stringify(section).includes('RAW UNSAVED'));
 const variance=operations.find(item=>item.id==='variance-sheet');
 const details=eventDetailHTML(variance,{events,clock:()=> 'SYNTHETIC TIME'});
 assert.match(details,/<strong>Vascular access<\/strong>/);
 assert.match(details,/<strong>Fentanyl<\/strong>/);
 assert.match(details,/SIMULATED CONTACT RESPONSE/);
 const links=linkedRecordsHTML({records:events,links:['variance-sheet','controlled-sheet'],currentId:'comm-sheet',clock:()=> 'SYNTHETIC TIME'});
 assert.match(links,/Policy variance \/ medical control/);
 assert.match(links,/Controlled substance reconciliation/);
});

test('completing documentation cannot supply care, reporting, witnessing or administration facts',()=>{
 const completed=[];
 for(const kind of [...operationsSheetTypes,POLICY_VARIANCE,CONTROLLED_RECONCILIATION]){
  const initial=normalizeTreatmentWorksheet(kind),data=normalizeTreatmentWorksheet(kind,{'Worksheet status':'Completed'},initial);
  assert.deepEqual(data,{Worksheet:kind,'Worksheet status':'Completed'});
  assert.equal(treatmentWorksheetHasDetails(kind,data),false);
  completed.push(event('empty-'+completed.length,'Operations worksheet',data,completed.length));
 }
 const state=fixture(),events=effectiveEvents(state.events),variance=events.find(item=>item.id==='variance-sheet'),controlled=events.find(item=>item.id==='controlled-sheet');
 assert.equal(variance.data['Provider OEMSTS notification'],'Pending');
 assert.equal(variance.data['Physician OEMSTS notification'],'Pending');
 assert.equal(variance.data['Protocol deviation form status'],'Pending');
 assert.equal(controlled.data['Witness signature in ePCR'],'Not obtained');
 assert.equal(controlled.data['Approved controlled-substance tracking entry'],'Pending');
 assert.equal(events.find(item=>item.id==='med-source').data.Status,'Prepared');
 assert.equal(events.find(item=>item.id==='med-source').data['Administration time'],undefined);
 assert.ok(policyDocumentationGaps(POLICY_VARIANCE,variance.data).some(gap=>gap.includes('Provider OEMSTS notification: pending')));
 assert.ok(policyDocumentationGaps(CONTROLLED_RECONCILIATION,controlled.data).some(gap=>gap.includes('Witness signature in ePCR: not obtained')));
 for(const id of ['variance-sheet','controlled-sheet']){
  const unfinished=unfinishedItems(state,events).find(item=>item.eventId===id);
  assert.ok(unfinished?.blocking,id);
  assert.equal(unfinished.action,'open-treatment-sheet');
  assert.match(unfinished.reason,/Documentation follow-up/);
 }
 const observations=[event('vitals-before','Vitals',{'Heart rate (beats/min)':'80'},0),event('vitals-after','Vitals',{'Heart rate (beats/min)':'82'},20*60*1000)];
 const trend=vitalTrendModel([...events,...completed,...observations]);
 assert.equal(trend.points.length,2);
 const operationIds=new Set([...events.filter(item=>item.type==='Operations worksheet'),...completed].map(item=>item.id));
 assert.ok(!trend.interventions.some(item=>operationIds.has(item.id)));
 assert.ok(!trend.unplacedInterventions.some(item=>operationIds.has(item.id)));
});

const PDFLib=createRequire(import.meta.url)('../pdf-lib.min.js');
async function renderedPDFText(state,mode){
 const oldWindow=globalThis.window,oldDocument=globalThis.document;
 globalThis.window={PDFLib};
 globalThis.document={createElement:()=>({getContext:()=>({measureText:()=>{throw Error('Unexpected nonstandard text in operations PDF fixture');}})})};
 try{
  const bytes=await exportPDF(state,undefined,{mode}),pdf=await PDFLib.PDFDocument.load(bytes),chunks=[];
  assert.equal(Buffer.from(bytes.slice(0,5)).toString(),'%PDF-');
  for(const [,object] of pdf.context.enumerateIndirectObjects()){
   if(!(object instanceof PDFLib.PDFRawStream))continue;
   let stream=Buffer.from(object.getContents());
   if(String(object.dict.get(PDFLib.PDFName.of('Filter'))).includes('FlateDecode'))stream=inflateSync(stream);
   for(const [,hex] of stream.toString('latin1').matchAll(/<([\da-f]+)>\s*Tj/gi))chunks.push(Buffer.from(hex,'hex').toString('latin1'));
  }
  return chunks.join('\n').replace(/\s+/g,' ');
 }finally{
  if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
  if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
 }
}

test('full and handoff PDFs preserve operations facts and named links while raw invalid drafts remain in the full audit only',async()=>{
 const state=fixture(),before=structuredClone(state),output={};
 for(const mode of ['full','handoff']){
  const text=output[mode]=await renderedPDFText(state,mode);
  for(const phrase of [
   'Operations documentation','Communications worksheet','AMENDED COMMUNICATION ACCOUNT',
   'Policy variance / medical control worksheet','Actual action time: 2026-11-30T10:04:00',
   'Action actually taken: SIMULATED MODIFIED ACTION','SIMULATED UNANSWERED REQUEST','SIMULATED CONTACT RESPONSE','SIMULATED CALL REFERENCE',
   'Controlled substance reconciliation worksheet','Witness name: SIMULATED WITNESS',
   'Witness role: On-duty operations supervisor','Actual waste time: 2026-11-30T10:06:00',
   'Witness signature in ePCR: Not obtained','Provider OEMSTS notification: Pending',
   'Approved controlled-substance tracking entry: Pending','[E1] Fentanyl','[E2] Vascular access worksheet'
  ])assert.ok(text.includes(phrase),mode+': '+phrase);
  assert.ok(!text.includes('[object Object]'));
  assert.ok(!text.includes('Status: Administered'));
  assert.ok(!text.includes('Provider OEMSTS notification: Notified'));
  assert.ok(!text.includes('Witness signature in ePCR: Recorded in ePCR'));
  assert.ok(!text.includes('Linked records: med-source'));
 }
 assert.ok(output.full.includes('No administered medication recorded.'));
 assert.ok(output.full.includes('Amendment audit trail'));
 assert.ok(output.full.includes('ORIGINAL COMMUNICATION ACCOUNT'));
 assert.ok(output.full.includes('Unrecorded drafts - not clinical facts'));
 for(const raw of ['Available vial volume (mL): 1..2','RAW UNSAVED QUANTITY ACCOUNT','2026-99-99T30:70','RAW UNSAVED CONTACT ACCOUNT']){
  assert.ok(output.full.includes(raw),'Full audit missing '+raw);
  assert.ok(!output.handoff.includes(raw),'Draft leaked to handoff: '+raw);
 }
 assert.ok(!output.handoff.includes('ORIGINAL COMMUNICATION ACCOUNT'));
 assert.deepEqual(state,before);
});
