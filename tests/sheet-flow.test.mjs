import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {VITAL_NUMBERS,GCS_CHOICES,RASS_CHOICES,gcsTotal,normalizeVitals} from '../clinical.mjs';
import {touchDockHTML,dockGroup,railGroups,sheetDestination} from '../touch-flow.mjs';
import {workspaceNames,isResuscitationWorkspace} from '../workstation.mjs';
import {treatmentSheetTypes,clinicalWorksheetTypes,operationsWorksheetTypes,treatmentHubHTML,treatmentWorksheetHTML} from '../treatment-sheet.mjs';
import {operationsHubHTML} from '../operations-catalogue.mjs';
import {POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyQuickOptions,policyContextSeed} from '../policy-variance.mjs';
import {procedureMedicationsHTML} from '../procedure-medications.mjs';
import {recordFieldHTML,linkedRecordsHTML,validateEnteredTimes,fieldIssues} from '../record-editor.mjs';
import {effectiveEvents} from '../encounter-workflow.mjs';
import {wireVitalTrends} from '../timeline-ui.mjs';
const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../sheet-flow.css',import.meta.url),'utf8');
function source(first,next){
 const start=app.indexOf('function '+first+'('),end=app.indexOf('function '+next+'(',start+1);
 assert.ok(start>=0&&end>start,'Production functions '+first+' through '+next+' exist');return app.slice(start,end);
}
const vitalsSource=app.slice(app.indexOf('const vitalShort='),app.indexOf('function narrativeHTML('))+
 app.slice(app.indexOf('let vitalsEdit=null;'),app.indexOf('function assessmentVitals('));
