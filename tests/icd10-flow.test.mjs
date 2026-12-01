import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {icd10PickerHTML,differentialField,differentialCodeFields} from '../icd10-picker.mjs';
import {recordFieldHTML,recordEditorHTML,linkedRecordsHTML,validateEnteredTimes,validateRecordNumbers} from '../record-editor.mjs';
import {effectiveEvents} from '../encounter-workflow.mjs';
import {validateWorkstationEvent,clinicalProblemListHTML} from '../workstation.mjs';

const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const editor=readFileSync(new URL('../record-editor.mjs',import.meta.url),'utf8');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function productionFunction(name,source=app){
 const start=new RegExp('^(?:export )?(?:async )?function '+name+'\\(','m').exec(source);
 assert.ok(start,'Production function '+name+' exists');
 const rest=source.slice(start.index),next=/\n(?:export )?(?:async )?function \w+\(/.exec(rest);
 return rest.slice(0,next?.index??rest.length).replace(/^export /,'');
}
const fieldDefinition=app.split('\n').find(line=>line.startsWith(" 'Clinical problem':"));
const coding={'ICD-10-CM code':'R06.02','ICD-10-CM description':'Shortness of breath','ICD-10-CM catalogue':'supplied-fy2027-section111-oct2026'};
const original=()=>({id:'problem-1',type:'Clinical problem',t:1000,entered:1010,mode:'Adult',weight:'80',weightBasis:'Measured',data:{
 [differentialField]:'Breathlessness under evaluation',Status:'Suspected','Supporting findings':'Recorded findings','Clinician interpretation / rationale':'Considering alternatives',
 'Performed by':'Original clinician','Team member ID':'original','Recorder initials':'OR','Linked records':['source'],...coding
}});

// Real renderers and production form/persistence functions; only storage, DOM and timers are adapted.
function mount({events=[],draft={},savedState=null}={}){
 const state=savedState?structuredClone(savedState):{events:structuredClone(events),run:{Mode:'Adult','Recorder initials':'NEW'},team:[],flowDrafts:{'Clinical problem':structuredClone(draft)},eventDrafts:{},modalDrafts:{},doseDrafts:{},start:1,end:null,activeRecordId:''};
 const snapshots=[],opened=[],messages=[],form={values:structuredClone(state.flowDrafts['Clinical problem']||{}),getAttribute:name=>name==='data-flow-form'?'Clinical problem':null,querySelector:()=>null,contains:()=>true};
 const context={state,api:{},esc,icd10PickerHTML,recordFieldHTML,recordEditorHTML,linkedRecordsHTML,clinicalProblemListHTML,
  differentialSummaryMountHTML:()=>'',refreshDifferentialPanel:()=>{},
  f:(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra}),
  sel:(label,options,required=false)=>({label,type:'select',options,required}),area:label=>({label,type:'textarea'}),
  effective:()=>effectiveEvents(state.events),clock:String,readRecordForm:target=>structuredClone(target.values),
  validateEnteredTimes,validateRecordNumbers,validateWorkstationEvent,assessmentToolForType:()=>null,
  recordErrors:new Map(),recordSaveTimer:null,storageReady:true,storageConflict:false,saveMessage:'Saved',
  setTimeout:()=>1,clearTimeout(){},updateRecordSaveState(){},displayFieldIssues(){},updateChoiceButtons(){},
  recordDefinitions:()=>context.fields['Clinical problem'],
  autosave:()=>snapshots.push(structuredClone(state)),render:()=>snapshots.push(structuredClone(state)),
  append:(type,data,t=2000,extra={})=>{const event={id:'new-'+(state.events.length+1),type,data,t,entered:t,...extra};state.events.push(event);return event;},
  toast:message=>messages.push(message),canRecord:()=>!state.end,flowOpen:new Set(),requestWake(){},
  document:{querySelectorAll:selector=>selector==='[data-flow-form]'?[form]:[]},$:selector=>selector==='#entry-form'?form:null,
  handleWorkspaceAction:()=>false,openRecord:id=>opened.push(id),
  localISO:t=>new Date(t).toISOString().slice(0,19),performerControl:()=>'',formData:()=>structuredClone(form.values),
  showDialog:(title,html)=>{context.dialogHTML=html;},fail:error=>{throw error;},modalContext:null,
 };
 const functions=['inputField','formFields','flowEntryHTML','assessmentSheetHTML','submitFlowRecord','wireFlowEntries','captureRecordDraft','flushRecordDraft','flushRecordDrafts','act','openCorrection'];
 runInNewContext('const fields={'+fieldDefinition+'};\n'+functions.map(name=>productionFunction(name)).join('\n')+
  '\napi={fields,field:inputField,modal:formFields,flow:flowEntryHTML,workup:assessmentSheetHTML,submit:submitFlowRecord,wire:wireFlowEntries,capture:captureRecordDraft,flush:flushRecordDraft,action:act,correct:openCorrection};',context);
 context.fields=context.api.fields;
 return {state,form,snapshots,opened,messages,context,api:context.api};
}

