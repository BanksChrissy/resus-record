import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {inflateSync} from 'node:zlib';
import {ECG_LEADS,ECG_LEAD_LAYOUT,ECG_FINDINGS,ecgLeadFields,ecgLeadFieldName,isECGLeadField,ecgLeadFindingState,toggleECGLeadFinding,setECGLeadCustomFindings,ecgLeadPickerHTML,wireECGLeadPickers,updateECGLeadPickers} from '../ecg-lead-picker.mjs';
import {normalizeTreatmentWorksheet,readTreatmentWorksheetForm,treatmentWorksheetHTML} from '../treatment-sheet.mjs';
import {exportPDF} from '../export.mjs';

class Node{
 constructor(dataset={}){this.dataset=dataset;this.attributes={};this.handlers={};this.value='';this.disabled=false;this.hidden=false;this.ownerDocument={defaultView:{Event}};}
 addEventListener(type,handler){(this.handlers[type]||=[]).push(handler);}
 removeEventListener(type,handler){this.handlers[type]=(this.handlers[type]||[]).filter(item=>item!==handler);}
 setAttribute(name,value){this.attributes[name]=String(value);}
 fire(type,event={}){for(const handler of this.handlers[type]||[])handler(event);if(event.bubbles&&!event.cancelBubble)this.parent?.fire(type,event);}
 dispatchEvent(event){this.fire(event.type,event);return true;}
 querySelector(selector){return this.nodes?.[selector]||null;}
 querySelectorAll(selector){return this.lists?.[selector]||[];}
 focus(){this.focused=true;}
}
function recording(row={},disabled=false){
 const picker=new Node({recordingId:row.id||'recording-1'}),panel=new Node(),custom=new Node(),details=new Node(),selection=new Node(),title=new Node(),customLabel=new Node(),clear=new Node(),close=new Node();
 const inputs=ECG_LEADS.map(lead=>{const node=new Node({ecgLeadValue:lead});node.value=row[ecgLeadFieldName(lead)]||'';node.disabled=disabled;node.parent=picker;return node;});
 const leads=ECG_LEADS.map(lead=>{const button=new Node({ecgLead:lead});button.nodes={'[data-ecg-lead-summary]':new Node(),'[data-ecg-lead-count]':new Node()};return button;});
 const options=ECG_FINDINGS.map(option=>{const button=new Node({ecgFinding:option});button.disabled=disabled;return button;});
 custom.disabled=disabled;clear.disabled=disabled;
 picker.nodes={'[data-ecg-options]':panel,'[data-ecg-custom]':custom,'[data-ecg-custom-details]':details,'[data-ecg-selection]':selection,'[data-ecg-active-title]':title,'[data-ecg-custom-label]':customLabel,'[data-ecg-clear]':clear,'[data-ecg-close]':close};
 picker.lists={'[data-ecg-lead-value]':inputs,'[data-ecg-lead]':leads,'[data-ecg-finding]':options};
 return {picker,panel,custom,details,selection,title,customLabel,clear,close,inputs,leads,options,open:lead=>leads.find(button=>button.dataset.ecgLead===lead).fire('click'),choose:option=>options.find(button=>button.dataset.ecgFinding===option).fire('click'),value:lead=>inputs.find(input=>input.dataset.ecgLeadValue===lead).value,snapshot:()=>Object.fromEntries(inputs.filter(input=>input.value).map(input=>[ecgLeadFieldName(input.dataset.ecgLeadValue),input.value]))};
}
function fixture(rows=[{}],disabled=false){
 const root=new Node(),recordings=rows.map(row=>recording(row,disabled)),saved=[];
 for(const row of recordings)row.picker.parent=root;
 root.lists={'[data-ecg-lead-picker]':recordings.map(row=>row.picker)};
 root.addEventListener('input',()=>saved.push(recordings.map(row=>row.snapshot())));
 const controller=wireECGLeadPickers(root);return {root,recordings,saved,controller};
}

