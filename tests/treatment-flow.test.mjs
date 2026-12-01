import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {treatmentSheetTypes,clinicalWorksheetTypes,operationsWorksheetTypes,normalizeTreatmentWorksheet,treatmentHubHTML,treatmentWorksheetHTML,readTreatmentWorksheetForm,addTreatmentWorksheetRow,initializeTreatmentWorksheetRows,removeTreatmentWorksheetRow,updateTreatmentWorksheetControls,treatmentWorksheetTimeValue} from '../treatment-sheet.mjs';
import {operationsHubHTML} from '../operations-catalogue.mjs';
import {POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyQuickOptions,policyContextSeed} from '../policy-variance.mjs';
import {effectiveEvents} from '../encounter-workflow.mjs';
import {wireTreatmentChoiceControls} from '../treatment-controls.mjs';
import {wireECGLeadPickers} from '../ecg-lead-picker.mjs';
import {procedureMedicationsHTML,wireProcedureMedicationSearch} from '../procedure-medications.mjs';

const appSource=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
function section(first,next){
 const start=appSource.indexOf('function '+first+'('),end=appSource.indexOf('function '+next+'(',start+1);
 assert.ok(start>=0&&end>start,'Production functions '+first+' through '+next+' are available');
 return appSource.slice(start,end);
}
const canRecordSource=appSource.split('\n').find(line=>line.startsWith('function canRecord('));
assert.ok(canRecordSource,'The production closed-encounter gate is available');
const exportStart=appSource.indexOf('async function downloadPDF('),exportEnd=appSource.indexOf("window.addEventListener('beforeunload'",exportStart);
assert.ok(exportStart>=0&&exportEnd>exportStart,'The production PDF export handler is available');
const exportSource=appSource.slice(exportStart,exportEnd);
const storageStart=appSource.indexOf('function storageStatus('),storageEnd=appSource.indexOf('async function initializeSession(',storageStart);
assert.ok(storageStart>=0&&storageEnd>storageStart,'The production save queue is available');
const storageSource=appSource.slice(storageStart,storageEnd);
const production=[section('treatmentWorksheets','assessmentNavigationHTML'),section('effective','activeCPR'),section('append','startRun'),section('handleWorkspaceAction','wireNewWorkspace'),section('reassessRecord','contextReturnHTML'),section('openRecord','captureRecordDraft').replace('function openRecord(','function openTimelineRecord('),canRecordSource,exportSource].join('\n');

// Exercise the production lifecycle and audit log. DOM adapters expose only the
// status, heading and form hooks; this harness does not assert browser layout.
function mount({events=[],drafts={},active='',end=null,start=1,tab='Timeline',savedState=null}={}){
 let now=600000,nextId=0,nextTimer=0;
 const timers=new Map(),messages=[],snapshots=[],scrolls=[],exports=[];
 const stats={renders:0,refreshes:0,saves:0,focuses:0,downloads:0,pickers:0,focusedFields:[],openedRecords:[],reviews:[]};
 const state=savedState?structuredClone(savedState):{
  run:{Mode:'Adult','Weight (kg)':'80','Weight basis':'Measured','Recorder initials':'RC'},
  events:structuredClone(events),team:[{id:'member',name:'Current recorder',role:'Clinician',color:'#2459A6'}],
  activeActor:'member',worksheetDrafts:structuredClone(drafts),activeTreatmentSheet:active,
  flowDrafts:{},doseDrafts:{},eventDrafts:{},narrativeDraft:'',quickEvent:null,start,end,tab
 };
 const controls=new Map();
 const form={values:{},dataset:{worksheetKind:state.events.find(e=>e.id===state.activeTreatmentSheet)?.data.Worksheet||'Intubation'},addEventListener(type,listener){this[type]=listener;},entries(){return Object.entries(this.values);},querySelectorAll(selector){return selector==='input[name],select[name],textarea[name]'?Object.keys(this.values).map(name=>this.elements.namedItem(name)):[];},elements:{namedItem(name){
  if(!controls.has(name))controls.set(name,{name,get value(){return form.values[name]??'';},set value(value){form.values[name]=value;},setAttribute(){},dispatchEvent(event){form['on'+event.type]?.(event);},showPicker(){stats.pickers++;}});
  return controls.get(name);
 }}};
 const nodes={
  '.worksheet-save-state':{textContent:''},
  '[data-worksheet-error]':{textContent:'',scrollIntoView(){}},
  '#save-status':{textContent:''},
  '.worksheet-head h1':{setAttribute(){},focus(){stats.focuses++;}},
  '#treatment-worksheet-form':form
 };
 class FixedDate extends Date{static now(){return now;}}
 const context={
  state,wireTreatmentChoiceControls,wireECGLeadPickers,procedureMedicationsHTML,wireProcedureMedicationSearch,currentMedicationWeight:()=>({weight:state.run['Weight (kg)'],basis:state.run['Weight basis']}),treatmentSheetTypes,clinicalWorksheetTypes,operationsWorksheetTypes,operationsHubHTML,POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyQuickOptions,policyContextSeed,normalizeTreatmentWorksheet,treatmentHubHTML,treatmentWorksheetHTML,readTreatmentWorksheetForm,addTreatmentWorksheetRow,initializeTreatmentWorksheetRows,removeTreatmentWorksheetRow,updateTreatmentWorksheetControls,effectiveEvents,effectiveCache:{source:null,length:-1,value:[]},
  storageReady:true,storageConflict:false,encounterBusy:false,savePending:0,saveMessage:'Saved on this device',sessionStore:{},saveChain:Promise.resolve(),
  worksheetSaveTimer:null,worksheetErrors:new Map(),worksheetPositions:new Map(),quickTaps:new Map(),railSection:'',
  modalContext:null,lastPDF:null,
  Date:FixedDate,crypto:{randomUUID:()=>`created-${++nextId}`},
  setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
  $:selector=>nodes[selector]||null,clock:value=>String(value),
  window:{scrollY:0,scrollTo(x,y){this.scrollY=y;scrolls.push([x,y]);}},
  FormData:class{constructor(current){this.values=current.values;}entries(){return Object.entries(this.values);}},
  structuredClone,Blob,Event,URL:{createObjectURL:()=> 'blob:worksheet-test',revokeObjectURL(){}},
  document:{createElement:()=>({click(){stats.downloads++;}}),querySelectorAll:()=>[]},
  exportPDF:async(saved,effective,options)=>{exports.push({saved,effective,options});return new Uint8Array([37,80,68,70]);},
  flushRecordDrafts:()=>true,reviewUnfinished:async purpose=>{stats.reviews.push(purpose);return true;},
  navigateWorkspace:tab=>{state.tab=tab;},
  localDateTime:()=>treatmentWorksheetTimeValue('now',{now}),focusField:(target,name)=>stats.focusedFields.push(name),updateChoiceButtons:()=>{},
  openRecord:id=>stats.openedRecords.push(id),timelineEventLabel:entry=>entry.data.Worksheet||entry.type,
  render:()=>{stats.renders++;context.autosave();},
  refreshTouchChrome:()=>{stats.refreshes++;},
  updateRecordSaveState:()=>{},updateDraftSaveStates:()=>{},
  autosave:()=>{stats.saves++;snapshots.push(structuredClone(state));},
  toast:message=>messages.push(message),confirm:()=>true,requestWake:()=>{},
  flowEntryHTML:type=>`<section data-legacy-draft="${type}"></section>`,api:{}
 };
 runInNewContext(production+'\napi={start:startTreatmentSheet,policy:startPolicyWorksheet,open:openTreatmentSheet,openTimeline:openTimelineRecord,capture:captureTreatmentDraft,flush:flushTreatmentDraft,flushAll:flushTreatmentDrafts,status:setTreatmentWorksheetStatus,remove:removeTreatmentSheet,wire:wireTreatmentWorksheet,html:treatmentSheetHTML,effective,current:currentTreatmentWorksheet,saveState:worksheetSaveState,export:downloadPDF,action:handleWorkspaceAction};',context);
 return {state,stats,nodes,form,messages,snapshots,scrolls,exports,timers,context,api:context.api,
  advance:ms=>{now+=ms;},runTimers:()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}}
 };
}

