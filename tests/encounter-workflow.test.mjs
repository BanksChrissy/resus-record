import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveEvents,unfinishedItems,unfinishedSummary,acknowledgeUnfinished,buildHandoffSummary,clinicalDataEntries,formatRecordValue,createEncounterBackup,validateEncounterBackup,BACKUP_FORMAT} from '../encounter-workflow.mjs';
import {gates} from '../assessment-data.mjs';
import {observationSignature} from '../touch-flow.mjs';

const event=(id,type,data={},t=1000)=>({id,type,t,entered:t,data});
const base=()=>({run:{'Run name / number':'Synthetic check',Mode:'Adult','Recorder initials':'AB'},events:[],team:[{id:'ab',name:'AB',color:'#2459A6'}],start:1000,end:null,preferences:{theme:'dark',favoriteMedications:['Example']},flowDrafts:{},vitalsDraft:{},worksheetDrafts:{},eventDrafts:{},doseDrafts:{},medEntryDraft:{},narrativeDraft:'',handoffDraft:'',unfinishedAcknowledgements:{}});

test('effective records use the latest correction, preserve originals and honor later unvoiding',()=>{
 const original=event('e1','Note',{'Clinical note':'Original'}),other=event('e2','Vitals',{'Heart rate (beats/min)':'80'},2000);
 const log=[original,other,event('c1','Correction',{Reason:'Edit'},3000),event('c2','Correction',{Reason:'Remove'},4000),event('c3','Correction',{Reason:'Restore'},5000)];
 Object.assign(log[2],{target:'e1',replacement:{'Clinical note':'Earlier change'},correctedTime:1500,voided:false});
 Object.assign(log[3],{target:'e1',replacement:{'Clinical note':'Earlier change'},correctedTime:1500,voided:true});
 Object.assign(log[4],{target:'e1',replacement:{'Clinical note':'Latest explicit change'},correctedTime:2500,voided:false});
 const before=structuredClone(log),result=effectiveEvents(log);
 assert.deepEqual(result.map(entry=>entry.id),['e2','e1']);assert.equal(result[1].data['Clinical note'],'Latest explicit change');
 assert.equal(result[1].correction,'c3');assert.equal(result[1].t,2500);assert.deepEqual(log,before);
 assert.deepEqual(effectiveEvents(log.slice(0,-1)).map(entry=>entry.id),['e2']);
});

test('one unfinished queue includes saved drafts and recorded incompleteness without double-counting an event',()=>{
 const state=base();state.events=[event('med','Medication',{Drug:'Example',Status:'Not entered'}),event('sheet','Treatment worksheet',{Worksheet:'Intubation','Worksheet status':'In progress','Care status':'Not recorded'}),event('vitals','Vitals',{'Heart rate (beats/min)':'80'}),event('lab','Lab / investigation',{'Test / investigation':'Example test','Investigation status':'Requested'})];
 state.flowDrafts={'Patient history':{'Presenting concern':'Unrecorded concern'},'Primary survey':{Airway:'Not assessed'},'Run details':{...state.run}};
 state.vitalsDraft={'SpO2 (%)':'97'};state.narrativeDraft='Unrecorded narrative';state.handoffDraft='Unreviewed handoff wording';
 state.eventDrafts={med:{'Actual dose / rate':'2'},vitals:{'Heart rate (beats/min)':'81'}};
 state.vitalsAmendment={eventId:'vitals',draft:{'Heart rate (beats/min)':'81'}};
 state.worksheetDrafts={sheet:{'Procedure time':'invalid partial input'}};
 const items=unfinishedItems(state),ids=items.map(item=>item.id);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of ['event:med','event:sheet','event:vitals','event:lab','flow:Patient history','draft:vitals','draft:narrative','draft:handoff'])assert.ok(ids.includes(id),id);
 assert.equal(items.length,8);assert.ok(!ids.includes('flow:Run details'));assert.ok(!ids.includes('flow:Primary survey'));
 assert.equal(items.find(item=>item.id==='event:med').draft,true);
 assert.equal(items.find(item=>item.id==='event:sheet').action,'open-treatment-sheet');
 assert.equal(items.find(item=>item.id==='event:vitals').action,'edit-vitals');
 assert.equal(items.find(item=>item.id==='flow:Patient history').section,'sheet-history');
 assert.equal(unfinishedSummary(state).unresolvedCount,8);
});

