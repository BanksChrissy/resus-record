import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {medicationCatalog} from '../med-catalog.mjs';
import {medicationWeightValid,medicationName,medicationPending,prepareMedicationRecord} from '../medication-entry.mjs';
import {procedureMedicationGroups,procedureMedicationsHTML,procedureMedicationRecordSeed,toggleProcedureMedicationLink} from '../procedure-medications.mjs';
import {normalizeTreatmentWorksheet,updateTreatmentWorksheetControls} from '../treatment-sheet.mjs';
import {effectiveEvents} from '../encounter-workflow.mjs';
import {validWeight} from '../clinical.mjs';

const source=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
function productionFunction(name){
 const match=new RegExp('^function '+name+'\\(','m').exec(source);assert.ok(match,name);
 const rest=source.slice(match.index),next=/\n(?:async )?function \w+\(/.exec(rest);
 return rest.slice(0,next?.index??rest.length);
}
const production=['startProcedureMedication','linkProcedureMedication','openProcedureMedication','recordMedicationCard','currentMedicationWeight','updatePatientWeight','effective','append','canRecord','treatmentWorksheets','currentTreatmentWorksheet','worksheetSaveState','updateWorksheetSaveState','flushTreatmentDraft','flushTreatmentDrafts','captureTreatmentDraft','openTreatmentSheet','closeRecordEditor','contextReturnHTML'].map(productionFunction).join('\n');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function worksheet(extra={}){return {id:'airway',type:'Treatment worksheet',t:1234,entered:1240,mode:'Adult',weight:'80',weightBasis:'Measured',data:normalizeTreatmentWorksheet('Intubation',{}, {'Worksheet created by':'Original recorder','Performed by':'Airway clinician','Tube size (mm ID)':'7.5',...extra})};}
function medication(id,extra={}){return {id,type:'Medication',t:1400,entered:1410,data:prepareMedicationRecord({Drug:'Fentanyl',...extra},80,'Measured')};}
function mount({weight='80',basis='Measured',events=[worksheet()],drafts={},end=null,savedState=null,view='full'}={}){
 let now=600000,next=0,validRecordDraft=true,otherDraftsValid=true;
 const state=savedState?structuredClone(savedState):{run:{Mode:'Adult','Weight (kg)':weight,'Weight basis':basis,'Recorder initials':'RC'},start:1,end,events:structuredClone(events),team:[],activeActor:'',activeTreatmentSheet:'airway',treatmentSheetView:view,activeRecordId:'',tab:'Management',worksheetDrafts:structuredClone(drafts),eventDrafts:{},weightDraft:null};
 const routes=[],snapshots=[],messages=[],opened=[],timers=new Map(),nodes={};
 class FixedDate extends Date{static now(){return now;}}
 const context={state,medicationCatalog,medicationWeightValid,medicationName,medicationPending,prepareMedicationRecord,validWeight,procedureMedicationRecordSeed,toggleProcedureMedicationLink,normalizeTreatmentWorksheet,updateTreatmentWorksheetControls,effectiveEvents,
  storageReady:true,storageConflict:false,sessionStore:{},savePending:0,saveMessage:'Saved',encounterBusy:false,effectiveCache:{source:null,length:-1,value:[]},
  quickTaps:new Map(),worksheetErrors:new Map(),worksheetSaveTimer:null,worksheetPositions:new Map(),railSection:'',Date:FixedDate,crypto:{randomUUID:()=>`new-${++next}`},
  setTimeout:fn=>{const id=++next;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),structuredClone,
  $:selector=>nodes[selector]||null,esc,clock:value=>String(value),
  window:{scrollY:150,scrollTo(x,y){this.scrollY=y;}},document:{querySelectorAll:()=>[]},
  readTreatmentWorksheetForm:form=>form.values,
  navigateWorkspace:tab=>{routes.push(tab);state.tab=tab;context.autosave();},
  openRecord:id=>{opened.push(id);state.activeRecordId=id;state.tab='Timeline';context.autosave();},
  flushRecordDraft:()=>validRecordDraft,flushRecordDrafts:()=>validRecordDraft&&otherDraftsValid,
  render:()=>context.autosave(),refreshTouchChrome:()=>{},requestWake:()=>{},
  autosave:()=>snapshots.push(structuredClone(state)),toast:message=>messages.push(message),api:{}
 };
 runInNewContext(production+'\napi={start:startProcedureMedication,link:linkProcedureMedication,open:openProcedureMedication,close:closeRecordEditor,current:currentTreatmentWorksheet,effective,returnHTML:contextReturnHTML};',context);
 return {state,context,routes,snapshots,messages,opened,nodes,api:context.api,advance:ms=>now+=ms,invalidRecord:()=>{validRecordDraft=false;},invalidOtherRecord:()=>{otherDraftsValid=false;}};
}

test('procedure tiles use existing catalogue names and seed no administered care or dose',()=>{
 const names=new Set(medicationCatalog.map(item=>item.name));
 for(const kind of ['Intubation','Synchronized cardioversion','Transcutaneous pacing','Supraglottic airway'])for(const group of procedureMedicationGroups(kind))for(const name of group.drugs){
  assert.ok(names.has(name));const data=prepareMedicationRecord(procedureMedicationRecordSeed(name,'sheet'),70,'Estimated');
  for(const key of ['Status','Context','Route','Delivery','Dose units','Time certainty'])assert.equal(data[key],'Not entered',key);
  assert.equal(data['Actual dose / rate'],'');assert.equal(data['Administration time'],'');assert.equal(data['Administration time status'],'Not recorded');assert.deepEqual(data['Linked records'],['sheet']);
 }
 assert.throws(()=>procedureMedicationRecordSeed('Invented medication','sheet'),/library/);
 assert.throws(()=>procedureMedicationRecordSeed('Fentanyl',''),/worksheet/);
});

test('medication section offers contextual tiles, search and explicit record details without catalogue wall',()=>{
 const records=[medication('old',{'Status':'Administered','Actual dose / rate':'50','Dose units':'micrograms','Route':'IV','Administration time':'2026-12-01T08:15'}),medication('pending')];
 const html=procedureMedicationsHTML({kind:'Intubation',worksheetId:'airway',records,linkedIds:['old'],clock:value=>'T'+value,weight:'80',basis:'Measured'});
 assert.match(html,/id="worksheet-medications"/);assert.match(html,/Rocuronium/);assert.match(html,/Find a procedure medication/);
 assert.match(html,/50 micrograms/);assert.match(html,/Administration time 2026-12-01 08:15/);assert.match(html,/Status not recorded/);assert.match(html,/Recorded T1400/);
 assert.match(html,/data-kind="old"[^>]*aria-pressed="true"/);assert.match(html,/data-kind="pending"[^>]*aria-pressed="false"/);
 assert.doesNotMatch(html,/data-kind="Acetaminophen/);assert.doesNotMatch(html,/name="linked-record"/);
 const closed=procedureMedicationsHTML({kind:'Intubation',worksheetId:'airway',closed:true});assert.match(closed,/add-procedure-medication[^>]+disabled/);
});

test('compact medication section shows documented weight and keeps detailed linking collapsed',()=>{
 const html=procedureMedicationsHTML({kind:'Intubation',worksheetId:'airway',records:[medication('chosen')],linkedIds:['chosen'],clock:value=>'T'+value,weight:'80',basis:'Measured',compact:true});
 assert.match(html,/procedure-medications-compact/);assert.match(html,/80 kg · Measured/);assert.match(html,/Tap to add\./);assert.match(html,/1 added · add another/);
 assert.match(html,/Details pending · recorded T1400/);assert.match(html,/data-action="edit-procedure-medication" data-kind="chosen"/);
 assert.match(html,/<details class="procedure-med-available procedure-med-existing"><summary>Link \/ unlink recorded medications/);
 for(const kind of ['Cervical stabilization','First response evaluate / release','Needle cricothyrotomy','Noninvasive ventilation','Patient restraint','Tracheostomy tube replacement','Traction splint','Vagal maneuvers'])assert.match(procedureMedicationsHTML({kind,worksheetId:'new',compact:true}),/Find another medication/,kind);
});

test('one quick tap uses documented weight, links an incomplete record and stays on the treatment sheet',()=>{
 const app=mount({view:'quick'});app.state.weightDraft={weight:'95',basis:'Estimated',source:'Medication calculator'};
 const entry=app.api.start('Fentanyl');assert.ok(entry);assert.equal(entry.weight,'80');assert.equal(entry.weightBasis,'Measured');assert.equal(entry.data['Weight basis (snapshot)'],'80 kg; Measured');
 assert.equal(app.state.tab,'Management');assert.equal(app.state.activeRecordId,'');assert.equal(app.state.activeTreatmentSheet,'airway');assert.equal(app.state.treatmentSheetView,'quick');assert.deepEqual(app.opened,[]);
 assert.deepEqual(app.state.weightDraft,{weight:'95',basis:'Estimated',source:'Medication calculator'});assert.deepEqual([...app.api.current().data['Linked records']],[entry.id]);
 assert.equal(entry.data.Status,'Not entered');assert.equal(entry.data['Actual dose / rate'],'');assert.equal(entry.data['Administration time'],'');
 const reloaded=mount({savedState:app.snapshots.at(-1)});assert.equal(reloaded.state.tab,'Management');assert.deepEqual([...reloaded.api.current().data['Linked records']],[entry.id]);
 assert.equal(reloaded.api.open(entry.id),true);assert.equal(reloaded.state.tab,'Timeline');assert.equal(reloaded.state.procedureMedicationReturn.view,'quick');
 assert.equal(reloaded.api.close(),true);assert.equal(reloaded.state.tab,'Management');assert.equal(reloaded.state.treatmentSheetView,'quick');
});

test('quick medication resumes to the same quick worksheet after missing-weight setup and reload',()=>{
 const app=mount({weight:'',basis:'Unknown',view:'quick'});app.state.weightDraft={weight:'75',basis:'Estimated'};
 assert.equal(app.api.start('Ketamine (Ketalar)'),false);assert.equal(app.state.events.filter(event=>event.type==='Medication').length,0);
 assert.equal(app.state.pendingProcedureMedication.view,'quick');assert.equal(app.state.tab,'Patient weight');
 const reloaded=mount({savedState:app.snapshots.at(-1)});reloaded.context.updatePatientWeight('75','Estimated',false);
 const pending=reloaded.state.pendingProcedureMedication,entry=reloaded.api.start(pending.name,pending.worksheetId);
 assert.equal(entry.data.Drug,'Ketamine (Ketalar)');assert.equal(entry.weight,'75');assert.equal(entry.data['Weight basis (snapshot)'],'75 kg; Estimated');
 assert.equal(reloaded.state.pendingProcedureMedication,null);assert.equal(reloaded.state.tab,'Management');assert.equal(reloaded.state.treatmentSheetView,'quick');assert.equal(reloaded.state.activeRecordId,'');
 assert.equal(reloaded.state.events.filter(event=>event.type==='Medication').length,1);assert.equal(reloaded.api.start('Ketamine (Ketalar)'),false);
});

test('missing weight preserves exact requested drug and worksheet across reload before resuming',()=>{
 const app=mount({weight:'',basis:'Unknown'});assert.equal(app.api.start('Etomidate (Amidate)'),false);
 assert.equal(app.state.events.filter(event=>event.type==='Medication').length,0);assert.equal(app.state.tab,'Patient weight');
 assert.deepEqual({...app.state.pendingProcedureMedication},{worksheetId:'airway',name:'Etomidate (Amidate)',view:'full'});assert.match(app.api.returnHTML(),/Continue Etomidate \(Amidate\)/);
 const reloaded=mount({savedState:app.snapshots.at(-1)});reloaded.state.run['Weight (kg)']='75';reloaded.state.run['Weight basis']='Estimated';
 const pending=reloaded.state.pendingProcedureMedication,entry=reloaded.api.start(pending.name,pending.worksheetId);
 assert.equal(entry.data.Drug,'Etomidate (Amidate)');assert.equal(entry.weight,'75');assert.equal(entry.weightBasis,'Estimated');assert.equal(entry.data.Status,'Not entered');
 assert.equal(reloaded.state.pendingProcedureMedication,null);assert.equal(reloaded.state.activeRecordId,entry.id);assert.deepEqual([...entry.data['Linked records']],['airway']);
 assert.deepEqual([...reloaded.api.current().data['Linked records']],[entry.id]);assert.equal(reloaded.api.current().t,1234);assert.equal(reloaded.api.current().data['Performed by'],'Airway clinician');
 assert.equal(reloaded.api.close(),true);assert.equal(reloaded.state.tab,'Management');assert.equal(reloaded.state.activeTreatmentSheet,'airway');assert.equal(reloaded.state.activeRecordId,'');
});

test('rapid repeat taps add only one record and original worksheet facts are preserved',()=>{
 const app=mount(),before=JSON.stringify(app.state.events[0]);
 const entry=app.api.start('Fentanyl');assert.ok(entry);assert.equal(app.api.start('Fentanyl'),false);
 assert.equal(app.state.events.filter(event=>event.type==='Medication').length,1);assert.equal(JSON.stringify(app.state.events[0]),before);
 assert.equal(app.api.current().data['Care status'],'Not recorded');assert.equal(app.api.current().data['Tube size (mm ID)'],'7.5');
 app.advance(1000);assert.ok(app.api.start('Fentanyl'));assert.equal(app.state.events.filter(event=>event.type==='Medication').length,2);
});

test('link boxes support multiple incomplete and complete records without changing medication status',()=>{
 const app=mount({events:[worksheet(),medication('one'),medication('two',{'Status':'Prepared','Ordered dose / rate':'Documented order'})]});
 const original=JSON.stringify(app.state.events.slice(1));assert.equal(app.api.link('one'),true);assert.equal(app.api.link('two'),true);
 assert.deepEqual([...app.api.current().data['Linked records']],['one','two']);assert.equal(app.api.link('one'),true);assert.deepEqual([...app.api.current().data['Linked records']],['two']);
 assert.equal(JSON.stringify(app.state.events.filter(event=>event.type==='Medication')),original);
 assert.equal(app.api.open('two'),true);assert.equal(app.state.activeRecordId,'two');assert.equal(app.api.close(),true);assert.equal(app.state.tab,'Management');
});

test('invalid worksheet draft remains saved while a medication is documented and linked',()=>{
 const app=mount({drafts:{airway:{'Tube size (mm ID)':'1e','Attempt details':'Keep this incomplete input'}}});
 const entry=app.api.start('Fentanyl');assert.ok(entry);assert.equal(app.state.worksheetDrafts.airway['Tube size (mm ID)'],'1e');
 assert.equal(app.state.worksheetDrafts.airway['Attempt details'],'Keep this incomplete input');assert.deepEqual([...app.state.worksheetDrafts.airway['Linked records']],[entry.id]);
 assert.equal(app.api.current().data['Tube size (mm ID)'],'7.5');assert.equal(app.api.close(),true);assert.equal(app.state.worksheetDrafts.airway['Tube size (mm ID)'],'1e');
});

test('closed encounters and completed worksheets reject medication creation and linking',()=>{
 for(const app of [mount({end:2500}),mount({events:[worksheet({'Worksheet status':'Completed'}),medication('one')]})]){
  const before=JSON.stringify(app.state.events);assert.equal(app.api.start('Fentanyl'),false);assert.equal(app.api.link('one'),false);assert.equal(JSON.stringify(app.state.events),before);
 }
});

test('invalid medication edits keep the editor and return context available',()=>{
 const app=mount(),entry=app.api.start('Fentanyl');app.invalidRecord();assert.equal(app.api.close(),false);
 assert.equal(app.state.activeRecordId,entry.id);assert.equal(app.state.tab,'Timeline');assert.equal(app.state.procedureMedicationReturn.worksheetId,'airway');
});


test('unrelated invalid drafts do not block returning from a valid medication record',()=>{
 const app=mount(),entry=app.api.start('Fentanyl');app.state.eventDrafts.unrelated={'Actual dose / rate':'1e'};app.invalidOtherRecord();
 assert.equal(app.api.close(),true);assert.equal(app.state.tab,'Management');assert.equal(app.state.eventDrafts.unrelated['Actual dose / rate'],'1e');
 assert.equal(app.api.effective().find(event=>event.id===entry.id).data.Status,'Not entered');
});

test('unlinking a tile-created medication removes both links and preserves unfinished medication values',()=>{
 const app=mount(),entry=app.api.start('Fentanyl'),original=JSON.stringify(entry);app.api.close();
 app.state.eventDrafts[entry.id]={'Actual dose / rate':'1e','Response / reassessment':'Keep this draft','Linked records':['airway','other']};
 assert.equal(app.api.link(entry.id),true);assert.deepEqual([...app.api.current().data['Linked records']],[]);
 const updated=app.api.effective().find(event=>event.id===entry.id);assert.deepEqual([...updated.data['Linked records']],[]);assert.equal(updated.t,entry.t);assert.equal(updated.data.Status,'Not entered');
 assert.equal(JSON.stringify(app.state.events.find(event=>event.id===entry.id)),original);
 assert.equal(app.state.eventDrafts[entry.id]['Actual dose / rate'],'1e');assert.equal(app.state.eventDrafts[entry.id]['Response / reassessment'],'Keep this draft');assert.deepEqual([...app.state.eventDrafts[entry.id]['Linked records']],['other']);
});