const event=(id,t,data)=>({id,type:'Vitals',t,entered:t,data});
function mount({events=[],draft={},edit=null,savedState=null,end=null,tab='Vitals'}={}){
 const state=savedState?structuredClone(savedState):{run:{Mode:'Adult','Recorder initials':'AB'},events:structuredClone(events),vitalsDraft:structuredClone(draft),eventDrafts:{},vitalsAmendment:null,activeRecordId:'',activeTreatmentSheet:'',worksheetDrafts:{},flowDrafts:{},diagnosticsUi:{},end,tab};
 const writes=[],routes=[],messages=[],snapshots=[],errors=[];let nextId=0;
 const now=new Date('2026-11-30T12:00:00').getTime(),stats={renders:0,railRefreshes:0,saves:0,flushRecords:0,flushTreatments:0,stops:0};
 const form={values:{},querySelectorAll(selector){return selector==='[name]'?Object.entries(this.values).map(([name,value])=>({name,value,dataset:{},required:false})):[];}};
 const nodes={'#vitals-form':form,'#vitals-draft-count':{textContent:''},'#gcs-preview':{textContent:''}};
 const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
 class FixedDate extends Date{static now(){return now;}}
 const context={state,VITAL_NUMBERS,GCS_CHOICES,RASS_CHOICES,gcsTotal,normalizeVitals,recordFieldHTML,linkedRecordsHTML,workspaceNames,sheetDestination,dockGroup,
  f,sel:(l,o)=>f(l,'select',o),num:(l,extra)=>f(l,'number',null,false,extra),area:l=>f(l,'textarea'),
  inputField:(def,v)=>'<label><span>'+def.label+'</span><input name="'+def.label+'" value="'+(v??'')+'"></label>',
  esc:v=>String(v??''),clock:t=>String(t),effective:()=>effectiveEvents(state.events),canRecord:()=>!state.end,
  append:(type,data,t=now,extra={},refresh)=>{const entry={id:'new-'+(++nextId),type,data,t,...extra,refresh};writes.push(entry);state.events.push(entry);return entry;},
  toast:v=>messages.push(v),closeFlowSheet:()=>{},autosave:()=>{stats.saves++;snapshots.push(structuredClone(state));},
  readRecordForm:current=>structuredClone(current.values),validateEnteredTimes:values=>validateEnteredTimes(values,now),displayFieldIssues:(current,error,options)=>errors.push({error,issues:fieldIssues(error,current),options}),
  storageReady:true,storageConflict:false,saveMessage:'Saved on this device',Date:FixedDate,
  $:selector=>nodes[selector]||null,document:{querySelectorAll:()=>[]},window:{scrollY:0,scrollTo(x,y){this.scrollY=y;}},
  renderedTab:state.tab,viewPositions:new Map(),worksheetPositions:new Map(),railSection:'',railExpanded:'',dictationMount:{stop(){stats.stops++;}},
  flushRecordDrafts:()=>{stats.flushRecords++;return true;},flushTreatmentDrafts:()=>{stats.flushTreatments++;return true;},
  render:()=>{stats.renders++;context.renderedTab=state.tab;context.autosave();},refreshRail:()=>stats.railRefreshes++,scrollToSheetSection:anchor=>routes.push(state.tab),
  edit,api:{}
 };
 runInNewContext(vitalsSource+source('openVitalAmendment','reassessRecord')+source('navigateWorkspace','wire')+source('handleWorkspaceAction','wireNewWorkspace')+'\nvitalsEdit=edit;api.html=vitalsHTML;api.record=recordVitals;api.edit=()=>vitalsEdit;api.wire=wireVitals;api.open=openVitalAmendment;api.navigate=navigateWorkspace;api.action=handleWorkspaceAction;',context);
 return {state,writes,routes,messages,snapshots,stats,form,nodes,errors,context,now,api:context.api};
}
test('right rail opens eight direct tools including single Procedures and Operations options without dropdowns',()=>{
 const nav=touchDockHTML('Timeline');
 assert.equal((nav.match(/data-tool=/g)||[]).length,8);assert.ok(!nav.includes('data-action="flow-more"'));
 assert.match(nav,/flow-dock flow-rail/);
 for(const route of ['Timeline','Diagnostics','Vitals','Patient weight','Management','Operations','Encounter record','Interventions']){
  assert.ok(workspaceNames.includes(route));assert.ok(nav.includes('data-tab="'+route+'"'));
 }
 assert.deepEqual([...nav.matchAll(/class="rail-label">([^<]+)</g)].map(match=>match[1]),['Timeline','Workup','Assessment','Meds','Procedures','Operations','Record','Resus','Night mode']);
 assert.match(nav,/data-tab="Patient weight" data-tool="meds"/);
 assert.ok(!nav.includes('data-rail-parent'));assert.ok(!nav.includes('data-rail-child'));assert.ok(!nav.includes('aria-expanded'));
 assert.ok(!nav.includes('data-tab="Reassessment"'));assert.ok(!nav.includes('Recheck'));
 assert.ok(!nav.includes('data-tab="Medication entry"'));
 assert.ok(!nav.includes('Record med'));
 assert.equal(dockGroup('Medication entry'),'Meds');
 assert.match(css,/nav\.flow-dock\.flow-rail\{[^}]*right:0;top:0;bottom:0;[^}]*flex-direction:column/);
 assert.ok(!app.includes('id="flow-vitals"'));
 assert.ok(!app.includes('data-vitals-pane'));
});
test('fresh vital sets contain physiological measurements without duplicate structured examinations',()=>{
 const x=mount({draft:{'Heart rate (beats/min)':'95','Respiratory rate (breaths/min)':'22'}}),html=x.api.html();
 for(const k of [...VITAL_NUMBERS,'Blood glucose','Glucose units','Skin / perfusion','Oxygen device','Measurement source','Details','Measured at (optional)']){
  assert.equal(html.split('name="'+k.replace(/&/g,'&amp;')+'"').length-1,1,k);
 }
 for(const k of [...Object.keys(GCS_CHOICES),'RASS','NIHSS total','RACE total','Orientation (A&O)','Alertness','Pupils'])assert.equal(html.split('name="'+k.replace(/&/g,'&amp;')+'"').length-1,0,k);
 assert.equal((html.match(/<form /g)||[]).length,1);
 assert.match(html,/Record vitals/);assert.match(html,/name="Heart rate \(beats\/min\)"[^>]*value="95"/);
});

