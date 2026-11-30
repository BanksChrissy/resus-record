import test from 'node:test';
import assert from 'node:assert/strict';
import {treatmentSheetTypes,treatmentSheetDefinitions,treatmentWorksheetFields,treatmentWorksheetSectionId,treatmentWorksheetHasDetails,normalizeTreatmentWorksheet,treatmentHubHTML,treatmentWorksheetHTML} from '../treatment-sheet.mjs';

const now=new Date('2026-11-30T12:00:00').getTime();
const normalize=(kind,patch={},original={})=>normalizeTreatmentWorksheet(kind,patch,original,{now});
const event=(kind,patch={})=>({id:'sheet-1',type:'Treatment worksheet',t:now-10000,data:normalize(kind,patch)});

test('every new worksheet records only documentation metadata and an unknown care status',()=>{
 assert.deepEqual(treatmentSheetTypes,['Intubation','Oxygen/ventilation','Vascular access','Procedure','Management plan','Note']);
 for(const kind of treatmentSheetTypes){
  const data=normalize(kind);
  assert.deepEqual(data,{Worksheet:kind,'Worksheet status':'In progress','Care status':'Not recorded'});
  assert.equal(treatmentWorksheetHasDetails(kind,data),false);
  assert.equal(data['Performed by'],undefined);
  assert.equal(data['Procedure time'],undefined);
  assert.equal(data['Care time'],undefined);
  assert.equal(data['Reassessment time'],undefined);
 }
});

test('partial edits retain omitted fields and event provenance, while explicit clearing removes a field',()=>{
 const original=Object.freeze({...normalize('Intubation',{'Tube size (mm ID)':'7.0','Waveform capnography':'Uncertain','Attempt details':'One observed attempt'}),'Worksheet created by':'Recorder AB','Documenter ID':'person-2','Historical metadata':'Retain'});
 const patch=Object.freeze({'Tube depth (cm)':'22.0','Attempt details':'','Performed by':'Operator CD','Unrecognized incoming field':'Do not add'});
 const data=normalize('Intubation',patch,original);
 assert.equal(data['Tube size (mm ID)'],'7');
 assert.equal(data['Tube depth (cm)'],'22');
 assert.equal(data['Waveform capnography'],'Uncertain');
 assert.equal(data['Attempt details'],undefined);
 assert.equal(data['Performed by'],'Operator CD');
 assert.equal(data['Worksheet created by'],'Recorder AB');
 assert.equal(data['Documenter ID'],'person-2');
 assert.equal(data['Historical metadata'],'Retain');
 assert.equal(data['Unrecognized incoming field'],undefined);
 assert.equal(original['Attempt details'],'One observed attempt');
 assert.equal(original['Performed by'],undefined);
});

test('documentation completion and reopening never infer performed care or completion of a procedure',()=>{
 for(const kind of treatmentSheetTypes){
  const complete=normalize(kind,{'Worksheet status':'Completed'});
  assert.equal(complete['Worksheet status'],'Completed');
  assert.equal(complete['Care status'],'Not recorded');
  assert.equal(complete['Performed by'],undefined);
  assert.equal(treatmentWorksheetHasDetails(kind,complete),false);
  const reopened=normalize(kind,{'Worksheet status':'In progress'},complete);
  assert.equal(reopened['Care status'],'Not recorded');
  const planned=normalize(kind,{'Care status':'Planned','Worksheet status':'Completed'});
  assert.equal(planned['Care status'],'Planned');
 }
 assert.throws(()=>normalize('Intubation',{'Worksheet status':'Performed'}),/documentation status/);
 assert.throws(()=>normalize('Intubation',{'Care status':'Completed'}),/care status/);
 assert.throws(()=>normalize('Unknown sheet'),/recognized treatment worksheet/);
 assert.throws(()=>normalize('Intubation',{Worksheet:'Procedure'}),/type cannot change/);
 assert.throws(()=>normalize('Intubation',{},normalize('Procedure')),/type cannot change/);
});