test('blank medication form defaults do not create an unfinished clinical task',()=>{
 const state=base();state.medEntryDraft={Drug:'Not entered',Status:'Not entered',Context:'Cardiac arrest','Time certainty':'Actual','Missing values':'Unknown','Recorder initials':'AB','Team member':'ab'};
 assert.equal(unfinishedItems(state).length,0);
 state.medEntryDraft.Drug='Example';assert.equal(unfinishedItems(state)[0].id,'draft:medication');
});

test('assessment drafts resume their own tool and partial records remain unfinished without creating findings',()=>{
 const state=base();
 state.flowDrafts={
  'NIHSS assessment':{'Assessment tool':'NIHSS','Assessment tool ID':'nihss','Assessment completion':'In progress','Assessment time status':'Not recorded'},
  'RACE assessment':{'Assessment context':'Unsubmitted stroke assessment'},
  'GCS assessment':{'GCS eye':'1e'},
  'Mental status examination':{'Speech':'Unsubmitted speech observation','MSE documentation status':'In progress'}
 };
 state.events=[
  event('rass-partial','RASS assessment',{RASS:'NT · Not assessable','Assessment completion':'In progress'}),
  event('gcs-complete','GCS assessment',{'GCS eye':'4 · Spontaneous','GCS verbal':'5 · Oriented','GCS motor':'6 · Obeys commands','GCS total':'15','Assessment completion':'Complete'}),
  event('mse-complete','Mental status examination',{'Speech':'Explicit speech observation','MSE documentation status':'Complete','Assessment completion':'Complete'})
 ];
 const before=structuredClone(state),items=unfinishedItems(state);
 assert.deepEqual(items.filter(item=>item.kind==='draft').map(item=>item.toolId).sort(),['gcs','mse','race']);
 for(const item of items.filter(item=>item.kind==='draft')){
  assert.equal(item.action,'open-assessment-draft');assert.equal(item.tab,'Vitals');
  assert.equal(item.section,'sheet-assessment-'+item.toolId);
 }
 assert.ok(items.some(item=>item.eventId==='rass-partial'&&item.action==='edit-event'));
 assert.ok(!items.some(item=>item.eventId==='gcs-complete'||item.eventId==='mse-complete'));
 state.unfinishedAcknowledgements=acknowledgeUnfinished(state,'event:rass-partial','Not assessable during this observation',4000);
 assert.equal(unfinishedItems(state).find(item=>item.eventId==='rass-partial').blocking,false);
 assert.equal(state.events[0].data['RASS score'],undefined);
 assert.deepEqual(state.events,before.events);assert.deepEqual(state.flowDrafts,before.flowDrafts);
});

test('durable clinical dialog drafts stay unfinished until explicitly recorded',()=>{
 const state=base();state.modalDrafts={'Electrical therapy':{Therapy:'Pacing','Rate (beats/min)':'80','Time certainty':'Actual'},'Diagnostic assessment':{'Time certainty':'Actual','Missing values':'Unknown'}};
 const items=unfinishedItems(state);assert.equal(items.length,1);assert.equal(items[0].id,'modal:Electrical therapy');assert.equal(items[0].action,'open-modal-draft');assert.equal(items[0].formType,'Electrical therapy');
 assert.equal(state.events.length,0);assert.deepEqual(validateEncounterBackup(createEncounterBackup(state)).modalDrafts,state.modalDrafts);
});

test('focused assessment queue counts only unrecorded active observations, not UI filters',()=>{
 const state=base();state.diagnosticsUi={query:'reference search',assessment:{gates:['upper'],findings:{Stridor:'uncertain'},query:'another search'}};
 let item=unfinishedItems(state).find(item=>item.id==='draft:focused-assessment');assert.ok(item);assert.equal(item.action,'open-focused-draft');assert.equal(item.section,'sheet-exam');
 state.unfinishedAcknowledgements=acknowledgeUnfinished(state,item.id,'Exam detail unavailable',2000);
 state.diagnosticsUi.assessment.query='UI-only change';assert.equal(unfinishedItems(state)[0].acknowledged,true);
 state.diagnosticsUi.assessment.recordedAt=3000;state.diagnosticsUi.assessment.recordedSignature=observationSignature(['upper'],{Stridor:'uncertain'},gates);
 assert.equal(unfinishedItems(state).length,0);
 state.diagnosticsUi.assessment.findings.Stridor='present';assert.equal(unfinishedItems(state).length,1);
 state.diagnosticsUi.assessment.gates=[];assert.equal(unfinishedItems(state).length,0);
});