test('new, modal and saved-record editors include one optional code selection beside the free differential',()=>{
 const values=original().data,x=mount({draft:values}),definitions=x.api.fields['Clinical problem'];
 const forms=[x.api.flow('Clinical problem',true),x.api.modal('Clinical problem',definitions,values),recordEditorHTML({entry:original(),values,definitions,clock:String})];
 for(const html of forms){
  assert.match(html,/role="combobox"/);
  assert.match(html,/Type freely\. An ICD-10 code is optional/);
  for(const key of [differentialField,...differentialCodeFields])assert.equal(html.split('name="'+key+'"').length-1,1,key);
  for(const value of Object.values(coding))assert.ok(html.includes(esc(value)),value);
  assert.ok(html.includes('Breathlessness under evaluation'));assert.ok(html.includes('Suspected'));
  assert.doesNotMatch(html,/name="ICD-10-CM [^"]+"[^>]*\brequired\b/);
 }
});

test('Workup exposes a differential jump and every recorded hypothesis beside the entry form',()=>{
 const second={...original(),id:'second',t:1200,data:{[differentialField]:'Another free-text possibility',Status:'Unresolved'}};
 const x=mount({events:[original(),second]});
 Object.assign(x.context,{diagnosticsHTML:()=>'',assessmentVitals:()=>({}),physicalAssessmentHTML:()=>''});x.state.diagnosticsUi={};
 const html=x.api.workup();
 assert.match(html,/href="#sheet-problem">Differentials/);assert.match(html,/Recorded differentials/);
 for(const phrase of ['Breathlessness under evaluation','Another free-text possibility','R06.02','Unresolved'])assert.ok(html.includes(phrase),phrase);
});

test('free text records without any code or clinical status; selection never promotes status',()=>{
 const x=mount();x.api.submit('Clinical problem',{[differentialField]:'Mixed process; still evaluating',Status:''});
 assert.equal(x.state.events.length,1);assert.equal(x.state.events[0].data.Status,'');
 assert.equal(x.state.events[0].data['ICD-10-CM code'],undefined);
 x.api.submit('Clinical problem',{[differentialField]:'Breathlessness',Status:'Suspected',...coding});
 assert.equal(x.state.events.at(-1).data.Status,'Suspected');assert.equal(x.state.events.at(-1).data['ICD-10-CM code'],'R06.02');
 assert.throws(()=>x.api.submit('Clinical problem',{[differentialField]:'',...coding}));
 assert.equal(x.state.events.length,2,'A code alone does not create a clinical problem');
});

test('selected code and uncoded drafts survive the same autosave and reload path as other workup fields',()=>{
 const x=mount();x.api.wire();x.form.values={...original().data};x.form.oninput();
 const restored=mount({savedState:x.snapshots.at(-1)});assert.deepEqual(restored.state.flowDrafts['Clinical problem'],x.form.values);
 for(const key of differentialCodeFields)assert.ok(restored.api.flow('Clinical problem',true).includes(esc(coding[key])));
 restored.api.wire();restored.form.values={...restored.form.values,[differentialField]:'Free differential after removing coding',...Object.fromEntries(differentialCodeFields.map(key=>[key,'']))};restored.form.oninput();
 const uncoded=mount({savedState:restored.snapshots.at(-1)});
 assert.equal(uncoded.state.flowDrafts['Clinical problem'][differentialField],'Free differential after removing coding');
 for(const key of differentialCodeFields)assert.equal(uncoded.state.flowDrafts['Clinical problem'][key],'');
});

