import test from 'node:test';
import assert from 'node:assert/strict';
import {treatmentChoiceState,toggleTreatmentChoice,treatmentChoiceControlHTML,wireTreatmentChoiceControls,updateTreatmentChoiceControls} from '../treatment-controls.mjs';
import {treatmentWorksheetFields,treatmentWorksheetRows,treatmentWorksheetHTML,normalizeTreatmentWorksheet,readTreatmentWorksheetForm} from '../treatment-sheet.mjs';

class Node{
 constructor(data={}){this.dataset=data;this.attributes={};this.handlers={};this.value='';this.disabled=false;this.ownerDocument={defaultView:{Event}};}
 addEventListener(type,handler){(this.handlers[type]||=[]).push(handler);}
 removeEventListener(type,handler){this.handlers[type]=(this.handlers[type]||[]).filter(item=>item!==handler);}
 setAttribute(name,value){this.attributes[name]=String(value);}
 fire(type,event={}){for(const handler of this.handlers[type]||[])handler(event);if(event.bubbles)this.parent?.fire(type,event);}
 dispatchEvent(event){this.fire(event.type,event);return true;}
 querySelector(selector){return this.nodes?.[selector]||null;}
 querySelectorAll(selector){return this.lists?.[selector]||[];}
}
function fixture({mode='multiple',value='',options=['One','Two','Three'],disabled=false}={}){
 const root=new Node(),control=new Node({treatmentChoice:mode}),input=new Node(),selection=new Node(),clear=new Node();
 const buttons=options.map(option=>new Node({treatmentOption:option}));
 input.value=value;input.disabled=disabled;input.parent=control;control.parent=root;
 control.nodes={'[data-treatment-value]':input,'[data-treatment-selection]':selection,'[data-treatment-clear]':clear};
 control.lists={'[data-treatment-option]':buttons};root.lists={'[data-treatment-choice]':[control]};
 const recorded=[];root.addEventListener('input',()=>recorded.push(input.value));
 const controller=wireTreatmentChoiceControls(root);
 return {root,control,input,selection,clear,buttons,recorded,controller,tap:option=>buttons.find(button=>button.dataset.treatmentOption===option).fire('click')};
}

test('choice controls preserve blank, custom and semicolon-delimited legacy fields without inferred choices',()=>{
 assert.deepEqual(treatmentChoiceState('', ['One','Two'],{multiple:true}),{selected:[],custom:''});
 assert.deepEqual(treatmentChoiceState('Unusual observation; another detail',['One','Two'],{multiple:true}),{selected:[],custom:'Unusual observation; another detail'});
 assert.equal(toggleTreatmentChoice('Unusual observation; another detail','One',['One','Two'],{multiple:true}),'One; Unusual observation; another detail');
 assert.equal(toggleTreatmentChoice('One; Unusual observation; another detail','One',['One','Two'],{multiple:true}),'Unusual observation; another detail');
 assert.equal(toggleTreatmentChoice('Existing','Unrecognized',['One','Two'],{multiple:true}),'Existing');
});

test('multi-choice taps are reversible and autosave receives the complete scalar before serializing',()=>{
 const x=fixture({value:'Custom observation'});x.tap('Two');x.tap('One');x.tap('Two');
 assert.deepEqual(x.recorded,['Two; Custom observation','One; Two; Custom observation','One; Custom observation']);
 assert.equal(x.buttons[0].attributes['aria-pressed'],'true');assert.equal(x.buttons[1].attributes['aria-pressed'],'false');
 assert.equal(x.selection.textContent,'One; Custom observation');
 x.clear.fire('click');assert.equal(x.input.value,'');assert.equal(x.selection.textContent,'Not recorded');
 assert.equal(x.buttons.every(button=>button.attributes['aria-pressed']==='false'),true);
});