test('earlier embedded neurological drafts remain editable and survive new vital edits',()=>{
 const draft={'Heart rate (beats/min)':'80','NIHSS total':'7','RACE total':'3','Stroke findings / limitations':'Earlier examination','GCS eye':'4 · Spontaneous','GCS verbal':'5 · Oriented','GCS motor':'6 · Obeys commands'},x=mount({draft});
 assert.match(x.api.html(),/Earlier neurological \/ stroke entries/);
 for(const k of ['NIHSS total','RACE total','GCS eye','GCS verbal','GCS motor'])assert.equal(x.api.html().split('name="'+k+'"').length-1,1,k);
 x.api.wire();x.form.values={'Heart rate (beats/min)':'81'};x.form.oninput();
 assert.equal(x.state.vitalsDraft['NIHSS total'],'7');assert.equal(x.state.vitalsDraft['GCS motor'],'6 · Obeys commands');
 x.form.onsubmit({preventDefault(){}});
 assert.equal(x.writes.length,1);assert.equal(x.writes[0].data['NIHSS total'],'7');assert.equal(x.writes[0].data['RACE total'],'3');assert.equal(x.writes[0].data['GCS total'],'15');
});

test('amending an older vital set retains a total-only GCS and original neurological data',()=>{
 const old=event('legacy',123,{'Heart rate (beats/min)':'80','GCS total':'14','NIHSS total':'6'}),x=mount({events:[old]});x.api.open('legacy');
 assert.match(x.api.html(),/Earlier neurological \/ stroke entries/);
 x.api.wire();x.form.values={'Heart rate (beats/min)':'82'};x.form.oninput();x.form.onsubmit({preventDefault(){}});
 assert.equal(x.writes.length,1);assert.equal(x.writes[0].target,'legacy');assert.equal(x.writes[0].correctedTime,123);
 assert.equal(x.writes[0].replacement['GCS total'],'14');assert.equal(x.writes[0].replacement['NIHSS total'],'6');assert.equal(old.data['Heart rate (beats/min)'],'80');
});
test('a partial vital set appends one event and returns to timeline',()=>{
 const x=mount({events:[event('old',100,{'SpO2 (%)':'92'})],draft:{'Heart rate (beats/min)':'87'}});
 x.api.record({'Heart rate (beats/min)':'87','Measured at (optional)':'2020-01-01T00:00'});
 assert.equal(x.writes.length,1);assert.equal(x.writes[0].type,'Vitals');
 assert.equal(x.writes[0].data['Heart rate (beats/min)'],'87');assert.equal(x.writes[0].data['SpO2 (%)'],undefined);
 assert.equal(x.writes[0].t,new Date('2020-01-01T00:00').getTime());
 assert.deepEqual(Object.keys(x.state.vitalsDraft),[]);assert.deepEqual(x.routes,['Timeline']);
});
test('opening a saved set and amending retains original time and unsubmitted new-set draft',()=>{
 const old=event('old',123,{'Heart rate (beats/min)':'80','SpO2 (%)':'96','Performed by':'Clinician','Time certainty':'Actual'});
 const x=mount({events:[old],draft:{'Respiratory rate (breaths/min)':'20'},edit:{event:old,draft:{'Heart rate (beats/min)':'81'}}});
 assert.match(x.api.html(),/Amend recorded vitals/);assert.ok(!x.api.html().includes('name="Measured at (optional)"'));
 x.api.record({'Heart rate (beats/min)':'81','SpO2 (%)':''});
 assert.equal(x.writes.length,1);assert.equal(x.writes[0].type,'Correction');assert.equal(x.writes[0].target,'old');
 assert.equal(x.writes[0].correctedTime,123);assert.equal(x.writes[0].replacement['SpO2 (%)'],undefined);
 assert.equal(x.writes[0].replacement['Performed by'],'Clinician');assert.equal(old.data['Heart rate (beats/min)'],'80');
 assert.equal(x.state.vitalsDraft['Respiratory rate (breaths/min)'],'20');assert.equal(x.api.edit(),null);
 assert.deepEqual(x.routes,['Timeline']);
});
test('invalid measurements do not append an event',()=>{
 const x=mount();assert.throws(()=>x.api.record({'SpO2 (%)':'110'}));assert.throws(()=>x.api.record({}));assert.equal(x.writes.length,0);
});

