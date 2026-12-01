import test from 'node:test';
import assert from 'node:assert/strict';
import {treatmentSheetTypes,treatmentSheetDefinitions,treatmentSheetCategories,treatmentWorksheetFields,treatmentWorksheetRows,treatmentWorksheetSectionId,treatmentWorksheetHasDetails,normalizeTreatmentWorksheet,treatmentHubHTML,treatmentWorksheetHTML,treatmentLinkedRecordChoicesHTML,addTreatmentWorksheetRow,removeTreatmentWorksheetRow,readTreatmentWorksheetForm,treatmentWorksheetTimeValue,treatmentWorksheetValidationIssues,updateTreatmentWorksheetControls} from '../treatment-sheet.mjs';

const now=new Date('2026-11-30T12:00:00').getTime();
const normalize=(kind,patch={},original={})=>normalizeTreatmentWorksheet(kind,patch,original,{now});
const event=(kind,patch={})=>({id:'sheet-1',type:'Treatment worksheet',t:now-10000,data:normalize(kind,patch)});

test('new worksheets record only documentation metadata and unknown actual care where applicable',()=>{
 assert.deepEqual(treatmentSheetTypes,['Intubation','Oxygen/ventilation','Vascular access','Procedure','Management plan','Note','Needle decompression','Defibrillation','Synchronized cardioversion','Transcutaneous pacing','12-lead ECG','Supraglottic airway','Hemorrhage control','Splinting / stabilization','Cervical stabilization','First response evaluate / release','Needle cricothyrotomy','Noninvasive ventilation','Patient restraint','Tracheostomy tube replacement','Traction splint','Vagal maneuvers']);
 for(const kind of treatmentSheetTypes){
  const data=normalize(kind);
  assert.deepEqual(data,{Worksheet:kind,'Worksheet status':'In progress',...(kind==='Note'?{}:{'Care status':'Not recorded'})});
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
  assert.equal(complete['Care status'],kind==='Note'?undefined:'Not recorded');
  assert.equal(complete['Performed by'],undefined);
  assert.equal(treatmentWorksheetHasDetails(kind,complete),false);
  const reopened=normalize(kind,{'Worksheet status':'In progress'},complete);
  assert.equal(reopened['Care status'],kind==='Note'?undefined:'Not recorded');
  const planned=normalize(kind,{'Care status':'Planned','Worksheet status':'Completed'});
  assert.equal(planned['Care status'],kind==='Note'?undefined:'Planned');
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

test('hub lists active sheets first exactly once and offers a compact explicit new-sheet grid',()=>{
 const active=event('Intubation');
 const done={...event('Procedure',{'Worksheet status':'Completed'}),id:'sheet-2'};
 const html=treatmentHubHTML({worksheets:[active,done],clock:()=> '11:59'});
 assert.match(html,/data-action="new-treatment-sheet" data-kind="Intubation"/);
 assert.match(html,/data-action="open-treatment-sheet" data-kind="sheet-1"/);
 assert.equal((html.match(/data-action="open-treatment-sheet" data-kind="sheet-1"/g)||[]).length,1);
 assert.ok(html.indexOf('data-kind="sheet-1"')<html.indexOf('treatment-quick-grid'));
 assert.doesNotMatch(html,/Resume worksheet/);
 assert.match(html,/Completed documentation/);
 assert.match(html,/Care: Not recorded/);
 assert.doesNotMatch(html,/Care: Performed/);
});

test('closed encounters block new sheets but allow review, and completed sheets require explicit reopening',()=>{
 const html=treatmentHubHTML({worksheets:[event('Intubation')],closed:true,clock:()=> '11:59'});
 assert.match(html,/data-action="open-treatment-sheet" data-kind="sheet-1"[^>]*>/);
 assert.doesNotMatch(html,/data-action="open-treatment-sheet"[^>]*disabled/);
 assert.match(html,/data-action="start-treatment-sheet" data-kind="Procedure"[^>]*disabled/);
 assert.match(html,/data-action="new-treatment-sheet" data-kind="Intubation"[^>]*disabled/);
 assert.match(html,/data-action="reopen"/);
 const complete=event('Intubation',{'Worksheet status':'Completed'});
 const editor=treatmentWorksheetHTML({kind:'Intubation',data:complete.data,event:complete});
 assert.match(editor,/data-action="reopen-treatment-sheet"/);
 assert.doesNotMatch(editor,/data-action="finish-treatment-sheet"/);
 assert.match(editor,/name="Care status"[^>]*disabled/);
 assert.match(editor,/name="Care status"[^>]*disabled[^>]*type="hidden" value="Not recorded"/);
 assert.match(editor,/data-field="Care status" data-value="" aria-pressed="true" disabled/);
 assert.match(editor,/data-action="remove-treatment-sheet" data-kind="sheet-1"/);
 assert.match(editor,/Documentation status does not establish that care was performed/);
});

test('notes omit procedure controls and plans have one goal while old historical values survive',()=>{
 const oldNote={...normalize('Note'),'Care status':'Planned','Performed by':'Historical operator','Indication / goal':'Historical reason'};
 const note=normalize('Note',{'Note title':'Review','Clinical note':'Observed finding','Care status':'Performed'},oldNote);
 assert.equal(note['Care status'],'Planned');assert.equal(note['Performed by'],'Historical operator');
 assert.equal(note['Indication / goal'],'Historical reason');
 const noteHTML=treatmentWorksheetHTML({kind:'Note',data:note,event:event('Note')});
 for(const field of ['Care status','Performed by','Indication / goal'])assert.ok(!noteHTML.includes('name="'+field+'"'));
 for(const field of ['Note title','Note category','Care time','Clinical note'])assert.ok(noteHTML.includes('name="'+field+'"'));
 assert.doesNotMatch(noteHTML,/data-action="add-treatment-attempt"|data-action="add-treatment-reassessment"|data-action="reassess-treatment-sheet"/);
 const plan=normalize('Management plan',{'Clinical problem / goal':'Known goal','Indication / goal':'Do not create duplicate'}, {'Indication / goal':'Previous goal'});
 assert.equal(plan['Clinical problem / goal'],'Known goal');assert.equal(plan['Indication / goal'],'Previous goal');
 assert.equal(treatmentWorksheetFields('Management plan').filter(field=>/goal/.test(field.label)).length,1);
 assert.doesNotMatch(treatmentWorksheetHTML({kind:'Management plan',data:plan}),/name="Indication \/ goal"/);
});

test('adding repeated rows does not assert an attempt, response, actual time, device or operator',()=>{
 const original=Object.freeze(normalize('Intubation'));
 let data=addTreatmentWorksheetRow('Intubation',original,'Attempts',{id:'attempt-1'});
 data=addTreatmentWorksheetRow('Intubation',data,'Attempts',{id:'attempt-2'});
 data=addTreatmentWorksheetRow('Intubation',data,'Reassessments',{id:'review-1'});
 const result=normalize('Intubation',data,original);
 assert.deepEqual(result.Attempts,[{id:'attempt-1'},{id:'attempt-2'}]);
 assert.deepEqual(result.Reassessments,[{id:'review-1'}]);
 assert.equal(result['Care status'],'Not recorded');assert.equal(result['Attempt count'],undefined);
 assert.equal(result['Procedure time'],undefined);assert.equal(result['Performed by'],undefined);
 assert.equal(treatmentWorksheetHasDetails('Intubation',result),false);
 assert.equal(original.Attempts,undefined);
 assert.throws(()=>addTreatmentWorksheetRow('Intubation',data,'Attempts',{id:'attempt-1'}),/already exists/);
 assert.throws(()=>addTreatmentWorksheetRow('Note',normalize('Note'),'Attempts',{id:'a'}),/does not support/);
 assert.throws(()=>addTreatmentWorksheetRow('Procedure',{},'Attempts',{id:'unsafe]name'}),/identifier/);
});

test('separate attempts and reassessments retain their explicit facts and original scalar history',()=>{
 const original={...normalize('Intubation',{'Attempt count':'1','Attempt details':'Previous single-entry account','Reassessment time':'2026-11-30T10:01'}),
  Attempts:[{id:'a1',Time:'2026-11-30T11:00',Operator:'AB','Device / technique':'Device 1',Result:'Unsuccessful',Details:'Earlier details','Imported metadata':'Keep'}],
  Reassessments:[{id:'r1',Time:'2026-11-30T11:02',Operator:'CD','Device / technique':'Support 1','Observed response':'Not assessed'}]};
 const snapshot=JSON.stringify(original);
 const next=normalize('Intubation',{Attempts:[{id:'a1',Details:''},{id:'a2',Time:'2026-11-30T11:03',Operator:'EF','Device / technique':'Device 2',Result:'Confirmation pending'}],Reassessments:[{id:'r1','Findings / measurements':'Explicit observations'},{id:'r2',Time:'2026-11-30T11:05','Observed response':'Mixed / uncertain','Next step':'Review'}]},original);
 assert.equal(next.Attempts[0].Time,'2026-11-30T11:00');assert.equal(next.Attempts[0].Operator,'AB');
 assert.equal(next.Attempts[0].Details,undefined);assert.equal(next.Attempts[0]['Imported metadata'],'Keep');
 assert.equal(next.Attempts[1].Operator,'EF');assert.equal(next.Attempts[1].Result,'Confirmation pending');
 assert.equal(next.Reassessments[0].Operator,'CD');assert.equal(next.Reassessments[0]['Observed response'],'Not assessed');
 assert.equal(next.Reassessments[1]['Observed response'],'Mixed / uncertain');
 assert.equal(next['Attempt count'],'1');assert.equal(next['Attempt details'],'Previous single-entry account');
 assert.equal(next['Reassessment time'],'2026-11-30T10:01');assert.equal(next['Care status'],'Not recorded');
 assert.equal(JSON.stringify(original),snapshot);
 const removed=removeTreatmentWorksheetRow('Intubation',next,'Attempts','a1');
 assert.deepEqual(removed.Attempts,[next.Attempts[1]]);assert.equal(next.Attempts.length,2);
 assert.deepEqual(removed.Reassessments,next.Reassessments);
 assert.equal(treatmentWorksheetHasDetails('Intubation',next),true);
});

test('validation returns precise field keys for several scalar and nested errors without changing drafts',()=>{
 const patch={'Tube size (mm ID)':'0x10','SpO2 (%)':'101',Attempts:[{id:'a1',Time:'2026-11-30T12:01'}],Reassessments:[{id:'r1','Observed response':'Assumed improved'}]};
 const snapshot=JSON.stringify(patch);let error;
 try{normalize('Intubation',patch);}catch(caught){error=caught;}
 assert.equal(error.name,'TreatmentWorksheetValidationError');assert.equal(error.field,'Tube size (mm ID)');
 const issues=treatmentWorksheetValidationIssues(error);
 assert.deepEqual(Object.keys(issues),['Tube size (mm ID)','SpO2 (%)','Attempts[a1][Time]','Reassessments[r1][Observed response]']);
 assert.match(issues['Attempts[a1][Time]'],/future/);assert.equal(JSON.stringify(patch),snapshot);
 const html=treatmentWorksheetHTML({kind:'Intubation',data:{...normalize('Intubation'),...patch},event:event('Intubation'),issues});
 assert.match(html,/name="Tube size \(mm ID\)"[^>]*aria-invalid="true"/);
 assert.ok(html.includes('data-field-error="Attempts[a1][Time]" role="alert">Time cannot be in the future.'));
 assert.deepEqual(treatmentWorksheetValidationIssues(Error('General failure')),{});
 assert.throws(()=>normalize('Procedure',{Attempts:[{id:'a'},{id:'a'}]}),/unique row identifier/);
 assert.throws(()=>normalize('Procedure',{'Linked records':'record-id'}),/valid source records/);
});

test('form serialization keeps blank and partial values, repeated identities, and explicit link selection',()=>{
 const data=readTreatmentWorksheetForm([
  ['Worksheet','Intubation'],['Worksheet status','In progress'],['Tube size (mm ID)','1e'],
  ['Performed by',''],['__rows:Attempts','1'],['Attempts[a1][id]','a1'],['Attempts[a1][Time]',''],['Attempts[a1][Result]','Unsuccessful'],
  ['Attempts[a2][id]','a2'],['Attempts[a2][Operator]','CD'],['Attempts[a2][Details]','Raw details'],
  ['__rows:Reassessments','1'],['__linked-records','1'],['linked-record','med-1'],['linked-record','med-1'],['linked-record','vitals-2']
 ]);
 assert.equal(data['Tube size (mm ID)'],'1e');assert.equal(data['Performed by'],'');
 assert.deepEqual(data.Attempts,[{id:'a1',Time:'',Result:'Unsuccessful'},{id:'a2',Operator:'CD',Details:'Raw details'}]);
 assert.deepEqual(data.Reassessments,[]);assert.deepEqual(data['Linked records'],['med-1','vitals-2']);
 assert.equal(data['__rows:Attempts'],undefined);assert.equal(data['__linked-records'],undefined);
 assert.deepEqual(readTreatmentWorksheetForm([['__rows:Attempts','1'],['__linked-records','1']]),{Attempts:[],'Linked records':[]});
 const old={...normalize('Procedure'),Attempts:[{id:'a1',Result:'Earlier'}],'Linked records':['source']};
 const cleared=normalize('Procedure',readTreatmentWorksheetForm([['__rows:Attempts','1'],['__linked-records','1']]),old);
 assert.deepEqual(cleared.Attempts,[]);assert.deepEqual(cleared['Linked records'],[]);
});

test('oxygen settings follow the selected device while populated hidden settings stay available and serializable',()=>{
 const data=normalize('Oxygen/ventilation',{'Support method':'CPAP','PEEP / EPAP (cm H2O)':'5','Tidal volume (mL)':'400','Inspiratory time (seconds)':'1.2'});
 const snapshot=JSON.stringify(data),html=treatmentWorksheetHTML({kind:'Oxygen/ventilation',data,event:event('Oxygen/ventilation')});
 const settings=html.slice(html.indexOf('<section class="worksheet-section" id="worksheet-oxygen-ventilation-settings"'),html.indexOf('<section class="worksheet-section" id="worksheet-oxygen-ventilation-response"'));
 const detailsStart=settings.indexOf('<details');
 assert.ok(settings.indexOf('name="PEEP / EPAP (cm H2O)"')<detailsStart);
 assert.ok(settings.indexOf('name="Tidal volume (mL)"')>detailsStart);
 assert.match(settings,/Additional details <span[^>]*data-populated-count>2 entered/);
 assert.match(settings,/name="Tidal volume \(mL\)"[^>]*value="400"/);
 assert.doesNotMatch(settings,/name="Tidal volume \(mL\)"[^>]*disabled/);
 assert.equal(JSON.stringify(data),snapshot);
 const updated=normalize('Oxygen/ventilation',{'Support method':'Nasal cannula'},data);
 assert.equal(updated['Tidal volume (mL)'],'400');assert.equal(updated['PEEP / EPAP (cm H2O)'],'5');
 const blank=treatmentWorksheetHTML({kind:'Oxygen/ventilation',data:normalize('Oxygen/ventilation')});
 assert.match(blank,/Choose a support method/);assert.doesNotMatch(blank,/value="CPAP" selected/);
});

test('time shortcuts are explicit and do not fill unknown or earlier times by opening controls',()=>{
 assert.equal(treatmentWorksheetTimeValue('now',{now}),'2026-11-30T12:00:00');
 assert.equal(treatmentWorksheetTimeValue('earlier',{now}),'');
 assert.equal(treatmentWorksheetTimeValue('earlier',{now,value:'2026-11-30T10:00'}),'2026-11-30T10:00');
 assert.equal(treatmentWorksheetTimeValue('worksheet-time-clear',{now,value:'2026-11-30T10:00'}),'');
 const data=addTreatmentWorksheetRow('Procedure',normalize('Procedure'),'Attempts',{id:'a1'});
 const html=treatmentWorksheetHTML({kind:'Procedure',data,event:event('Procedure')});
 for(const action of ['now','earlier','clear'])assert.ok(html.includes(`data-action="worksheet-time-${action}" data-field="Attempts[a1][Time]"`));
 assert.match(html,/name="Attempts\[a1\]\[Time\]"[^>]*type="datetime-local" value=""/);
 assert.equal(normalize('Procedure',{'Procedure time':treatmentWorksheetTimeValue('now',{now})})['Care status'],'Not recorded');
});

test('short choice controls expose unknown separately and never select a finding automatically',()=>{
 const html=treatmentWorksheetHTML({kind:'Intubation',data:normalize('Intubation'),event:event('Intubation')});
 assert.match(html,/name="Care status"[^>]*type="hidden" value="Not recorded"/);
 assert.match(html,/data-field="Care status" data-value="Performed" aria-pressed="false"/);
 assert.match(html,/name="Tube type"[^>]*type="hidden" value=""/);
 assert.match(html,/data-action="worksheet-choice" data-field="Tube type" data-value="Cuffed" aria-pressed="false"/);
 assert.match(html,/data-action="worksheet-choice" data-field="Tube type" data-value="" aria-pressed="true"/);
 assert.match(html,/<select[^>]*name="Tube position status"/);
 const recorded=normalize('Intubation',{'Tube type':'Uncuffed'});
 assert.match(treatmentWorksheetHTML({kind:'Intubation',data:recorded}),/data-field="Tube type" data-value="Uncuffed" aria-pressed="true"/);
});

test('linked-record controls preserve source identity, original time and explicit status without copying findings',()=>{
 const data=normalize('Intubation',{'Linked records':['med-1','missing','med-1']});
 const records=[
  {id:'med-1',type:'Medication',t:now-30000,data:{Drug:'Example medication',Status:'Not entered','Actual dose / rate':''}},
  {id:'vitals-1',type:'Vitals',t:now-20000,data:{'SpO2 (%)':'95'}},
  {id:'test-1',type:'Lab / investigation',t:now-10000,data:{'Test / investigation':'Example test'}},
  {id:'review-1',type:'Clinical reassessment',t:now,data:{'Linked records':['sheet-1'],Response:'Not assessed'}},
  {id:'unrelated-note',type:'Narrative',t:now,data:{Narrative:'Do not offer as an investigation'}}
 ];
 const html=treatmentWorksheetHTML({kind:'Intubation',data,event:event('Intubation'),records,clock:t=>String(t)});
 assert.deepEqual(data['Linked records'],['med-1','missing']);assert.equal(data['SpO2 (%)'],undefined);
 assert.match(html,/name="linked-record" value="med-1" checked/);
 assert.match(html,/name="linked-record" value="missing" checked/);
 assert.match(html,/Source no longer available/);assert.match(html,/Status not recorded/);
 assert.ok(html.includes(String(now-30000)));assert.match(html,/data-action="open-linked-record" data-kind="med-1"/);
 assert.match(html,/data-action="open-linked-record" data-kind="review-1"/);
 assert.match(html,/data-action="reassess-treatment-sheet" data-kind="sheet-1"/);
 assert.match(html,/name="linked-record" value="vitals-1"/);assert.match(html,/name="linked-record" value="test-1"/);
 assert.doesNotMatch(html,/name="linked-record" value="unrelated-note"/);
 const amended=normalize('Intubation',{'Tube type':'Cuffed'},data);assert.deepEqual(amended['Linked records'],data['Linked records']);
});

test('source text, row text and nested field validation are escaped and completion preserves read-only review',()=>{
 const unsafe='\"><script>bad()</script>',data={...normalize('Procedure',{'Worksheet status':'Completed'}),Attempts:[{id:'a1',Result:unsafe,Details:unsafe}],'Linked records':['source']};
 const html=treatmentWorksheetHTML({kind:'Procedure',data,event:event('Procedure'),records:[{id:'source',type:'Medication',t:now,data:{Drug:unsafe}}],issues:{'Attempts[a1][Result]':unsafe},saveState:'Saved on this device'});
 assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);
 assert.match(html,/name="Attempts\[a1\]\[Result\]"[^>]*disabled/);
 assert.match(html,/data-action="add-treatment-attempt"[^>]*disabled/);
 assert.doesNotMatch(html,/data-action="open-linked-record"[^>]*disabled/);
 const options=html.indexOf('<details class="worksheet-options">'),remove=html.indexOf('data-action="remove-treatment-sheet"'),footer=html.indexOf('<footer');
 assert.ok(options<remove&&remove<footer);
 assert.equal((html.match(/class="worksheet-save-state"/g)||[]).length,1);
 assert.ok(html.indexOf('class="worksheet-save-state"')>footer);
});

test('source picker limits the visible list but searches all records and never loses selected sources',()=>{
 const records=Array.from({length:120},(_,i)=>({id:'med-'+i,type:'Medication',t:now+i,data:{Drug:i===1?'Older named source':'Example '+i,Status:'Not entered'}}));
 const recent=treatmentLinkedRecordChoicesHTML({records,currentRecord:'sheet',selected:['med-0','missing'],clock:()=> '12:00'});
 assert.equal((recent.match(/name="linked-record"/g)||[]).length,42);
 assert.match(recent,/value="med-0" checked/);assert.match(recent,/value="missing" checked/);
 assert.match(recent,/value="med-119"/);assert.doesNotMatch(recent,/value="med-1"\s/);
 assert.match(recent,/Showing 40 of 119/);
 const searched=treatmentLinkedRecordChoicesHTML({records,currentRecord:'sheet',selected:['med-0','missing'],query:'Older named source'});
 assert.equal((searched.match(/name="linked-record"/g)||[]).length,3);
 assert.match(searched,/value="med-0" checked/);assert.match(searched,/value="med-1"/);
 const html=treatmentWorksheetHTML({kind:'Intubation',data:normalize('Intubation'),event:event('Intubation'),records});
 assert.match(html,/data-link-search data-current-record="sheet-1" data-link-scope="treatment"/);
 assert.match(html,/data-link-choices data-current-record="sheet-1" data-link-scope="treatment"/);
 assert.equal((html.match(/name="linked-record"/g)||[]).length,40);
});

test('in-place adaptive updates retain the same entered control and expose its validation in optional details',()=>{
 const controls=[{name:'Support method',value:'CPAP',setAttribute(){}},{name:'Tidal volume (mL)',value:'400',type:'text',setAttribute(key,value){this[key]=value;}}];
 const adaptive={children:[],append(wrapper){wrapper.parentElement=this;this.children.push(wrapper);}},core={children:[],append(wrapper){wrapper.parentElement=this;this.children.push(wrapper);}};
 const disclosure={tagName:'DETAILS',open:false,hidden:false,parentElement:null,querySelector(selector){if(selector==='[data-populated-count]')return this.counter;if(selector==='[data-additional-fields]')return adaptive;return null;},querySelectorAll(){return [controls[1]];},counter:{textContent:''}};
 const section={querySelector:selector=>selector==='[data-core-fields]'?core:adaptive};
 const wrapper={dataset:{supportMethods:'["Mechanical ventilation"]'},parentElement:core,closest:()=>section};
 controls[1].parentElement=disclosure;controls[1].closest=()=>disclosure;
 const errorNode={dataset:{fieldError:'Tidal volume (mL)'},textContent:''};
 const form={dataset:{worksheetKind:'Oxygen/ventilation'},querySelectorAll(selector){return selector==='input[name],select[name],textarea[name]'?controls:selector==='[data-support-methods]'?[wrapper]:selector==='[data-field-error]'?[errorNode]:selector==='.worksheet-more'?[disclosure]:[];}};
 disclosure.parentElement=form;
 updateTreatmentWorksheetControls(form,{issues:{'Tidal volume (mL)':'Review this measurement.'}});
 assert.equal(wrapper.parentElement,adaptive);assert.equal(controls[1].value,'400');assert.equal(disclosure.open,true);
 assert.equal(disclosure.counter.textContent,'1 entered');assert.equal(errorNode.textContent,'Review this measurement.');
 assert.equal(controls[1]['aria-invalid'],'true');
 controls[0].value='Mechanical ventilation';updateTreatmentWorksheetControls(form);
 assert.equal(wrapper.parentElement,core);assert.equal(controls[1].value,'400');assert.equal(errorNode.textContent,'');
});

test('the hub groups every worksheet once and keeps category jumps above active work',()=>{
 assert.deepEqual(treatmentSheetCategories.map(category=>[category.label,category.types.length]),[['Cardiac',5],['Airway & breathing',6],['Trauma',5],['Access',1],['Other care',5]]);
 const grouped=treatmentSheetCategories.flatMap(category=>category.types);
 assert.equal(new Set(grouped).size,treatmentSheetTypes.length);
 assert.deepEqual([...grouped].sort(),[...treatmentSheetTypes].sort());
 const html=treatmentHubHTML({worksheets:[event('Defibrillation')],clock:()=> '11:59'});
 assert.ok(html.indexOf('class="treatment-category-jumps"')<html.indexOf('id="treatment-in-progress"'));
 for(const category of treatmentSheetCategories){
  assert.ok(html.includes(`href="#treatment-category-${category.id}"`));
  assert.ok(html.includes(`id="treatment-category-${category.id}" data-category="${category.id}"`));
  for(const kind of category.types)assert.equal((html.match(new RegExp(`aria-label="Start a new ${kind.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')} worksheet"`,'g'))||[]).length,1,kind);
 }
 assert.match(html,/Chest dart/);
 assert.match(html,/data-kind="Needle decompression"/);
 assert.match(html,/<strong>12-lead ECG<\/strong><span>Acquisition, interpretation, review and transmission\./);
 assert.doesNotMatch(html,/<span>New worksheet<\/span>/);
});

test('all repeat schemas render and serialize their own fields without asserting a performed action',()=>{
 for(const kind of treatmentSheetTypes){
  const fieldNames=treatmentWorksheetFields(kind).map(field=>field.label);
  assert.equal(new Set(fieldNames).size,fieldNames.length,kind+' scalar names');
  for(const schema of treatmentWorksheetRows(kind)){
   const labels=schema.fields.map(field=>field.label);
   assert.equal(new Set(labels).size,labels.length,kind+' '+schema.key+' field names');
   assert.ok(treatmentSheetDefinitions[kind].sections.some(section=>section.id===schema.section));
   for(const key of schema.core)assert.ok(labels.includes(key),kind+' core '+key);
   const raw=addTreatmentWorksheetRow(kind,normalize(kind),schema.key,{id:'row-1'}),data=normalize(kind,raw);
   assert.deepEqual(data[schema.key],[{id:'row-1'}]);
   assert.equal(treatmentWorksheetHasDetails(kind,data),false);
   const html=treatmentWorksheetHTML({kind,data,event:event(kind)});
   for(const field of schema.fields)assert.ok(html.includes(`name="${schema.key}[row-1][${field.label}]"`),kind+' '+field.label);
   if(!['Attempts','Reassessments'].includes(schema.key))assert.ok(html.includes(`data-action="add-treatment-row" data-kind="sheet-1" data-row-kind="${schema.key}"`));
   const entries=[['Worksheet',kind],[`__rows:${schema.key}`,'1'],[`${schema.key}[row-1][id]`,'row-1']];
   for(const field of schema.fields){
    const value=field.type==='number'?'1.25':field.type==='datetime-local'?'2026-11-30T11:00':field.type==='select'?field.options.find(Boolean):'Entered '+field.label;
    entries.push([`${schema.key}[row-1][${field.label}]`,value]);
   }
   const parsed=readTreatmentWorksheetForm(entries),roundtrip=normalize(kind,parsed);
   for(const field of schema.fields)assert.equal(roundtrip[schema.key][0][field.label],parsed[schema.key][0][field.label],kind+' serialized '+field.label);
   assert.equal(roundtrip['Care status'],'Not recorded');
   assert.equal(roundtrip['Procedure time'],undefined);assert.equal(roundtrip['Care time'],undefined);
  }
 }
 assert.deepEqual(treatmentWorksheetRows('Intubation').find(row=>row.key==='Attempts').fields.map(field=>field.label),['Time','Operator','Device / technique','Blade / size','Adjunct / technique details','Result','Details']);
});

test('every typed repeated field rejects malformed input and retains a precise raw draft error',()=>{
 for(const kind of treatmentSheetTypes)for(const schema of treatmentWorksheetRows(kind))for(const field of schema.fields){
  if(!['number','select','datetime-local'].includes(field.type))continue;
  const invalid=field.type==='number'?'1e':field.type==='select'?'Assumed finding':'2026-02-30T11:00';
  const patch={[schema.key]:[{id:'raw-1',[field.label]:invalid}]},snapshot=JSON.stringify(patch);
  assert.throws(()=>normalize(kind,patch),error=>{
   assert.ok(treatmentWorksheetValidationIssues(error)[`${schema.key}[raw-1][${field.label}]`],kind+' '+field.label);
   return true;
  });
  assert.equal(JSON.stringify(patch),snapshot);
  const cleared=normalize(kind,{[schema.key]:[{id:'raw-1',[field.label]:''}]});
  assert.deepEqual(cleared[schema.key],[{id:'raw-1'}]);
 }
});

test('separate electrical deliveries retain actual energy and synchronization without status or time inference',()=>{
 const kind='Synchronized cardioversion',original={...normalize(kind),
  'Worksheet created by':'Recorder','Imported metadata':'Retain',
  Deliveries:[{id:'d1','Delivery status':'Delivered',Time:'2026-11-30T10:00','Energy actually delivered (J)':'100','Synchronization':'Confirmed before delivery','Imported row metadata':'Retain'}]};
 const patch={Deliveries:[{id:'d1','Energy actually delivered (J)':'',Details:'Amended'},
  {id:'d2','Delivery status':'Delivered','Energy actually delivered (J)':'500.0','Synchronization':'Uncertain','Pre-delivery rhythm':'Recorded rhythm','Post-delivery rhythm':'Observed rhythm','Pulse / response':'Pulse findings',Waveform:'Biphasic','Pad position':'Recorded placement','Selected energy (J)':'999'}],
  'Worksheet status':'Completed'};
 const snapshot=JSON.stringify(original),data=normalize(kind,patch,original);
 assert.equal(data.Deliveries[0]['Energy actually delivered (J)'],undefined);
 assert.equal(data.Deliveries[0].Time,'2026-11-30T10:00');
 assert.equal(data.Deliveries[0]['Imported row metadata'],'Retain');
 assert.equal(data.Deliveries[1]['Energy actually delivered (J)'],'500');
 assert.equal(data.Deliveries[1].Time,undefined);
 assert.equal(data.Deliveries[1].Synchronization,'Uncertain');
 assert.equal(data.Deliveries[1]['Selected energy (J)'],undefined);
 assert.equal(data['Care status'],'Not recorded');assert.equal(data['Procedure time'],undefined);
 assert.equal(data['Worksheet created by'],'Recorder');assert.equal(JSON.stringify(original),snapshot);
 for(const value of ['0','-1','1e2','0x10','Infinity'])assert.throws(()=>normalize(kind,{Deliveries:[{id:'d','Energy actually delivered (J)':value}]}),/valid/);
 const defib=normalize('Defibrillation',{Deliveries:[{id:'d1','Energy actually delivered (J)':'200'}]});
 assert.equal(defib.Deliveries[0]['Delivery status'],undefined);assert.equal(defib.Deliveries[0].Time,undefined);
 assert.equal(treatmentWorksheetRows('Defibrillation').find(row=>row.key==='Deliveries').fields.some(field=>field.label==='Synchronization'),false);
 const html=treatmentWorksheetHTML({kind,data,event:event(kind)});
 assert.match(html,/name="Deliveries\[d2\]\[Synchronization\]"[^>]*disabled/);
 assert.match(html,/data-action="add-treatment-row"[^>]*data-row-kind="Deliveries"[^>]*disabled/);
 const removed=removeTreatmentWorksheetRow(kind,data,'Deliveries','d1');
 assert.deepEqual(removed.Deliveries,[data.Deliveries[1]]);assert.equal(data.Deliveries.length,2);
 assert.deepEqual(normalize(kind,{Deliveries:[]},data).Deliveries,[]);
});

test('pacing records actual settings and distinct electrical versus mechanical evidence',()=>{
 const kind='Transcutaneous pacing',data=normalize(kind,{'Pacing observations':[
  {id:'p1','Observation type':'Pacing started',Time:'2026-11-30T10:00','Rate (beats/min)':'80','Output (mA)':'70','Electrical capture':'Present','Mechanical capture':'Absent','Mechanical capture / perfusion evidence':'No palpable pulse documented','Tolerance':'Not assessed'},
  {id:'p2','Observation type':'Settings adjusted','Rate (beats/min)':'80','Output (mA)':'85'},
  {id:'p3','Observation type':'Pacing stopped',Time:'2026-11-30T10:05','Output (mA)':'0'}
 ]});
 assert.equal(data['Pacing observations'][0]['Electrical capture'],'Present');
 assert.equal(data['Pacing observations'][0]['Mechanical capture'],'Absent');
 assert.equal(data['Pacing observations'][1].Time,undefined);
 assert.equal(data['Pacing observations'][2]['Output (mA)'],'0');
 assert.equal(data['Care status'],'Not recorded');assert.equal(data['Care time'],undefined);
 for(const key of ['Pacing start time','Pacing stop time'])assert.equal(treatmentWorksheetFields(kind).some(field=>field.label===key),false);
 const changed=normalize(kind,{'Pacing observations':[{id:'p1','Mechanical capture':'','Output (mA)':'75'},{id:'p2'},{id:'p3'}]},data);
 assert.equal(changed['Pacing observations'][0]['Mechanical capture'],undefined);
 assert.equal(changed['Pacing observations'][0]['Electrical capture'],'Present');
 assert.equal(changed['Pacing observations'][1]['Observation type'],'Settings adjusted');
});

test('ECG acquisition, interpretation, review and transmission retain independent facts and actual times',()=>{
 const kind='12-lead ECG',recording={id:'ecg-1','Acquisition status':'Acquired','Acquisition time':'2026-11-30T10:00','Lead configuration':'Right-sided','Lead configuration details':'Recorded leads',
  'Tracing quality':'Limited','Quality limitations':'Motion artifact','Machine interpretation':'Machine wording','Clinician interpretation':'Independent clinician findings',
  'Review status':'Reviewed','Reviewed by':'Clinician AB','Review time':'2026-11-30T10:03','Transmission status':'Transmitted','Transmission time':'2026-11-30T10:02',
  Recipient:'Receiving team','Receipt / acknowledgement':'Receipt confirmed','Notification time':'2026-11-30T10:04','Notified clinician / service':'Clinician CD','Notification details':'Explicit communication',
  'Tracing / device reference':'Device record 12',Operator:'EF'};
 const entries=[['Worksheet',kind],['__rows:ECG recordings','1'],...Object.entries(recording).map(([key,value])=>[`ECG recordings[ecg-1][${key}]`,value])];
 const parsed=readTreatmentWorksheetForm(entries),data=normalize(kind,parsed);
 assert.deepEqual(data['ECG recordings'],[recording]);assert.equal(data['Care status'],'Not recorded');
 const partial=normalize(kind,{'ECG recordings':[{id:'ecg-2','Clinician interpretation':'Recorded observation'}]});
 assert.deepEqual(partial['ECG recordings'],[{id:'ecg-2','Clinician interpretation':'Recorded observation'}]);
 const edited=normalize(kind,{'ECG recordings':[{id:'ecg-1','Transmission status':'','Transmission time':''}]},data);
 assert.equal(edited['ECG recordings'][0]['Transmission status'],undefined);
 assert.equal(edited['ECG recordings'][0]['Transmission time'],undefined);
 assert.equal(edited['ECG recordings'][0]['Machine interpretation'],'Machine wording');
 assert.equal(edited['ECG recordings'][0]['Acquisition time'],'2026-11-30T10:00');
 assert.throws(()=>normalize(kind,{'ECG recordings':[{id:'e','Review time':'2026-11-30T12:01'}]}),/future/);
 const html=treatmentWorksheetHTML({kind,data,event:event(kind)});
 const row=html.slice(html.indexOf('data-row-id="ecg-1"'));
 assert.ok(row.indexOf('name="ECG recordings[ecg-1][Clinician interpretation]"')<row.indexOf('<details'));
 assert.ok(row.indexOf('name="ECG recordings[ecg-1][Machine interpretation]"')>row.indexOf('<details'));
 assert.doesNotMatch(html,/data-action="reassess-treatment-sheet"/);
});

test('needle attempts retain side, site and air release separately from clinical response',()=>{
 const kind='Needle decompression',data=normalize(kind,{Attempts:[
  {id:'n1',Time:'2026-11-30T10:00',Side:'Left',Site:'Actual site A','Device / technique':'Recorded catheter','Catheter size / length':'Recorded gauge and cm','Air release':'Observed','Observed response':'Unchanged',Result:'Operator observation','Catheter securement':'Recorded securement',Operator:'AB'},
  {id:'n2',Side:'Right',Site:'Actual site B','Air release':'Not observed','Observed response':'Mixed / uncertain'}
 ]});
 assert.equal(data.Attempts[0]['Air release'],'Observed');assert.equal(data.Attempts[0]['Observed response'],'Unchanged');
 assert.equal(data.Attempts[1].Time,undefined);assert.equal(data['Care status'],'Not recorded');
 const html=treatmentWorksheetHTML({kind,data,event:event(kind)});
 assert.match(html,/Include gauge and length units/);
 assert.doesNotMatch(html,/Finger thoracostomy|Tube size|Tube depth|Midclavicular|mid-axillary/);
 assert.throws(()=>normalize(kind,{Attempts:[{id:'n',Side:'Assumed left'}]}),/valid/);
});

test('supraglottic airway uses device-specific observations without copying endotracheal depth fields',()=>{
 const kind='Supraglottic airway',entries=[['Worksheet',kind],['__rows:Attempts','1'],['Attempts[s1][id]','s1'],
  ['Attempts[s1][Device / technique]','Recorded supraglottic device'],['Attempts[s1][Device size]','Manufacturer size'],
  ['Attempts[s1][ETCO2 (mm Hg)]','30.50'],['Attempts[s1][Waveform capnography]','Uncertain'],['Attempts[s1][Seal / leak]','Leak observed'],['Attempts[s1][Securement]','Recorded securement']];
 const data=normalize(kind,readTreatmentWorksheetForm(entries));
 assert.equal(data.Attempts[0]['ETCO2 (mm Hg)'],'30.5');assert.equal(data.Attempts[0]['Device size'],'Manufacturer size');
 assert.equal(data.Attempts[0].Result,undefined);assert.equal(data.Attempts[0].Time,undefined);
 const fields=treatmentWorksheetFields(kind).map(field=>field.label);
 assert.ok(fields.includes('Cuff volume (mL)'));assert.ok(fields.includes('Displacement / device reassessment'));
 for(const label of ['Tube depth (cm)','Depth landmark','Tube size (mm ID)'])assert.ok(!fields.includes(label));
 assert.throws(()=>normalize(kind,{Attempts:[{id:'s1','ETCO2 (mm Hg)':'1e'}]}),/valid/);
});

test('hemorrhage application rows keep each method, device and explicit tourniquet time',()=>{
 const kind='Hemorrhage control',data=normalize(kind,{'Hemorrhage applications':[
  {id:'h1',Method:'Direct pressure',Site:'Recorded wound',Time:'2026-11-30T10:00','Bleeding before':'Observed bleeding','Bleeding after':'Continued bleeding'},
  {id:'h2',Method:'Tourniquet',Side:'Left',Site:'Recorded site','Device / material':'Device A','Tourniquet application time':'2026-11-30T10:02','Distal findings':'No distal pulse documented'}
 ]});
 assert.equal(data['Hemorrhage applications'][0]['Tourniquet application time'],undefined);
 assert.equal(data['Hemorrhage applications'][1].Time,undefined);
 assert.equal(data['Hemorrhage applications'][1]['Hemostasis observation'],undefined);
 assert.equal(data['Complication status'],undefined);assert.equal(data['Care status'],'Not recorded');
 const entries=[['Worksheet',kind],['__rows:Hemorrhage applications','1'],['Hemorrhage applications[h2][id]','h2'],['Hemorrhage applications[h2][Tourniquet application time]',''],['Hemorrhage applications[h2][Bleeding after]','Recorded new observation']];
 const revised=normalize(kind,readTreatmentWorksheetForm(entries),data);
 assert.equal(revised['Hemorrhage applications'].length,1);
 assert.equal(revised['Hemorrhage applications'][0]['Tourniquet application time'],undefined);
 assert.equal(revised['Hemorrhage applications'][0]['Device / material'],'Device A');
 assert.equal(revised['Hemorrhage applications'][0]['Bleeding after'],'Recorded new observation');
});

test('splint findings preserve before and after observations and repeated neurovascular checks',()=>{
 const kind='Splinting / stabilization',data=normalize(kind,{'Site / side':'Recorded side and limb','Splint / stabilization type':'Recorded type',
  'Distal pulse / perfusion before':'Observed before','Sensation before':'Reported before','Motor findings before':'Observed movement before',
  'Application time':'2026-11-30T10:02','Distal pulse / perfusion after':'Observed after','Sensation after':'Reported after','Motor findings after':'Observed movement after',
  'Adjustment time':'2026-11-30T10:05','Adjustment details':'Actual adjustment',
  Reassessments:[{id:'s1',Time:'2026-11-30T10:06','Distal pulse / perfusion':'Later findings',Sensation:'Later report','Motor findings':'Later movement','Alignment / skin findings':'Observed skin','Pain / tolerance':'Patient report'}]});
 assert.equal(data['Distal pulse / perfusion before'],'Observed before');assert.equal(data['Distal pulse / perfusion after'],'Observed after');
 assert.equal(data.Reassessments[0]['Distal pulse / perfusion'],'Later findings');
 assert.equal(data['Removal time'],undefined);assert.equal(data['Care status'],'Not recorded');
 const patch=readTreatmentWorksheetForm([['Worksheet',kind],['__rows:Reassessments','1'],['Reassessments[s1][id]','s1'],['Reassessments[s1][Sensation]','Updated report']]);
 const edited=normalize(kind,patch,data);
 assert.equal(edited.Reassessments[0].Sensation,'Updated report');assert.equal(edited.Reassessments[0]['Motor findings'],'Later movement');
 assert.doesNotMatch(treatmentWorksheetHTML({kind,data:normalize(kind)}),/CSM intact|Normal neurovascular/);
});

test('source links offer independent assessments and ECG worksheets without copying their findings',()=>{
 const records=[
  ...['NIHSS assessment','RACE assessment','Mental status examination','GCS assessment','RASS assessment'].map((type,index)=>({id:'assessment-'+index,type,t:now-index,data:{'Assessment completion':'In progress'}})),
  {id:'ecg',type:'Treatment worksheet',t:now-10000,data:normalize('12-lead ECG',{'ECG recordings':[{id:'e','Acquisition status':'Acquired'}]})},
  {id:'self',type:'Treatment worksheet',t:now,data:normalize('Defibrillation')},
  {id:'voided',type:'Treatment worksheet',t:now,voided:true,data:normalize('12-lead ECG')},
  {id:'change',type:'Correction',t:now,data:{Target:'ecg'}}
 ];
 const html=treatmentLinkedRecordChoicesHTML({records,currentRecord:'self',selected:['ecg'],query:''});
 for(let i=0;i<5;i++)assert.ok(html.includes(`name="linked-record" value="assessment-${i}"`));
 assert.match(html,/name="linked-record" value="ecg" checked/);assert.match(html,/12-lead ECG/);
 for(const id of ['self','voided','change'])assert.ok(!html.includes(`name="linked-record" value="${id}"`));
 const result=normalize('Defibrillation',{'Linked records':['assessment-0','ecg']});
 assert.deepEqual(result['Linked records'],['assessment-0','ecg']);
 assert.equal(result['NIHSS total'],undefined);assert.equal(result['ECG recordings'],undefined);
});
