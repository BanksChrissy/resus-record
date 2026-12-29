import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsWorksheetTypes} from '../treatment-sheet.mjs';
import {procedureMedicationGroups} from '../procedure-medications.mjs';
import {effectiveEvents} from '../encounter-workflow.mjs';
import {agencyTopicsForWorksheet,agencyTopicsForEncounter,agencyTopicsForDisposition,isAgencyMedication} from '../agency-context.mjs';

const worksheet=(Worksheet,fields={})=>({type:'Operations worksheet',data:{Worksheet,...fields}});
const medication=(Drug,Status)=>({type:'Medication',data:{Drug,Status}});

test('every operations worksheet links relevant study topics without mutating shared lists',()=>{
 for(const kind of operationsWorksheetTypes)assert.ok(agencyTopicsForWorksheet(kind).length,kind);
 const topics=agencyTopicsForWorksheet('DNR / POLST');
 assert.equal(topics[0],'directive');
 topics.pop();
 assert.deepEqual(agencyTopicsForWorksheet('DNR / POLST'),['directive','direction']);
 assert.equal(agencyTopicsForWorksheet('Intubation')[0],'airway');
 assert.equal(agencyTopicsForWorksheet('Patient restraint')[0],'restraint');
 for(const kind of ['Note','__proto__',undefined])assert.deepEqual(agencyTopicsForWorksheet(kind),[]);
});

test('medication examples recognize exact drug and brand names but ignore unrelated fields',()=>{
 for(const group of procedureMedicationGroups('Intubation')){
  for(const Drug of group.drugs)assert.ok(isAgencyMedication({Drug}),Drug);
 }
 for(const name of [' dILAUDID ','Ativan','Morphine','Versed','Valium','Ketalar','Zemuron']){
  assert.ok(isAgencyMedication({Drug:'Other','Other drug / fluid':name}),name);
 }
 for(const data of [null,{Drug:'Epinephrine','Other drug / fluid':'Fentanyl'},{Drug:'Other','Other drug / fluid':'Fentanyl withheld'},{Drug:['Fentanyl']}]){
  assert.equal(isAgencyMedication(data),false);
 }
 for(const status of ['Ordered','Withheld','Not entered',undefined])assert.deepEqual(agencyTopicsForEncounter([medication('Fentanyl',status)]),[]);
 assert.deepEqual(agencyTopicsForEncounter([medication('Fentanyl','Prepared'),medication('Diazepam (Valium)','Administered')]),['controlled','waste']);
});

test('refusal, transfer and cancellation use explicit choices on the relevant worksheet only',()=>{
 const release=Disposition=>({type:'Treatment worksheet',data:{Worksheet:'First response evaluate / release',Disposition}});
 assert.equal(agencyTopicsForEncounter([release('Refusal documented')])[0],'refusal');
 assert.equal(agencyTopicsForEncounter([release('Transported by another unit')])[0],'transfer');
 for(const value of ['Remained at scene','Release documented',undefined])assert.ok(!agencyTopicsForEncounter([release(value)]).includes('refusal'));
 assert.deepEqual(agencyTopicsForEncounter([worksheet('Inter-facility transfer',{'Transfer status':'Cancelled'})]),['transfer','cancel','chart']);
 assert.deepEqual(agencyTopicsForEncounter([{type:'Lab / investigation',data:{'Investigation status':'Cancelled'}},{type:'Note',data:{'Clinical note':'Refusal documented',Drug:'Fentanyl'}}]),[]);
 assert.ok(agencyTopicsForEncounter([worksheet('Policy variance / medical control',{Situation:'Documentation / equipment issue'})]).includes('equipment'));
});

test('disposition previews and effective records agree, without reading narratives or inferring a refusal',()=>{
 for(const Outcome of ['Encounter completed','Other disposition'])assert.deepEqual(agencyTopicsForDisposition({Outcome}),['chart']);
 for(const Outcome of ['Select outcome','Encounter ongoing',undefined])assert.deepEqual(agencyTopicsForDisposition({Outcome}),[]);
 const data=Object.freeze({Outcome:'Transferred for further care',get Destination(){throw Error('unrelated field read');}});
 const events=Object.freeze([{type:'Handoff / closure',data},{type:'Run closed',data}]);
 assert.deepEqual(agencyTopicsForDisposition(data),['transfer','signatures','chart']);
 assert.deepEqual(agencyTopicsForEncounter(events),agencyTopicsForDisposition(data));
 const corrected=effectiveEvents([{...medication('Morphine','Administered'),id:'a',t:1},{type:'Correction',target:'a',replacement:{Drug:'Morphine',Status:'Withheld'}}]);
 assert.deepEqual(agencyTopicsForEncounter([...corrected,{...worksheet('DNR / POLST'),voided:true}]),[]);
});
