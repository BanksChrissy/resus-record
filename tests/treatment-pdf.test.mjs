import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {inflateSync} from 'node:zlib';
import {exportPDF} from '../export.mjs';
import {normalizeTreatmentWorksheet} from '../treatment-sheet.mjs';

// Use the same vendored PDF writer and minimal browser adapter as the existing
// export fixtures. Inspect the written PDF streams, not just the input data.
const PDFLib=createRequire(import.meta.url)('../pdf-lib.min.js');
const t=new Date('2026-11-30T10:00:00').getTime();
const normalize=(kind,patch={},previous={})=>normalizeTreatmentWorksheet(kind,patch,previous,{now:t+3600000});
const stamp=time=>new Date(time).toLocaleString('en-GB',{hour12:false})+' ('+Intl.DateTimeFormat().resolvedOptions().timeZone+')';

async function renderedPDF(state,effective,{mode='full'}={}){
 const previousWindow=globalThis.window,previousDocument=globalThis.document;
 globalThis.window={PDFLib};
 globalThis.document={createElement:tag=>{
  assert.equal(tag,'canvas');
  return {getContext:()=>({measureText:()=>{throw Error('Unexpected unsupported text in treatment PDF fixture');}})};
 }};
 try{
  const bytes=await exportPDF(state,effective,{mode});
  assert.equal(Buffer.from(bytes.slice(0,5)).toString(),'%PDF-');
  const pdf=await PDFLib.PDFDocument.load(bytes),chunks=[];
  for(const [,object] of pdf.context.enumerateIndirectObjects()){
   if(!(object instanceof PDFLib.PDFRawStream))continue;
   let content=Buffer.from(object.getContents());
   if(String(object.dict.get(PDFLib.PDFName.of('Filter'))).includes('FlateDecode'))content=inflateSync(content);
   for(const [,hex] of content.toString('latin1').matchAll(/<([\da-f]+)>\s*Tj/gi))chunks.push(Buffer.from(hex,'hex').toString('latin1'));
  }
  return {text:chunks.join('\n').replace(/\s+/g,' '),pageCount:pdf.getPageCount()};
 }finally{
  if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;
  if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
 }
}
function original(id,kind,time=t){
 return {id,type:'Treatment worksheet',t:time,entered:time,mode:'Adult',weight:'62',weightBasis:'Measured',data:normalize(kind,{}, {'Worksheet created by':'Recorder AB','Documenter ID':'recorder-1','Recorder initials':'AB'})};
}
function correction(id,entry,replacement,time,reason,voided=false){
 return {id,type:'Correction',target:entry.id,t:time,entered:time,correctedTime:entry.t,replacement,voided,data:{'Original event':'Treatment worksheet',Reason:reason,'Recorder initials':'AB'}};
}
function stateFor(events){
 return {run:{'Run name / number':'Treatment worksheet export check',Mode:'Adult','Weight (kg)':'80','Weight basis':'Estimated'},start:t,end:null,team:[{id:'recorder-1',name:'Recorder AB',role:'Recorder',color:'#2459A6'}],events};
}

test('PDF exports latest partial worksheet details and preserves original and successive amendments in its audit',async()=>{
 const intubation=original('intubation-1','Intubation');
 const first=normalize('Intubation',{'Care status':'Attempted','Procedure time':'2026-11-30T10:00:45','Attempt count':'1','Attempt details':'Initial partial observation'},intubation.data);
 const firstChange=correction('change-1',intubation,first,t+60000,'Live worksheet update');
 const latest=normalize('Intubation',{'Attempt details':'Latest partial observation','Tube size (mm ID)':'7.0','Waveform capnography':'Uncertain'},first);
 const latestChange=correction('change-2',intubation,latest,t+120000,'Live worksheet update');
 const oxygen=original('oxygen-1','Oxygen/ventilation',t+240000);
 const completed=normalize('Oxygen/ventilation',{'Worksheet status':'Completed'},oxygen.data);
 const completeChange=correction('change-3',oxygen,completed,t+300000,'Worksheet documentation completed');
 const state=stateFor([intubation,firstChange,latestChange,oxygen,completeChange]);
 const before=structuredClone(state);
 const effective=[{...intubation,data:latest,correction:latestChange.id},{...oxygen,data:completed,correction:completeChange.id}];
 const {text,pageCount}=await renderedPDF(state,effective);
 assert.ok(pageCount>1);
 for(const phrase of ['Treatment documentation','2 worksheet(s); 1 still in progress.','Worksheet timestamps show when documentation was opened.','Actual care status, procedure or care time, and operator are recorded separately.','Completing documentation does not establish that care was performed.'])assert.ok(text.includes(phrase),phrase);
 const timeline=text.split('Clinical timeline - effective entries')[1].split('Quality review - separate from clinical facts')[0];
 assert.ok(timeline.includes(stamp(t)+' | Intubation worksheet [AMENDED]'));
 assert.ok(timeline.includes('Procedure time: 2026-11-30T10:00:45'));
 assert.ok(timeline.includes('Worksheet status: In progress'));
 assert.ok(timeline.includes('Care status: Attempted'));
 assert.ok(timeline.includes('Attempt details: Latest partial observation'));
 assert.ok(timeline.includes('Tube size (mm ID): 7'));
 assert.ok(timeline.includes('Waveform capnography: Uncertain'));
 assert.ok(!timeline.includes('Initial partial observation'));
 assert.ok(timeline.includes('Weight snapshot 62 kg (Measured)'));
 const completedTimeline=timeline.split('Oxygen/ventilation worksheet [AMENDED]')[1];
 assert.ok(completedTimeline.includes('Worksheet status: Completed'));
 assert.ok(completedTimeline.includes('Care status: Not recorded'));
 assert.ok(!completedTimeline.includes('Care time:'));
 assert.ok(!text.includes('Performed by:'));
 assert.ok(!text.includes('Care status: Performed'));
 assert.ok(text.includes('No administered medication recorded.'));
 assert.ok(text.includes('Worksheet created by: Recorder AB'));
 assert.ok(!text.includes('Documenter ID:'));
 const audit=text.split('Amendment audit trail')[1];
 for(const phrase of ['AMENDMENT | Treatment worksheet','Original event time: '+stamp(t),'Original recorded fields:','Care status: Not recorded','Corrected event time: '+stamp(t),'Replacement fields:','Attempt details: Initial partial observation','Attempt details: Latest partial observation','Worksheet documentation completed'])assert.ok(audit.includes(phrase),phrase);
 assert.deepEqual(state,before);
});

