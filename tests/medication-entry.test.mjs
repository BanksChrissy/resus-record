import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMedicationRecord,normalizeMedicationRecord,amendMedicationRecord,medicationWeightValid,medicationPending,medicationBolusEligible,medicationName,medicationIdentity} from '../medication-entry.mjs';
import {medicationCalculatorSeed} from '../medication-calculator-record.mjs';

const bolus={Drug:'Epinephrine',Context:'Cardiac arrest',Status:'Administered',Delivery:'Bolus','Actual dose / rate':'1','Dose units':'mg',Route:'IV'};
test('only valid weight and explicit basis required for a pending medication record',()=>{
 for(const [weight,basis] of [['','Measured'],[0,'Estimated'],[501,'Measured'],[70,'Unknown'],[70,'']])assert.throws(()=>prepareMedicationRecord({},weight,basis),/weight/);
 for(const basis of ['Measured','Estimated']){const d=prepareMedicationRecord({},70,basis);assert.equal(d['Weight basis (snapshot)'],'70 kg; '+basis);assert.equal(d.Status,'Not entered');assert.equal(d.Drug,'Not entered');assert.equal(d['Details status'],'Pending');assert.equal(d['Actual dose / rate'],'');assert.equal(medicationBolusEligible(d),false);}
});
test('pending administered entry stays distinct from unknown status and completes with known details',()=>{
 const first=prepareMedicationRecord({Drug:'Epinephrine',Status:'Administered',Context:'Cardiac arrest',Delivery:'Bolus'},70,'Estimated');
 assert.equal(first.Status,'Administered');assert.equal(medicationPending(first),true);assert.equal(medicationBolusEligible(first),false);
 const amount=normalizeMedicationRecord({...first,'Actual dose / rate':'1'});
 assert.equal(amount['Details status'],'Pending');assert.equal(amount['Weight basis (snapshot)'],'70 kg; Estimated');
 const done=normalizeMedicationRecord({...amount,'Dose units':'mg',Route:'IV'});
 assert.equal(done['Details status'],'Added');assert.equal(medicationBolusEligible(done),true);assert.equal(done['Weight basis (snapshot)'],'70 kg; Estimated');
});
test('totals never include unnamed, unknown-status or incomplete boluses',()=>{
 assert.equal(medicationBolusEligible(bolus),true);
 for(const d of [{...bolus,Drug:'Not entered'},{...bolus,Drug:'Other','Other drug / fluid':''},{...bolus,Status:'Not entered'},{...bolus,Status:'Ordered'},{...bolus,'Actual dose / rate':''},{...bolus,'Actual dose / rate':'Infinity'},{...bolus,'Dose units':'Not entered'},{...bolus,'Dose units':'mg/min'},{...bolus,Route:'Not entered'},{...bolus,Delivery:'Infusion start'}])assert.equal(medicationBolusEligible(d),false);
 assert.equal(medicationName({Drug:'Other','Other drug / fluid':'Example'}),'Example');
});
test('known catalog and arrest-preset aliases compare without changing the recorded formulation',()=>{
 for(const [name,identity] of [['Epinephrine','Epinephrine'],['Epinephrine 1 mg/mL','Epinephrine'],['Epinephrine 0.1 mg/mL','Epinephrine'],['Epinephrine 10 mcg/mL (push-dose)','Epinephrine'],['Amiodarone','Amiodarone'],['Amiodarone (Cordarone)','Amiodarone'],['Lidocaine','Lidocaine'],['Lidocaine, IO analgesia','Lidocaine']]){
  const data=Object.freeze({Drug:name});
  assert.equal(medicationIdentity(data),identity,name);
  assert.equal(data.Drug,name);
 }
 for(const name of ['Lidocaine 2% lubricant','Norepinephrine (Levophed)','Unrecognized epinephrine mixture'])assert.equal(medicationIdentity({Drug:name}),name);
 assert.equal(medicationIdentity({Drug:'Other','Other drug / fluid':'Custom medication'}),'Custom medication');
 assert.equal(medicationIdentity({Drug:'Not entered'}),'');
});
test('identity matching never makes unknown administration status eligible for totals',()=>{
 for(const name of ['Epinephrine 0.1 mg/mL','Amiodarone (Cordarone)','Lidocaine, IO analgesia']){
  const data=prepareMedicationRecord({...bolus,Drug:name,Status:'Not entered'},70,'Measured');
  assert.ok(['Epinephrine','Amiodarone','Lidocaine'].includes(medicationIdentity(data)));
  assert.equal(data.Status,'Not entered');
  assert.equal(medicationBolusEligible(data),false);
  assert.equal(medicationPending(data),true);
  assert.equal(medicationBolusEligible(amendMedicationRecord(data,{Status:'Administered'})),true);
 }
});
test('entered invalid values are not accepted even in partial records',()=>{
 for(const data of [{'Actual dose / rate':'-1'},{'Actual dose / rate':'0'},{'Actual dose / rate':'NaN'},{'Dose number':'1.5'},{Delivery:'Bolus','Actual dose / rate':'2','Dose units':'mg/min'},{Delivery:'Infusion start','Actual dose / rate':'2','Dose units':'mg'}])assert.throws(()=>prepareMedicationRecord(data,80,'Measured'));
 assert.equal(prepareMedicationRecord({'Actual dose / rate':'2'},80,'Measured')['Details status'],'Pending');
});