test('a fresh lead has no inferred normal finding, and all 12 leads have ordinary scalar metadata',()=>{
 assert.deepEqual(ecgLeadFindingState(''),{selected:[],custom:'',count:0});
 assert.equal(new Set(ECG_LEAD_LAYOUT).size,12);assert.deepEqual([...ECG_LEAD_LAYOUT].sort(),[...ECG_LEADS].sort());
 assert.equal(ecgLeadFields().length,12);assert.ok(ecgLeadFields().every(field=>field.type==='textarea'&&isECGLeadField(field)));
 assert.equal(isECGLeadField('Clinician interpretation'),false);
 const x=fixture(),row=x.recordings[0];row.open('II');
 assert.equal(row.panel.hidden,false);assert.equal(row.title.textContent,'Lead II');assert.equal(row.value('II'),'');
 assert.ok(row.options.every(button=>button.attributes['aria-pressed']==='false'));assert.deepEqual(x.saved,[]);
});

test('several findings can be toggled on one lead without closing it or affecting another lead or recording',()=>{
 const x=fixture([{id:'first'},{id:'second'}]),[first,second]=x.recordings;
 first.open('II');first.choose('ST elevation');first.choose('Q wave');first.choose('T-wave inversion');
 assert.equal(first.value('II'),'ST elevation; T-wave inversion; Q wave');assert.equal(first.panel.hidden,false);
 first.open('III');first.choose('ST depression');first.open('II');first.choose('Q wave');
 assert.equal(first.value('II'),'ST elevation; T-wave inversion');assert.equal(first.value('III'),'ST depression');
 second.open('II');second.choose('Artifact');
 assert.equal(second.value('II'),'Artifact');assert.equal(first.value('II'),'ST elevation; T-wave inversion');
 assert.equal(x.saved.length,6);assert.equal(x.saved[0][0]['Lead II findings'],'ST elevation');
 assert.equal(first.leads.find(button=>button.dataset.ecgLead==='II').nodes['[data-ecg-lead-count]'].textContent,'2');
 assert.equal(first.leads.find(button=>button.dataset.ecgLead==='II').attributes['aria-expanded'],'true');
 assert.equal(first.leads.find(button=>button.dataset.ecgLead==='III').attributes['aria-expanded'],'false');
});

test('clearing removes only the active lead, and Done/Escape return focus without changing data',()=>{
 const x=fixture([{'Lead II findings':'ST elevation','Lead III findings':'T-wave inversion'}]),row=x.recordings[0];
 row.open('II');row.clear.fire('click');assert.equal(row.value('II'),'');assert.equal(row.value('III'),'T-wave inversion');
 assert.equal(row.panel.hidden,false);row.close.fire('click');assert.equal(row.panel.hidden,true);
 assert.equal(row.leads.find(button=>button.dataset.ecgLead==='II').focused,true);
 row.open('III');row.panel.fire('keydown',{key:'Escape',preventDefault(){},stopPropagation(){}});
 assert.equal(row.panel.hidden,true);assert.equal(row.value('III'),'T-wave inversion');assert.equal(x.saved.length,1);
});

test('custom wording and unrecognized imported findings survive option toggles and JSON restoration',()=>{
 const original='ST elevation; imported unusual morphology; exact custom phrase',x=fixture([{'Lead V2 findings':original}]),row=x.recordings[0];
 row.open('V2');assert.equal(row.custom.value,'imported unusual morphology; exact custom phrase');assert.equal(row.details.open,true);
 row.choose('Q wave');assert.equal(row.value('V2'),'ST elevation; Q wave; imported unusual morphology; exact custom phrase');
 row.choose('ST elevation');assert.equal(row.value('V2'),'Q wave; imported unusual morphology; exact custom phrase');
 row.custom.value='new custom observation; another description';row.custom.fire('input',{stopPropagation(){}});
 assert.equal(row.value('V2'),'Q wave; new custom observation; another description');
 const saved=JSON.parse(JSON.stringify(row.snapshot())),restored=fixture([saved]).recordings[0];restored.open('V2');
 assert.equal(restored.value('V2'),row.value('V2'));assert.equal(restored.options.find(button=>button.dataset.ecgFinding==='Q wave').attributes['aria-pressed'],'true');
 assert.equal(restored.custom.value,'new custom observation; another description');
 assert.equal(toggleECGLeadFinding(original,'Unknown menu option'),original);
 assert.equal(setECGLeadCustomFindings('Q wave; old custom',''),'Q wave');
});

test('updating restored values keeps the selected lead and does not install duplicate listeners',()=>{
 const x=fixture(),row=x.recordings[0];row.open('V4');
 row.inputs.find(input=>input.dataset.ecgLeadValue==='V4').value='Biphasic T wave';updateECGLeadPickers(x.root);
 assert.equal(row.options.find(button=>button.dataset.ecgFinding==='Biphasic T wave').attributes['aria-pressed'],'true');
 assert.equal(wireECGLeadPickers(x.root),x.controller);row.choose('ST depression');assert.equal(x.saved.length,1);
 x.controller.destroy();row.choose('ST elevation');assert.equal(row.value('V4'),'ST depression; Biphasic T wave');
});