function recordedWorksheet(kind='Intubation',extra={}){
 return {id:'original',type:'Treatment worksheet',t:1234,entered:1240,mode:'Adult',weight:'62',weightBasis:'Measured',
  data:normalizeTreatmentWorksheet(kind,{}, {'Worksheet created by':'Original recorder','Documenter ID':'original-member','Recorder initials':'OR',...extra})};
}
const realWorksheets=app=>app.state.events.filter(event=>event.type==='Treatment worksheet');
const corrections=app=>app.state.events.filter(event=>event.type==='Correction');
const addedKinds=['Needle decompression','Defibrillation','Synchronized cardioversion','Transcutaneous pacing','12-lead ECG','Supraglottic airway','Hemorrhage control','Splinting / stabilization'];

test('switching quick and full views preserves raw drafts, and Done saves the same timeline event',()=>{
 const original=recordedWorksheet('Intubation',{'Patient position':'Ramped','Tube size (mm ID)':'7','Linked records':['old-med']});
 const app=mount({events:[original],active:'original',tab:'Management'});
 app.state.treatmentSheetView='quick';app.api.wire();
 app.form.values={Worksheet:'Intubation','Tube size (mm ID)':'1e','Tube depth (cm)':'22'};
 app.api.action('treatment-view','full');
 assert.equal(app.state.treatmentSheetView,'full');assert.equal(app.state.worksheetDrafts.original['Tube size (mm ID)'],'1e');
 assert.equal(app.api.current().data['Patient position'],'Ramped');assert.equal(app.api.current().t,original.t);
 app.api.action('treatment-view','quick');
 assert.equal(app.state.treatmentSheetView,'quick');assert.equal(app.state.worksheetDrafts.original['Tube size (mm ID)'],'1e');
 app.api.action('quick-treatment-done','original');assert.equal(app.state.tab,'Management');
 app.form.values['Tube size (mm ID)']='7.5';app.api.action('quick-treatment-done','original');
 assert.equal(app.state.tab,'Timeline');assert.equal(realWorksheets(app).length,1);
 assert.equal(app.api.current().data['Tube size (mm ID)'],'7.5');assert.equal(app.api.current().data['Tube depth (cm)'],'22');
 assert.equal(app.api.current().data['Patient position'],'Ramped');assert.deepEqual(Array.from(app.api.current().data['Linked records']),['old-med']);
 assert.equal(app.api.current().data['Worksheet status'],'In progress');assert.equal(app.api.current().data['Care status'],'Not recorded');
 const restored=mount({savedState:app.snapshots.at(-1)});assert.equal(restored.api.current().data['Tube depth (cm)'],'22');
});

test('opening a treatment timeline record explicitly requests the full editor',()=>{
 const opened=[],entry=recordedWorksheet('12-lead ECG');
 const context={effective:()=>[entry],storageReady:true,storageConflict:false,toast:()=>{},openTreatmentSheet:(id,options)=>opened.push({id,...options})};
 runInNewContext(section('openRecord','captureRecordDraft')+'\nopenRecord("original");',context);
 assert.deepEqual(opened,[{id:'original',view:'full'}]);
});

test('each Operations option creates one quick timeline sheet and resumes the same event in its full editor',()=>{
 const app=mount({start:null,tab:'Operations'}),ids=new Map();
 for(const kind of operationsWorksheetTypes){
  const entry=app.api.start(kind);ids.set(kind,entry.id);
  assert.equal(entry.type,'Operations worksheet',kind);assert.equal(entry.data.Worksheet,kind);
  assert.equal(entry.data['Worksheet status'],'In progress');assert.equal(app.state.tab,'Operations');assert.equal(app.state.treatmentSheetView,'quick');
  for(const field of ['Actual action time','Contact time','Decision time','Determination time','Actual waste time','Advice / order received','Exact order / advice received','Action status','Waste status','Witness presence'])assert.ok(!entry.data[field],kind+' '+field+' remains unasserted');
  assert.equal(app.api.start(kind).id,entry.id);assert.equal(app.state.activeTreatmentSheet,entry.id);
  app.state.tab='Timeline';app.api.openTimeline(entry.id);
  assert.equal(app.state.tab,'Operations');assert.equal(app.state.treatmentSheetView,'full');assert.equal(app.state.activeTreatmentSheet,entry.id);
  assert.equal(app.api.current().t,entry.t);assert.equal(app.api.current().entered,entry.entered);
 }
 assert.equal(app.state.events.filter(event=>event.type==='Operations worksheet').length,operationsWorksheetTypes.length);
 assert.equal(app.state.events.filter(event=>event.type==='Run started').length,1);assert.equal(realWorksheets(app).length,0);assert.equal(corrections(app).length,0);
 const restored=mount({savedState:app.snapshots.at(-1)});
 for(const [kind,id]of ids)assert.equal(restored.api.start(kind).id,id);
 assert.equal(restored.state.events.filter(event=>event.type==='Operations worksheet').length,operationsWorksheetTypes.length);
});