test('partial amendments keep unknown administration details and the original weight snapshot',()=>{
 const original=Object.freeze(prepareMedicationRecord({Drug:'Midazolam (Versed)'},70,'Estimated'));
 const patch=Object.freeze({'Actual dose / rate':'2','Weight basis (snapshot)':'80 kg; Measured','Details reviewed':'No'});
 const amended=amendMedicationRecord(original,patch);
 assert.equal(amended['Actual dose / rate'],'2');
 assert.equal(amended.Status,'Not entered');
 assert.equal(amended.Route,'Not entered');
 assert.equal(amended.Delivery,'Not entered');
 assert.equal(amended['Dose units'],'Not entered');
 assert.equal(amended['Dose number'],undefined);
 assert.equal(amended['Weight basis (snapshot)'],'70 kg; Estimated');
 assert.equal(amended['Details reviewed'],'Yes');
 assert.equal(amended['Details status'],'Pending');
 assert.equal(medicationBolusEligible(amended),false);
 assert.equal(original['Actual dose / rate'],'');
 assert.equal(original['Details reviewed'],undefined);
 assert.equal(patch['Weight basis (snapshot)'],'80 kg; Measured');
 const done=amendMedicationRecord(amended,{Status:'Administered',Context:'Cause-specific / fluids',Delivery:'Bolus','Dose units':'mg',Route:'IV'});
 assert.equal(done['Details status'],'Added');
 assert.equal(medicationBolusEligible(done),true);
 assert.equal(done['Weight basis (snapshot)'],'70 kg; Estimated');
});

test('amendments retain provenance, response and unrecognized historical fields',()=>{
 const metadata={'Performed by':'AB','Team member ID':'member-1','Team color':'#225577','Team role':'Paramedic','Recorder initials':'CD','Response / reassessment':'Response still being assessed','Time certainty':'Estimated','Entry timing':'Late entry','Reference source':'Existing reference','Reference indication':'Existing indication','Reference calculation':'Original arithmetic','Protocol version':'Original protocol','Historical custom field':'Keep this value'};
 const original=prepareMedicationRecord({...bolus,...metadata},70,'Estimated');
 const amended=amendMedicationRecord(original,{'Actual dose / rate':'0.5'});
 for(const [key,value] of Object.entries(metadata))assert.equal(amended[key],value,key);
 assert.equal(amended['Weight basis (snapshot)'],original['Weight basis (snapshot)']);
 assert.equal(amended['Actual dose / rate'],'0.5');
 const cleared=amendMedicationRecord(amended,{Status:'',Route:'','Actual dose / rate':''});
 assert.equal(cleared.Status,'Not entered');
 assert.equal(cleared.Route,'Not entered');
 assert.equal(cleared['Actual dose / rate'],'');
 assert.equal(cleared['Details status'],'Pending');
 assert.equal(medicationBolusEligible(cleared),false);
});

test('editing a legacy record does not invent a historical weight or require current weight',()=>{
 const amended=amendMedicationRecord({Drug:'Other','Other drug / fluid':'Legacy medication','Historical note':'Retained'},{Details:'Additional known detail','Weight basis (snapshot)':'80 kg; Measured'});
 assert.equal(Object.hasOwn(amended,'Weight basis (snapshot)'),false);
 assert.equal(amended['Historical note'],'Retained');
 assert.equal(amended.Status,'Not entered');
 assert.equal(amended['Actual dose / rate'],'');
 assert.equal(amended['Details status'],'Pending');
});

