import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {drugs,fmt,validWeight} from '../clinical.mjs';
import {medicationCatalog,medicationOptions,medicationReferences} from '../med-catalog.mjs';
import {medicationWeightValid,medicationName,medicationIdentity,medicationPending,prepareMedicationRecord,amendMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes} from '../medication-entry.mjs';

const appSource=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
function section(first,next){
 const start=appSource.indexOf('function '+first+'('),end=appSource.indexOf('function '+next+'(',start+1);
 assert.ok(start>=0&&end>start,'Production functions '+first+' through '+next+' are available');
 return appSource.slice(start,end);
}
const production=[
 section('updatePatientWeight','calculatorPatient'),section('currentMedicationWeight','medReferences'),
 section('medicationCardReceipt','weightDosePreview'),section('recordMedicationCard','wireMedicationSearch'),
 section('effective','activeCPR'),section('append','startRun'),section('closeDialog','showDialog'),
 section('openMedicationEvent','openCause'),section('eventLabel','action')
].join('\n');

// Run the production card, timeline, form, append and correction handlers. The
// adapter supplies form controls only; it does not simulate layout or IndexedDB.
function mount({weight='80',basis='Measured',events=[],doseDrafts={},start=1,tab='Patient weight'}={}){
 let clock=600000,nextId=0;
 const routes=[],messages=[],errors=[],dialogs=[],referenceCalls=[],elements={},listeners={};
 const stats={renders:0,refreshes:0,saves:0,focused:0};
 const state={run:{Mode:'Adult','Weight (kg)':weight,'Weight basis':basis,'Recorder initials':'RC'},events:structuredClone(events),team:[{id:'member',name:'Current team name',color:'#00796B',role:'Clinician'}],activeActor:'member',weightDraft:null,doseDrafts:structuredClone(doseDrafts),start,end:null,tab,medLibraryQuery:'fent',quickEvent:null};
 const form={elements,addEventListener:(type,fn)=>{listeners[type]=fn;}};
 const dialog={open:false,close(){this.open=false;}};
 const nodes={
  '#entry-form':form,'#dialog':dialog,'#med-library-receipt':{innerHTML:''},
  '#patient-weight-kg':{focus(){stats.focused++;}},
  '#med-event-reference':{innerHTML:''},'#med-event-totals':{textContent:''},'#med-event-correction':{}
 };
 const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
 const context={
  state,drugs,fmt,validWeight,medicationCatalog,medicationOptions,medicationWeightValid,medicationName,medicationIdentity,medicationPending,prepareMedicationRecord,amendMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes,
  medicationReferences:(...args)=>{referenceCalls.push(args);return medicationReferences(...args);},
  storageReady:true,storageConflict:false,saveMessage:'Saved',modalContext:null,quickTaps:new Map(),expandedLogEvents:new Set(),
  Date:{now:()=>clock},crypto:{randomUUID:()=>String(++nextId)},
  $:selector=>nodes[selector],esc:value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),clock:value=>String(value),
  f,sel:(label,options)=>f(label,'select',options),num:(label,extra={})=>f(label,'number',null,false,extra),area:label=>f(label,'textarea'),
  inputField:(definition,value)=>{
   const label={hidden:false},raw=String(value??'');
   elements[definition.label]={value:definition.options?(definition.options.includes(raw)?raw:definition.options[0]):raw,closest:()=>label};
   return '';
  },
  performerControl:selected=>{elements['Team member']={value:selected};return '';},
  formData:()=>Object.fromEntries(Object.entries(elements).map(([name,control])=>[name,control.value])),
  showDialog:(title,html,submit)=>{dialogs.push({title,html,submit});dialog.open=true;context.modalContext={dirty:false};},
  navigateWorkspace:route=>{routes.push(route);state.tab=route;},
  render:()=>{stats.renders++;},refreshTouchChrome:()=>{stats.refreshes++;},autosave:()=>{stats.saves++;},requestWake:()=>{},
  toast:message=>messages.push(message),fail:error=>errors.push(error.message),confirm:()=>true,
  eventTitle:entry=>entry.type,actorBadge:()=>'',openCorrection:()=>{},api:{}
 };
 runInNewContext(production+'\napi={record:recordMedicationCard,open:openMedicationEvent,close:closeDialog,list:listHTML,wire:wireMedicationEvents,effective};',context);
 return {state,routes,messages,errors,dialogs,referenceCalls,form,dialog,nodes,stats,api:context.api,
  advance:ms=>{clock+=ms;},change:()=>{context.modalContext.dirty=true;listeners.input?.();},
  submit:()=>form.onsubmit({preventDefault(){}})};
}