test('Operations retains an invalid actual-time draft across reload, then completes, reopens and removes through the same audit lifecycle',()=>{
 const app=mount({start:null,tab:'Operations'}),entry=app.api.start('Communications'),before=structuredClone(entry);
 app.form.values={Worksheet:'Communications','Worksheet status':'In progress','Communication status':'Connected','Contact / service':'Receiving service','Contact time':'2999-01-01T00:00'};
 app.api.wire();app.form.oninput();assert.equal(app.api.status('Completed'),false);
 assert.equal(app.state.worksheetDrafts[entry.id]['Contact time'],'2999-01-01T00:00');assert.equal(corrections(app).length,0);
 assert.equal(app.context.worksheetErrors.get(entry.id).field,'Contact time');
 const restored=mount({savedState:app.snapshots.at(-1)});assert.equal(restored.api.flushAll(),false);
 restored.state.tab='Timeline';restored.api.openTimeline(entry.id);
 assert.equal(restored.state.tab,'Operations');assert.equal(restored.state.treatmentSheetView,'full');
 assert.match(restored.api.html(),/name="Contact time"[^>]*value="2999-01-01T00:00"/);
 assert.equal(restored.api.current().data['Contact time'],undefined);assert.equal(restored.api.current().data['Communication status'],undefined);
 restored.form.values={Worksheet:'Communications','Worksheet status':'In progress','Communication status':'Connected','Contact / service':'Receiving service','Contact time':'1970-01-01T00:04:00'};
 restored.api.wire();restored.form.oninput();assert.equal(restored.api.flush(),true);
 assert.equal(restored.api.current().data['Contact time'],'1970-01-01T00:04:00');assert.equal(restored.api.current().t,entry.t);
 assert.equal(restored.api.status('Completed'),true);assert.equal(restored.api.capture(entry.id,{'Contact / service':'Accidental overwrite'}),false);
 assert.equal(restored.api.current().data['Contact / service'],'Receiving service');
 assert.equal(restored.api.current().data['Advice / order received'],undefined);assert.equal(restored.api.current().data['Read-back status'],undefined);
 assert.equal(restored.api.status('In progress'),true);
 restored.api.capture(entry.id,{'Information communicated':'Added after reopening'});assert.equal(restored.api.flush(),true);
 assert.equal(restored.api.remove(entry.id),true);assert.equal(restored.state.tab,'Operations');assert.equal(restored.state.activeTreatmentSheet,'');
 assert.equal(restored.api.effective().some(event=>event.id===entry.id),false);
 assert.deepEqual(restored.state.events.find(event=>event.id===entry.id),before);
 const audit=corrections(restored);assert.ok(audit.length>=4);assert.equal(audit.at(-1).voided,true);assert.equal(audit.at(-1).replacement['Information communicated'],'Added after reopening');
 assert.ok(audit.every(change=>change.target===entry.id&&change.correctedTime===entry.t&&change.data['Original event']==='Operations worksheet'));
});

test('contextual policy actions link original care records, resume without duplicates, and never copy administration or authorization',()=>{
 const procedure=recordedWorksheet('Intubation',{'Patient position':'Ramped','Tube size (mm ID)':'7.5'}),medication={id:'med-source',type:'Medication',t:2000,entered:2001,mode:'Adult',weight:'62',weightBasis:'Measured',data:{Drug:'Fentanyl',Status:'Administered','Actual dose / rate':'50','Dose units':'mcg','Administration time':'1970-01-01T00:02:00','Performed by':'Original clinician','Linked records':[procedure.id]}},app=mount({events:[procedure,medication],tab:'Timeline'}),originals=structuredClone([procedure,medication]);
 app.state.run['Run name / number']='QA incident';
 assert.equal(app.api.action('record-policy-variance',procedure.id),true);
 const variance=app.api.current();assert.equal(variance.type,'Operations worksheet');assert.equal(variance.data.Worksheet,POLICY_VARIANCE);assert.equal(app.state.tab,'Operations');
 assert.deepEqual([...variance.data['Linked records']],[procedure.id]);assert.equal(variance.data.Context,'Procedure');assert.equal(variance.data['Agency / incident reference'],'QA incident');
 for(const key of ['Tube size (mm ID)','Patient position','Action status','Medical control status','Exact order / advice received','Actual action time','Performed by'])assert.equal(variance.data[key],undefined,key);
 app.form.values={Worksheet:POLICY_VARIANCE,'Worksheet status':'In progress','Brief factual account / rationale':'Specific facts retained','Medical control status':'Attempting contact','__linked-records':'1','linked-record':procedure.id};
 assert.equal(app.api.action('record-policy-variance',procedure.id),true);assert.equal(app.api.current().id,variance.id);
 assert.equal(app.api.current().data['Brief factual account / rationale'],'Specific facts retained');assert.equal(app.api.current().data['Medical control status'],'Attempting contact');
 assert.equal(app.state.events.filter(event=>event.type==='Operations worksheet').length,1);
 app.form.values={};app.advance(1000);assert.equal(app.api.action('record-controlled-reconciliation',medication.id),true);
 const reconciliation=app.api.current();assert.equal(reconciliation.data.Worksheet,CONTROLLED_RECONCILIATION);assert.equal(reconciliation.data['Medication / product'],'Fentanyl');assert.equal(reconciliation.data.Context,undefined,'The variance-only Context field is not copied into reconciliation');
 assert.deepEqual([...reconciliation.data['Linked records']],[medication.id]);
 for(const key of ['Status','Actual dose / rate','Dose units','Administration time','Waste status','Actual waste time','Witness name','Witness presence','Volume comparison result','Administered volume (mL)'])assert.equal(reconciliation.data[key],undefined,key);
 app.form.values={};assert.equal(app.api.action('record-controlled-reconciliation',medication.id),true);assert.equal(app.api.current().id,reconciliation.id);
 assert.equal(app.state.events.filter(event=>event.type==='Operations worksheet').length,2);
 assert.deepEqual(app.state.events.filter(event=>[procedure.id,medication.id].includes(event.id)),originals);
 assert.ok(corrections(app).every(change=>![procedure.id,medication.id].includes(change.target)));
 const restored=mount({savedState:app.snapshots.at(-1)});assert.equal(restored.api.policy(CONTROLLED_RECONCILIATION,medication.id).id,reconciliation.id);
 assert.equal(restored.state.events.filter(event=>event.type==='Operations worksheet').length,2);
 assert.deepEqual(restored.api.effective().filter(event=>[procedure.id,medication.id].includes(event.id)),originals);
});