test('completed recordings remain inspectable but cannot change through options, custom entry or clear',()=>{
 const x=fixture([{'Lead aVR findings':'ST elevation'}],true),row=x.recordings[0];row.open('aVR');
 assert.equal(row.panel.hidden,false);assert.equal(row.options.find(button=>button.dataset.ecgFinding==='ST elevation').attributes['aria-pressed'],'true');
 row.choose('Q wave');row.clear.fire('click');row.custom.value='should not save';row.custom.fire('input',{stopPropagation(){}});
 assert.equal(row.value('aVR'),'ST elevation');assert.deepEqual(x.saved,[]);
});

test('HTML contains one named control per lead, escaped values and a closed picker with no findings preselected',()=>{
 const html=ecgLeadPickerHTML({rowId:'r1',row:{'Lead I findings':'Q wave; <script>unsafe</script>'},prefix:'row-r1'});
 for(const lead of ECG_LEADS)assert.equal(html.split(`name="ECG recordings[r1][${ecgLeadFieldName(lead)}]"`).length-1,1);
 assert.equal((html.match(/data-ecg-lead="/g)||[]).length,12);assert.equal((html.match(/data-ecg-finding="/g)||[]).length,ECG_FINDINGS.length);
 assert.match(html,/data-ecg-options hidden tabindex="-1"/);assert.match(html,/aria-label="Lead I: Q wave; &lt;script&gt;/);
 assert.doesNotMatch(html,/<script>|aria-pressed="true"/);assert.match(html,/&lt;script&gt;unsafe&lt;\/script&gt;/);
 const completed=ecgLeadPickerHTML({rowId:'r2',disabled:true});
 assert.equal((completed.match(/data-ecg-lead-value="[^"]+" disabled/g)||[]).length,12);
 assert.equal((completed.match(/data-ecg-finding="[^"]+" aria-pressed="false" disabled/g)||[]).length,ECG_FINDINGS.length);
});

test('lead controls round-trip through worksheet serialization, normalization and rendering without leaking between leads or rows',()=>{
 const original=normalizeTreatmentWorksheet('12-lead ECG',{
  'ECG recordings':[
   {id:'first','Acquisition status':'Acquired','Acquisition time':'2026-11-30T10:02:00','Clinician interpretation':'Existing interpretation','Lead II findings':'ST elevation; UNLISTED FIRST MORPHOLOGY','Lead III findings':'ST depression','Lead aVR findings':'OTHER UNCHANGED WORDING'},
   {id:'second','Lead II findings':'Q wave; UNLISTED SECOND MORPHOLOGY','Lead V6 findings':'Biphasic T wave'}
  ]
 },{'Worksheet created by':'Recorder AB','Documenter ID':'recorder-a'},{now:new Date('2026-11-30T11:00:00').getTime()});
 const x=fixture(original['ECG recordings']),[first,second]=x.recordings;
 first.open('II');first.choose('Q wave');first.open('III');first.choose('T-wave inversion');
 second.open('II');second.choose('ST depression');second.open('V6');second.clear.fire('click');
 const entries=[['Worksheet','12-lead ECG'],['__rows:ECG recordings','1']];
 for(const row of x.recordings){
  const id=row.picker.dataset.recordingId;entries.push([`ECG recordings[${id}][id]`,id]);
  for(const input of row.inputs)entries.push([`ECG recordings[${id}][${ecgLeadFieldName(input.dataset.ecgLeadValue)}]`,input.value]);
 }
 const raw=readTreatmentWorksheetForm(entries),saved=normalizeTreatmentWorksheet('12-lead ECG',raw,original),reloaded=normalizeTreatmentWorksheet('12-lead ECG',{},JSON.parse(JSON.stringify(saved)));
 assert.deepEqual(reloaded,saved);assert.equal(saved['Worksheet created by'],'Recorder AB');assert.equal(saved['Documenter ID'],'recorder-a');
 const [a,b]=saved['ECG recordings'];
 assert.equal(a.id,'first');assert.equal(a['Acquisition time'],'2026-11-30T10:02:00');assert.equal(a['Clinician interpretation'],'Existing interpretation');
 assert.equal(a['Lead II findings'],'ST elevation; Q wave; UNLISTED FIRST MORPHOLOGY');assert.equal(a['Lead III findings'],'ST depression; T-wave inversion');
 assert.equal(a['Lead aVR findings'],'OTHER UNCHANGED WORDING');assert.equal(b.id,'second');
 assert.equal(b['Lead II findings'],'ST depression; Q wave; UNLISTED SECOND MORPHOLOGY');assert.equal(b['Lead V6 findings'],undefined);
 assert.equal(b['Acquisition time'],undefined);assert.equal(saved['Care status'],'Not recorded');
 for(const view of ['quick','full']){
  const html=treatmentWorksheetHTML({kind:'12-lead ECG',data:reloaded,event:{id:'ecg-worksheet',t:1},view});
  assert.equal((html.match(/data-ecg-lead-picker/g)||[]).length,2);
  for(const id of ['first','second'])for(const lead of ECG_LEADS)assert.equal(html.split(`name="ECG recordings[${id}][${ecgLeadFieldName(lead)}]"`).length-1,1);
  assert.match(html,/value="ST elevation; Q wave; UNLISTED FIRST MORPHOLOGY"/);assert.match(html,/value="ST depression; Q wave; UNLISTED SECOND MORPHOLOGY"/);
 }
});

const PDFLib=createRequire(import.meta.url)('../pdf-lib.min.js');
async function renderedPDFText(state,mode){
 const oldWindow=globalThis.window,oldDocument=globalThis.document;
 globalThis.window={PDFLib};
 globalThis.document={createElement:()=>({getContext:()=>({measureText:()=>{throw Error('Unexpected nonstandard text in ECG PDF fixture');}})})};
 try{
  const bytes=await exportPDF(state,undefined,{mode}),pdf=await PDFLib.PDFDocument.load(bytes),chunks=[];
  assert.equal(Buffer.from(bytes.slice(0,5)).toString(),'%PDF-');
  for(const [,object] of pdf.context.enumerateIndirectObjects()){
   if(!(object instanceof PDFLib.PDFRawStream))continue;
   let stream=Buffer.from(object.getContents());
   if(String(object.dict.get(PDFLib.PDFName.of('Filter'))).includes('FlateDecode'))stream=inflateSync(stream);
   for(const [,hex] of stream.toString('latin1').matchAll(/<([\da-f]+)>\s*Tj/gi))chunks.push(Buffer.from(hex,'hex').toString('latin1'));
  }
  return chunks.join('\n').replace(/\s+/g,' ');
 }finally{
  if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
  if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
 }
}
test('full and handoff PDFs retain each recording and lead finding including custom wording, without assigning care or interpretation',async()=>{
 const time=new Date('2026-11-30T10:00:00').getTime(),data=normalizeTreatmentWorksheet('12-lead ECG',{'ECG recordings':[
  {id:'trace-one','Lead II findings':'ST elevation; Q wave; FIRST CUSTOM MORPHOLOGY','Lead aVR findings':'ST depression'},
  {id:'trace-two','Lead II findings':'T-wave inversion; SECOND CUSTOM MORPHOLOGY','Lead V6 findings':'Artifact; UNLISTED IMPORTED OBSERVATION'}
 ]});
 const event={id:'ecg-1',type:'Treatment worksheet',t:time,entered:time,mode:'Adult',data},state={run:{'Run name / number':'ECG lead export fixture',Mode:'Adult','Weight (kg)':'80','Weight basis':'Estimated'},start:time,end:null,team:[],events:[event]},before=structuredClone(state);
 for(const mode of ['full','handoff']){
  const text=await renderedPDFText(state,mode);
  for(const phrase of ['12-lead ECG worksheet','Lead II findings: ST elevation; Q wave; FIRST CUSTOM MORPHOLOGY','Lead aVR findings: ST depression','Lead II findings: T-wave inversion; SECOND CUSTOM MORPHOLOGY','Lead V6 findings: Artifact; UNLISTED IMPORTED OBSERVATION'])assert.ok(text.includes(phrase),mode+': '+phrase);
  assert.ok(!text.includes('Care status: Performed'));assert.ok(!text.includes('Clinician interpretation:'));assert.ok(!text.includes('Acquisition time:'));assert.ok(!text.includes('[object Object]'));
 }
 assert.deepEqual(state,before);
});
