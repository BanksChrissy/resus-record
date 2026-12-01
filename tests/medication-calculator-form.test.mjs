import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {drugs,doseReference,sources,fmt,volumeFor} from '../clinical.mjs';
import {formatMedicationNumber} from '../medication-calculator.mjs';
import {medicationCalculatorSeed,matchingCalculatorSnapshot} from '../medication-calculator-record.mjs';
import {medicationOptions} from '../med-catalog.mjs';
import {medicationWeightValid,medicationName,medicationIdentity,medicationPending,normalizeMedicationRecord,prepareMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes} from '../medication-entry.mjs';

const appSource=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const modalSource=appSource.slice(appSource.indexOf('function currentMedicationWeight('),appSource.indexOf('function medReferences('))+'\n'+appSource.slice(appSource.indexOf('function openMedication('),appSource.indexOf('function openCause('));
const patient={weightKg:'80',weightBasis:'Measured',mode:'Adult'};
const order={medication:'Norepinephrine (Levophed)',delivery:'Infusion',dose:'0.1',doseUnit:'micrograms',perKg:true,timeUnit:'min',concentrationAmount:'4',concentrationUnit:'mg',concentrationVolume:'250'};

// Execute the production modal's event handlers with a minimal form adapter.
// This checks integration semantics, not browser layout or accessibility.
function mount(seed,initialPatient=patient,inline=false,priorDraft={}){
  const saved=[],errors=[],elements={},listeners={},routes=[];
  const form={elements,addEventListener:(type,fn)=>{listeners[type]=fn;}};
  const nodes=Object.fromEntries(['#dose-reference','#med-totals','#volume-reference','#calculator-order-reference'].map(key=>[key,{innerHTML:'',textContent:'',hidden:false}]));
  const copyButton={};
  const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
  const state={run:{Mode:initialPatient.mode,'Weight (kg)':initialPatient.weightKg,'Weight basis':initialPatient.weightBasis},weightDraft:null,medEntryDraft:priorDraft,medEntryStartedAt:0};
  const errorNode={set textContent(value){errors.push(value);}};
  const query=selector=>selector==='#use-dose'?(nodes['#dose-reference'].innerHTML.includes('Copy to ordered dose')?copyButton:null):nodes[selector];
  const context={seed,state,inline,drugs,doseReference,sources,fmt,volumeFor,formatMedicationNumber,matchingCalculatorSnapshot,medicationOptions,medicationWeightValid,medicationName,medicationIdentity,medicationPending,normalizeMedicationRecord,prepareMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes,Number,Object,String,
    $:selector=>selector==='#entry-form'?(inline?null:form):selector==='#med-entry-form'?(inline?form:null):selector==='#med-sheet-error'?errorNode:selector==='#med-sheet-mount'?{querySelector:q=>query(q.replace('#med-inline-','#'))}:query(selector),
    esc:value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;'),
    f,sel:(label,options)=>f(label,'select',options),num:(label,extra={})=>f(label,'number',null,false,extra),area:label=>f(label,'textarea'),
    canRecord:()=>true,effective:()=>[],calculatorPatient:()=>patient,modalContext:{dirty:false},common:()=>'',showDialog:()=>{},showInlineMedication:()=>{},
    FormData:class {entries(){return Object.entries(elements).map(([k,v])=>[k,v.value]);}},autosave:()=>{},toast:()=>{},navigateWorkspace:route=>routes.push(route),append:(type,data,t)=>saved.push({type,data,t,weight:state.run['Weight (kg)'],basis:state.run['Weight basis']}),
    inputField:(definition,value)=>{const label={hidden:false};elements[definition.label]={value:String(value??definition.value??definition.options?.[0]??''),options:definition.options,closest:()=>label};return '';},
    formData:()=>Object.fromEntries(Object.entries(elements).map(([key,input])=>[key,input.value])),
    eventTime:()=>123,updatePatientWeight:(weight,basis)=>{state.run['Weight (kg)']=String(Number(weight));state.run['Weight basis']=basis;},complete:(type,data,t)=>saved.push({type,data,t,weight:state.run['Weight (kg)'],basis:state.run['Weight basis']}),fail:error=>errors.push(error.message)
  };
  runInNewContext(modalSource+'\nopenMedication(seed,inline);',context);
  return {state,routes,form,nodes,saved,errors,copyButton,change:()=>listeners.change(),submit:()=>form.onsubmit({preventDefault(){}})};
}