test('starting a treatment sheet adds one documentation event and repeated taps resume it',()=>{
 const app=mount({start:null}),entry=app.api.start('Intubation');
 assert.equal(realWorksheets(app).length,1);
 assert.equal(app.state.events.filter(event=>event.type==='Run started').length,1);
 assert.equal(entry.data.Worksheet,'Intubation');
 assert.equal(entry.data['Worksheet status'],'In progress');
 assert.equal(entry.data['Care status'],'Not recorded');
 assert.ok(!entry.data['Performed by']);assert.ok(!entry.data['Procedure time']);
 assert.equal(entry.data['Worksheet created by'],'Current recorder');
 assert.equal(entry.data['Documenter ID'],'member');
 assert.equal(app.state.activeTreatmentSheet,entry.id);assert.equal(app.state.tab,'Management');
 assert.equal(app.api.start('Intubation').id,entry.id);
 assert.equal(realWorksheets(app).length,1);assert.equal(corrections(app).length,0);
 assert.equal(app.stats.focuses,2);
 assert.equal(app.state.treatmentSheetView,'quick');
 assert.deepEqual(Object.keys(entry.data.Attempts[0]),['id']);
});

test('new treatment choices create and resume independent documentation without recording delivery, acquisition or a procedure',()=>{
 const app=mount({start:null}),ids=new Map();
 for(const kind of addedKinds){
  const entry=app.api.start(kind);assert.ok(entry,kind);ids.set(kind,entry.id);
  assert.equal(entry.type,'Treatment worksheet');assert.equal(entry.data.Worksheet,kind);assert.equal(entry.data['Worksheet status'],'In progress');
  assert.ok(!entry.data['Care status']||entry.data['Care status']==='Not recorded',kind);
  assert.ok(!entry.data['Performed by']);assert.ok(!entry.data['Procedure time']);assert.ok(!entry.data['Care time']);
  for(const key of ['Attempts','Deliveries','Pacing observations','ECG recordings'])for(const row of entry.data[key]||[])assert.deepEqual(Object.keys(row),['id'],kind+' '+key+' starts with no clinical facts');
  assert.equal(app.api.start(kind).id,entry.id);assert.equal(app.state.activeTreatmentSheet,entry.id);assert.equal(app.state.tab,'Management');
 }
 assert.equal(realWorksheets(app).length,8);assert.equal(corrections(app).length,0);
 assert.equal(app.state.events.filter(event=>event.type==='Run started').length,1);
 assert.equal(app.state.events.filter(event=>['Medication','Electrical therapy'].includes(event.type)).length,0);
 const saved=app.snapshots.at(-1),reloaded=mount({savedState:saved});
 for(const [kind,id]of ids){assert.equal(reloaded.api.start(kind).id,id);assert.equal(reloaded.api.current().data.Worksheet,kind);}
 assert.equal(realWorksheets(reloaded).length,8);assert.equal(corrections(reloaded).length,0);
 for(const kind of ['Defibrillation','12-lead ECG']){
  reloaded.api.open(ids.get(kind));assert.equal(reloaded.api.status('Completed'),true);
  const data=reloaded.api.current().data;assert.equal(data['Worksheet status'],'Completed');
  assert.ok(!data['Care status']||data['Care status']==='Not recorded');assert.ok(!data['Performed by']);assert.ok(!data['Care time']);
  for(const key of ['Deliveries','ECG recordings'])for(const row of data[key]||[])assert.deepEqual(Object.keys(row),['id']);
 }
});

test('new treatment worksheets wait until the encounter storage transition finishes',()=>{
 const app=mount({start:null});app.context.encounterBusy=true;
 assert.equal(app.api.start('Intubation'),false);assert.equal(app.state.events.length,0);
 assert.match(app.messages.at(-1),/Finishing encounter storage/);
 app.context.encounterBusy=false;const first=app.api.start('Intubation');assert.ok(first);
 app.context.encounterBusy=true;
 assert.equal(app.api.start('Intubation',true),false);
 assert.equal(realWorksheets(app).length,1);assert.equal(corrections(app).length,0);
});

test('live input persists raw drafts immediately without rebuilding the active form',()=>{
 const app=mount({events:[recordedWorksheet()],active:'original',tab:'Management'});
 const before=JSON.stringify(app.state.events),values={'Care status':'Not recorded','Performed by':'Known operator'};
 assert.equal(app.api.capture('original',values),true);
 assert.deepEqual({...app.state.worksheetDrafts.original},values);
 assert.deepEqual({...app.snapshots.at(-1).worksheetDrafts.original},values);
 assert.equal(JSON.stringify(app.state.events),before);
 assert.equal(app.stats.renders,0);assert.equal(app.stats.refreshes,0);
 assert.equal(app.timers.size,1);
 app.runTimers();
 assert.equal(app.state.worksheetDrafts.original,undefined);
 assert.equal(app.api.current().data['Performed by'],'Known operator');
 assert.equal(app.stats.renders,0);assert.equal(corrections(app).length,1);
});

