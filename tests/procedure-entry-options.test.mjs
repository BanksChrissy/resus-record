import test from 'node:test';
import assert from 'node:assert/strict';
import {procedureEntryFields} from '../procedure-entry-options.mjs';
import {recordEditorHTML,recordFieldHTML,validateRecordNumbers,focusField} from '../record-editor.mjs';
import {toggleTreatmentChoice} from '../treatment-controls.mjs';
import {shockReference} from '../clinical.mjs';

test('unselected electrical therapy shows no pacing instruction or energy reference',()=>{
 for(const mode of ['Adult','Pediatric'])for(const therapy of ['',undefined,null,'Unrecognized']){
  assert.equal(shockReference(mode,80,therapy,1,360),'Choose the electrical therapy to show its reference.');
 }
 assert.match(shockReference('Adult',80,'Pacing',1,360),/electrical AND mechanical capture/);
});

test('quick electrical entries gain tap choices without adding values or changing validation',()=>{
 const definitions=Object.freeze([
  Object.freeze({label:'Therapy',type:'select',options:['Defibrillation','Synchronized cardioversion','Pacing']}),
  Object.freeze({label:'Energy actually delivered (J)',type:'number',min:1}),
  Object.freeze({label:'Pacing current (mA)',type:'number',min:0})
 ]);
 const fields=procedureEntryFields('Electrical therapy',definitions);
 assert.deepEqual(fields[0].options,definitions[0].options);
 assert.deepEqual(fields[0].choices,definitions[0].options);
 assert.equal(fields[1].min,1);
 assert.equal(fields[1].value,undefined);
 const html=fields.map(field=>recordFieldHTML(field,'')).join('');
 assert.doesNotMatch(html,/aria-pressed="true"/);
 assert.match(html,/name="Energy actually delivered \(J\)"[^>]*value=""/);
 assert.match(html,/data-treatment-option="200"/);
 assert.equal(validateRecordNumbers(fields,{'Energy actually delivered (J)':'175'})['Energy actually delivered (J)'],'175');
 assert.throws(()=>validateRecordNumbers(fields,{'Energy actually delivered (J)':'1e'}),error=>error.field==='Energy actually delivered (J)');
 assert.equal(definitions[1].presets,undefined);
});

test('legacy airway custom wording survives tile selection and scalar record rendering',()=>{
 const definitions=[{label:'Confirmation / subsequent reassessment',type:'textarea'}];
 const [field]=procedureEntryFields('Airway & breathing',definitions);
 const original='Existing note: reassessment delayed <review>';
 const selected=toggleTreatmentChoice(original,'Continuous waveform capnography',field.choices,{multiple:true});
 assert.ok(selected.includes(original));
 assert.equal(toggleTreatmentChoice(selected,'Continuous waveform capnography',field.choices,{multiple:true}),original);
 const html=recordFieldHTML(field,selected);
 assert.match(html,/data-treatment-choice="multiple"/);
 assert.match(html,/Continuous waveform capnography/);
 assert.match(html,/Existing note: reassessment delayed &lt;review&gt;/);
 assert.match(html,/<details class="treatment-choice-custom" open/);
});

test('unrelated records retain their existing fields and medication return labels are escaped',()=>{
 const definitions=[{label:'Narrative',type:'textarea'}];
 assert.equal(procedureEntryFields('Narrative',definitions),definitions);
 const entry={id:'med',t:1,type:'Medication',data:{Drug:'Fentanyl',Status:'Not entered'}};
 const html=recordEditorHTML({entry,values:entry.data,definitions,records:[],clock:String,returnLabel:'Return to <Intubation>'});
 assert.match(html,/data-action="close-record-editor">Return to &lt;Intubation&gt;/);
 assert.match(html,/Recorded 1/);
 assert.equal(entry.data.Status,'Not entered');
});

test('validation focuses a visible choice button when the submitted value is hidden',()=>{
 let focused=false,scrolled=false;
 const detail={tagName:'DETAILS',open:false,parentElement:null};
 const button={parentElement:detail,focus(){focused=true;},scrollIntoView(){scrolled=true;}};
 const control={name:'Therapy',type:'hidden',closest:()=>({querySelector:()=>button})};
 const form={querySelectorAll:()=>[control]};detail.parentElement=form;
 focusField(form,'Therapy');
 assert.equal(detail.open,true);
 assert.equal(focused,true);
 assert.equal(scrolled,true);
});