test('an explicit leave-incomplete acknowledgement never changes findings and expires when the item changes',()=>{
 const state=base();state.events=[event('sheet','Treatment worksheet',{Worksheet:'Procedure','Worksheet status':'In progress','Care status':'Not recorded'})];
 const original=structuredClone(state.events);
 assert.throws(()=>acknowledgeUnfinished(state,'event:sheet',''),/why/);
 state.unfinishedAcknowledgements=acknowledgeUnfinished(state,'event:sheet','Information unavailable at handoff',4000);
 const item=unfinishedItems(state)[0];assert.equal(item.acknowledged,true);assert.equal(item.blocking,false);
 assert.equal(item.acknowledgementReason,'Information unavailable at handoff');assert.deepEqual(state.events,original);
 state.worksheetDrafts.sheet={Details:'New unsubmitted detail'};
 assert.equal(unfinishedItems(state)[0].acknowledged,false);assert.equal(unfinishedSummary(state).unresolvedCount,1);
 assert.equal(state.events[0].data['Care status'],'Not recorded');
});

test('investigation lifecycle remains pending until explicit review or an explicit terminal status',()=>{
 for(const status of ['Not recorded','Requested','Collected / performed','Result available']){
  const state=base();state.events=[event('lab','Lab / investigation',{'Test / investigation':'Example test','Investigation status':status})];
  assert.equal(unfinishedItems(state).length,1,status);
 }
 for(const status of ['Reviewed','Not obtained','Cancelled']){
  const state=base();state.events=[event('lab','Lab / investigation',{'Test / investigation':'Example test','Investigation status':status})];
  assert.equal(unfinishedItems(state).length,0,status);
 }
 const legacy=base();legacy.events=[event('lab','Lab / investigation',{'Test / investigation':'Legacy test',Result:'Explicit historical result'})];
 assert.equal(unfinishedItems(legacy).length,0,'old results without a lifecycle field stay compatible');
});

test('handoff uses explicitly recorded sources and the latest single vital set without backfilling',()=>{
 const state=base();state.events=[event('history','Patient history',{'Presenting concern':'Recorded concern'}),event('v1','Vitals',{'Heart rate (beats/min)':'88','SpO2 (%)':'96'}),event('v2','Vitals',{'SpO2 (%)':'94'},2000),event('med','Medication',{Drug:'Example',Status:'Ordered','Ordered dose / rate':'Entered order'}),event('sheet','Treatment worksheet',{Worksheet:'Intubation','Worksheet status':'Completed','Care status':'Not recorded'}),event('review','Handoff summary',{'Reviewed handoff':'Explicitly reviewed wording','Linked records':['v2','med'],'Reviewed at':'2026-12-01T12:00:00Z'},3000)];
 state.events.find(entry=>entry.id==='med').data['Administration time']='2026-11-30T11:55';
 state.vitalsDraft={'Heart rate (beats/min)':'123'};state.handoffDraft='UNREVIEWED DRAFT CONTENT';
 const before=structuredClone(state),summary=buildHandoffSummary(state),vitals=summary.sections.find(section=>section.id==='vitals').items[0];
 assert.equal(vitals.sourceId,'v2');assert.deepEqual(vitals.fields,[{label:'SpO2 (%)',value:'94'}]);
 assert.ok(!JSON.stringify(summary.sections).includes('123'));assert.ok(!JSON.stringify(summary.sections).includes('UNREVIEWED DRAFT CONTENT'));
 const medication=summary.sections.find(section=>section.id==='medications').items[0];assert.equal(medication.fields.find(field=>field.label==='Status').value,'Ordered');
 assert.equal(medication.fields.find(field=>field.label==='Administration time').value,'2026-11-30T11:55');
 const treatment=summary.sections.find(section=>section.id==='treatment').items[0];assert.equal(treatment.fields.find(field=>field.label==='Care status').value,'Not recorded');
 assert.equal(summary.sections.find(section=>section.id==='reviewed-handoff').items[0].sourceId,'review');
 for(const id of ['history','v2','med','sheet','review'])assert.ok(summary.sourceIds.includes(id));
 assert.deepEqual(state,before);
});