test('immediate switch flushes the last input and reload retains each sheet independently',()=>{
 const first=recordedWorksheet(),second={...recordedWorksheet('Procedure'),id:'second',t:2000};
 const app=mount({events:[first,second],active:'original',tab:'Management'});
 app.context.window.scrollY=440;
 app.api.capture('original',{'Performed by':'First operator'});
 assert.equal(app.api.open('second').id,'second');
 assert.equal(app.api.current('original').data['Performed by'],'First operator');
 assert.equal(app.context.window.scrollY,0);
 app.api.capture('second',{'Performed by':'Second operator'});
 const saved=app.snapshots.at(-1),reloaded=mount({savedState:saved});
 assert.equal(reloaded.state.activeTreatmentSheet,'second');
 assert.equal(reloaded.api.flushAll(),true);
 assert.equal(reloaded.api.current('original').data['Performed by'],'First operator');
 assert.equal(reloaded.api.current('second').data['Performed by'],'Second operator');
 assert.equal(reloaded.api.current('original').t,first.t);
 assert.equal(reloaded.api.current('second').t,second.t);
 app.api.open('original');assert.equal(app.context.window.scrollY,440);
});

test('successive live edits merge the latest effective event and retain original provenance',()=>{
 const original=recordedWorksheet('Intubation',{'Historical custom field':'Keep this value'}),before=JSON.stringify(original);
 const app=mount({events:[original],active:'original'});
 app.api.capture('original',{'Performed by':'Explicit operator'});assert.equal(app.api.flush(),true);
 app.api.capture('original',{'Care status':'Not recorded'});assert.equal(app.api.flush(),true);
 const result=app.api.current();
 assert.equal(result.data['Performed by'],'Explicit operator');
 assert.equal(result.data['Historical custom field'],'Keep this value');
 assert.equal(result.data['Worksheet created by'],'Original recorder');
 assert.equal(result.data['Documenter ID'],'original-member');
 assert.equal(result.t,original.t);assert.equal(result.weight,original.weight);assert.equal(result.weightBasis,original.weightBasis);
 assert.equal(JSON.stringify(app.state.events[0]),before);
 for(const change of corrections(app))assert.equal(change.correctedTime,original.t);
 assert.equal(realWorksheets(app).length,1);
});

test('completing blank documentation does not assert that treatment occurred',()=>{
 const app=mount({events:[recordedWorksheet()],active:'original'}),before=JSON.stringify(app.state.events[0]);
 assert.equal(app.api.status('Completed'),true);
 const completed=app.api.current();
 assert.equal(completed.data['Worksheet status'],'Completed');
 assert.equal(completed.data['Care status'],'Not recorded');
 assert.ok(!completed.data['Performed by']);assert.ok(!completed.data['Procedure time']);
 assert.equal(completed.t,1234);assert.equal(realWorksheets(app).length,1);
 assert.equal(JSON.stringify(app.state.events[0]),before);
 assert.equal(app.api.capture('original',{'Performed by':'Accidental edit'}),false);
 assert.equal(app.api.status('In progress'),true);
 assert.equal(app.api.current().data['Care status'],'Not recorded');
 assert.equal(app.api.capture('original',{'Performed by':'Explicit operator'}),true);
});

test('closed encounter prevents new sheets but allows audited corrections to existing documentation',()=>{
 const app=mount({events:[recordedWorksheet()],active:'original',end:5000});
 assert.equal(app.api.start('Procedure'),false);assert.equal(realWorksheets(app).length,1);
 assert.equal(app.api.start('Intubation').id,'original');
 assert.equal(app.api.capture('original',{'Performed by':'Recorded afterward'}),true);
 assert.equal(app.api.flush(),true);assert.equal(app.api.status('Completed'),true);
 assert.equal(app.state.end,5000);assert.equal(app.api.current().t,1234);
 assert.equal(app.api.current().data['Performed by'],'Recorded afterward');
 assert.equal(realWorksheets(app).length,1);assert.ok(corrections(app).length>=2);
 assert.ok(!app.state.events.some(event=>event.type==='Run reopened'));
});

test('invalid actual-care time retains the draft and prevents documentation completion',()=>{
 const app=mount({events:[recordedWorksheet()],active:'original'});
 const values={'Procedure time':'2999-01-01T12:00','Performed by':'Known operator'};
 app.api.capture('original',values);
 assert.equal(app.api.status('Completed'),false);
 assert.deepEqual({...app.state.worksheetDrafts.original},values);
 assert.equal(app.api.current().data['Worksheet status'],'In progress');
 assert.equal(corrections(app).length,0);
 assert.ok(app.nodes['[data-worksheet-error]'].textContent.length>0);
 const reloaded=mount({savedState:app.snapshots.at(-1)});
 assert.equal(reloaded.api.flushAll(),false);
 assert.ok(reloaded.nodes['[data-worksheet-error]'].textContent.length>0);
 assert.match(reloaded.api.saveState(),/Needs attention/);
});

test('removing a worksheet preserves its original record and edits in the audit',()=>{
 const original=recordedWorksheet(),app=mount({events:[original],active:'original',tab:'Management'});
 app.api.capture('original',{'Performed by':'Explicit operator'});
 assert.equal(app.api.remove(),true);
 assert.equal(app.api.effective().some(event=>event.id==='original'),false);
 assert.equal(realWorksheets(app).length,1);assert.equal(app.state.events[0].id,original.id);
 assert.equal(corrections(app).at(-1).voided,true);
 assert.equal(corrections(app).at(-1).replacement['Performed by'],'Explicit operator');
 assert.equal(app.state.activeTreatmentSheet,'');assert.equal(app.state.worksheetDrafts.original,undefined);
});

test('unfinished drafts from the previous Treatment layout remain accessible',()=>{
 const app=mount({tab:'Management'});
 app.state.flowDrafts={'Airway & breathing':{Intervention:'Oxygen'},Note:{'Clinical note':'Unsubmitted note'}};
 const html=app.api.html();
 assert.match(html,/Saved drafts from the previous layout/);
 assert.match(html,/data-legacy-draft="Airway & breathing"/);
 assert.match(html,/data-legacy-draft="Note"/);
 assert.equal(app.state.events.length,0);
});