test('live edits preserve original time, provenance and source links, while explicit removal clears all code metadata',()=>{
 const source=original(),x=mount({events:[source]});
 const patch={...source.data,'Supporting findings':'Revised findings',...Object.fromEntries(differentialCodeFields.map(key=>[key,'']))};
 x.api.capture(source.id,patch);assert.equal(x.api.flush(source.id),true);
 const current=effectiveEvents(x.state.events)[0],amendment=x.state.events.at(-1);
 assert.equal(amendment.type,'Correction');assert.equal(amendment.target,source.id);assert.equal(amendment.correctedTime,source.t);
 assert.equal(current.t,source.t);assert.equal(current.weight,'80');assert.equal(current.weightBasis,'Measured');
 assert.equal(current.data['Performed by'],'Original clinician');assert.equal(current.data['Recorder initials'],'OR');
 assert.deepEqual(current.data['Linked records'],['source']);assert.equal(current.data.Status,'Suspected');
 assert.equal(current.data[differentialField],source.data[differentialField]);assert.equal(current.data['Clinician interpretation / rationale'],'Considering alternatives');
 for(const key of differentialCodeFields)assert.equal(current.data[key],'');
 assert.equal(source.data['ICD-10-CM code'],'R06.02');
 const restored=mount({savedState:x.snapshots.at(-1)});assert.equal(effectiveEvents(restored.state.events)[0].data['ICD-10-CM code'],'');
});

test('Update opens the recorded sheet and never replaces it with an unrelated new-entry modal draft',()=>{
 const x=mount({events:[original()],draft:{[differentialField]:'Separate workup draft'}});
 x.state.modalDrafts['Clinical problem']={[differentialField]:'Unrelated unsubmitted modal'};
 const before=structuredClone(x.state);x.api.action('update-problem','problem-1');
 assert.deepEqual(x.opened,['problem-1']);assert.deepEqual(x.state,before);
});

test('the time or void correction dialog cannot leave an old code attached to edited differential wording',()=>{
 const x=mount({events:[original()]});x.api.correct('problem-1');
 assert.match(x.context.dialogHTML,/Amend event time/);
 assert.match(x.context.dialogHTML,/Edit differential wording and the optional code on the record sheet/);
 assert.doesNotMatch(x.context.dialogHTML,/name="Field: Problem \/ working differential"|name="Field: ICD-10-CM/);
 assert.equal(x.state.events.length,1);
});

test('offline readiness and service worker include every catalogue part and picker asset',()=>{
 const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),metadata=JSON.parse(readFileSync(new URL('../data/icd10/manifest.json',import.meta.url),'utf8'));
 const match=/const SHELL=(\[[\s\S]*?\]);\nself/.exec(sw);assert.ok(match);
 const shell=runInNewContext(match[1]);
 const assets=['./icd10-picker.mjs','./icd10-picker.css','./icd10-search.mjs','./data/icd10/manifest.json',...metadata.shards.map(part=>'./data/icd10/'+part.file)];
 for(const path of assets){assert.ok(shell.includes(path),path);assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);}
 const cached=[];const context={caches:{open:async()=>({match:async url=>{cached.push(url.pathname);return {};}})},location:{href:'https://example.test/resus-record/'},offlineReady:false,$:()=>null,api:null,URL};
 const offlineCheck=app.slice(app.indexOf('async function checkOfflineAssets('),app.indexOf("if('serviceWorker'in navigator)"));
 runInNewContext(offlineCheck+'\napi=checkOfflineAssets;',context);
 return context.api().then(()=>{for(const path of assets)assert.ok(cached.includes('/resus-record/'+path.slice(2)),path);assert.equal(context.offlineReady,true);});
});
