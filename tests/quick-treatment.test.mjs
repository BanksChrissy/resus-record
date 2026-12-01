import test from 'node:test';
import assert from 'node:assert/strict';
import {treatmentSheetTypes,treatmentWorksheetFields,treatmentWorksheetRows,treatmentWorksheetHasDetails,initializeTreatmentWorksheetRows,normalizeTreatmentWorksheet,treatmentWorksheetHTML} from '../treatment-sheet.mjs';

test('every quick sheet retains each field once and keeps secondary details collapsed',()=>{
 for(const kind of treatmentSheetTypes){
  const data=initializeTreatmentWorksheetRows(kind,normalizeTreatmentWorksheet(kind),{id:'initial-row'}),event={id:'sheet',t:1000,data};
  assert.equal(treatmentWorksheetHasDetails(kind,data),false,kind);
  const quick=treatmentWorksheetHTML({kind,data,event,view:'quick'}),full=treatmentWorksheetHTML({kind,data,event,view:'full'});
  assert.match(quick,/data-view="quick"/);assert.match(quick,/data-action="quick-treatment-done"/);
  assert.match(quick,/<details class="worksheet-more worksheet-quick-more" >/);
  assert.doesNotMatch(quick,/<nav class="worksheet-tabs"/);assert.match(full,/<nav class="worksheet-tabs"/);
  for(const field of treatmentWorksheetFields(kind)){
   const name=field.label.replaceAll('&','&amp;').replaceAll('"','&quot;');
   assert.equal(quick.split('name="'+name+'"').length-1,1,kind+' '+field.label);
  }
  for(const schema of treatmentWorksheetRows(kind))for(const row of data[schema.key]||[])assert.deepEqual(row,{id:'initial-row'});
 }
});

test('quick serial treatment shows its result once while earlier scalar results remain editable',()=>{
 for(const [kind,legacy] of [['Vascular access','Access result'],['Procedure','Procedure result']]){
  const data=initializeTreatmentWorksheetRows(kind,normalizeTreatmentWorksheet(kind),{id:'attempt'});
  const html=treatmentWorksheetHTML({kind,data,event:{id:'sheet',t:1000},view:'quick'}),more=html.indexOf('worksheet-quick-more');
  assert.ok(html.indexOf('name="'+legacy+'"')>more);
  assert.ok(html.indexOf('name="Attempts[attempt][Result]"')<more);
 }
});