test('single and numeric taps replace only their field, with an explicit separate clear action',()=>{
 const x=fixture({mode:'single',value:'Custom observation'});x.tap('Two');x.tap('Two');
 assert.equal(x.input.value,'Two');assert.equal(x.buttons[1].attributes['aria-pressed'],'true');
 const y=fixture({mode:'numeric',value:'150.0',options:['100','150','200']});
 assert.equal(y.buttons[1].attributes['aria-pressed'],'true');y.tap('200');assert.equal(y.input.value,'200');
 y.input.value='1e';y.input.fire('input',{bubbles:true});assert.equal(y.input.value,'1e');assert.ok(y.buttons.every(button=>button.attributes['aria-pressed']==='false'));
 y.clear.fire('click');assert.equal(y.input.value,'');
});

test('manual edits and restored drafts synchronize tiles without rewriting custom wording or duplicating handlers',()=>{
 const x=fixture();x.input.value='Three; note from existing record';updateTreatmentChoiceControls(x.root);
 assert.equal(x.input.value,'Three; note from existing record');assert.equal(x.buttons[2].attributes['aria-pressed'],'true');
 assert.equal(wireTreatmentChoiceControls(x.root),x.controller);x.tap('One');assert.deepEqual(x.recorded,['One; Three; note from existing record']);
 x.input.value='Two';x.input.fire('input',{bubbles:true});assert.equal(x.buttons[0].attributes['aria-pressed'],'false');assert.equal(x.buttons[1].attributes['aria-pressed'],'true');
 x.controller.destroy();x.tap('Three');assert.equal(x.input.value,'Two');
});