test('clinical values retain explicit uncertainty while internal fields and nested row objects display clearly',()=>{
 const data={'Care status':'Not recorded','Quick entry':'Yes','Team member ID':'ab','Documenter ID':'ab',Attempts:[{'Attempt number':'1',Result:'Uncertain'},{'Attempt number':'2',Result:'Not recorded'}],'Linked records':['lab']};
 const clean=Object.fromEntries(clinicalDataEntries(data));assert.equal(clean['Care status'],'Not recorded');assert.equal(clean['Quick entry'],undefined);assert.equal(clean['Documenter ID'],undefined);
 const rows=formatRecordValue(data.Attempts);assert.match(rows,/1\. Attempt number: 1/);assert.match(rows,/2\. Attempt number: 2/);assert.ok(!rows.includes('[object Object]'));
 assert.equal(formatRecordValue(data['Linked records'],{eventLabels:new Map([['lab','Recorded test [E2]']])}),'Recorded test [E2]');
});

test('handoff keeps each assessment source time separate and late entries cannot replace a newer timed examination',()=>{
 const state=base(),start=Date.parse('2026-11-30T12:00:00Z'),at=minutes=>new Date(start+minutes*60000).toISOString();
 state.events=[
  event('legacy-neuro','Vitals',{'GCS total':'15','NIHSS total':'4'},start),
  event('latest-vitals','Vitals',{'Heart rate (beats/min)':'90'},start+60000),
  event('nihss-latest-exam','NIHSS assessment',{'NIHSS total':'2','Assessment time':at(3),'Assessment time status':'Recorded'},start+240000),
  event('nihss-late-older-exam','NIHSS assessment',{'NIHSS total':'7','Assessment time':at(1),'Assessment time status':'Recorded'},start+300000),
  event('nihss-untimed-old','NIHSS assessment',{'Assessment limitations':'Earlier untimed documentation','Assessment time status':'Not recorded'},start+360000),
  event('nihss-untimed-new','NIHSS assessment',{'Assessment limitations':'Latest untimed documentation','Assessment time status':'Not recorded'},start+420000),
  event('race','RACE assessment',{'RACE total':'0','Assessment time':at(2)},start+480000),
  event('mse','Mental status examination',{'Speech':'Recorded speech observation','Assessment time':at(4),'MSE documentation status':'Complete'},start+540000)
 ];
 state.flowDrafts={'RASS assessment':{RASS:'-1 · Drowsy','Assessment context':'UNRECORDED ASSESSMENT'}};
 const before=structuredClone(state),summary=buildHandoffSummary(state),items=summary.sections.find(section=>section.id==='assessment-tools').items;
 assert.deepEqual(items.map(item=>item.sourceId),['nihss-latest-exam','nihss-untimed-new','race','mse']);
 const timed=items[0],untimed=items[1];
 assert.equal(timed.time,start+240000);assert.equal(timed.assessmentTime,start+180000);assert.equal(timed.timeLabel,'Recorded');
 assert.equal(timed.fields.find(field=>field.label==='Assessment time').value,at(3));
 assert.equal(untimed.assessmentTime,null);assert.match(untimed.label,/assessment time not recorded/);
 assert.ok(!JSON.stringify(summary.sections).includes('UNRECORDED ASSESSMENT'));
 const vitals=summary.sections.find(section=>section.id==='vitals').items[0];
 assert.equal(vitals.sourceId,'latest-vitals');assert.deepEqual(vitals.fields,[{label:'Heart rate (beats/min)',value:'90'}]);
 for(const id of ['latest-vitals','nihss-latest-exam','nihss-untimed-new','race','mse'])assert.ok(summary.sourceIds.includes(id));
 assert.ok(!summary.sourceIds.includes('nihss-late-older-exam'));assert.deepEqual(state,before);
});

