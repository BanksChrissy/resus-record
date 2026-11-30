import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMedicationRecord,normalizeMedicationRecord,medicationWeightValid,medicationPending,medicationBolusEligible,medicationName} from '../medication-entry.mjs';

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
test('entered invalid values are not accepted even in partial records',()=>{
 for(const data of [{'Actual dose / rate':'-1'},{'Actual dose / rate':'0'},{'Actual dose / rate':'NaN'},{'Dose number':'1.5'},{Delivery:'Bolus','Actual dose / rate':'2','Dose units':'mg/min'},{Delivery:'Infusion start','Actual dose / rate':'2','Dose units':'mg'}])assert.throws(()=>prepareMedicationRecord(data,80,'Measured'));
 assert.equal(prepareMedicationRecord({'Actual dose / rate':'2'},80,'Measured')['Details status'],'Pending');
});
