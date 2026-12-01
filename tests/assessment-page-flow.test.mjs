import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {assessmentTools,assessmentToolForType,assessmentToolFields,assessmentToolHTML,normalizeAssessmentTool,updateAssessmentToolControls} from '../assessment-tools.mjs';
import {effectiveEvents,unfinishedItems} from '../encounter-workflow.mjs';
import {timelineEventLabel,timelineEventSummary,filterTimelineEvents,eventDetailHTML} from '../timeline-ui.mjs';
import {validateEnteredTimes,validateRecordNumbers,fieldIssues} from '../record-editor.mjs';
import {normalizeWorkspace,isResuscitationWorkspace,validateWorkstationEvent} from '../workstation.mjs';
import {sheetDestination} from '../touch-flow.mjs';
import {normalizeDifferentialSession} from '../differential-state.mjs';

const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
const editor=readFileSync(new URL('../record-editor.mjs',import.meta.url),'utf8');
function productionFunction(name,source=app){
 const match=new RegExp('^(?:export )?(?:async )?function '+name+'\\(','m').exec(source);
 assert.ok(match,'Production function '+name+' exists');
 const rest=source.slice(match.index),next=/\n(?:export )?(?:async )?function \w+\(/.exec(rest);
 return rest.slice(0,next?.index??rest.length).replace(/^export /,'');
}
const initializeSource=app.slice(app.indexOf('async function initializeSession('),app.indexOf('const statuses='));
const initialSource=app.split('\n').find(line=>line.startsWith('const initial='));
assert.ok(initializeSource&&initialSource,'Production session initialization exists');
const production=[
 'effective','append','canRecord','performerControl','recordDefinitions','recordDraftState','updateRecordSaveState',
 'openRecord','captureRecordDraft','flushRecordDraft','flushRecordDrafts','updateChoiceButtons','closeRecordEditor',
 'assessmentNavigationHTML','currentAssessmentRecord','assessmentWorkspaceHTML','openAssessmentPage',
 'openAssessmentRecord','captureAssessmentDraft','recordAssessmentTool','wireAssessmentTool','eventIcon','listHTML','handleWorkspaceAction'
].map(name=>productionFunction(name)).join('\n')+'\n'+productionFunction('readRecordForm',editor)+'\n'+initialSource+'\n'+initializeSource;

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decode=value=>String(value??'').replace(/&(amp|lt|gt|quot|#39);/g,(_,key)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[key]));
const attrs=html=>Object.fromEntries([...html.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,key,value])=>[key,decode(value)]));
const completeGCS=()=>({'GCS eye':'4 · Spontaneous','GCS verbal':'5 · Oriented','GCS motor':'6 · Obeys commands'});
const originalGCS=()=>({id:'gcs-original',type:'GCS assessment',t:1000,entered:1000,mode:'Adult',weight:'62',weightBasis:'Measured',data:{
 ...normalizeAssessmentTool('gcs',{...completeGCS(),'Assessment time':'2020-01-01T12:00','Time certainty':'Actual','Linked records':['source']}),
 'Performed by':'Original clinician','Team member ID':'original-member','Team color':'#112233','Team role':'Original role','Recorder initials':'OR','External source detail':'Original retained detail'
}});

// The app functions, generated forms, normalization and audit projection are real.
// This adapter supplies only form controls, timers, storage and rendering boundaries;
// it does not claim to test browser layout, native pickers or IndexedDB itself.
function mount({events=[],flowDrafts={},eventDrafts={},vitalsDraft={},savedState=null,end=null}={}){
 let now=Date.parse('2026-11-30T12:00:00Z'),nextId=0,nextTimer=0,lastHTML='';
 const timers=new Map(),snapshots=[],messages=[],routes=[],errors=[],nodes={};
 const stats={renders:0,saves:0,focuses:0,stops:0,wakes:0};
 const state={workstationVersion:6,run:{Mode:'Adult','Weight (kg)':'80','Weight basis':'Estimated','Recorder initials':'NEW'},
  events:structuredClone(events),flowDrafts:structuredClone(flowDrafts),eventDrafts:structuredClone(eventDrafts),vitalsDraft:structuredClone(vitalsDraft),
  team:[{id:'original-member',name:'Later roster name',color:'#445566',role:'Later roster role'},{id:'active-member',name:'Current clinician',color:'#778899',role:'Current role'}],activeActor:'active-member',
  worksheetDrafts:{},doseDrafts:{},activeTreatmentSheet:'',vitalsAmendment:null,activeRecordId:'',assessmentPage:'vitals',trendsUi:{variable:'heart-rate'},
  preferences:{theme:'system'},timelineUi:{filter:'assessments',query:'recorded query',selectedId:''},start:null,end,tab:'Vitals'};
 function parseForm(html){
  const formAttrs=attrs(/<form\b([^>]*)>/.exec(html)?.[1]||''),elements={},controls=[],listeners={};
  const special={'[data-assessment-preview]':{dataset:{}},'[data-assessment-score]':{textContent:''},'[data-assessment-progress]':{textContent:''}};
  const reasons=[...html.matchAll(/<[^>]+data-score-reason-for="([^"]*)"[^>]*>/g)].map(([tag,key])=>({dataset:{scoreReasonFor:decode(key)},hidden:/\bhidden\b/.test(tag)}));
  const choices=[...html.matchAll(/<button\b([^>]*)>/g)].map(([,raw])=>attrs(raw)).filter(a=>a['data-action']==='record-choice').map(a=>({dataset:{field:a['data-field'],value:a['data-value']},setAttribute(key,value){this[key]=value;}}));
  const form={dataset:{tool:formAttrs['data-tool'],recordId:formAttrs['data-record-id']||''},elements,controls,
   addEventListener(type,fn){listeners[type]=fn;},emit:type=>listeners[type]?.(),
   querySelector:selector=>special[selector]||(selector==='[data-record-links]'&&html.includes('data-record-links')?{}:null),
   querySelectorAll:selector=>selector==='[name]'?controls:selector==='[name="Linked records"]:checked'?controls.filter(c=>c.name==='Linked records'&&c.checked):selector==='[data-score-reason-for]'?reasons:selector==='[data-action="record-choice"]'?choices:[]};
  Object.defineProperty(elements,'namedItem',{value:name=>elements[name]||null});
  for(const match of html.matchAll(/<(select|textarea)\b([^>]*)>([\s\S]*?)<\/\1>|<(input)\b([^>]*)>/g)){
   const tag=match[1]||match[4],raw=match[2]||match[5],body=match[3]||'',a=attrs(raw);if(!a.name)continue;
   const options=tag==='select'?[...body.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map(([,raw,label])=>({value:attrs(raw).value??decode(label),selected:/\bselected\b/.test(raw)})):[];
   const control={name:a.name,type:a.type||tag,value:tag==='textarea'?decode(body):tag==='select'?(options.find(o=>o.selected)||options[0])?.value||'':a.value||'',checked:/\bchecked\b/.test(raw),disabled:/\bdisabled\b/.test(raw),dataset:{},required:/\brequired\b/.test(raw),dispatchEvent(event){form['on'+event.type]?.(event);}};
   controls.push(control);elements[a.name]??=control;
  }
  return form;
 }
 class FixedDate extends Date{static now(){return now;}}
 const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
 const store={read:async()=>savedState?{version:1,revision:7,state:structuredClone(savedState)}:null};
 const context={state,assessmentTools,assessmentToolForType,assessmentToolHTML,normalizeAssessmentTool,updateAssessmentToolControls,
  normalizeDifferentialSession,differentialSummaryMountHTML:()=>'',refreshDifferentialPanel:()=>{},
  effectiveEvents,unfinishedItems,timelineEventLabel,timelineEventSummary,filterTimelineEvents,eventDetailHTML,validateRecordNumbers,validateWorkstationEvent,normalizeWorkspace,isResuscitationWorkspace,sheetDestination,
  validateEnteredTimes:values=>validateEnteredTimes(values,now),
  storageReady:true,storageConflict:false,encounterBusy:false,sessionStore:store,saveMessage:'Saved on this device',savePending:0,saveRevision:0,lastSnapshot:'',
  recordErrors:new Map(),recordSaveTimer:null,effectiveCache:{source:null,length:-1,value:[]},expandedLogEvents:new Set(),vitalsEdit:null,fields:{},
  renderedTab:'Vitals',viewPositions:new Map(),railSection:'',dictationMount:{stop(){stats.stops++;}},
  Date:FixedDate,Event,crypto:{randomUUID:()=>`created-${++nextId}`},structuredClone,
  setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
  FormData:class{constructor(form){this.form=form;}entries(){return this.form.controls.filter(c=>!c.disabled&&(c.type!=='checkbox'||c.checked)).map(c=>[c.name,c.value]);}},
  f,area:label=>f(label,'textarea'),esc,clock:value=>String(value),$:(selector)=>nodes[selector]||null,
  window:{scrollY:120,scrollTo(x,y){this.scrollY=y;}},document:{querySelectorAll:()=>[]},
  openSessionStore:async()=>store,activeCPR:()=>({}),requestWake:()=>{stats.wakes++;},
  flushTreatmentDrafts:()=>true,updateDraftSaveStates:()=>{},vitalsHTML:()=>'<section>Vital signs</section>',
  vitalTrendsHTML:()=>'<section>Recorded trends</section>',serialVitalsHTML:()=>'',
  autosave:()=>{stats.saves++;snapshots.push(structuredClone(context.state));},toast:message=>messages.push(message),
  displayFieldIssues:(form,error,options={})=>{if(error)errors.push({message:error.message,field:error.field,issues:fieldIssues(error,form),focus:!!options.focus});},
  navigateWorkspace:(tab,section='')=>{routes.push({tab,section});context.state.activeRecordId='';context.state.tab=tab;context.render();},
  scrollToSheetSection:section=>routes.push({tab:context.state.tab,section}),
  render:()=>{
   stats.renders++;context.renderedTab=context.state.tab;
   lastHTML=context.state.tab==='Vitals'?context.assessmentWorkspaceHTML():'';
   if(lastHTML.includes('id="assessment-tool-form"')){
    nodes['#assessment-tool-form']=parseForm(lastHTML);nodes['#assessment-tool-form h1']={focus(){stats.focuses++;}};
    nodes['.record-save-state']={textContent:''};context.wireAssessmentTool();
   }else{delete nodes['#assessment-tool-form'];delete nodes['#assessment-tool-form h1'];delete nodes['.record-save-state'];}
   context.autosave();
  },api:{}
 };
 runInNewContext(production+'\napi={initialize:initializeSession,navigation:assessmentNavigationHTML,workspace:assessmentWorkspaceHTML,page:openAssessmentPage,open:openRecord,current:currentAssessmentRecord,capture:captureAssessmentDraft,record:recordAssessmentTool,flush:flushRecordDraft,flushAll:flushRecordDrafts,effective,close:closeRecordEditor,list:listHTML,action:handleWorkspaceAction};',context);
 return {context,api:context.api,snapshots,messages,routes,errors,stats,timers,
  get state(){return context.state;},get form(){return nodes['#assessment-tool-form'];},get html(){return lastHTML;},get now(){return now;},
  input(values){const form=nodes['#assessment-tool-form'];assert.ok(form,'Assessment form is mounted');for(const [key,value]of Object.entries(values)){if(key==='Linked records'){for(const control of form.controls.filter(c=>c.name===key))control.checked=value.includes(control.value);}else{assert.ok(form.elements.namedItem(key),'Rendered field '+key);form.elements.namedItem(key).value=value;}}form.oninput();},
  tap(field,value){const form=nodes['#assessment-tool-form'];assert.ok(form,'Assessment form is mounted');const option=[...lastHTML.matchAll(/<button\b([^>]*)>/g)].map(([,raw])=>attrs(raw)).find(a=>a['data-action']==='record-choice'&&a['data-field']===field&&a['data-value']===value);assert.ok(option,'Rendered tap choice '+field+' = '+value);return context.api.action('record-choice','',{dataset:{field,value},closest:selector=>selector==='form'?form:null});},
  submit(){const form=nodes['#assessment-tool-form'];assert.ok(form,'Assessment form is mounted');form.onsubmit({preventDefault(){}});},
  render:()=>context.render(),advance:ms=>{now+=ms;}
 };
}

test('Assessment pages retain independent raw drafts across navigation and actual session hydration without creating events',async()=>{
 const x=mount({vitalsDraft:{'Heart rate (beats/min)':'-','NIHSS total':'1e'}}),navigation=x.api.navigation('gcs');
 for(const page of ['vitals','nihss','apgar','race','mse','gcs','rass','reassessment','trends'])assert.equal((navigation.match(new RegExp('data-kind="'+page+'"','g'))||[]).length,1,page);
 x.api.page('gcs');x.input({'GCS eye':'3 · To sound','Assessment context':'Unsaved GCS context'});
 x.api.page('rass');x.input({RASS:'-1 · Drowsy'});
 x.api.page('mse');x.input({Speech:'Unrecorded speech observation'});
 x.api.page('trends');x.api.page('vitals');x.api.page('gcs');
 assert.equal(x.form.elements['GCS eye'].value,'3 · To sound');assert.equal(x.state.events.length,0);assert.equal(x.state.start,null);
 assert.equal(x.state.flowDrafts['RASS assessment'].RASS,'-1 · Drowsy');assert.equal(x.state.flowDrafts['Mental status examination'].Speech,'Unrecorded speech observation');
 assert.equal(x.state.vitalsDraft['Heart rate (beats/min)'],'-');assert.equal(x.state.vitalsDraft['NIHSS total'],'1e');
 const restored=mount({savedState:x.snapshots.at(-1)});await restored.api.initialize();
 assert.equal(restored.state.tab,'Vitals');assert.equal(restored.state.assessmentPage,'gcs');assert.equal(restored.form.elements['GCS eye'].value,'3 · To sound');
 assert.deepEqual(structuredClone(restored.state.flowDrafts),structuredClone(x.state.flowDrafts));assert.deepEqual(structuredClone(restored.state.vitalsDraft),structuredClone(x.state.vitalsDraft));assert.equal(restored.state.events.length,0);
});

test('NIHSS tap choices autosave raw findings and preserve UN explanations through reload',async()=>{
 const x=mount();x.api.page('nihss');
 x.tap('NIHSS 1a · Level of consciousness','0 · Alert');
 x.tap('NIHSS 5a · Left arm','UN · Amputation or shoulder fusion');
 assert.equal(x.state.flowDrafts['NIHSS assessment']['NIHSS 1a · Level of consciousness'],'0 · Alert');
 assert.equal(x.state.events.length,0);x.submit();
 assert.equal(x.errors.at(-1).field,'NIHSS 5a · Left arm — untestable reason');assert.equal(x.state.events.length,0);
 const restored=mount({savedState:x.snapshots.at(-1)});await restored.api.initialize();
 assert.equal(restored.form.elements['NIHSS 5a · Left arm'].value,'UN · Amputation or shoulder fusion');
 restored.input({'NIHSS 5a · Left arm — untestable reason':'Existing shoulder fusion'});restored.submit();
 const event=restored.state.events.find(event=>event.type==='NIHSS assessment');
 assert.equal(event.data['NIHSS 5a · Left arm — untestable reason'],'Existing shoulder fusion');
 assert.equal(event.data['NIHSS total'],undefined);assert.equal(event.data['Assessment time'],'');
 assert.deepEqual(restored.messages.filter(message=>/not defined/.test(message)),[]);
});

test('Apgar taps record separate intervals and clearing an amended finding removes the total without changing prior data',()=>{
 const x=mount(),fields=assessmentToolFields('apgar').filter(field=>field.scored);
 x.api.page('apgar');x.tap('Apgar interval after birth','1 minute');
 for(const field of fields)x.tap(field.label,field.options.find(option=>option.startsWith('2 · ')));
 x.tap(fields[0].label,fields[0].options.find(option=>option.startsWith('0 · ')));x.submit();
 const first=x.state.events.find(event=>event.type==='Apgar assessment');
 assert.equal(first.data['Apgar total'],'8');assert.equal(first.data['Apgar interval after birth'],'1 minute');
 assert.equal(first.data['Assessment time'],'');assert.equal(first.data['Assessment time status'],'Not recorded');
 x.api.page('apgar');for(const field of fields)assert.equal(x.form.elements[field.label].value,'');
 assert.equal(x.form.elements['Apgar interval after birth'].value,'');
 x.advance(4*60000);x.tap('Apgar interval after birth','5 minutes');
 for(const field of fields)x.tap(field.label,field.options.find(option=>option.startsWith('2 · ')));x.submit();
 const recorded=x.state.events.filter(event=>event.type==='Apgar assessment');
 assert.equal(recorded.length,2);assert.deepEqual(recorded.map(event=>event.data['Apgar total']),['8','10']);
 assert.deepEqual(recorded.map(event=>event.data['Apgar interval after birth']),['1 minute','5 minutes']);
 x.api.open(first.id);x.tap('Apgar P · Pulse','');x.submit();
 const amended=x.api.effective().find(event=>event.id===first.id);
 assert.equal(amended.data['Apgar total'],undefined);assert.equal(amended.data['Assessment completion'],'In progress');
 assert.equal(amended.t,first.t);assert.equal(first.data['Apgar total'],'8');
 assert.equal(x.api.effective().find(event=>event.id===recorded[1].id).data['Apgar total'],'10');
 assert.deepEqual(x.messages.filter(message=>/not defined/.test(message)),[]);
});

test('an explicit new assessment submits its own event with creation and examination time kept distinct',()=>{
 const x=mount({flowDrafts:{'RASS assessment':{RASS:'-1 · Drowsy'}},vitalsDraft:{'Heart rate (beats/min)':'88'}});
 x.api.page('gcs');x.input({...completeGCS(),'Assessment time':'2020-01-01T12:00','Time certainty':'Actual'});x.submit();
 assert.deepEqual(x.state.events.map(event=>event.type),['Run started','GCS assessment']);
 const record=x.state.events[1];assert.equal(record.t,x.now);assert.equal(record.entered,x.now);assert.notEqual(record.t,new Date(record.data['Assessment time']).getTime());
 assert.equal(record.data['Assessment time'],'2020-01-01T12:00');assert.equal(record.data['Assessment time status'],'Recorded');assert.equal(record.data['GCS total'],'15');
 assert.equal(record.data['Performed by'],'Current clinician');assert.equal(record.weight,'80');assert.equal(record.weightBasis,'Estimated');
 assert.equal(x.state.flowDrafts['GCS assessment'],undefined);assert.equal(x.state.flowDrafts['RASS assessment'].RASS,'-1 · Drowsy');assert.equal(x.state.vitalsDraft['Heart rate (beats/min)'],'88');
 assert.equal(x.state.tab,'Timeline');assert.equal(x.state.quickEvent,record.id);
});

test('partial new assessments retain unknown components and do not use creation time as the examination time',()=>{
 const x=mount();x.api.page('gcs');x.input({'GCS eye':'4 · Spontaneous'});x.submit();
 const record=x.state.events.find(event=>event.type==='GCS assessment');assert.ok(record);
 assert.equal(record.data['GCS total'],undefined);assert.equal(record.data['Assessment completion'],'In progress');
 assert.equal(record.data['GCS verbal'],'');assert.equal(record.data['GCS motor'],'');assert.equal(record.data['Assessment time'],'');assert.equal(record.data['Assessment time status'],'Not recorded');
 assert.equal(record.t,x.now);assert.equal(x.state.events.filter(event=>event.type==='Vitals').length,0);
});

test('opening a scale timeline record routes to its own page and New assessment keeps the separate unrecorded draft',()=>{
 const original=originalGCS(),draft={'GCS eye':'2 · To pressure','Assessment context':'Separate new examination'},x=mount({events:[original],flowDrafts:{'GCS assessment':draft}}),before=structuredClone(x.state.events);
 x.api.open(original.id);assert.equal(x.state.tab,'Vitals');assert.equal(x.state.assessmentPage,'gcs');assert.equal(x.state.activeRecordId,original.id);assert.equal(x.state.timelineUi.selectedId,original.id);
 assert.equal(x.state.timelineUi.filter,'assessments');assert.equal(x.state.timelineUi.query,'recorded query');assert.equal(x.form.dataset.recordId,original.id);assert.equal(x.form.elements['GCS eye'].value,'4 · Spontaneous');
 x.api.page('gcs');assert.equal(x.state.activeRecordId,original.id);
 x.api.page('gcs',{fresh:true});assert.equal(x.state.activeRecordId,'');assert.equal(x.form.dataset.recordId,'');assert.equal(x.form.elements['GCS eye'].value,'2 · To pressure');
 assert.equal(x.form.elements['Assessment context'].value,'Separate new examination');assert.deepEqual(x.state.events,before);
 x.api.open(original.id);assert.equal(x.form.elements['GCS eye'].value,'4 · Spontaneous');assert.deepEqual(x.state.flowDrafts['GCS assessment'],draft);assert.deepEqual(x.state.events,before);
});

test('all six assessment timeline cards open their own recorded page in one action without an expansion step',()=>{
 const assessments=assessmentTools.map((tool,index)=>({id:'assessment-'+tool.id,type:tool.eventType,t:1000+index,entered:1000+index,data:{'Assessment context':'Recorded '+tool.label+' observation','Assessment time status':'Not recorded'}}));
 const other=[
  {id:'vitals-card',type:'Vitals',t:500,data:{'Heart rate (beats/min)':'80'}},
  {id:'medication-card',type:'Medication',t:600,data:{Drug:'Example medication'}},
  {id:'treatment-card',type:'Treatment worksheet',t:700,data:{Worksheet:'Procedure','Worksheet status':'In progress'}},
  {id:'existing-note',type:'Narrative',t:800,data:{Narrative:'Recorded narrative'}}
 ];
 const draft={'GCS eye':'2 · To pressure'},x=mount({events:[...other,...assessments],flowDrafts:{'GCS assessment':draft}});
 x.state.timelineUi={filter:'all',query:'',selectedId:''};x.state.tab='Timeline';
 const before=structuredClone(x.state.events),html=x.api.list();
 assert.equal(assessmentTools.length,6);
 for(const record of assessments){
  const card=new RegExp('<article\\b[^>]*data-log-event="'+record.id+'"[^>]*>([\\s\\S]*?)<\\/article>').exec(html)?.[1];
  assert.ok(card,'One-tap card for '+record.type);assert.ok(!card.includes('<details'));assert.ok(!card.includes('<summary'));assert.ok(!card.includes('Open record sheet'));
  assert.match(card,/class="timeline-summary"/);
  const button=attrs(/<button\b([^>]*)>/.exec(card)?.[1]||'');
  assert.equal(button['data-action'],'edit-event');assert.equal(button['data-kind'],record.id);
  assert.equal(button['aria-label'],'Open '+timelineEventLabel(record)+', '+record.t);
  assert.equal(x.api.action(button['data-action'],button['data-kind']),true);
  const tool=assessmentToolForType(record.type);assert.equal(x.state.tab,'Vitals');assert.equal(x.state.assessmentPage,tool.id);assert.equal(x.state.activeRecordId,record.id);
  assert.equal(x.form.dataset.tool,tool.id);assert.equal(x.form.dataset.recordId,record.id);assert.equal(x.api.current(tool.id).id,record.id);
 }
 for(const record of other.slice(0,3))assert.match(html,new RegExp('<article\\b[^>]*data-log-event="'+record.id+'"'));
 assert.match(html,/<details\b[^>]*data-log-event="existing-note"/);
 assert.deepEqual(x.state.events,before);assert.deepEqual(x.state.flowDrafts['GCS assessment'],draft);assert.deepEqual(x.messages,[]);
});

test('scale amendments recalculate then remove stale totals while audit preserves original time, attribution, weight and links',()=>{
 const original=originalGCS(),source={id:'source',type:'Note',t:500,entered:500,data:{'Clinical note':'Source observation'}},x=mount({events:[source,original],flowDrafts:{'GCS assessment':{'GCS eye':'1 · No opening'}}});
 x.state.start=500;x.state.run['Weight (kg)']='99';x.state.run['Weight basis']='Measured';x.api.open(original.id);
 x.input({'GCS eye':'3 · To sound'});assert.equal(x.api.flush(original.id),true);
 let effective=x.api.effective().find(event=>event.id===original.id);assert.equal(effective.data['GCS total'],'14');
 x.input({'GCS verbal':''});x.submit();
 const corrections=x.state.events.filter(event=>event.type==='Correction');assert.equal(corrections.length,2);
 effective=x.api.effective().find(event=>event.id===original.id);assert.equal(effective.data['GCS total'],undefined);assert.equal(effective.data['Assessment completion'],'In progress');
 assert.equal(effective.t,original.t);assert.equal(effective.entered,original.entered);assert.equal(effective.weight,'62');assert.equal(effective.weightBasis,'Measured');
 for(const key of ['Performed by','Team member ID','Team color','Team role','External source detail','Assessment time'])assert.equal(effective.data[key],original.data[key],key);
 assert.deepEqual(effective.data['Linked records'],['source']);assert.equal(x.state.events.find(event=>event.id===original.id).data['GCS total'],'15');
 for(const correction of corrections){assert.equal(correction.target,original.id);assert.equal(correction.correctedTime,original.t);assert.equal(correction.voided,false);}
 assert.equal(x.state.eventDrafts[original.id],undefined);assert.equal(x.state.flowDrafts['GCS assessment']['GCS eye'],'1 · No opening');assert.equal(x.state.tab,'Timeline');
});

test('new assessment guards prevent records during closure, storage conflicts and encounter transitions',()=>{
 for(const guard of ['closed','busy','unavailable','conflict']){
  const x=mount({flowDrafts:{'GCS assessment':completeGCS()},end:guard==='closed'?123:null});
  if(guard==='busy')x.context.encounterBusy=true;if(guard==='unavailable')x.context.storageReady=false;if(guard==='conflict')x.context.storageConflict=true;
  x.api.page('gcs');assert.equal(x.api.record('gcs',completeGCS()),false,guard);assert.equal(x.state.events.length,0,guard);assert.equal(x.state.start,null,guard);
  assert.deepEqual(x.state.flowDrafts['GCS assessment'],completeGCS());assert.ok(x.messages.length,guard);
 }
 const original=originalGCS(),closed=mount({events:[original],end:2000});closed.state.start=500;closed.api.open(original.id);closed.input({'GCS eye':'3 · To sound'});closed.submit();
 assert.equal(closed.state.events.filter(event=>event.type==='GCS assessment').length,1);assert.equal(closed.state.events.filter(event=>event.type==='Correction').length,1);
 assert.equal(closed.state.end,2000);assert.equal(closed.api.effective().find(event=>event.id===original.id).data['GCS total'],'14');
});

test('invalid assessment fields stay in recoverable raw drafts with a field error across navigation and reload',async()=>{
 for(const [field,value]of [['GCS eye','1e'],['Assessment time','2999-01-01T12:00']]){
  const x=mount();x.api.page('gcs');x.input({...completeGCS(),[field]:value});x.submit();
  assert.equal(x.state.events.length,0);assert.equal(x.state.flowDrafts['GCS assessment'][field],value);assert.equal(x.errors.at(-1).field,field);assert.equal(x.errors.at(-1).focus,true);
  x.api.page('rass');x.api.page('gcs');assert.equal(x.form.elements[field].value,value);
  const restored=mount({savedState:x.snapshots.at(-1)});await restored.api.initialize();
  assert.equal(restored.form.elements[field].value,value);assert.equal(restored.state.events.length,0);restored.submit();assert.equal(restored.errors.at(-1).field,field);
 }
});

test('an invalid amendment reloads into its original Assessment page without applying it or replacing a new assessment draft',async()=>{
 const original=originalGCS(),x=mount({events:[original],flowDrafts:{'GCS assessment':{'GCS eye':'1 · No opening'}}});x.state.start=500;
 x.api.open(original.id);x.input({'GCS eye':'1e'});assert.equal(x.api.flush(original.id),false);
 assert.equal(x.state.eventDrafts[original.id]['GCS eye'],'1e');assert.equal(x.state.events.length,1);
 const restored=mount({savedState:x.snapshots.at(-1)});await restored.api.initialize();
 assert.equal(restored.state.assessmentPage,'gcs');assert.equal(restored.state.activeRecordId,original.id);assert.equal(restored.form.elements['GCS eye'].value,'1e');
 assert.equal(restored.state.events.length,1);assert.equal(restored.state.events[0].data['GCS total'],'15');assert.equal(restored.context.recordErrors.get(original.id).field,'GCS eye');
 restored.api.page('gcs',{fresh:true});assert.equal(restored.form.elements['GCS eye'].value,'1 · No opening');assert.equal(restored.state.eventDrafts[original.id]['GCS eye'],'1e');
});
