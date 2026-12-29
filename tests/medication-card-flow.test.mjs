import test from 'node:test';
import {agencyMedicationButton} from '../agency-guide.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {drugs,fmt,validWeight} from '../clinical.mjs';
import {medicationCatalog,medicationOptions,medicationReferences} from '../med-catalog.mjs';
import {medicationWeightValid,medicationName,medicationIdentity,medicationPending,prepareMedicationRecord,amendMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes} from '../medication-entry.mjs';
import {effectiveEvents,unfinishedItems} from '../encounter-workflow.mjs';
import {timelineEventLabel,timelineEventSummary,filterTimelineEvents,eventDetailHTML} from '../timeline-ui.mjs';
import {recordEditorHTML,validateRecordNumbers,localDateTime} from '../record-editor.mjs';
import {assessmentToolForType,normalizeAssessmentTool} from '../assessment-tools.mjs';
import {wireTreatmentChoiceControls} from '../treatment-controls.mjs';
import {procedureEntryFields} from '../procedure-entry-options.mjs';

const source=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const editorSource=readFileSync(new URL('../record-editor.mjs',import.meta.url),'utf8');
function productionFunction(name,code=source){
 const pattern=new RegExp('^(?:export )?function '+name+'\\(','m'),match=pattern.exec(code);
 assert.ok(match,'Production function '+name+' exists');
 const rest=code.slice(match.index),next=/\n(?:export )?(?:async )?function \w+\(/.exec(rest);
 return rest.slice(0,next?.index??rest.length).replace(/^export /,'');
}
const production=[
 'updatePatientWeight','currentMedicationWeight','medicationCardReceipt','recordMedicationCard',
 'effective','append','canRecord','performerControl','openMedicationEvent','medicationEventDefinitions',
 'recordDefinitions','recordDraftState','updateRecordSaveState','activeRecordHTML','openRecord',
 'captureRecordDraft','flushRecordDraft','flushRecordDrafts','updateMedicationEditor','wireRecordEditor',
 'updateChoiceButtons','closeRecordEditor','listHTML','handleWorkspaceAction'
].map(name=>productionFunction(name)).concat(['readRecordForm','validateEnteredTimes'].map(name=>productionFunction(name,editorSource))).join('\n');

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decode=value=>String(value??'').replace(/&(amp|lt|gt|quot|#39);/g,(_,entity)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[entity]));
const attrs=html=>Object.fromEntries([...html.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,name,value])=>[name,decode(value)]));

// Production rendering, event routing, draft lifecycle, normalization and audit
// projection run unchanged. This adapter supplies form controls and a save queue;
// it does not simulate browser layout, native pickers or IndexedDB.
function mount({weight='80',basis='Measured',events=[],doseDrafts={},eventDrafts={},start=1,tab='Patient weight',savedState=null}={}){
 let now=600000,nextId=0,nextTimer=0,lastHTML='';
 const timers=new Map(),routes=[],messages=[],fieldIssues=[],referenceCalls=[],snapshots=[],scrolls=[];
 const stats={renders:0,refreshes:0,saves:0,focused:0,dialogs:0};
 const state=savedState?structuredClone(savedState):{
  run:{Mode:'Adult','Weight (kg)':weight,'Weight basis':basis,'Recorder initials':'RC'},
  events:structuredClone(events),team:[{id:'member',name:'Current renamed team member',color:'#00796B',role:'Clinician'}],activeActor:'member',
  weightDraft:null,doseDrafts:structuredClone(doseDrafts),eventDrafts:structuredClone(eventDrafts),worksheetDrafts:{},flowDrafts:{},vitalsDraft:{},medEntryDraft:{},narrativeDraft:'',
  start,end:null,tab,activeRecordId:'',activeTreatmentSheet:'',medLibraryQuery:'fent',quickEvent:null,
  unfinishedAcknowledgements:{},timelineUi:{filter:'meds',query:'fent',selectedId:''},preferences:{pinnedMeds:[]}
 };
 const nodes={'#med-library-receipt':{innerHTML:''},'#patient-weight-kg':{focus(){stats.focused++;}},
  '#med-event-reference':{innerHTML:''},'#med-event-totals':{textContent:''},'.record-save-state':{textContent:''},
  '#record-editor-form h1':{focus(){stats.focused++;}}};
 const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
 function parseForm(html){
  const all=[],elements={},listeners={},form={dataset:{recordId:attrs(/<form\b([^>]*)>/.exec(html)?.[1]||'')['data-record-id']},elements,
   addEventListener(type,fn){listeners[type]=fn;},emit:type=>listeners[type]?.(),
   querySelector:selector=>selector==='[data-record-links]'&&html.includes('data-record-links')?{}:null,
   querySelectorAll:selector=>selector==='[name]'?all:selector==='[name="Linked records"]:checked'?all.filter(c=>c.name==='Linked records'&&c.checked):[]};
  Object.defineProperty(elements,'namedItem',{value:name=>elements[name]||null});
  for(const match of html.matchAll(/<(select|textarea)\b([^>]*)>([\s\S]*?)<\/\1>|<(input)\b([^>]*)>/g)){
   const tag=match[1]||match[4],raw=match[2]||match[5],body=match[3]||'',a=attrs(raw);if(!a.name)continue;
   const options=tag==='select'?[...body.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map(([,attr,label])=>({value:attrs(attr).value??decode(label),selected:/\bselected\b/.test(attr)})):[];
   const controlListeners={},wrapper={hidden:false};
   const control={name:a.name,type:a.type||tag,value:tag==='textarea'?decode(body):tag==='select'?(options.find(o=>o.selected)||options[0])?.value||'':a.value||'',checked:/\bchecked\b/.test(raw),disabled:/\bdisabled\b/.test(raw),dataset:{},
    closest:()=>wrapper,addEventListener(type,fn){controlListeners[type]=fn;},setAttribute(){},removeAttribute(){},focus(){stats.focused++;},scrollIntoView(){},
    dispatchEvent(event){controlListeners[event.type]?.(event);form['on'+event.type]?.(event);},change(){controlListeners.change?.();form.onchange?.();}};
   all.push(control);elements[a.name]??=control;
  }
  form.controls=all;return form;
 }
 class FixedDate extends Date{static now(){return now;}}
 const context={
  agencyMedicationButton,refreshDifferentialPanel:()=>{},
  state,drugs,fmt,validWeight,wireTreatmentChoiceControls,procedureEntryFields,medicationCatalog,medicationOptions,medicationWeightValid,medicationName,medicationIdentity,medicationPending,prepareMedicationRecord,amendMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes,
  effectiveEvents,unfinishedItems,timelineEventLabel,timelineEventSummary,filterTimelineEvents,eventDetailHTML,recordEditorHTML,validateRecordNumbers,assessmentToolForType,normalizeAssessmentTool,
  medicationReferences:(...args)=>{referenceCalls.push(args);return medicationReferences(...args);},
  storageReady:true,storageConflict:false,sessionStore:{},encounterBusy:false,savePending:0,saveMessage:'Saved on this device',recordSaveTimer:null,recordErrors:new Map(),
  effectiveCache:{source:null,length:-1,value:[]},quickTaps:new Map(),expandedLogEvents:new Set(),renderedTab:tab,viewPositions:new Map(),fields:{},
  Date:FixedDate,crypto:{randomUUID:()=>`created-${++nextId}`},Event,structuredClone,
  setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
  $:selector=>nodes[selector]||null,esc,clock:value=>String(value),f,sel:(label,options)=>f(label,'select',options),num:(label,extra={})=>f(label,'number',null,false,extra),area:label=>f(label,'textarea'),
  FormData:class{constructor(form){this.form=form;}entries(){return this.form.controls.filter(c=>!c.disabled&&(c.type!=='checkbox'||c.checked)).map(c=>[c.name,c.value]);}},
  window:{scrollY:250,scrollTo(x,y){this.scrollY=y;scrolls.push([x,y]);}},document:{querySelectorAll:()=>[]},
  displayFieldIssues:(form,error,options={})=>{if(error)fieldIssues.push({message:error.message,field:error.field,focus:!!options.focus});},
  navigateWorkspace:route=>{routes.push(route);state.tab=route;},flushTreatmentDrafts:()=>true,
  render:()=>{stats.renders++;if(state.activeRecordId){lastHTML=context.activeRecordHTML();nodes['#record-editor-form']=parseForm(lastHTML);context.wireRecordEditor();}else delete nodes['#record-editor-form'];context.autosave();},
  refreshTouchChrome:()=>{stats.refreshes++;},autosave:()=>{stats.saves++;snapshots.push(structuredClone(state));},requestWake:()=>{},
  toast:message=>messages.push(message),showDialog:()=>{stats.dialogs++;},confirm:()=>true,
  eventIcon:()=>'',validateWorkstationEvent:()=>{},api:{}
 };
 runInNewContext(production+'\napi={record:recordMedicationCard,open:openMedicationEvent,close:closeRecordEditor,list:listHTML,action:handleWorkspaceAction,capture:captureRecordDraft,flush:flushRecordDraft,flushAll:flushRecordDrafts,effective,saveState:recordDraftState,html:activeRecordHTML,updateMedication:updateMedicationEditor};',context);
 return {state,routes,messages,fieldIssues,referenceCalls,nodes,stats,snapshots,scrolls,timers,context,api:context.api,
  get form(){return nodes['#record-editor-form'];},get html(){return lastHTML;},
  advance:ms=>{now+=ms;},restoreUI:()=>context.render(),
  input:values=>{const form=nodes['#record-editor-form'];for(const [key,value]of Object.entries(values))form.elements[key].value=value;form.oninput();},
  submit:()=>nodes['#record-editor-form'].onsubmit({preventDefault(){}}),
  runTimers:()=>{for(const [id,fn]of [...timers]){timers.delete(id);fn();}}
 };
}

function recordedMedication(patch={},extra={}){
 return {id:'original',type:'Medication',t:1234,entered:1240,mode:'Adult',weight:'62',weightBasis:'Measured',
  data:{...prepareMedicationRecord({Drug:'Fentanyl','Response / reassessment':'Response observed','Time certainty':'Not entered','Administration time':'','Administration time status':'Not recorded',...patch},62,'Measured'),'Performed by':'Original performer','Team member ID':'member','Team color':'#2459A6','Team role':'Medic','Recorder initials':'OR'},...extra};
}
const administration={'Status':'Administered',Context:'Cause-specific / fluids',Delivery:'Bolus','Actual dose / rate':'50','Dose units':'micrograms',Route:'IV'};
const medicationEvents=app=>app.state.events.filter(e=>e.type==='Medication');
const corrections=app=>app.state.events.filter(e=>e.type==='Correction');
const effectiveMedication=app=>app.api.effective().find(e=>e.id==='original');

test('missing or invalid weight adds no event and directs the user to library setup',()=>{
 for(const [weight,basis]of [['','Measured'],['0','Measured'],['-1','Measured'],['501','Measured'],['bad','Measured'],['80','Unknown'],['80','']]){
  const app=mount({weight,basis,start:null,tab:'Timeline'});
  assert.equal(app.api.record('Fentanyl'),false);assert.equal(app.state.events.length,0);assert.equal(app.state.start,null);
  assert.equal(app.state.tab,'Patient weight');assert.deepEqual(app.routes,['Patient weight']);assert.equal(app.stats.dialogs,0);assert.equal(app.stats.focused,1);
 }
});

test('a card adds one pending named event without a form, assumed administration time, or lost library search',()=>{
 const app=mount(),entry=app.api.record('Fentanyl');
 assert.equal(medicationEvents(app).length,1);assert.equal(entry.data.Drug,'Fentanyl');assert.equal(entry.t,600000);
 assert.equal(entry.weight,'80');assert.equal(entry.weightBasis,'Measured');assert.equal(entry.data['Weight basis (snapshot)'],'80 kg; Measured');
 for(const key of ['Status','Delivery','Context','Route','Dose units','Time certainty'])assert.equal(entry.data[key],'Not entered',key);
 assert.equal(entry.data['Actual dose / rate'],'');assert.equal(entry.data['Administration time'],'');assert.equal(entry.data['Administration time status'],'Not recorded');
 assert.equal(entry.data['Details status'],'Pending');assert.equal(medicationBolusEligible(entry.data),false);
 assert.equal(app.stats.dialogs,0);assert.equal(app.stats.renders,0);assert.equal(app.state.activeRecordId,'');assert.equal(app.state.tab,'Patient weight');assert.equal(app.state.medLibraryQuery,'fent');
 assert.deepEqual(app.routes,[]);assert.equal(app.state.quickEvent,entry.id);assert.ok(app.snapshots.length);assert.match(app.nodes['#med-library-receipt'].innerHTML,/Fentanyl added/);
});

test('new cards use the current documented weight without applying or discarding an unfinished weight edit',()=>{
 const app=mount();app.state.weightDraft={weight:'110',basis:'Estimated',source:'Medication calculator'};
 const entry=app.api.record('Fentanyl');assert.equal(entry.weight,'80');assert.equal(entry.weightBasis,'Measured');assert.equal(entry.data['Weight basis (snapshot)'],'80 kg; Measured');
 assert.deepEqual(app.state.weightDraft,{weight:'110',basis:'Estimated',source:'Medication calculator'});assert.equal(app.state.run['Weight (kg)'],'80');
 app.context.updatePatientWeight('90','Estimated',false);app.advance(1000);const next=app.api.record('Fentanyl');
 assert.equal(next.weight,'90');assert.equal(next.weightBasis,'Estimated');assert.equal(next.data['Weight basis (snapshot)'],'90 kg; Estimated');assert.equal(entry.data['Weight basis (snapshot)'],'80 kg; Measured');
});

test('an uncommitted weight draft cannot enable a medication card when documented weight is missing',()=>{
 const app=mount({weight:'',basis:'Unknown'});app.state.weightDraft={weight:'70',basis:'Measured'};
 assert.equal(app.api.record('Fentanyl'),false);assert.equal(medicationEvents(app).length,0);assert.deepEqual(app.state.weightDraft,{weight:'70',basis:'Measured'});
 app.context.updatePatientWeight('70','Measured',false);assert.ok(app.api.record('Fentanyl'));assert.equal(medicationEvents(app).length,1);
});

test('rapid duplicate taps are guarded while deliberate repeats and other cards remain available',()=>{
 const app=mount();assert.ok(app.api.record('Fentanyl'));assert.equal(app.api.record('Fentanyl'),false);
 app.advance(699);assert.equal(app.api.record('Fentanyl'),false);assert.equal(medicationEvents(app).length,1);
 assert.ok(app.api.record('Albuterol'));app.advance(1);assert.ok(app.api.record('Fentanyl'));
 assert.equal(medicationEvents(app).filter(e=>e.data.Drug==='Fentanyl').length,2);assert.equal(medicationEvents(app).filter(e=>e.data.Drug==='Albuterol').length,1);
 assert.equal(app.api.record('Unlisted invented drug'),false);
});

test('medication cards cannot append while an encounter snapshot is being replaced',()=>{
 const app=mount();app.context.encounterBusy=true;
 assert.equal(app.api.record('Fentanyl'),false);assert.equal(app.state.events.length,0);assert.match(app.messages.at(-1),/encounter storage/);
 app.context.encounterBusy=false;assert.ok(app.api.record('Fentanyl'));assert.equal(medicationEvents(app).length,1);
});

test('timeline selection opens the continuous record sheet without changing clinical records or filter state',()=>{
 const app=mount({events:[recordedMedication()]}),before=JSON.stringify(app.state.events),html=app.api.list();
 assert.match(html,/data-action="edit-event" data-kind="original"/);assert.ok(!html.includes('<form'));
 app.api.action('edit-event','original');
 assert.equal(app.state.activeRecordId,'original');assert.equal(app.state.tab,'Timeline');assert.equal(app.stats.dialogs,0);
 assert.match(app.html,/continuous-record-editor/);assert.match(app.html,/id="record-editor-form"/);assert.match(app.html,/62 kg; Measured/);
 for(const name of ['Drug','Status','Actual dose / rate','Route','Ordered dose / rate','Administration time','Response / reassessment','Details'])assert.ok(app.form.elements[name],name);
 assert.equal(app.form.elements['Actual dose / rate'].type,'text');assert.equal(app.state.timelineUi.filter,'meds');assert.equal(app.state.timelineUi.query,'fent');assert.equal(app.state.timelineUi.selectedId,'original');
 assert.equal(JSON.stringify(app.state.events),before);app.api.close();assert.equal(JSON.stringify(app.state.events),before);assert.equal(app.state.activeRecordId,'');
 app.api.open('missing');assert.equal(JSON.stringify(app.state.events),before);assert.equal(app.state.activeRecordId,'');
});

test('live medication edits append an audit correction while preserving original time, weight and actor snapshot',()=>{
 const original=recordedMedication(),before=JSON.stringify(original),app=mount({weight:'120',basis:'Estimated',events:[original]});app.api.open('original');
 app.input({...administration,'Administration time':localDateTime(180000)});
 assert.equal(app.state.events.length,1);assert.equal(app.state.eventDrafts.original['Actual dose / rate'],'50');app.runTimers();
 assert.equal(corrections(app).length,1,JSON.stringify(app.fieldIssues));assert.equal(medicationEvents(app).length,1);
 const correction=corrections(app)[0],updated=effectiveMedication(app);
 assert.equal(correction.target,'original');assert.equal(correction.correctedTime,original.t);assert.equal(updated.t,original.t);assert.equal(updated.entered,original.entered);
 assert.equal(updated.weight,'62');assert.equal(updated.weightBasis,'Measured');assert.equal(updated.mode,'Adult');assert.equal(updated.data['Weight basis (snapshot)'],'62 kg; Measured');
 for(const key of ['Performed by','Team member ID','Team color','Team role','Recorder initials','Response / reassessment'])assert.equal(updated.data[key],original.data[key],key);
 assert.equal(updated.data['Actual dose / rate'],'50');assert.equal(updated.data['Administration time status'],'Recorded');assert.equal(updated.data['Administration time'],localDateTime(180000));
 assert.equal(updated.data['Details status'],'Added');assert.equal(medicationBolusEligible(updated.data),true);assert.equal(app.state.eventDrafts.original,undefined);
 assert.equal(app.state.run['Weight (kg)'],'120');assert.equal(JSON.stringify(app.state.events[0]),before);
 assert.ok(app.referenceCalls.every(([,mode,weight,basis])=>mode==='Adult'&&weight==='62'&&basis==='Measured'));
 assert.equal(app.state.activeRecordId,'original');assert.equal(app.api.saveState('original'),'Recorded');
});

test('raw invalid dose drafts survive save failures, navigation and reload without changing the recorded medication',()=>{
 const original=recordedMedication(),app=mount({events:[original]});app.api.open('original');app.input({'Actual dose / rate':'1e2'});
 assert.equal(app.snapshots.at(-1).eventDrafts.original['Actual dose / rate'],'1e2');app.runTimers();
 assert.equal(corrections(app).length,0);assert.equal(app.state.eventDrafts.original['Actual dose / rate'],'1e2');assert.match(app.api.saveState('original'),/Needs attention/);
 app.submit();assert.equal(app.state.activeRecordId,'original');assert.equal(app.fieldIssues.at(-1).focus,true);
 app.api.close();assert.equal(app.state.activeRecordId,'');assert.equal(app.state.eventDrafts.original['Actual dose / rate'],'1e2');
 const reloaded=mount({savedState:app.snapshots.at(-1)});reloaded.api.open('original');
 assert.equal(reloaded.form.elements['Actual dose / rate'].value,'1e2');assert.equal(corrections(reloaded).length,0);
 reloaded.input({'Actual dose / rate':'.5','Dose units':'micrograms',Route:'IM'});reloaded.submit();
 const updated=effectiveMedication(reloaded);assert.equal(updated.data['Actual dose / rate'],'0.5');assert.equal(updated.data.Status,'Not entered');
 assert.equal(updated.data['Details status'],'Pending');assert.equal(medicationPending(updated.data),true);assert.equal(medicationBolusEligible(updated.data),false);
 assert.equal(reloaded.state.eventDrafts.original,undefined);assert.equal(reloaded.state.activeRecordId,'');assert.equal(medicationEvents(reloaded).length,1);
});

test('hexadecimal, exponent, negative and incomplete numeric text remain recoverable raw drafts',()=>{
 for(const raw of ['0x10','1e2','-1','-.','not a dose']){
  const app=mount({events:[recordedMedication()]});app.api.open('original');app.input({'Actual dose / rate':raw});app.runTimers();
  assert.equal(corrections(app).length,0,raw);assert.equal(app.state.eventDrafts.original['Actual dose / rate'],raw);assert.equal(app.snapshots.at(-1).eventDrafts.original['Actual dose / rate'],raw);
 }
 const app=mount({events:[recordedMedication()]});app.api.open('original');app.input({'Actual dose / rate':'1.'});app.runTimers();assert.equal(effectiveMedication(app).data['Actual dose / rate'],'1');
});

test('changing the drug clears stale dose, preparation, status and administration time before saving',()=>{
 const original=recordedMedication({...administration,'Administration time':localDateTime(180000),'Administration time status':'Recorded',Concentration:'10','Concentration units':'micrograms/mL','Administered volume (mL)':'5','Ordered dose / rate':'50 micrograms','Dose number':'1',Site:'Left arm','Indication / reason withheld':'Pain'});
 const app=mount({events:[original]});app.api.open('original');app.form.elements.Drug.value='Albuterol';app.form.elements.Drug.change();
 for(const key of ['Actual dose / rate','Concentration','Concentration units','Administered volume (mL)','Ordered dose / rate','Dose number','Site','Indication / reason withheld','Administration time'])assert.equal(app.form.elements[key].value,'',key);
 for(const key of ['Context','Status','Delivery','Dose units','Route'])assert.equal(app.form.elements[key].value,'Not entered',key);
 assert.equal(app.state.eventDrafts.original.Drug,'Albuterol');assert.equal(original.data['Actual dose / rate'],'50');app.runTimers();
 const updated=effectiveMedication(app);assert.equal(updated.data.Drug,'Albuterol');assert.equal(updated.data['Actual dose / rate'],'');assert.equal(updated.data.Status,'Not entered');assert.equal(updated.data['Details status'],'Pending');assert.equal(updated.data['Administration time status'],'Not recorded');
 assert.equal(updated.data['Weight basis (snapshot)'],'62 kg; Measured');assert.equal(updated.t,original.t);assert.equal(medicationBolusEligible(updated.data),false);
});

test('legacy dose drafts migrate into durable continuous-sheet drafts and clear only after valid normalization',()=>{
 const drafts={original:{amount:'0x10',units:'micrograms',route:'IM'},another:{amount:'1',units:'mg',route:'IO'}};
 const app=mount({events:[recordedMedication()],doseDrafts:drafts});app.api.open('original');
 assert.equal(app.form.elements['Actual dose / rate'].value,'0x10');assert.equal(app.form.elements['Dose units'].value,'micrograms');assert.equal(app.form.elements.Route.value,'IM');
 assert.equal(app.state.doseDrafts.original,undefined);assert.deepEqual(app.state.doseDrafts.another,drafts.another);assert.equal(app.snapshots.at(-1).eventDrafts.original['Actual dose / rate'],'0x10');
 app.api.close();assert.equal(app.state.eventDrafts.original['Actual dose / rate'],'0x10');assert.equal(corrections(app).length,0);
 const reloaded=mount({savedState:app.snapshots.at(-1)});reloaded.api.open('original');assert.equal(reloaded.form.elements['Actual dose / rate'].value,'0x10');
 reloaded.input({'Actual dose / rate':'25'});reloaded.submit();
 assert.equal(effectiveMedication(reloaded).data['Actual dose / rate'],'25');assert.equal(effectiveMedication(reloaded).data.Route,'IM');assert.equal(effectiveMedication(reloaded).data['Details status'],'Pending');
 assert.equal(reloaded.state.eventDrafts.original,undefined);assert.deepEqual(reloaded.state.doseDrafts.another,drafts.another);assert.equal(corrections(reloaded).length,1);
});

test('explicit administration times validate independently from immutable timeline creation time',()=>{
 const app=mount({events:[recordedMedication()]});app.api.open('original');app.input({...administration,'Administration time':localDateTime(3600000)});app.runTimers();
 assert.equal(corrections(app).length,0);assert.equal(app.state.eventDrafts.original['Administration time'],localDateTime(3600000));assert.match(app.fieldIssues.at(-1).message,/no later than now/);
 app.input({'Administration time':localDateTime(240000)});app.runTimers();assert.equal(effectiveMedication(app).data['Administration time status'],'Recorded',JSON.stringify(app.fieldIssues));assert.equal(effectiveMedication(app).t,1234);
 app.input({'Administration time':''});app.runTimers();assert.equal(effectiveMedication(app).data['Administration time status'],'Not recorded');assert.equal(effectiveMedication(app).data['Administration time'],'');assert.equal(effectiveMedication(app).t,1234);
});

test('recorded totals count only effective administered boluses in the same medication and context',()=>{
 const original=recordedMedication(administration),other=recordedMedication({...administration,'Actual dose / rate':'25'},{id:'other'});
 const events=[original,other,
  recordedMedication({...administration,Status:'Ordered','Ordered dose / rate':'100','Actual dose / rate':'100'},{id:'ordered'}),
  recordedMedication({...administration,Status:'Withheld','Indication / reason withheld':'Not indicated','Actual dose / rate':'100'},{id:'withheld'}),
  recordedMedication({...administration,Delivery:'Infusion start','Dose units':'micrograms/min','Actual dose / rate':'100'},{id:'infusion'}),
  recordedMedication({...administration,Route:'Not entered','Actual dose / rate':'100'},{id:'route-pending'}),
  recordedMedication({...administration,Context:'Cardiac arrest','Actual dose / rate':'100'},{id:'different-context'})];
 const app=mount({events});app.api.open('original');assert.equal(app.nodes['#med-event-totals'].textContent,'Recorded administered boluses: 75 micrograms.');
 app.input({'Actual dose / rate':'60'});assert.equal(app.nodes['#med-event-totals'].textContent,'Recorded administered boluses: 75 micrograms.');app.runTimers();
 assert.equal(app.nodes['#med-event-totals'].textContent,'Recorded administered boluses: 85 micrograms.');assert.equal(medicationEvents(app).length,7);assert.equal(corrections(app).length,1);
 app.state.events.push({id:'void-other',type:'Correction',t:600001,entered:600001,target:'other',voided:true});app.api.updateMedication(app.form,effectiveMedication(app));
 assert.equal(app.nodes['#med-event-totals'].textContent,'Recorded administered boluses: 60 micrograms.');assert.equal(app.state.events.find(e=>e.id==='other').data['Actual dose / rate'],'25');
});

test('catalog and preset epinephrine aliases share totals without treating orders or unknown status as doses',()=>{
 const data={...administration,Drug:'Epinephrine 1 mg/mL',Context:'Cardiac arrest','Actual dose / rate':'1','Dose units':'mg'};
 const app=mount({events:[recordedMedication(data),recordedMedication({...data,Drug:'Epinephrine'},{id:'preset'}),recordedMedication({...data,Status:'Not entered','Actual dose / rate':'10'},{id:'pending'})]});
 app.api.open('original');assert.equal(app.nodes['#med-event-totals'].textContent,'Recorded administered boluses: 2 mg.');
});