test('new procedure PDFs retain delivery, capture and ECG row facts while missing actual times stay missing',async()=>{
 const defib=original('defib','Defibrillation');
 defib.data=normalize('Defibrillation',{Deliveries:[{id:'d1','Delivery status':'Delivered','Energy actually delivered (J)':'150',Time:'2026-11-30T10:01:00',Details:'Original delivery observation'}]},defib.data);
 const revised=normalize('Defibrillation',{'Worksheet status':'Completed',Deliveries:[
  {id:'d1','Delivery status':'Delivered','Energy actually delivered (J)':'200',Time:'2026-11-30T10:03:00',Details:'Latest delivery observation'},
  {id:'d2','Delivery status':'Delivered','Energy actually delivered (J)':'300',Details:'Untimed delivered shock'},
  {id:'blank-delivery'}
 ]},defib.data);
 const change=correction('defib-change',defib,revised,t+600000,'Correct recorded delivery');
 const make=(id,kind,patch,offset)=>{const entry=original(id,kind,t+offset);entry.data=normalize(kind,patch,entry.data);return entry;};
 const cardio=make('cardio','Synchronized cardioversion',{Deliveries:[{id:'c1','Delivery status':'Delivered','Energy actually delivered (J)':'100',Time:'2026-11-30T10:04:00',Synchronization:'Uncertain','Pre-delivery rhythm':'Recorded preceding rhythm','Post-delivery rhythm':'Recorded subsequent rhythm'}]},1000);
 const pacing=make('pacing','Transcutaneous pacing',{'Pacing observations':[
  {id:'p1','Observation type':'Pacing started',Time:'2026-11-30T10:05:00','Rate (beats/min)':'70','Output (mA)':'80','Electrical capture':'Present','Mechanical capture':'Absent','Mechanical capture / perfusion evidence':'Explicit perfusion observation'},
  {id:'p2','Observation type':'Reassessment','Electrical capture':'Intermittent','Mechanical capture':'Uncertain'}
 ]},2000);
 const ecg=make('ecg','12-lead ECG',{'ECG recordings':[{id:'trace','Acquisition status':'Acquired','Lead configuration':'12-lead','Tracing quality':'Limited','Machine interpretation':'MACHINE ONLY STATEMENT','Clinician interpretation':'CLINICIAN REVIEW SEPARATE','Review status':'Pending review','Transmission status':'Not transmitted'}],'Linked records':['pacing']},3000);
 const needle=make('needle','Needle decompression',{Attempts:[{id:'a1',Side:'Left',Site:'Recorded insertion site','Device / technique':'Recorded catheter',Result:'Uncertain','Air release':'Not observed','Observed response':'Unchanged'}]},4000);
 const sga=make('sga','Supraglottic airway',{Attempts:[{id:'s1','Device / technique':'Recorded airway device','Device size':'4',Result:'Position uncertain'}],'Waveform capnography':'Uncertain'},5000);
 const hemorrhage=make('hemorrhage','Hemorrhage control',{'Hemorrhage applications':[{id:'h1',Method:'Tourniquet',Site:'Recorded bleeding site','Tourniquet application time':'2026-11-30T10:07:00','Hemostasis observation':'Bleeding continuing'}]},6000);
 const splint=make('splint','Splinting / stabilization',{'Site / side':'Recorded limb','Splint / stabilization type':'Recorded splint','Distal pulse / perfusion before':'Not assessed','Distal pulse / perfusion after':'Uncertain'},7000);
 const state=stateFor([defib,cardio,pacing,ecg,needle,sga,hemorrhage,splint,change]);
 state.worksheetDrafts={ecg:{'ECG recordings':[{id:'trace','Acquisition time':'1e','Clinician interpretation':'RAW ECG DRAFT'}]}};
 const before=structuredClone(state),{text}=await renderedPDF(state),timeline=text.split('Clinical timeline - effective entries')[1].split('Quality review - separate from clinical facts')[0];
 for(const kind of ['Defibrillation','Synchronized cardioversion','Transcutaneous pacing','12-lead ECG','Needle decompression','Supraglottic airway','Hemorrhage control','Splinting / stabilization'])assert.ok(timeline.includes(kind+' worksheet'),kind);
 for(const phrase of ['Energy actually delivered (J): 200','Energy actually delivered (J): 300','Synchronization: Uncertain','Electrical capture: Present','Mechanical capture: Absent','Mechanical capture / perfusion evidence: Explicit perfusion observation','Machine interpretation: MACHINE ONLY STATEMENT','Clinician interpretation: CLINICIAN REVIEW SEPARATE','Review status: Pending review','Transmission status: Not transmitted','Air release: Not observed','Device size: 4','Hemostasis observation: Bleeding continuing','Distal pulse / perfusion after: Uncertain'])assert.ok(timeline.includes(phrase),phrase);
 const defibPart=timeline.split('Defibrillation worksheet [AMENDED]')[1].split('Synchronized cardioversion worksheet')[0];
 assert.ok(defibPart.includes('Latest delivery observation'));assert.ok(!defibPart.includes('Original delivery observation'));assert.ok(defibPart.includes('Untimed delivered shock'));
 assert.equal((defibPart.match(/\bTime:/g)||[]).length,1);assert.ok(defibPart.includes('Time: 2026-11-30T10:03:00'));assert.ok(!defibPart.includes('Procedure time:'));
 const ecgPart=timeline.split('12-lead ECG worksheet')[1].split('Needle decompression worksheet')[0];
 assert.ok(ecgPart.includes('Acquisition status: Acquired'));assert.ok(!ecgPart.includes('Acquisition time:'));assert.ok(!ecgPart.includes('Transmission time:'));assert.ok(!ecgPart.includes('Review time:'));
 assert.ok(timeline.includes('Care status: Not recorded'));assert.ok(!timeline.includes('Care status: Performed'));assert.ok(!timeline.includes('Performed by:'));assert.ok(!timeline.includes('[object Object]'));assert.ok(!timeline.includes('RAW ECG DRAFT'));
 assert.ok(text.includes('Blank fields were not entered.'));assert.ok(text.includes('Worksheet timestamps show when documentation was opened.'));
 const audit=text.split('Amendment audit trail')[1];assert.ok(audit.includes('Original delivery observation'));assert.ok(audit.includes('Energy actually delivered (J): 150'));assert.ok(audit.includes('Latest delivery observation'));assert.ok(audit.includes('RAW ECG DRAFT'));assert.ok(audit.includes('Acquisition time: 1e'));
 const handoff=(await renderedPDF(state,undefined,{mode:'handoff'})).text;
 const treatments=handoff.split('Treatment documentation')[1].split('Investigation records')[0],investigations=handoff.split('Investigation records')[1];
 assert.ok(treatments.includes('Defibrillation worksheet'));assert.ok(!treatments.includes('12-lead ECG worksheet'));assert.ok(investigations.includes('12-lead ECG worksheet'));
 assert.ok(investigations.includes('Machine interpretation: MACHINE ONLY STATEMENT'));assert.ok(investigations.includes('Clinician interpretation: CLINICIAN REVIEW SEPARATE'));assert.ok(!handoff.includes('RAW ECG DRAFT'));
 assert.deepEqual(state,before);
});

test('removing a worksheet omits it from the effective timeline but preserves its original, edits and void reason in the PDF',async()=>{
 const note=original('note-1','Note');
 const saved=normalize('Note',{'Clinical note':'Recorded note retained after removal'},note.data);
 const edit=correction('note-edit',note,saved,t+1000,'Live worksheet update');
 const removal=correction('note-void',note,saved,t+2000,'Worksheet removed by recorder',true);
 const {text}=await renderedPDF(stateFor([note,edit,removal]),[]);
 const timeline=text.split('Clinical timeline - effective entries')[1].split('Quality review - separate from clinical facts')[0];
 assert.ok(!timeline.includes('Note worksheet'));
 assert.ok(!timeline.includes('Recorded note retained after removal'));
 const audit=text.split('Amendment audit trail')[1];
 for(const phrase of ['AMENDMENT | Treatment worksheet','VOID | Treatment worksheet','Original recorded fields:','Worksheet: Note','Clinical note: Recorded note retained after removal','Worksheet removed by recorder','Original event time: '+stamp(t)])assert.ok(audit.includes(phrase),phrase);
 assert.ok(!text.includes('Care status: Performed'));
});