test('blank actual measurement time remains not recorded while the timeline retains the entry time',()=>{
 const x=mount();x.api.record({'Heart rate (beats/min)':'87','Measured at (optional)':''});
 assert.equal(x.writes.length,1);assert.equal(x.writes[0].t,x.now);
 assert.equal(x.writes[0].data['Measurement time status'],'Not recorded');assert.equal(x.writes[0].data['Measured at'],'');
 assert.equal(x.writes[0].data['Time certainty'],'Not entered');assert.equal(x.writes[0].data['Entry timing'],undefined);
 const unknown=event('unknown-time',x.writes[0].t,x.writes[0].data),editor=mount({events:[unknown],edit:{event:unknown,draft:unknown.data}}).api.html();
 assert.match(editor,/Record created .*measurement time not recorded/);assert.doesNotMatch(editor,/Original measurement/);
 const measured=mount();measured.api.record({'Heart rate (beats/min)':'88','Measured at (optional)':'2026-11-30T11:58','Measurement source':'Clinical estimate'});
 assert.equal(measured.writes[0].t,new Date('2026-11-30T11:58').getTime());
 assert.equal(measured.writes[0].data['Measurement time status'],'Recorded');assert.equal(measured.writes[0].data['Measured at'],'2026-11-30T11:58');
 assert.equal(measured.writes[0].data['Time certainty'],'Estimated');assert.equal(measured.writes[0].data['Entry timing'],'Late entry');
});

test('vitals share explicit time shortcuts, source links and field error targets without copying source values',()=>{
 const prior=event('prior',100,{'SpO2 (%)':'98'}),source={id:'treatment',type:'Treatment worksheet',t:200,data:{Worksheet:'Intubation'}};
 const x=mount({events:[prior,source],draft:{'Heart rate (beats/min)':'87','Linked records':['treatment']}}),html=x.api.html();
 for(const action of ['now','earlier','clear'])assert.ok(html.includes('data-action="worksheet-time-'+action+'" data-field="Measured at (optional)"'));
 assert.match(html,/data-field-error="Heart rate \(beats\/min\)"/);assert.match(html,/data-record-links/);
 assert.match(html,/data-action="open-linked-record" data-kind="treatment"/);
 assert.match(html,/data-link-search/);assert.match(html,/data-link-choices/);
 x.api.record({'Heart rate (beats/min)':'87','Linked records':['treatment']});
 assert.deepEqual(x.writes[0].data['Linked records'],['treatment']);assert.equal(x.writes[0].data['SpO2 (%)'],undefined);assert.equal(x.writes[0].data.Worksheet,undefined);
});

test('partial numeric text remains a durable draft, reports the exact field and never creates a vital set',()=>{
 const x=mount();x.api.wire();
 for(const value of ['-','1e','0x10','1e2']){
  x.form.values={'Heart rate (beats/min)':value};x.form.oninput();x.form.onsubmit({preventDefault(){}});
  assert.equal(x.state.vitalsDraft['Heart rate (beats/min)'],value);
  assert.equal(x.snapshots.at(-1).vitalsDraft['Heart rate (beats/min)'],value);
  assert.equal(x.writes.length,0);assert.ok(x.errors.at(-1).issues['Heart rate (beats/min)']);
 }
 const measured=mount();measured.api.record({'Temperature (°C)':'-.5','Capillary refill (seconds)':'1.'});
 assert.equal(measured.writes[0].data['Temperature (°C)'],'-0.5');assert.equal(measured.writes[0].data['Capillary refill (seconds)'],'1');
 const future=mount();future.form.values={'Heart rate (beats/min)':'87','Measured at (optional)':'2999-01-01T00:00'};future.api.wire();future.form.oninput();future.form.onsubmit({preventDefault(){}});
 assert.equal(future.writes.length,0);assert.ok(future.errors.at(-1).issues['Measured at (optional)']);
});

