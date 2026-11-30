import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {treatmentSheetTypes,normalizeTreatmentWorksheet,treatmentHubHTML,treatmentWorksheetHTML} from '../treatment-sheet.mjs';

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
const production=[section('treatmentWorksheets','assessmentNavigationHTML'),section('effective','activeCPR'),section('append','startRun'),canRecordSource,exportSource].join('\n');

// Exercise the production lifecycle and audit log. DOM adapters expose only the
// status, heading and form hooks; this harness does not assert browser layout.
function mount({events=[],drafts={},active='',end=null,start=1,tab='Timeline',savedState=null}={}){
 let now=600000,nextId=0,nextTimer=0;
 const timers=new Map(),messages=[],snapshots=[],scrolls=[],exports=[];
 const stats={renders:0,refreshes:0,saves:0,focuses:0,downloads:0};
 const state=savedState?structuredClone(savedState):{
  run:{Mode:'Adult','Weight (kg)':'80','Weight basis':'Measured','Recorder initials':'RC'},
  events:structuredClone(events),team:[{id:'member',name:'Current recorder',role:'Clinician',color:'#2459A6'}],
  activeActor:'member',worksheetDrafts:structuredClone(drafts),activeTreatmentSheet:active,
  flowDrafts:{},doseDrafts:{},narrativeDraft:'',quickEvent:null,start,end,tab
 };
 const form={values:{},addEventListener(type,listener){this[type]=listener;}};
 const nodes={
  '.worksheet-save-state':{textContent:''},
  '[data-worksheet-error]':{textContent:'',scrollIntoView(){}},
  '#save-status':{textContent:''},
  '.worksheet-head h1':{setAttribute(){},focus(){stats.focuses++;}},
  '#treatment-worksheet-form':form
 };
 class FixedDate extends Date{static now(){return now;}}
 const context={
  state,treatmentSheetTypes,normalizeTreatmentWorksheet,treatmentHubHTML,treatmentWorksheetHTML,
  storageReady:true,storageConflict:false,savePending:0,saveMessage:'Saved on this device',sessionStore:{},
  worksheetSaveTimer:null,worksheetErrors:new Map(),worksheetPositions:new Map(),quickTaps:new Map(),railSection:'',
  modalContext:null,lastPDF:null,
  Date:FixedDate,crypto:{randomUUID:()=>`created-${++nextId}`},
  setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
  $:selector=>nodes[selector]||null,clock:value=>String(value),
  window:{scrollY:0,scrollTo(x,y){this.scrollY=y;scrolls.push([x,y]);}},
  FormData:class{constructor(current){this.values=current.values;}entries(){return Object.entries(this.values);}},
  structuredClone,Blob,URL:{createObjectURL:()=> 'blob:worksheet-test',revokeObjectURL(){}},
  document:{createElement:()=>({click(){stats.downloads++;}})},
  exportPDF:async(saved,effective)=>{exports.push({saved,effective});return new Uint8Array([37,80,68,70]);},
  navigateWorkspace:tab=>{state.tab=tab;},
  render:()=>{stats.renders++;context.autosave();},
  refreshTouchChrome:()=>{stats.refreshes++;},
  autosave:()=>{stats.saves++;snapshots.push(structuredClone(state));},
  toast:message=>messages.push(message),confirm:()=>true,requestWake:()=>{},
  flowEntryHTML:type=>`<section data-legacy-draft="${type}"></section>`,api:{}
 };
 runInNewContext(production+'\napi={start:startTreatmentSheet,open:openTreatmentSheet,capture:captureTreatmentDraft,flush:flushTreatmentDraft,flushAll:flushTreatmentDrafts,status:setTreatmentWorksheetStatus,remove:removeTreatmentSheet,wire:wireTreatmentWorksheet,html:treatmentSheetHTML,effective,current:currentTreatmentWorksheet,saveState:worksheetSaveState,export:downloadPDF};',context);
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
 assert.match(reloaded.api.saveState(),/review/i);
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

test('PDF export retains an invalid live draft and opens its worksheet instead of omitting it',async()=>{
 const app=mount({events:[recordedWorksheet()],active:'',tab:'Timeline'});
 app.api.capture('original',{'Procedure time':'2999-01-01T12:00'});
 await app.api.export();
 assert.equal(app.exports.length,0);assert.equal(app.stats.downloads,0);
 assert.equal(app.state.activeTreatmentSheet,'original');assert.equal(app.state.tab,'Management');
 assert.equal(app.state.worksheetDrafts.original['Procedure time'],'2999-01-01T12:00');
 assert.equal(corrections(app).length,0);
 assert.match(app.messages.at(-1),/Review the worksheet draft/i);
});

test('save status stays Saving until the newest queued snapshot commits',async()=>{
 const app=mount({events:[recordedWorksheet()],active:'original'}),writes=[];
 Object.assign(app.context,{saveRevision:0,saveChain:Promise.resolve(),lastSnapshot:'',sessionStore:{
  write(snapshot,revision){return new Promise(resolve=>writes.push({snapshot,revision,resolve}));}
 }});
 runInNewContext(storageSource+'\napi.saveNow=autosave;api.whenSaved=()=>saveChain;api.queueState=()=>({pending:savePending,message:saveMessage,revision:saveRevision});',app.context);
 app.state.run['Run name / number']='First snapshot';app.api.saveNow();
 app.state.run['Run name / number']='Latest snapshot';app.api.saveNow();
 assert.equal(app.api.queueState().pending,2);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(writes.length,1);assert.equal(writes[0].revision,0);
 assert.equal(writes[0].snapshot.run['Run name / number'],'First snapshot');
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
 assert.equal(app.nodes['.worksheet-save-state'].textContent,'Saved on this device');
});
