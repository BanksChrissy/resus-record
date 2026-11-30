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

async function renderedPDF(state,effective){
 const previousWindow=globalThis.window,previousDocument=globalThis.document;
 globalThis.window={PDFLib};
 globalThis.document={createElement:tag=>{
  assert.equal(tag,'canvas');
  return {getContext:()=>({measureText:()=>{throw Error('Unexpected unsupported text in treatment PDF fixture');}})};
 }};
 try{
  const bytes=await exportPDF(state,effective,{mode:'full'});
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