function recordedMedication(overrides={}){
 return {id:'original',type:'Medication',t:1234,entered:1234,mode:'Adult',weight:'62',weightBasis:'Measured',
  data:{...prepareMedicationRecord({Drug:'Fentanyl','Response / reassessment':'Response observed','Time certainty':'Actual'},62,'Measured'),'Performed by':'Original performer','Team member ID':'member','Team color':'#2459A6','Team role':'Medic','Recorder initials':'OR'},...overrides};
}

test('missing or invalid weight adds no event and directs the user to library setup',()=>{
 for(const [weight,basis] of [['','Measured'],['0','Measured'],['-1','Measured'],['501','Measured'],['bad','Measured'],['80','Unknown'],['80','']]){
  const app=mount({weight,basis,start:null,tab:'Timeline'});
  assert.equal(app.api.record('Fentanyl'),false);
  assert.equal(app.state.events.length,0);assert.equal(app.state.start,null);
  assert.equal(app.state.tab,'Patient weight');assert.deepEqual(app.routes,['Patient weight']);
  assert.equal(app.dialogs.length,0);assert.equal(app.stats.focused,1);
 }
});

test('a card adds exactly one pending named event without opening a form or losing library search',()=>{
 const app=mount(),entry=app.api.record('Fentanyl');
 assert.equal(app.state.events.length,1);assert.equal(entry.type,'Medication');assert.equal(entry.data.Drug,'Fentanyl');
 assert.equal(entry.t,600000);assert.equal(entry.weight,'80');assert.equal(entry.weightBasis,'Measured');
 assert.equal(entry.data['Weight basis (snapshot)'],'80 kg; Measured');assert.equal(entry.data['Details status'],'Pending');
 for(const key of ['Status','Delivery','Context','Route','Dose units'])assert.equal(entry.data[key],'Not entered',key);
 assert.equal(entry.data['Actual dose / rate'],'');assert.equal(medicationBolusEligible(entry.data),false);
 assert.equal(app.dialogs.length,0);assert.equal(app.stats.renders,0);assert.equal(app.state.tab,'Patient weight');
 assert.equal(app.state.medLibraryQuery,'fent');assert.deepEqual(app.routes,[]);assert.equal(app.state.quickEvent,entry.id);
 assert.ok(app.stats.saves>0);assert.match(app.nodes['#med-library-receipt'].innerHTML,/Fentanyl added/);
});

test('rapid duplicate taps are guarded while deliberate repeats and other cards remain available',()=>{
 const app=mount();assert.ok(app.api.record('Fentanyl'));assert.equal(app.api.record('Fentanyl'),false);
 app.advance(699);assert.equal(app.api.record('Fentanyl'),false);assert.equal(app.state.events.length,1);
 assert.ok(app.api.record('Albuterol'));app.advance(1);assert.ok(app.api.record('Fentanyl'));
 assert.equal(app.state.events.filter(e=>e.type==='Medication'&&e.data.Drug==='Fentanyl').length,2);
 assert.equal(app.state.events.filter(e=>e.data.Drug==='Albuterol').length,1);
});