test('optional measurement fields remain empty, and entered invalid values are rejected',()=>{
 const empty=normalize('Intubation',{'Attempt count':'','Tube size (mm ID)':'','SpO2 (%)':'','Waveform capnography':''});
 assert.equal(empty['Attempt count'],undefined);
 assert.equal(empty['SpO2 (%)'],undefined);
 const measured=normalize('Intubation',{'Attempt count':'0','SpO2 (%)':'0','FiO2 (%)':'100','ETCO2 (mm Hg)':'12.50'});
 assert.equal(measured['Attempt count'],'0');
 assert.equal(measured['SpO2 (%)'],'0');
 assert.equal(measured['ETCO2 (mm Hg)'],'12.5');
 for(const patch of [{'Attempt count':'1.5'},{'Attempt count':'-1'},{'SpO2 (%)':'101'},{'FiO2 (%)':'Infinity'},{'Tube size (mm ID)':'NaN'},{'Waveform capnography':'Assumed present'},{'Attempt count':'1.0000000000000001'},{'Tube size (mm ID)':'0x10'},{'Tube size (mm ID)':'0b10'},{'Tube size (mm ID)':'1e'},{'Tube size (mm ID)':'1e2'}])assert.throws(()=>normalize('Intubation',patch),/valid/);
 assert.equal(normalize('Intubation',{'Tube size (mm ID)':'.5'})['Tube size (mm ID)'],'0.5');
 const small=normalize('Oxygen/ventilation',{'Inspiratory time (seconds)':'0.00000001'});
 assert.equal(small['Inspiratory time (seconds)'],'0.00000001');
 assert.equal(normalize('Oxygen/ventilation',{},small)['Inspiratory time (seconds)'],'0.00000001');
});

test('live numeric controls preserve malformed partial text for review instead of turning it into a clear',()=>{
 const draft={'Attempt count':'-','Tube size (mm ID)':'1e'};
 const html=treatmentWorksheetHTML({kind:'Intubation',data:{...normalize('Intubation'),...draft},event:event('Intubation')});
 assert.match(html,/name="Attempt count"[^>]*type="text" value="-" inputmode="numeric"/);
 assert.match(html,/name="Tube size \(mm ID\)"[^>]*type="text" value="1e" inputmode="decimal"/);
 assert.throws(()=>normalize('Intubation',{'Attempt count':draft['Attempt count']}),/valid/);
 assert.throws(()=>normalize('Intubation',{'Tube size (mm ID)':draft['Tube size (mm ID)']}),/valid/);
 assert.deepEqual(draft,{'Attempt count':'-','Tube size (mm ID)':'1e'});
});

test('procedure and reassessment times are optional actual times, never worksheet creation defaults',()=>{
 const data=normalize('Intubation',{'Procedure time':'2026-11-30T11:58:00.123','Reassessment time':'2026-11-30T11:59'});
 assert.equal(data['Procedure time'],'2026-11-30T11:58:00.123');
 assert.equal(data['Reassessment time'],'2026-11-30T11:59');
 assert.equal(data['Care status'],'Not recorded');
 for(const value of ['2026-11-30T12:01','2026-02-30T11:00','not a date','2026-11-30T25:00'])assert.throws(()=>normalize('Intubation',{'Procedure time':value}),/valid|future/);
 assert.throws(()=>normalize('Oxygen/ventilation',{'Care time':'2026-11-30T13:00'}),/future/);
 assert.equal(normalize('Intubation',{'Procedure time':''})['Procedure time'],undefined);
 const html=treatmentWorksheetHTML({kind:'Intubation',data:normalize('Intubation'),event:{id:'sheet',t:now},clock:()=> '12:00'});
 assert.match(html,/Worksheet started 12:00/);
 assert.match(html,/name="Procedure time"[^>]*type="datetime-local" value=""/);
 assert.match(html,/name="Performed by"[^>]*type="text" value=""/);
});

test('intubation has distinct preparation, attempt, confirmation and ventilation sections with optional findings',()=>{
 const def=treatmentSheetDefinitions.Intubation;
 assert.deepEqual(def.sections.map(s=>s.id),['preparation','attempt','confirmation','ventilation']);
 const labels=treatmentWorksheetFields('Intubation').map(f=>f.label);
 for(const label of ['Airway assessment / concerns','Preoxygenation method','Attempt count','Tube size (mm ID)','Waveform capnography','ETCO2 (mm Hg)','Tube depth (cm)','PEEP (cm H2O)','Reassessment time','Observed response'])assert.ok(labels.includes(label),label);
 assert.equal(new Set(labels).size,labels.length);
 for(const kind of treatmentSheetTypes){
  const html=treatmentWorksheetHTML({kind,data:normalize(kind),event:event(kind),clock:()=> '11:59'});
  assert.match(html,/id="treatment-worksheet-form"/);
  assert.match(html,/id="treatment-worksheet-form"[^>]*novalidate/);
  assert.match(html,/class="worksheet-header worksheet-head"/);
  assert.match(html,/<p[^>]*data-worksheet-error role="alert"><\/p>/);
  assert.ok(html.indexOf('data-worksheet-error')<html.indexOf('id="treatment-worksheet-form"'));
  assert.doesNotMatch(html,/\brequired(?:\s|=|>)/);
  assert.doesNotMatch(html,/<option value="Performed" selected/);
  for(const s of treatmentSheetDefinitions[kind].sections){
   const id=treatmentWorksheetSectionId(kind,s.id);
   assert.ok(html.includes('href="#'+id+'"'));
   assert.ok(html.includes('id="'+id+'"'));
  }
 }
});