test('assessment backups preserve raw drafts, legacy embedded scores, linked sources and audited independent edits',()=>{
 const state=base();state.assessmentPage='nihss';
 const vitals=event('legacy','Vitals',{'GCS total':'13','NIHSS total':'8','Stroke findings / limitations':'Original legacy detail'});
 const original=event('gcs','GCS assessment',{'GCS eye':'NT · Not testable','Assessment time status':'Not recorded','Linked records':['legacy']},2000);
 const replacement={...original.data,'GCS verbal':'NT · Not testable','Assessment limitations':'Recorded limitation'};
 state.events=[vitals,original,{...event('gcs-correction','Correction',{Reason:'Documented limitation'},3000),target:'gcs',correctedTime:2000,replacement,voided:false}];
 state.flowDrafts={'NIHSS assessment':{'Assessment time':'2026-11-30T12:','Assessment context':'RAW DRAFT'},'RACE assessment':{'RACE total':'1e'}};
 state.eventDrafts.gcs={'GCS motor':'raw partial selection'};
 state.vitalsDraft={'Heart rate (beats/min)':'-','GCS eye':'3 · To sound','Stroke findings / limitations':'Legacy unsaved detail'};
 state.vitalsAmendment={eventId:'legacy',draft:{'NIHSS total':'1e','Orientation (A&O)':'x2'}};
 const restored=validateEncounterBackup(createEncounterBackup(state,{now:4000}));
 assert.deepEqual(restored,state);assert.equal(effectiveEvents(restored.events).find(entry=>entry.id==='gcs').data['Assessment limitations'],'Recorded limitation');
 assert.deepEqual(restored.events[1],original);assert.equal(restored.events[0].data['NIHSS total'],'8');
 assert.equal(restored.vitalsDraft['Heart rate (beats/min)'],'-');assert.equal(restored.vitalsAmendment.draft['NIHSS total'],'1e');
});

test('new treatment rows retain source identity and uncertainty in handoff while ECG stays an investigation',()=>{
 const state=base(),defib=event('defib','Treatment worksheet',{Worksheet:'Defibrillation','Worksheet status':'Completed','Care status':'Not recorded',Deliveries:[{id:'blank'},{id:'delivered','Delivery status':'Delivered','Energy actually delivered (J)':'200'}]}),ecg=event('ecg','Treatment worksheet',{Worksheet:'12-lead ECG','Worksheet status':'Completed','Care status':'Not recorded','ECG recordings':[{id:'trace','Acquisition status':'Uncertain','Machine interpretation':'Device statement','Clinician interpretation':'Clinical interpretation deferred','Transmission status':'Not sent'}],'Linked records':['defib']},2000);
 state.events=[defib,ecg,event('pacing','Treatment worksheet',{Worksheet:'Transcutaneous pacing','Worksheet status':'In progress','Care status':'Not recorded','Pacing observations':[{id:'p1','Observation type':'Reassessment','Electrical capture':'Present','Mechanical capture':'Absent'}]},3000)];
 const before=structuredClone(state),handoff=buildHandoffSummary(state),treatment=handoff.sections.find(section=>section.id==='treatment'),investigations=handoff.sections.find(section=>section.id==='investigations');
 assert.deepEqual(treatment.items.map(item=>item.sourceId),['defib','pacing']);assert.deepEqual(investigations.items.map(item=>item.sourceId),['ecg']);
 const delivery=treatment.items[0].fields.find(field=>field.label==='Deliveries').value;
 assert.deepEqual(delivery,defib.data.Deliveries);assert.equal(delivery[1].Time,undefined);
 assert.equal(treatment.items[0].fields.find(field=>field.label==='Care status').value,'Not recorded');
 assert.deepEqual(investigations.items[0].fields.find(field=>field.label==='ECG recordings').value,ecg.data['ECG recordings']);
 assert.deepEqual(investigations.items[0].fields.find(field=>field.label==='Linked records').value,['defib']);
 assert.deepEqual(handoff.unfinished.map(item=>item.eventId),['pacing']);assert.equal(new Set(handoff.sourceIds).size,3);assert.deepEqual(state,before);
 state.worksheetDrafts={pacing:{'Pacing observations':[{id:'p1','Output (mA)':'1e','Time':'not a time'}]},ecg:{'ECG recordings':[{id:'trace','Acquisition time':'2026-11-30T12:','Transmission time':'raw incomplete'}]}};
 const restored=validateEncounterBackup(createEncounterBackup(state,{now:4000}));assert.deepEqual(restored,state);
 assert.equal(restored.worksheetDrafts.pacing['Pacing observations'][0]['Output (mA)'],'1e');assert.equal(restored.worksheetDrafts.ecg['ECG recordings'][0]['Acquisition time'],'2026-11-30T12:');
});