test('PDF export flushes the last live input into the effective record and audit before cloning',async()=>{
 const original=recordedWorksheet(),app=mount({events:[original],active:'original',tab:'Management'});
 app.api.capture('original',{'Performed by':'Latest entered operator'});
 assert.equal(corrections(app).length,0);
 await app.api.export();
 assert.equal(app.exports.length,1);assert.equal(app.stats.downloads,1);
 const exported=app.exports[0];
 assert.equal(exported.effective.find(event=>event.id==='original').data['Performed by'],'Latest entered operator');
 assert.equal(exported.effective.find(event=>event.id==='original').t,original.t);
 assert.equal(exported.saved.events.filter(event=>event.type==='Treatment worksheet').length,1);
 assert.equal(exported.saved.events.filter(event=>event.type==='Correction').length,1);
 assert.deepEqual(Object.keys(exported.saved.worksheetDrafts),[]);
 assert.equal(app.state.worksheetDrafts.original,undefined);
 app.state.run['Run name / number']='Changed after export';
 assert.notEqual(exported.saved.run['Run name / number'],app.state.run['Run name / number']);
});

test('choosing to continue an unfinished worksheet during export keeps its invalid draft and opens it',async()=>{
 const app=mount({events:[recordedWorksheet()],active:'',tab:'Timeline'});
 app.api.capture('original',{'Procedure time':'2999-01-01T12:00'});
 app.context.reviewUnfinished=async purpose=>{app.stats.reviews.push(purpose);app.api.open('original');return false;};
 await app.api.export();
 assert.equal(app.exports.length,0);assert.equal(app.stats.downloads,0);
 assert.equal(app.state.activeTreatmentSheet,'original');assert.equal(app.state.tab,'Management');
 assert.equal(app.state.worksheetDrafts.original['Procedure time'],'2999-01-01T12:00');
 assert.equal(corrections(app).length,0);
 assert.deepEqual(app.stats.reviews,['export']);
});

test('save status stays Saving through coalesced writes until the newest snapshot commits',async()=>{
 const app=mount({events:[recordedWorksheet()],active:'original'}),writes=[];
 Object.assign(app.context,{saveRevision:0,saveChain:Promise.resolve(),lastSnapshot:'',pendingSaveSnapshot:null,saveWriterRunning:false,sessionStore:{
  write(snapshot,revision){return new Promise(resolve=>writes.push({snapshot,revision,resolve}));}
 }});
 runInNewContext(storageSource+'\napi.saveNow=autosave;api.whenSaved=()=>saveChain;api.queueState=()=>({pending:savePending,message:saveMessage,revision:saveRevision});',app.context);
 app.state.run['Run name / number']='First snapshot';app.api.saveNow();
 assert.equal(app.api.queueState().pending,1);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(writes.length,1);assert.equal(writes[0].revision,0);
 assert.equal(writes[0].snapshot.run['Run name / number'],'First snapshot');
 app.state.run['Run name / number']='Intermediate snapshot';app.api.saveNow();
 app.state.run['Run name / number']='Latest snapshot';app.api.saveNow();
 assert.equal(app.api.queueState().pending,1);assert.equal(writes.length,1);
 writes[0].resolve(1);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(writes.length,2);assert.equal(writes[1].revision,1);
 assert.equal(writes[1].snapshot.run['Run name / number'],'Latest snapshot');
 assert.equal(app.api.queueState().pending,1);
 assert.match(app.nodes['#save-status'].textContent,/Saving/);
 assert.match(app.nodes['.worksheet-save-state'].textContent,/Saving/);
 writes[1].resolve(2);await app.api.whenSaved();
 assert.equal(app.api.queueState().pending,0);assert.equal(app.api.queueState().revision,2);
 assert.equal(app.nodes['#save-status'].textContent,'Saved on this device');
 assert.equal(app.nodes['.worksheet-save-state'].textContent,'Recorded');
});

test('acknowledged unfinished export retains the invalid raw draft and the last valid clinical record separately',async()=>{
 const original=recordedWorksheet('Intubation',{'Tube size (mm ID)':'7'}),app=mount({events:[original],active:'original'});
 app.api.capture('original',{'Tube size (mm ID)':'1e'});await app.api.export('full');
 assert.deepEqual(app.stats.reviews,['export']);assert.equal(app.exports.length,1);
 assert.equal(app.exports[0].saved.worksheetDrafts.original['Tube size (mm ID)'],'1e');
 assert.equal(app.exports[0].effective.find(entry=>entry.id==='original').data['Tube size (mm ID)'],'7');
 assert.equal(app.exports[0].options.mode,'full');assert.equal(corrections(app).length,0);
 assert.equal(app.state.worksheetDrafts.original['Tube size (mm ID)'],'1e');
});

test('rendered worksheet choice buttons update the live draft and audit without asserting performed care',()=>{
 const app=mount({events:[recordedWorksheet()],active:'original',tab:'Management'});
 app.form.values={'Worksheet':'Intubation','Worksheet status':'In progress','Tube type':''};app.api.wire();
 const button={dataset:{field:'Tube type',value:'Uncuffed'},closest:()=>app.form};
 assert.match(app.api.html(),/data-action="worksheet-choice" data-field="Tube type"/);
 assert.equal(app.api.action('worksheet-choice',undefined,button),true);
 assert.equal(app.form.values['Tube type'],'Uncuffed');
 assert.equal(app.state.worksheetDrafts.original['Tube type'],'Uncuffed');
 assert.equal(app.api.current().data['Tube type'],undefined);assert.equal(corrections(app).length,0);
 assert.equal(app.api.flush(),true);assert.equal(app.api.current().data['Tube type'],'Uncuffed');
 assert.equal(app.api.current().data['Care status'],'Not recorded');assert.equal(app.api.current().t,1234);
 button.dataset.value='';app.api.action('worksheet-choice',undefined,button);app.api.flush();
 assert.equal(app.api.current().data['Tube type'],undefined);
});