// Synthetic order calculations exercise the exact persisted output fields from
// the calculator, including preparation and timed-infusion metadata.
function calculatedRecord(delivery='Bolus',overrides={}){
 const patient={weightKg:'20',weightBasis:'Measured',mode:'Pediatric'};
 const seed=medicationCalculatorSeed({medication:'Midazolam (Versed)',delivery,dose:'0.1',doseUnit:'mg',perKg:true,timeUnit:'min',concentrationAmount:'5',concentrationUnit:'mg',concentrationVolume:'1',durationMinutes:'10',orderSource:'Synthetic arithmetic fixture',...overrides},patient);
 const {_calculator,...fields}=seed;
 return {data:prepareMedicationRecord({...fields,..._calculator.data,Status:'Ordered',_calculator,'Preparation note':'Manually recorded preparation note','Reference source':'Original library source','Reference indication':'Original indication','Reference calculation':'Original reference arithmetic',_catalog:{source:'Original library source'}},patient.weightKg,patient.weightBasis),snapshot:_calculator.data};
}

test('actual administration edits and equivalent concentration formatting retain order calculations',()=>{
 for(const delivery of ['Bolus','Infusion','Timed infusion']){
  const {data,snapshot}=calculatedRecord(delivery);
  const before=structuredClone(data);
  const amended=amendMedicationRecord(data,{Status:'Administered','Actual dose / rate':delivery==='Bolus'?'2':'3','Dose units':delivery==='Bolus'?'mg':'mL/hour',Route:'IV','Administered volume (mL)':'0.4',Concentration:'5.000','Response / reassessment':'Known response'});
  for(const [key,value] of Object.entries(snapshot))assert.equal(amended[key],value,delivery+': '+key);
  assert.deepEqual(amended._calculator,data._calculator);
  assert.equal(amended['Reference source'],data['Reference source']);
  assert.equal(amended['Weight basis (snapshot)'],'20 kg; Measured');
  assert.equal(amended.Concentration,'5');
  assert.equal(amended['Details status'],'Added');
  assert.deepEqual(data,before);
 }
});

test('changed calculation inputs detach all saved outputs without erasing entered clinical details',()=>{
 const changes=[{Drug:'Other','Other drug / fluid':'Different medication'},{Context:'Cardiac arrest'},{Delivery:'Infusion stop'},{'Ordered dose / rate':'0.2 mg/kg'},{Concentration:'10'},{Concentration:''},{'Concentration units':'micrograms/mL'}];
 for(const delivery of ['Bolus','Infusion','Timed infusion']){
  const {data,snapshot}=calculatedRecord(delivery);
  const before=structuredClone(data);
  for(const patch of changes){
   const amended=amendMedicationRecord(data,{...patch,'Response / reassessment':'Retain this observation'});
   for(const key of Object.keys(snapshot))assert.equal(Object.hasOwn(amended,key),false,delivery+': '+JSON.stringify(patch)+': '+key);
   assert.equal(Object.hasOwn(amended,'_calculator'),false);
   assert.equal(amended['Preparation note'],'Manually recorded preparation note');
   assert.equal(amended['Response / reassessment'],'Retain this observation');
   assert.equal(amended['Weight basis (snapshot)'],'20 kg; Measured');
   assert.equal(amended['Ordered dose / rate'],patch['Ordered dose / rate']??data['Ordered dose / rate']);
   assert.equal(amended.Concentration,patch.Concentration??data.Concentration);
   assert.equal(amended.Status,'Ordered');
   assert.equal(amended['Actual dose / rate'],'');
  }
  assert.deepEqual(data,before);
 }
});

test('reference provenance detaches only when medication identity or context changes',()=>{
 const {data}=calculatedRecord('Bolus',{medication:'Other medication',customMedication:'Original custom drug'});
 for(const patch of [{Drug:'Midazolam (Versed)'},{'Other drug / fluid':'Different custom drug'},{Context:'Cardiac arrest'}]){
  const amended=amendMedicationRecord(data,patch);
  for(const key of ['Reference source','Reference indication','Reference calculation','_catalog','Calculation version','_calculator'])assert.equal(Object.hasOwn(amended,key),false,key);
  assert.equal(amended['Protocol version'],data['Protocol version']);
 }
 const changedOrder=amendMedicationRecord(data,{'Ordered dose / rate':'Different entered order'});
 for(const key of ['Reference source','Reference indication','Reference calculation','_catalog'])assert.deepEqual(changedOrder[key],data[key],key);
 assert.equal(Object.hasOwn(changedOrder,'Calculation version'),false);
});
