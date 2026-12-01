import test from 'node:test';
import assert from 'node:assert/strict';
import {extraTreatmentSheetDefinitions,treatmentQuickOptions,treatmentQuickFieldLabels} from '../treatment-catalogue.mjs';
import {treatmentSheetDefinitions,treatmentSheetTypes} from '../treatment-sheet.mjs';

test('procedure catalogue covers every supplied protocol shortcut without duplicate treatment records for familiar aliases',()=>{
 const kinds=treatmentQuickOptions.filter(option=>!option.action).map(option=>option.kind);
 for(const kind of ['Cervical stabilization','Defibrillation','Synchronized cardioversion','Transcutaneous pacing','Intubation','Supraglottic airway','First response evaluate / release','Hemorrhage control','Needle cricothyrotomy','Needle decompression','Noninvasive ventilation','Patient restraint','Tracheostomy tube replacement','Traction splint','Vagal maneuvers','Vascular access'])assert.ok(kinds.includes(kind),kind);
 assert.equal(new Set(kinds).size,kinds.length);
 assert.equal(treatmentQuickOptions.find(option=>option.label==='Endotracheal intubation').kind,'Intubation');
 assert.equal(treatmentQuickOptions.find(option=>option.label==='Extraglottic device').kind,'Supraglottic airway');
 const chest=treatmentQuickOptions.find(option=>option.label==='Needle thoracostomy');
 assert.equal(chest.kind,'Needle decompression');assert.ok(chest.aliases.includes('Chest dart'));
 const medication=treatmentQuickOptions.find(option=>option.label==='Medication administration');
 assert.equal(medication.action,'general-med');assert.equal(medication.kind,'');
});

test('all existing worksheets remain accessible and every quick field belongs to its canonical schema',()=>{
 const definitions={...treatmentSheetDefinitions,...extraTreatmentSheetDefinitions};
 for(const kind of treatmentSheetTypes){
  const definition=definitions[kind];
  assert.ok(treatmentQuickOptions.some(option=>option.kind===kind),kind);
  const fields=definition.sections.flatMap(section=>section.fields),labels=fields.map(field=>field.label);
  assert.equal(new Set(labels).size,labels.length,'Duplicate scalar field in '+kind);
  const quick=treatmentQuickFieldLabels[kind];
  assert.ok(Array.isArray(quick)&&quick.length>=3&&quick.length<=6,'Compact fields for '+kind);
  assert.equal(new Set(quick).size,quick.length);
  for(const label of quick)assert.ok(labels.includes(label),kind+' / '+label);
 }
});

test('new procedure data can begin empty and never supplies care, a setting or a disposition',()=>{
 for(const [kind,definition] of Object.entries(extraTreatmentSheetDefinitions)){
  const fields=definition.sections.flatMap(section=>section.fields);
  assert.ok(fields.some(field=>field.label==='Care status'),kind);
  for(const field of fields){
   assert.ok(!field.required,kind+' / '+field.label+' must allow partial entry');
   if(field.defaultValue!==undefined)assert.equal(field.defaultValue,'Not recorded',kind+' / '+field.label);
   if(field.type==='select'&&field.label!=='Care status')assert.equal(field.options[0],'');
  }
 }
 const release=extraTreatmentSheetDefinitions['First response evaluate / release'].sections.flatMap(section=>section.fields);
 assert.ok(release.some(field=>field.label==='Disposition basis / authorization'));
 assert.equal(release.find(field=>field.label==='Disposition').defaultValue,undefined);
});