test('Now, Earlier and Not recorded act only on the selected actual-time field',()=>{
 const app=mount({events:[recordedWorksheet('Intubation',{Attempts:[{id:'a1',Result:'Unsuccessful'}]})],active:'original',tab:'Management'});
 app.form.values={'Worksheet':'Intubation','Worksheet status':'In progress','Attempts[a1][id]':'a1','Attempts[a1][Time]':'','Attempts[a1][Result]':'Unsuccessful','Procedure time':''};app.api.wire();
 const button={dataset:{field:'Attempts[a1][Time]'},closest:()=>app.form};
 app.api.action('worksheet-time-earlier',undefined,button);
 assert.equal(app.form.values['Attempts[a1][Time]'],'');assert.equal(app.state.worksheetDrafts.original,undefined);assert.equal(app.stats.pickers,1);
 app.api.action('worksheet-time-now',undefined,button);
 assert.equal(app.form.values['Attempts[a1][Time]'],treatmentWorksheetTimeValue('now',{now:600000}));
 assert.equal(app.form.values['Procedure time'],'');assert.equal(app.api.flush(),true);
 assert.equal(app.api.current().data.Attempts[0].Result,'Unsuccessful');assert.equal(app.api.current().data['Care status'],'Not recorded');
 assert.equal(app.api.current().t,1234);
 app.api.action('worksheet-time-clear',undefined,button);assert.equal(app.api.flush(),true);
 assert.equal(app.api.current().data.Attempts[0].Time,undefined);assert.equal(app.api.current().data.Attempts[0].Result,'Unsuccessful');
 assert.deepEqual(app.stats.focusedFields,['Attempts[a1][Time]','Attempts[a1][Time]','Attempts[a1][Time]']);
});

test('adding rows preserves an invalid live draft and records separate rows only after validation succeeds',()=>{
 const original=recordedWorksheet('Intubation',{'Attempt count':'1','Attempt details':'Historical single-entry detail'});
 const app=mount({events:[original],active:'original',tab:'Management'});
 app.form.values={'Worksheet':'Intubation','Worksheet status':'In progress','Tube size (mm ID)':'1e','__rows:Attempts':'1'};
 assert.equal(app.api.action('add-treatment-attempt','original',{dataset:{},closest:()=>app.form}),true);
 const rowId=app.state.worksheetDrafts.original.Attempts[0].id;
 assert.equal(app.state.worksheetDrafts.original['Tube size (mm ID)'],'1e');
 assert.equal(app.api.flush(),false);assert.equal(corrections(app).length,0);
 assert.equal(app.state.worksheetDrafts.original.Attempts[0].id,rowId);
 assert.deepEqual(app.api.current().data,original.data);
 app.form.values={'Worksheet':'Intubation','Worksheet status':'In progress','Tube size (mm ID)':'7','__rows:Attempts':'1',[`Attempts[${rowId}][id]`]:rowId,[`Attempts[${rowId}][Result]`]:'Unsuccessful'};
 app.api.wire();app.form.oninput();assert.equal(app.api.flush(),true);
 assert.equal(app.api.current().data.Attempts[0].Result,'Unsuccessful');assert.equal(app.api.current().data['Attempt count'],'1');
 app.api.action('add-treatment-reassessment','original',{dataset:{},closest:()=>app.form});assert.equal(app.api.flush(),true);
 const latest=app.api.current();
 assert.equal(latest.data.Reassessments.length,1);assert.deepEqual(Object.keys(latest.data.Reassessments[0]),['id']);
 assert.equal(latest.data['Care status'],'Not recorded');assert.equal(latest.data['Performed by'],undefined);
 assert.equal(latest.t,original.t);assert.equal(realWorksheets(app).length,1);
});

test('new delivery rows keep invalid nested input through resume and reload before auditing a valid amendment',()=>{
 const original=recordedWorksheet('Defibrillation',{'Historical custom field':'Preserve original context',Deliveries:[{id:'d1','Delivery status':'Delivered','Energy actually delivered (J)':'150',Time:'1970-01-01T00:02:00','Device metadata':'Keep original row source'}]}),app=mount({events:[original],active:'original',tab:'Management'});
 const before=structuredClone(original);
 app.form.values={Worksheet:'Defibrillation','Worksheet status':'In progress','__rows:Deliveries':'1','Deliveries[d1][id]':'d1','Deliveries[d1][Delivery status]':'Delivered','Deliveries[d1][Energy actually delivered (J)]':'1e','Deliveries[d1][Time]':'1970-01-01T00:02:00'};
 assert.equal(app.api.action('add-treatment-row','original',{dataset:{rowKind:'Deliveries'},closest:()=>app.form}),true);
 const added=app.state.worksheetDrafts.original.Deliveries[1];assert.deepEqual(Object.keys(added),['id']);
 assert.equal(app.state.worksheetDrafts.original.Deliveries[0]['Energy actually delivered (J)'],'1e');assert.equal(app.api.flush(),false);assert.equal(corrections(app).length,0);
 assert.equal(app.context.worksheetErrors.get('original').field,'Deliveries[d1][Energy actually delivered (J)]');
 const restored=mount({savedState:app.snapshots.at(-1)});assert.equal(restored.api.flushAll(),false);assert.equal(restored.api.start('Defibrillation').id,'original');
 assert.equal(restored.state.worksheetDrafts.original.Deliveries[0]['Energy actually delivered (J)'],'1e');assert.equal(realWorksheets(restored).length,1);
 restored.form.values={Worksheet:'Defibrillation','Worksheet status':'In progress','__rows:Deliveries':'1','Deliveries[d1][id]':'d1','Deliveries[d1][Delivery status]':'Delivered','Deliveries[d1][Energy actually delivered (J)]':'200','Deliveries[d1][Time]':'1970-01-01T00:02:00',[`Deliveries[${added.id}][id]`]:added.id};
 restored.api.wire();restored.form.oninput();assert.equal(restored.api.flush(),true);
 const latest=restored.api.current();assert.equal(latest.data.Deliveries[0]['Energy actually delivered (J)'],'200');assert.equal(latest.data.Deliveries[0]['Device metadata'],'Keep original row source');
 assert.deepEqual(latest.data.Deliveries[1],{id:added.id});assert.equal(latest.data['Care status'],'Not recorded');assert.equal(latest.data['Performed by'],undefined);
 assert.equal(latest.data['Worksheet created by'],'Original recorder');assert.equal(latest.data['Documenter ID'],'original-member');assert.equal(latest.data['Historical custom field'],'Preserve original context');
 assert.equal(latest.t,original.t);assert.equal(latest.weight,'62');assert.equal(latest.weightBasis,'Measured');assert.deepEqual(restored.state.events[0],before);
 assert.equal(corrections(restored).length,1);assert.equal(corrections(restored)[0].target,original.id);assert.equal(corrections(restored)[0].correctedTime,original.t);
});