test('weight and measured/estimated basis are the only required clinical inputs',()=>{
  const app=mount({}, {weightKg:'',weightBasis:'Unknown',mode:'Adult'});
  app.submit();assert.match(app.errors.at(-1),/patient weight/);assert.equal(app.saved.length,0);
  app.form.elements['Patient weight (kg)'].value='72';
  app.submit();assert.match(app.errors.at(-1),/Measured or Estimated/);assert.equal(app.saved.length,0);
  app.form.elements['Patient weight basis'].value='Estimated';
  app.submit();
  assert.equal(app.saved.length,1);assert.equal(app.saved[0].data.Drug,'Not entered');
  assert.equal(app.saved[0].data.Status,'Not entered');assert.equal(app.saved[0].data['Actual dose / rate'],'');
  assert.equal(app.saved[0].data['Details status'],'Pending');assert.equal(app.saved[0].t,123);
  assert.equal(app.saved[0].weight,'72');assert.equal(app.saved[0].basis,'Estimated');
  assert.equal(app.saved[0].data['Weight basis (snapshot)'],'72 kg; Estimated');
  assert.equal(medicationBolusEligible(app.saved[0].data),false);
});
test('calculator handoff can be recorded with unknown or incomplete administration status',()=>{
  const app=mount(medicationCalculatorSeed(order,patient));
  assert.deepEqual(app.saved,[]);
  assert.equal(app.form.elements['Actual dose / rate'].value,'');
  assert.equal(app.form.elements['Administered volume (mL)'].value,'');
  assert.equal(app.form.elements.Route.value,'Select route');
  assert.ok(app.nodes['#calculator-order-reference'].innerHTML.includes('30 mL/hour'));
  app.submit();assert.equal(app.saved[0].data.Status,'Not entered');assert.equal(app.saved[0].data['Details status'],'Pending');
  app.form.elements.Status.value='Administered';app.submit();
  assert.equal(app.saved[1].data.Status,'Administered');assert.equal(app.saved[1].data['Details status'],'Pending');
  assert.equal(medicationBolusEligible(app.saved[1].data),false);
  app.form.elements.Status.value='Ordered';app.submit();
  assert.equal(app.saved[2].data.Status,'Ordered');
  assert.equal(app.saved[2].data['Calculated infusion rate (mL/hour)'],'30');
  assert.equal(app.saved[2].data['Actual dose / rate'],'');
});

test('actual drug-change handler clears old preparation and detaches its calculation',()=>{
  const app=mount(medicationCalculatorSeed(order,patient));
  const fields=app.form.elements;
  fields['Actual dose / rate'].value='30';fields['Administered volume (mL)'].value='10';fields.Status.value='Administered';fields.Route.value='IV';
  fields.Drug.value='Midazolam (Versed)';fields.Drug.onchange();
  for(const key of ['Ordered dose / rate','Actual dose / rate','Concentration','Administered volume (mL)'])assert.equal(fields[key].value,'',key);
  assert.equal(fields.Status.value,'Select status');
  assert.equal(fields.Route.value,'Select route');
  assert.equal(fields['Dose units'].value,'Not entered');
  assert.ok(!app.nodes['#calculator-order-reference'].innerHTML.includes('30 mL/hour'));
  fields.Status.value='Ordered';app.submit();
  assert.equal(app.saved[0].data['Calculated infusion rate (mL/hour)'],undefined);
});

test('editing order concentration removes stale snapshot; copying an existing reference still works',()=>{
  const app=mount(medicationCalculatorSeed(order,patient));
  app.form.elements.Concentration.value='0.032';app.change();
  app.form.elements.Status.value='Ordered';app.submit();
  assert.equal(app.saved[0].data['Calculated infusion rate (mL/hour)'],undefined);
  const reference=mount({Context:'Cardiac arrest',Drug:'Epinephrine'});
  assert.equal(typeof reference.copyButton.onclick,'function');
  reference.copyButton.onclick();
  assert.equal(reference.form.elements['Ordered dose / rate'].value,'1 mg');
  assert.equal(reference.form.elements['Actual dose / rate'].value,'');
  assert.deepEqual(reference.saved,[]);
});

test('weight change invalidates a weight-based calculator snapshot',()=>{
 const app=mount(medicationCalculatorSeed(order,patient));
 app.form.elements['Patient weight (kg)'].value='90';app.form.elements['Patient weight basis'].value='Estimated';app.change();app.submit();
 assert.equal(app.saved[0].data['Calculated infusion rate (mL/hour)'],undefined);
 assert.equal(app.saved[0].data['Weight basis (snapshot)'],'90 kg; Estimated');
});
test('partially known dose details can be saved without units or route',()=>{
 const app=mount({Drug:'Epinephrine',Context:'Cardiac arrest',Status:'Administered',Delivery:'Bolus'});
 app.form.elements['Actual dose / rate'].value='1';app.submit();
 assert.equal(app.saved[0].data['Actual dose / rate'],'1');assert.equal(app.saved[0].data['Dose units'],'Not entered');
 assert.equal(app.saved[0].data.Route,'Not entered');assert.equal(app.saved[0].data['Details status'],'Pending');assert.equal(medicationBolusEligible(app.saved[0].data),false);
 app.form.elements['Dose units'].value='mg';app.form.elements.Route.value='IV';app.submit();
 assert.equal(app.saved[1].data['Details status'],'Added');assert.equal(medicationBolusEligible(app.saved[1].data),true);
});

test('inline medication sheet retains a partial draft across navigation and returns to timeline when recorded',()=>{
 const first=mount({},patient,true);
 first.form.elements.Drug.value='Epinephrine';first.form.elements.Drug.onchange();
 first.form.elements.Status.value='Administered';first.form.elements['Actual dose / rate'].value='1';first.change();
 assert.equal(first.saved.length,0);
 assert.equal(first.state.medEntryDraft.Drug,'Epinephrine');
 assert.equal(first.state.medEntryDraft['Actual dose / rate'],'1');
 const restored=mount({},patient,true,first.state.medEntryDraft);
 assert.equal(restored.form.elements.Drug.value,'Epinephrine');
 assert.equal(restored.form.elements.Status.value,'Administered');
 restored.submit();
 assert.equal(restored.saved.length,1);assert.equal(restored.saved[0].data['Details status'],'Pending');
 assert.equal(restored.saved[0].data['Weight basis (snapshot)'],'80 kg; Measured');
 assert.equal(medicationBolusEligible(restored.saved[0].data),false);
 assert.deepEqual(Object.keys(restored.state.medEntryDraft),[]);assert.equal(restored.state.medEntryStartedAt,0);assert.deepEqual(restored.routes,['Timeline']);
});