test('selecting the timeline medication row opens the full form without writing an event',()=>{
 const app=mount({events:[recordedMedication()]});
 const html=app.api.list(),ids=[...html.matchAll(/data-edit-med="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(ids,['original']);assert.ok(!html.includes('<form'));
 const buttons=ids.map(id=>({dataset:{editMed:id}}));
 app.api.wire({querySelectorAll:selector=>{assert.equal(selector,'[data-edit-med]');return buttons;}});
 buttons[0].onclick();
 assert.equal(app.state.tab,'Timeline');assert.equal(app.dialogs.at(-1).title,'Medication event');
 for(const field of ['Drug','Status','Actual dose / rate','Route','Ordered dose / rate','Response / reassessment','Details'])assert.ok(app.form.elements[field],field);
 assert.equal(app.form.elements['Dose number'].value,'');assert.equal(app.state.events.length,1);
 assert.equal(app.dialog.open,true);assert.match(app.dialogs.at(-1).html,/62 kg; Measured/);
});

test('timeline Save appends a correction and preserves original time, weight, response and attribution',()=>{
 const original=recordedMedication(),before=JSON.stringify(original),app=mount({weight:'120',basis:'Estimated',events:[original]});
 app.api.open('original');
 Object.assign(app.form.elements.Status,{value:'Administered'});app.form.elements.Context.value='Cause-specific / fluids';
 app.form.elements.Delivery.value='Bolus';app.form.elements['Actual dose / rate'].value='50';
 app.form.elements['Dose units'].value='micrograms';app.form.elements.Route.value='IV';
 app.change();app.submit();assert.deepEqual(app.errors,[]);
 assert.equal(app.state.events.length,2);assert.equal(app.state.events.filter(e=>e.type==='Medication').length,1);
 const correction=app.state.events.at(-1),updated=app.api.effective().find(e=>e.id==='original');
 assert.equal(correction.type,'Correction');assert.equal(correction.target,'original');assert.equal(correction.correctedTime,original.t);
 assert.equal(updated.t,original.t);assert.equal(updated.weight,'62');assert.equal(updated.weightBasis,'Measured');
 assert.equal(updated.data['Weight basis (snapshot)'],'62 kg; Measured');assert.equal(updated.data['Actual dose / rate'],'50');
 assert.equal(updated.data['Response / reassessment'],'Response observed');assert.equal(updated.data['Performed by'],'Original performer');
 assert.equal(updated.data['Team color'],'#2459A6');assert.equal(updated.data['Details status'],'Added');
 assert.equal(medicationBolusEligible(updated.data),true);assert.equal(app.state.run['Weight (kg)'],'120');
 assert.equal(app.state.run['Weight basis'],'Estimated');assert.equal(JSON.stringify(app.state.events[0]),before);
 assert.ok(app.referenceCalls.every(([,mode,weight,basis])=>mode==='Adult'&&weight==='62'&&basis==='Measured'));
 assert.equal(app.dialog.open,false);
});

test('opening and cancelling medication details makes no writes or changes to the original entry',()=>{
 const app=mount({events:[recordedMedication()]}),before=JSON.stringify(app.state.events);
 app.api.open('original');app.form.elements['Actual dose / rate'].value='25';app.change();app.api.close();
 assert.equal(app.dialog.open,false);assert.equal(JSON.stringify(app.state.events),before);
 app.api.open('missing');assert.equal(app.dialogs.length,1);assert.equal(JSON.stringify(app.state.events),before);
});

test('legacy dose drafts restore into the timeline form and survive cancel or invalid Save',()=>{
 const drafts={original:{amount:'25',units:'micrograms',route:'IM'},another:{amount:'1',units:'mg',route:'IO'}};
 const app=mount({events:[recordedMedication()],doseDrafts:drafts});app.api.open('original');
 assert.equal(app.form.elements['Actual dose / rate'].value,'25');assert.equal(app.form.elements['Dose units'].value,'micrograms');
 assert.equal(app.form.elements.Route.value,'IM');assert.match(app.dialogs.at(-1).html,/unsaved dose and route draft has been restored/);
 app.api.close();assert.deepEqual(app.state.doseDrafts,drafts);assert.equal(app.state.events.length,1);
 app.api.open('original');app.form.elements['Actual dose / rate'].value='-1';app.submit();
 assert.match(app.errors.at(-1),/valid positive actual dose/);assert.deepEqual(app.state.doseDrafts,drafts);assert.equal(app.state.events.length,1);
 app.form.elements['Actual dose / rate'].value='25';app.submit();
 assert.equal(app.state.doseDrafts.original,undefined);assert.deepEqual(app.state.doseDrafts.another,drafts.another);
 const updated=app.api.effective()[0];assert.equal(updated.data['Actual dose / rate'],'25');assert.equal(updated.data.Route,'IM');
 assert.equal(updated.data.Status,'Not entered');assert.equal(updated.data['Details status'],'Pending');
 assert.equal(app.state.events.filter(e=>e.type==='Medication').length,1);assert.equal(app.state.events.at(-1).type,'Correction');
});