test('an unfinished vital amendment survives leaving, reload and New set without replacing a separate new-set draft',()=>{
 const old=event('old',123,{'Heart rate (beats/min)':'80','SpO2 (%)':'96','Performed by':'Original clinician','Time certainty':'Estimated','Measurement time status':'Recorded','Measured at':'2026-11-30T10:00','Linked records':['source']});
 const x=mount({events:[old],draft:{'Respiratory rate (breaths/min)':'20'}});x.api.open('old');
 assert.equal(x.writes.length,0);assert.equal(x.api.edit().draft['SpO2 (%)'],'96');
 x.form.values={'Heart rate (beats/min)':'-','SpO2 (%)':'','Linked records':['source']};x.api.wire();x.form.oninput();
 assert.equal(x.state.vitalsAmendment.eventId,'old');assert.equal(x.state.eventDrafts.old['Heart rate (beats/min)'],'-');
 x.api.navigate('Patient weight');assert.equal(x.state.tab,'Patient weight');assert.equal(x.state.vitalsAmendment.draft['Heart rate (beats/min)'],'-');
 const restored=mount({savedState:x.snapshots.at(-1)});restored.api.open('old');
 assert.equal(restored.api.edit().draft['Heart rate (beats/min)'],'-');assert.equal(restored.state.vitalsDraft['Respiratory rate (breaths/min)'],'20');
 restored.api.action('new-vitals');
 assert.equal(restored.api.edit(),null);assert.equal(restored.state.vitalsAmendment,null);assert.equal(restored.state.eventDrafts.old['Heart rate (beats/min)'],'-');
 assert.match(restored.api.html(),/New measurement set/);assert.equal(restored.state.vitalsDraft['Respiratory rate (breaths/min)'],'20');
 restored.api.open('old');assert.equal(restored.api.edit().draft['Heart rate (beats/min)'],'-');
 restored.form.values={'Heart rate (beats/min)':'81','SpO2 (%)':'','Linked records':['source']};restored.api.wire();restored.form.oninput();restored.form.onsubmit({preventDefault(){}});
 assert.equal(restored.writes.length,1);const correction=restored.writes[0];
 assert.equal(correction.type,'Correction');assert.equal(correction.target,'old');assert.equal(correction.correctedTime,123);
 assert.equal(correction.replacement['Heart rate (beats/min)'],'81');assert.equal(correction.replacement['SpO2 (%)'],undefined);
 assert.equal(correction.replacement['Time certainty'],'Estimated');assert.equal(correction.replacement['Measured at'],'2026-11-30T10:00');
 assert.equal(correction.replacement['Performed by'],'Original clinician');assert.equal(restored.state.eventDrafts.old,undefined);assert.equal(restored.state.vitalsAmendment,null);
 assert.equal(restored.state.vitalsDraft['Respiratory rate (breaths/min)'],'20');assert.equal(restored.state.tab,'Timeline');
 assert.equal(old.data['Heart rate (beats/min)'],'80');assert.equal(old.data['SpO2 (%)'],'96');
});

test('closed encounters permit an existing vital amendment but block creation of a new measured set',()=>{
 const old=event('old',123,{'Heart rate (beats/min)':'80'}),x=mount({events:[old],end:500});
 x.api.record({'Heart rate (beats/min)':'82'});assert.equal(x.writes.length,0);
 x.api.open('old');assert.doesNotMatch(x.api.html(),/<fieldset disabled/);
 x.api.record({'Heart rate (beats/min)':'81'});assert.equal(x.writes.length,1);assert.equal(x.writes[0].type,'Correction');assert.equal(x.writes[0].correctedTime,123);
});
test('workup retains section submissions and the legacy medication draft remains recoverable',()=>{
 const assessment=app.slice(app.indexOf('function assessmentSheetHTML('),app.indexOf('function treatmentSheetHTML('));
 for(const name of ['Primary survey','Patient history','Lab / investigation','Clinical problem'])assert.ok(assessment.includes("flowEntryHTML('"+name+"',true)"),name);
 assert.ok(app.includes('id="med-entry-form"'));assert.ok(app.includes('state.medEntryDraft=read()'));
 assert.ok(app.includes("state.medEntryStartedAt=0;navigateWorkspace('Timeline')"));
});

