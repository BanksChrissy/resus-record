import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {VITAL_NUMBERS,GCS_CHOICES,RASS_CHOICES,gcsTotal,normalizeVitals} from '../clinical.mjs';
import {touchDockHTML,dockGroup,railGroups,sheetDestination} from '../touch-flow.mjs';
import {workspaceNames} from '../workstation.mjs';
const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../sheet-flow.css',import.meta.url),'utf8');
const vitalsSource=app.slice(app.indexOf('const vitalShort='),app.indexOf('function narrativeHTML('))+
 app.slice(app.indexOf('let vitalsEdit=null;'),app.indexOf('function assessmentVitals('));
const event=(id,t,data)=>({id,type:'Vitals',t,entered:t,data});
function mount({events=[],draft={},edit=null}={}){
 const state={run:{Mode:'Adult','Recorder initials':'AB'},vitalsDraft:draft,end:null};
 const writes=[],routes=[],messages=[];
 const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
 const context={state,VITAL_NUMBERS,GCS_CHOICES,RASS_CHOICES,gcsTotal,normalizeVitals,
  f,sel:(l,o)=>f(l,'select',o),num:(l,extra)=>f(l,'number',null,false,extra),area:l=>f(l,'textarea'),
  inputField:(def,v)=>'<label><span>'+def.label+'</span><input name="'+def.label+'" value="'+(v??'')+'"></label>',
  esc:v=>String(v??''),clock:t=>String(t),effective:()=>events,canRecord:()=>true,
  append:(type,data,t,extra,refresh)=>{writes.push({type,data,t,...extra,refresh});return {id:'new'};},
  toast:v=>messages.push(v),navigateWorkspace:v=>routes.push(v),closeFlowSheet:()=>{},autosave:()=>{},
  edit,api:{}
 };
 runInNewContext(vitalsSource+'\nvitalsEdit=edit;api.html=vitalsHTML;api.record=recordVitals;api.edit=()=>vitalsEdit;',context);
 return {state,writes,routes,messages,api:context.api};
}
test('right rail opens eight direct clinical destinations without permanent vital strip',()=>{
 const nav=touchDockHTML('Timeline');
 assert.equal((nav.match(/data-rail-parent=/g)||[]).length,8);assert.ok(!nav.includes('data-action="flow-more"'));
 assert.match(nav,/flow-dock flow-rail/);
 for(const route of ['Timeline','Diagnostics','Vitals','Patient weight','Management','Reassessment','Encounter record','Interventions']){
  assert.ok(workspaceNames.includes(route));assert.ok(nav.includes('data-tab="'+route+'"'));
 }
 assert.match(nav,/data-tab="Patient weight" data-rail-parent="Meds"/);
 assert.ok(!nav.includes('data-tab="Medication entry"'));
 assert.ok(!nav.includes('Record med'));
 assert.equal(dockGroup('Medication entry'),'Meds');
 assert.match(css,/nav\.flow-dock\.flow-rail\{[^}]*right:0;top:0;bottom:0;[^}]*flex-direction:column/);
 assert.ok(!app.includes('id="flow-vitals"'));
 assert.ok(!app.includes('data-vitals-pane'));
});
test('every clinical vital field appears once on a continuous sheet',()=>{
 const x=mount({draft:{'Heart rate (beats/min)':'95','Respiratory rate (breaths/min)':'22'}}),html=x.api.html();
 for(const k of [...VITAL_NUMBERS,...Object.keys(GCS_CHOICES),'RASS','Pupils','NIHSS total','RACE total','Blood glucose','Glucose units','Orientation (A&O)','Alertness','Skin / perfusion','Oxygen device','Measurement source','Details','Measured at (optional)']){
  assert.equal(html.split('name="'+k+'"').length-1,1,k);
 }
 assert.equal((html.match(/<form /g)||[]).length,1);
 assert.match(html,/Record vitals/);assert.ok(html.includes('name="Heart rate (beats/min)" value="95"'));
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
test('continuous assessment and treatment sheets retain explicit section submissions',()=>{
 const assessment=app.slice(app.indexOf('function assessmentSheetHTML('),app.indexOf('function treatmentSheetHTML('));
 for(const name of ['Primary survey','Patient history','Lab / investigation','Clinical problem'])assert.ok(assessment.includes("flowEntryHTML('"+name+"',true)"),name);
 const treatment=app.slice(app.indexOf('function treatmentSheetHTML('),app.indexOf('function reassessmentSheetHTML('));
 for(const name of ['Airway & breathing','Vascular access / procedure','Management plan','Note'])assert.ok(treatment.includes("flowEntryHTML('"+name+"',true)"),name);
 assert.ok(app.includes('id="med-entry-form"'));assert.ok(app.includes('state.medEntryDraft=read()'));
 assert.ok(app.includes("state.medEntryStartedAt=0;navigateWorkspace('Timeline')"));
});

test('nested rail exposes all former More destinations and existing worksheet anchors',()=>{
 const nav=touchDockHTML('Encounter record','Record','sheet-narrative');
 assert.match(nav,/data-rail-parent="Record"[^>]*aria-expanded="true"/);
 assert.match(nav,/data-sheet-section="sheet-narrative"[^>]*aria-current="location"/);
 assert.equal(dockGroup('Medication calculator'),'Meds');
 assert.equal(dockGroup('Patient weight'),'Meds');
 const meds=touchDockHTML('Patient weight','Meds');
 assert.match(meds,/data-rail-parent="Meds"[^>]*aria-current="page"[^>]*aria-expanded="true"/);
 assert.match(meds,/data-tab="Patient weight" data-sheet-section="" data-rail-child="Meds" aria-current="location"/);
 assert.ok(meds.includes('Weight / library'));assert.ok(meds.includes('Dose calculator'));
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