test('completed or disabled controls cannot alter a recorded value',()=>{
 const x=fixture({value:'One',disabled:true});x.tap('Two');x.clear.fire('click');
 assert.equal(x.input.value,'One');assert.deepEqual(x.recorded,[]);
 const html=treatmentChoiceControlHTML({label:'Device',type:'text',choices:['One','Two']},'One',{id:'device',disabled:true});
 assert.equal((html.match(/data-treatment-option="[^"]+" aria-pressed="(?:true|false)" disabled/g)||[]).length,2);
 assert.match(html,/name="Device"[^>]*disabled[^>]*data-treatment-value/);
});

test('rendering provides one scalar control, touch choice state and escaped custom data',()=>{
 const html=treatmentChoiceControlHTML({label:'Preparation',type:'textarea',choices:['Checked','Ready'],choiceMode:'multiple'},'Checked; <script>unsafe</script>',{id:'prep',name:'Attempts[a-1][Preparation]'});
 assert.equal((html.match(/name="Attempts\[a-1\]\[Preparation\]"/g)||[]).length,1);
 assert.match(html,/data-treatment-option="Checked" aria-pressed="true"/);assert.match(html,/data-treatment-option="Ready" aria-pressed="false"/);
 assert.match(html,/role="group" aria-label="Preparation"/);assert.match(html,/treatment-choice-custom" open/);
 assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;unsafe&lt;\/script&gt;/);
 const number=treatmentChoiceControlHTML({label:'Energy',type:'number',presets:[50,100],min:0,max:360,required:true},'1e',{id:'energy',error:'Review energy'});
 assert.match(number,/required/);assert.match(number,/data-number="true" data-min="0" data-max="360"/);
 assert.match(number,/type="text" value="1e" inputmode="decimal"/);assert.match(number,/aria-invalid="true"/);
 const enumerated=treatmentChoiceControlHTML({label:'State',type:'select',choices:['Present','Absent'],required:true},'Present',{id:'state'});
 assert.match(enumerated,/name="State"[^>]*required[^>]*type="hidden" value="Present"/);
 assert.doesNotMatch(enumerated,/Custom \/ edit text|<select|type="text"/);
});

test('intubation and electrical worksheets offer shortcuts without marking care or findings',()=>{
 for(const kind of ['Intubation','Defibrillation','Synchronized cardioversion','Transcutaneous pacing']){
  const data=normalizeTreatmentWorksheet(kind),html=treatmentWorksheetHTML({kind,data,event:{id:'s1',t:1}});
  assert.equal(data['Care status'],'Not recorded');assert.equal(data['Procedure time'],undefined);assert.equal(data['Care time'],undefined);
  assert.match(html,/data-treatment-choice=/);assert.doesNotMatch(html,/data-treatment-option="[^"]+" aria-pressed="true"/);
 }
 for(const name of ['Patient position','Preoxygenation method','Preparation / equipment checks','Confirmation methods','Tube securement'])assert.ok(treatmentWorksheetFields('Intubation').find(field=>field.label===name).choices?.length,name);
 const delivery=treatmentWorksheetRows('Synchronized cardioversion').find(row=>row.key==='Deliveries');
 assert.ok(delivery.fields.find(field=>field.label==='Energy actually delivered (J)').presets.length);
 assert.ok(delivery.fields.find(field=>field.label==='Pre-delivery rhythm').choices.length);
 const pacing=treatmentWorksheetRows('Transcutaneous pacing').find(row=>row.key==='Pacing observations');
 for(const key of ['Rate (beats/min)','Output (mA)'])assert.ok(pacing.fields.find(field=>field.label===key).presets.length);
});

test('selected scalar and per-attempt facts round-trip while preserving row identity, custom wording and attribution',()=>{
 const raw=readTreatmentWorksheetForm([
  ['Worksheet','Intubation'],['Preoxygenation method','Nasal cannula; Bag-mask with PEEP; unusual interface'],
  ['__rows:Attempts','1'],['Attempts[attempt-1][id]','attempt-1'],['Attempts[attempt-1][Device / technique]','Video laryngoscopy'],
  ['Attempts[attempt-1][Blade / size]','Macintosh 3'],['Attempts[attempt-1][Adjunct / technique details]','Bougie; Suction'],
  ['Attempts[attempt-1][Result]','Unsuccessful']
 ]);
 const original={...normalizeTreatmentWorksheet('Intubation'),'Worksheet created by':'Original recorder','Documenter ID':'recorder-1'};
 const saved=normalizeTreatmentWorksheet('Intubation',raw,original);
 assert.equal(saved['Preoxygenation method'],'Nasal cannula; Bag-mask with PEEP; unusual interface');
 assert.equal(saved['Care status'],'Not recorded');assert.equal(saved['Worksheet created by'],'Original recorder');assert.equal(saved['Documenter ID'],'recorder-1');
 assert.deepEqual(saved.Attempts,[{id:'attempt-1','Device / technique':'Video laryngoscopy','Blade / size':'Macintosh 3','Adjunct / technique details':'Bougie; Suction',Result:'Unsuccessful'}]);
 const reloaded=normalizeTreatmentWorksheet('Intubation',{},JSON.parse(JSON.stringify(saved)));assert.deepEqual(reloaded,saved);
 const html=treatmentWorksheetHTML({kind:'Intubation',data:reloaded,event:{id:'s1',t:1}});
 assert.match(html,/data-treatment-option="Video laryngoscopy" aria-pressed="true"/);assert.match(html,/data-treatment-option="Bougie" aria-pressed="true"/);
});

test('medication shortcuts appear after preparation with their own direct worksheet jump',()=>{
 const html=treatmentWorksheetHTML({kind:'Intubation',data:normalizeTreatmentWorksheet('Intubation'),medicationsHTML:'<section id="worksheet-medications"><h2>Medication shortcuts</h2></section>'});
 assert.match(html,/<a href="#worksheet-medications">Medications<\/a>/);
 assert.ok(html.indexOf('<section id="worksheet-medications">')>html.indexOf('<section class="worksheet-section" id="worksheet-intubation-preparation">'));
 assert.ok(html.indexOf('<section id="worksheet-medications">')<html.indexOf('<section class="worksheet-section" id="worksheet-intubation-attempt">'));
});