test('versioned backup round-trips every audit record, draft, preference and repeated-row value',()=>{
 const state=base();state.events=[event('sheet','Treatment worksheet',{Worksheet:'Procedure','Worksheet status':'In progress','Care status':'Not recorded',Attempts:[{Outcome:'Uncertain'}]}),{...event('correction','Correction',{Reason:'Explicit edit'},2000),target:'sheet',correctedTime:1000,replacement:{Worksheet:'Procedure','Worksheet status':'In progress','Care status':'Not recorded',Attempts:[{Outcome:'Recorded response'}]},voided:false}];
 state.worksheetDrafts.sheet={'Procedure time':'incomplete input'};state.eventDrafts.sheet={Details:'Unsubmitted'};state.handoffDraft='Unreviewed wording';
 state.flowDrafts={'Patient history':{'Presenting concern':'Unsubmitted history'}};
 const backup=createEncounterBackup(state,{now:3000}),restored=validateEncounterBackup(JSON.stringify(backup));
 assert.equal(backup.format,BACKUP_FORMAT);assert.equal(backup.version,1);assert.equal(backup.createdAt,3000);
 assert.deepEqual(restored,state);restored.preferences.theme='light';assert.equal(state.preferences.theme,'dark');
 assert.equal(restored.worksheetDrafts.sheet['Procedure time'],'incomplete input');
});

test('backup rejects unsupported schema, duplicate ids, orphan corrections and malformed links or drafts',()=>{
 const state=base();state.events=[event('note','Note',{'Clinical note':'Known detail'})];
 const valid=createEncounterBackup(state,{now:3000});
 const mutate=fn=>{const copy=structuredClone(valid);fn(copy);return copy;};
 const bad=[
  mutate(copy=>copy.version=999),mutate(copy=>copy.format='other-app'),mutate(copy=>copy.createdAt='yesterday'),
  mutate(copy=>copy.state.events.push(structuredClone(copy.state.events[0]))),
  mutate(copy=>copy.state.events[0].t='1000'),mutate(copy=>copy.state.events[0].data=[]),
  mutate(copy=>copy.state.events.push({...event('bad','Correction',{}),target:'missing',replacement:{}})),
  mutate(copy=>copy.state.events[0].data['Linked records']=['missing']),
  mutate(copy=>copy.state.eventDrafts={missing:{Details:'Stranded'}}),
  mutate(copy=>copy.state.preferences.theme='unknown-mode'),
  mutate(copy=>copy.state.preferences.pinnedMeds={unexpected:'object'}),
  mutate(copy=>copy.state.run['Run name / number']={unexpected:'object'}),
  mutate(copy=>copy.state.timelineUi=[]),
  mutate(copy=>copy.state.vitalsAmendment={eventId:'missing',draft:{}})
 ];
 for(const backup of bad)assert.throws(()=>validateEncounterBackup(backup),/Invalid encounter backup/);
 const dangerous=JSON.stringify(valid).replace('"Clinical note":"Known detail"','"__proto__":{"polluted":true}');
 assert.throws(()=>validateEncounterBackup(dangerous),/unsafe object key/);assert.equal({}.polluted,undefined);
 assert.throws(()=>validateEncounterBackup('{broken'),/valid JSON/);
});

test('backup refuses values JSON would silently coerce or omit from clinical data',()=>{
 for(const value of [NaN,Infinity,()=>{},Symbol('bad'),1n]){
  const state=base();state.events=[event('note','Note',{Value:value})];
  assert.throws(()=>createEncounterBackup(state),/Invalid encounter backup/);
 }
 const state=base();state.events=[event('note','Note',{Rows:[undefined]})];
 assert.throws(()=>createEncounterBackup(state),/cannot be preserved/);
});

test('backup rejects markup-bearing identifiers while preserving clinical free text',()=>{
 const state=base();state.events=[event('note_1-safe','Note',{'Clinical note':'Patient says "<quoted words>" & other observations.'})];
 state.team=[{id:'member-1_safe',name:'A. Clinician'}];
 const backup=createEncounterBackup(state,{now:3000});
 assert.equal(validateEncounterBackup(backup).events[0].data['Clinical note'],state.events[0].data['Clinical note']);
 for(const badId of ['note" onfocus="alert(1)','<script>','has space','a/b']){
  const eventCopy=structuredClone(backup);eventCopy.state.events[0].id=badId;
  assert.throws(()=>validateEncounterBackup(eventCopy),/valid identifier/);
  const teamCopy=structuredClone(backup);teamCopy.state.team[0].id=badId;
  assert.throws(()=>validateEncounterBackup(teamCopy),/valid identifier/);
 }
});