test('only actual worksheet fields count as entered details',()=>{
 assert.equal(treatmentWorksheetHasDetails('Note',{'Worksheet status':'Completed','Worksheet created by':'AB','Care status':'Not recorded'}),false);
 assert.equal(treatmentWorksheetHasDetails('Note',{'Clinical note':'  '}),false);
 assert.equal(treatmentWorksheetHasDetails('Note',{'Clinical note':'Observed response documented'}),true);
 assert.equal(treatmentWorksheetHasDetails('Intubation',{'Care status':'Attempted'}),true);
 assert.equal(treatmentWorksheetHasDetails('Intubation',{'Attempt count':'0'}),true);
});

test('rendering escapes entered text, event identifiers, creator labels and clock output',()=>{
 const unsafe='\"><script>alert(1)</script>&';
 const data=normalize('Note',{'Clinical note':unsafe,'Performed by':unsafe});data['Worksheet created by']=unsafe;
 const html=treatmentWorksheetHTML({kind:'Note',data,event:{id:unsafe,t:now},saveState:unsafe,clock:()=>unsafe});
 assert.doesNotMatch(html,/<script>/);
 assert.ok(html.includes('&lt;script&gt;'));
 assert.ok(html.includes('data-worksheet-id="&quot;&gt;&lt;script&gt;'));
 const hub=treatmentHubHTML({worksheets:[{id:unsafe,t:now,data}],clock:()=>unsafe});
 assert.doesNotMatch(hub,/<script>/);
 assert.ok(hub.includes('&lt;script&gt;'));
});

test('hub resumes active sheets and offers explicit new-sheet actions without conflating completed care',()=>{
 const active=event('Intubation');
 const done={...event('Procedure',{'Worksheet status':'Completed'}),id:'sheet-2'};
 const html=treatmentHubHTML({worksheets:[active,done],clock:()=> '11:59'});
 assert.match(html,/data-action="start-treatment-sheet" data-kind="Intubation"[^>]*><strong>Intubation<\/strong><span>Resume worksheet/);
 assert.match(html,/data-action="new-treatment-sheet" data-kind="Intubation"/);
 assert.match(html,/data-action="open-treatment-sheet" data-kind="sheet-1"/);
 assert.match(html,/Completed documentation/);
 assert.match(html,/Care: Not recorded/);
 assert.doesNotMatch(html,/Care: Performed/);
});

test('closed encounters block new sheets but allow review, and completed sheets require explicit reopening',()=>{
 const html=treatmentHubHTML({worksheets:[event('Intubation')],closed:true,clock:()=> '11:59'});
 assert.match(html,/data-action="start-treatment-sheet" data-kind="Intubation"\s*>/);
 assert.match(html,/data-action="start-treatment-sheet" data-kind="Procedure" disabled/);
 assert.match(html,/data-action="new-treatment-sheet" data-kind="Intubation"[^>]*disabled/);
 assert.match(html,/data-action="reopen"/);
 const complete=event('Intubation',{'Worksheet status':'Completed'});
 const editor=treatmentWorksheetHTML({kind:'Intubation',data:complete.data,event:complete});
 assert.match(editor,/data-action="reopen-treatment-sheet"/);
 assert.doesNotMatch(editor,/data-action="finish-treatment-sheet"/);
 assert.match(editor,/name="Care status"[^>]*disabled/);
 assert.match(editor,/<option value="Not recorded" selected/);
 assert.match(editor,/data-action="remove-treatment-sheet" data-kind="sheet-1"/);
 assert.match(editor,/Documentation status does not establish that care was performed/);
});