test('Procedures and Operations route to their own hubs or matching active editors and retain existing legacy drafts',()=>{
 const source=app.slice(app.indexOf('function treatmentSheetHTML('),app.indexOf('function assessmentNavigationHTML('));
 function render({active=null,drafts={},legacy={},tab='Management'}={}){
  const legacyForms=[],context={state:{tab,end:null,worksheetDrafts:drafts,flowDrafts:legacy},currentTreatmentWorksheet:()=>active,
   treatmentWorksheets:()=>active?[active]:[],worksheetSaveState:()=> 'Saved on this device',clock:String,
   effective:()=>active?[active]:[],worksheetErrors:new Map(),currentMedicationWeight:()=>({weight:'',basis:'Unknown'}),procedureMedicationsHTML,
   treatmentHubHTML,treatmentWorksheetHTML,clinicalWorksheetTypes,operationsWorksheetTypes,operationsHubHTML,POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyQuickOptions,policyContextSeed,flowEntryHTML:(type,continuous)=>{legacyForms.push({type,continuous});return '<form data-legacy="'+type+'"></form>';},api:{}};
  runInNewContext(source+'\napi.html=treatmentSheetHTML();',context);return {html:context.api.html,legacyForms};
 }
 const fresh=render();
 for(const type of treatmentSheetTypes)assert.ok(fresh.html.includes('data-action="start-treatment-sheet" data-kind="'+type+'"'),type);
 assert.match(fresh.html,/<h1>Procedures<\/h1>/);assert.doesNotMatch(fresh.html,/class="operations-hub/);
 for(const type of operationsWorksheetTypes)assert.ok(!fresh.html.includes('data-action="start-treatment-sheet" data-kind="'+type+'"'),type+' is only under Operations');
 assert.ok(!fresh.html.includes('id="treatment-worksheet-form"'));assert.deepEqual(fresh.legacyForms,[]);
 const active={id:'active',type:'Treatment worksheet',t:123,data:{Worksheet:'Intubation','Worksheet status':'In progress','Care status':'Not recorded'}};
 const editor=render({active,drafts:{active:{'Tube size (mm ID)':'7.5'}}});
 assert.ok(editor.html.includes('id="treatment-worksheet-form"'));assert.ok(editor.html.includes('name="Tube size (mm ID)"'));
 assert.ok(editor.html.includes('value="7.5"'));assert.ok(!editor.html.includes('class="treatment-quick-grid"'));
 assert.ok(editor.html.includes('Saved on this device'));assert.deepEqual(editor.legacyForms,[]);
 const recovered=render({legacy:{'Airway & breathing':{Details:'Preserved draft'},'Vascular access / procedure':{},Note:{'Clinical note':'Existing note'}}});
 assert.ok(recovered.html.includes('legacy-treatment-drafts'));
 assert.deepEqual(recovered.legacyForms,[{type:'Airway & breathing',continuous:true},{type:'Note',continuous:true}]);
 const operations=render({tab:'Operations'});assert.match(operations.html,/<h1>Operations<\/h1>/);
 for(const kind of operationsWorksheetTypes)assert.equal(operations.html.split('data-action="start-treatment-sheet" data-kind="'+kind+'"').length-1,1,kind);
 assert.doesNotMatch(operations.html,/id="treatment-worksheet-form"|data-kind="Intubation"/);assert.deepEqual(operations.legacyForms,[]);
 const otherTool=render({tab:'Operations',active});assert.match(otherTool.html,/<h1>Operations<\/h1>/);assert.doesNotMatch(otherTool.html,/id="treatment-worksheet-form"/);
 const communication={id:'operations-active',type:'Operations worksheet',t:456,data:{Worksheet:'Communications','Worksheet status':'In progress'}};
 const operationEditor=render({tab:'Operations',active:communication,drafts:{'operations-active':{'Contact / service':'Preserved raw contact'}}});
 assert.match(operationEditor.html,/id="treatment-worksheet-form"/);assert.match(operationEditor.html,/data-tool="operations"/);assert.match(operationEditor.html,/value="Preserved raw contact"/);
 assert.doesNotMatch(operationEditor.html,/procedure-medications|class="operations-hub/);
 const procedureReturn=render({tab:'Management',active:communication});assert.match(procedureReturn.html,/<h1>Procedures<\/h1>/);assert.doesNotMatch(procedureReturn.html,/id="treatment-worksheet-form"|data-action="open-treatment-sheet" data-kind="operations-active"/);
});

test('direct tools retain legacy routing, subsection anchors and selected state',()=>{
 const nav=touchDockHTML('Encounter record','Record','sheet-narrative');
 assert.match(nav,/data-tool="record"[^>]*aria-current="page"/);
 assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);
 assert.equal(dockGroup('Medication calculator'),'Meds');
 assert.equal(dockGroup('Patient weight'),'Meds');
 assert.equal(dockGroup('Reassessment'),'Vitals');
 assert.equal(dockGroup('Management'),'Treat');
 assert.equal(dockGroup('Operations'),'Operations');
 assert.deepEqual(railGroups.find(group=>group.id==='Treat').children,[]);
 assert.deepEqual(railGroups.find(group=>group.id==='Operations').children,[]);
 assert.match(touchDockHTML('Operations'),/data-tool="operations"[^>]*aria-current="page"/);
 const meds=touchDockHTML('Patient weight','Meds');
 assert.match(meds,/data-tool="meds"[^>]*aria-current="page"/);
 assert.match(touchDockHTML('Medication calculator'),/data-tool="meds"[^>]*aria-current="page"/);
 assert.match(touchDockHTML('Reassessment'),/data-tool="assessment"[^>]*aria-current="page"/);
 assert.ok(!meds.includes('data-tab="Medication entry"'));
 for(const route of ['Overview','History','Primary survey','Physical assessment','Investigations','Clinical problems','Narrative','Handoff','Finish details']){
  const dest=sheetDestination(route);assert.ok(workspaceNames.includes(dest.tab));assert.ok(dest.section);
 }
 for(const group of railGroups)for(const [,route,section] of group.children){
  assert.ok(workspaceNames.includes(route),route);
  if(section)assert.ok(app.includes('id="'+section+'"'),section);
 }
 for(const type of ['Run details','Handoff / closure','Debrief'])assert.ok(app.includes("flowEntryHTML('"+type+"',true)"));
});

test('rail exposes the appropriate accessible light or night appearance switch',()=>{
 const light=touchDockHTML('Vitals','','','light'),dark=touchDockHTML('Vitals','','','dark');
 assert.match(light,/data-action="toggle-theme" aria-pressed="false" aria-label="Switch to night mode"/);
 assert.match(light,/>Night mode</);
 assert.match(dark,/data-action="toggle-theme" aria-pressed="true" aria-label="Switch to light mode"/);
 assert.match(dark,/>Light mode</);
 for(const nav of [light,dark])assert.equal((nav.match(/data-action="toggle-theme"/g)||[]).length,1);
});

test('selecting Timeline from its live editor rebuilds the same tab and preserves the saved draft',()=>{
 const x=mount({tab:'Timeline'});x.state.activeRecordId='med-1';x.state.eventDrafts['med-1']={'Actual dose / rate':'1e'};
 x.api.navigate('Timeline');
 assert.equal(x.state.activeRecordId,'');assert.equal(x.state.tab,'Timeline');assert.equal(x.stats.renders,1);
 assert.equal(x.state.eventDrafts['med-1']['Actual dose / rate'],'1e');assert.equal(x.stats.flushRecords,1);assert.equal(x.stats.flushTreatments,1);
 assert.deepEqual(x.routes,['Timeline']);assert.equal(x.writes.length,0);
});

test('the Treatment rail returns to the active sheet and the context return control names the same worksheet',()=>{
 const x=mount({tab:'Vitals'});x.state.activeTreatmentSheet='sheet-1';x.state.worksheetDrafts['sheet-1']={Attempts:[{id:'a1',Time:'2999-01-01T00:00'}]};
 x.api.navigate('Management');assert.equal(x.state.tab,'Management');assert.equal(x.state.activeTreatmentSheet,'sheet-1');assert.equal(x.stats.renders,1);
 x.context.window.scrollY=600;x.api.navigate('Management');assert.equal(x.stats.renders,2);assert.equal(x.context.window.scrollY,0);
 assert.equal(x.state.worksheetDrafts['sheet-1'].Attempts[0].Time,'2999-01-01T00:00');
 const sheet={id:'sheet-1',type:'Treatment worksheet',t:123,data:{Worksheet:'Intubation'}},context={state:{tab:'Vitals'},currentTreatmentWorksheet:()=>sheet,esc:String,clock:String,api:{}};
 runInNewContext(source('contextReturnHTML','compactCPRHTML')+'\napi.render=contextReturnHTML;',context);
 assert.match(context.api.render(),/data-action="open-treatment-sheet" data-kind="sheet-1"/);assert.match(context.api.render(),/Return to Intubation worksheet/);
 context.state.tab='Management';assert.equal(context.api.render(),'');
});

test('active CPR shows one compact status outside Resus and one full control panel inside it',()=>{
 function render(tab,c){
  const root={innerHTML:''},context={
   state:{tab,run:{Mode:'Adult'},end:null,start:1},dictationMount:null,sectionObserver:null,applyTheme:()=>{},railScroll:0,renderedTab:null,
   window:{scrollY:0,scrollTo(){}},viewPositions:new Map(),document:{querySelectorAll:()=>[]},flowOpen:new Set(),expandedLogEvents:new Set(),
   $:selector=>selector==='#app'?root:null,activeCPR:()=>c,effective:()=>[],runTiming:()=>({running:false,started:false}),isResuscitationWorkspace,
   compactContextHTML:()=>'',offlineReady:true,saveMessage:'Saved',clockAlert:false,quickCPRHTML:()=>'<div>Quick controls</div>',
   contextReturnHTML:()=>'',updateReadyHTML:()=>'',tabHTML:()=>'<p>Current sheet</p>',touchDockHTML:()=>'',railExpanded:'',railSection:'',currentTheme:()=> 'light',wake:null,
   wire:()=>{},tick:()=>{},autosave:()=>{},api:{}
  };
  runInNewContext(source('compactCPRHTML','wireMedicationEvents')+source('render','scrollToSheetSection')+'\nrender();',context);return root.innerHTML;
 }
 for(const tab of ['Timeline','Vitals','Diagnostics','Management']){
  const html=render(tab,{active:true,paused:null,cycle:1});
  assert.equal((html.match(/class="compact-cpr"/g)||[]).length,1,tab);assert.doesNotMatch(html,/class="cw-resus-panel"|id="algorithm-panel"/);
 }
 const resus=render('Interventions',{active:true,paused:null,cycle:1});
 assert.equal((resus.match(/class="cw-resus-panel"/g)||[]).length,1);assert.equal((resus.match(/id="algorithm-panel"/g)||[]).length,1);assert.doesNotMatch(resus,/class="compact-cpr"/);
 assert.match(render('Vitals',{active:false,paused:1}),/CPR paused/);
 assert.doesNotMatch(render('Vitals',{active:false,paused:null}),/class="compact-cpr"|class="cw-resus-panel"/);
});

test('successive trend selections keep one delegated listener and render once per change',()=>{
 const listeners=new Set(),variable={value:'heart-rate',matches:selector=>selector.includes('[data-trend-variable]')},unit={value:'beats/min'};
 const container={innerHTML:'',addEventListener(type,handler){if(type==='change')listeners.add(handler);},removeEventListener(type,handler){if(type==='change')listeners.delete(handler);},querySelector:selector=>selector==='[data-trend-variable]'?variable:selector==='[data-trend-unit]'?unit:null};
 let renders=0,saves=0;
 const context={state:{trendsUi:{variable:'heart-rate',unit:'beats/min'}},wireVitalTrends,
  $:selector=>selector==='#sheet-vital-trends'?container:null,document:{querySelectorAll:()=>[]},
  wireRecordEditor:()=>{},wireHandoff:()=>{},wireLinkSearch:()=>{},wireSectionHighlighting:()=>{},wireTimelineControls:()=>{},
  effective:()=>[],clock:String,vitalTrendsHTML:()=>{renders++;return '<p>Updated trend</p>';},serialVitalsHTML:()=>'',autosave:()=>saves++,
  mountDictation:()=>({stop(){},destroy(){}}),dictationMount:null,api:{}};
 runInNewContext(source('wireNewWorkspace','wireLinkSearch')+source('wireNewTrends','wireSectionHighlighting')+'\nwireNewWorkspace();',context);
 assert.equal(listeners.size,1);
 for(let index=0;index<6;index++){
  variable.value=index%2?'spo2':'heart-rate';
  for(const listener of [...listeners])listener({target:variable});
  assert.equal(listeners.size,1,'Changing controls must not add another listener to the same container');
  assert.equal(renders,index+1);assert.equal(saves,index+1);
 }
});