test('pacing settings and ECG acquisition times keep separate invalid raw drafts and last valid recorded observations',()=>{
 const pacing=recordedWorksheet('Transcutaneous pacing',{'Pacing observations':[{id:'p1','Observation type':'Reassessment','Rate (beats/min)':'70','Output (mA)':'80','Electrical capture':'Present','Mechanical capture':'Absent'}]}),ecg={...recordedWorksheet('12-lead ECG',{'ECG recordings':[{id:'e1','Acquisition status':'Acquired','Acquisition time':'1970-01-01T00:03:00','Clinician interpretation':'Original interpretation'}]}),id:'ecg',t:2000};
 const app=mount({events:[pacing,ecg],active:'original',tab:'Management'});
 app.api.capture('original',{'Pacing observations':[{...pacing.data['Pacing observations'][0],'Output (mA)':'-'}]});assert.equal(app.api.flush('original'),false);
 app.api.open('ecg');app.api.capture('ecg',{'ECG recordings':[{...ecg.data['ECG recordings'][0],'Acquisition time':'1e'}]});assert.equal(app.api.flush('ecg'),false);
 assert.equal(app.context.worksheetErrors.get('original').field,'Pacing observations[p1][Output (mA)]');assert.equal(app.context.worksheetErrors.get('ecg').field,'ECG recordings[e1][Acquisition time]');
 const restored=mount({savedState:app.snapshots.at(-1)});assert.equal(restored.api.flushAll(),false);assert.equal(corrections(restored).length,0);
 assert.equal(restored.state.worksheetDrafts.original['Pacing observations'][0]['Output (mA)'],'-');assert.equal(restored.state.worksheetDrafts.ecg['ECG recordings'][0]['Acquisition time'],'1e');
 assert.equal(restored.api.current('original').data['Pacing observations'][0]['Output (mA)'],'80');assert.equal(restored.api.current('original').data['Pacing observations'][0]['Mechanical capture'],'Absent');
 assert.equal(restored.api.current('ecg').data['ECG recordings'][0]['Acquisition time'],'1970-01-01T00:03:00');assert.equal(restored.api.current('ecg').data['ECG recordings'][0]['Clinician interpretation'],'Original interpretation');
 for(const id of ['original','ecg']){assert.equal(restored.api.current(id).data['Care status'],'Not recorded');assert.equal(restored.api.current(id).data['Performed by'],undefined);}
});

test('removing one attempt keeps other rows, old scalar fields and the original audit unchanged',()=>{
 const original=recordedWorksheet('Procedure',{'Attempt count':'2',Attempts:[{id:'a1',Result:'Earlier result'},{id:'a2',Result:'Later result'}],Reassessments:[{id:'r1','Observed response':'Not assessed'}]});
 const app=mount({events:[original],active:'original',tab:'Management'}),before=JSON.stringify(app.state.events[0]);
 app.api.action('remove-treatment-row','original',{dataset:{rowKind:'Attempts',rowId:'a1'}});assert.equal(app.api.flush(),true);
 const latest=app.api.current();
 assert.deepEqual(latest.data.Attempts,[{id:'a2',Result:'Later result'}]);
 assert.equal(latest.data.Reassessments[0]['Observed response'],'Not assessed');assert.equal(latest.data['Attempt count'],'2');
 assert.equal(JSON.stringify(app.state.events[0]),before);assert.equal(corrections(app).length,1);
 assert.equal(corrections(app)[0].correctedTime,original.t);
});

test('source linking and Reassess preserve source identity without copying measurements or asserting a response',()=>{
 const original=recordedWorksheet(),source={id:'med-1',type:'Medication',t:1000,data:{Drug:'Example',Status:'Not entered'}};
 const app=mount({events:[source,original],active:'original',tab:'Management'});
 app.form.values={'Worksheet':'Intubation','Worksheet status':'In progress','__linked-records':'1','linked-record':'med-1'};app.api.wire();app.form.onchange();
 assert.equal(app.api.flush(),true);assert.deepEqual(app.api.current().data['Linked records'],['med-1']);
 assert.equal(app.api.current().data.Drug,undefined);assert.equal(app.api.current().data.Status,undefined);
 app.api.action('open-linked-record','med-1');assert.deepEqual(app.stats.openedRecords,['med-1']);
 app.api.action('reassess-treatment-sheet','original');app.api.action('reassess-treatment-sheet','original');
 const draft=app.state.flowDrafts['Clinical reassessment'];
 assert.deepEqual([...draft['Linked records']],['original']);assert.equal(draft['Problem / intervention reviewed'],'Intubation · recorded 1234');
 assert.equal(draft.Response,undefined);assert.equal(draft['Current findings / measurements'],undefined);assert.equal(app.state.tab,'Reassessment');
 assert.equal(realWorksheets(app).length,1);assert.equal(app.state.events.filter(event=>event.type==='Clinical reassessment').length,0);
});

test('returning to the Treatment library keeps an invalid nested draft available for later correction',()=>{
 const app=mount({events:[recordedWorksheet()],active:'original',tab:'Management'});
 app.api.capture('original',{Attempts:[{id:'a1',Time:'2999-01-01T00:00',Operator:'Known operator'}]});
 app.api.action('worksheet-library');
 assert.equal(app.state.activeTreatmentSheet,'');assert.equal(app.state.tab,'Management');
 assert.equal(app.state.worksheetDrafts.original.Attempts[0].Time,'2999-01-01T00:00');assert.equal(corrections(app).length,0);
 app.api.open('original');
 assert.match(app.api.html(),/data-field-error="Attempts\[a1\]\[Time\]" role="alert">Time cannot be in the future/);
 assert.equal(app.state.worksheetDrafts.original.Attempts[0].Operator,'Known operator');
});
