import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineCategory,eventUnfinished,timelineEventLabel,timelineEventSummary,filterTimelineEvents,timelineControlsHTML,eventDetailHTML,vitalTrendModel,vitalTrendsHTML,wireTimelineControls,wireVitalTrends} from '../timeline-ui.mjs';

import {assessmentToolFields,normalizeAssessmentTool} from '../assessment-tools.mjs';

const event=(id,type,data={},t=1000)=>({id,type,data,t,entered:t});
const administered=event('med','Medication',{Drug:'Epinephrine',Status:'Administered',Context:'Cardiac arrest',Delivery:'Bolus','Actual dose / rate':'1','Dose units':'mg',Route:'IV'});

test('timeline filters retain source order, separate notes from treatments, and search clinical text',()=>{
 const events=[event('v','Vitals',{'SpO2 (%)':'94'}),administered,event('p','Treatment worksheet',{Worksheet:'Procedure',Procedure:'Chest drain','Site / side':'Left','Worksheet status':'In progress'}),event('n','Treatment worksheet',{Worksheet:'Note','Note title':'Family update','Clinical note':'Spoke with receiving team','Worksheet status':'Completed','Team member ID':'secret-internal-token'}),event('c','Correction',{},1500)];
 const before=JSON.stringify(events);
 assert.deepEqual(filterTimelineEvents(events).map(e=>e.id),['v','med','p','n']);
 assert.deepEqual(filterTimelineEvents(events,{filter:'assessments'}).map(e=>e.id),['v']);
 assert.deepEqual(filterTimelineEvents(events,{filter:'treatments'}).map(e=>e.id),['p']);
 assert.deepEqual(filterTimelineEvents(events,{filter:'notes',query:'RECEIVING family'}).map(e=>e.id),['n']);
 assert.deepEqual(filterTimelineEvents(events,{query:'secret-internal-token'}),[]);
 assert.deepEqual(filterTimelineEvents(events,{filter:'meds',query:'Epinephrine IV'}).map(e=>e.id),['med']);
 assert.deepEqual(filterTimelineEvents(events,{filter:'unfinished'}).map(e=>e.id),['p']);
 assert.equal(timelineCategory(event('a','Clinical reassessment')),'assessments');
 assert.equal(JSON.stringify(events),before);
});

test('unfinished status follows actual medication completeness and supports caller review rules',()=>{
 assert.equal(eventUnfinished(administered),false);
 const pending=event('pending','Medication',{Drug:'Amiodarone'});
 assert.equal(eventUnfinished(pending),true);
 assert.equal(eventUnfinished(event('w','Treatment worksheet',{Worksheet:'Intubation','Worksheet status':'Completed','Care status':'Not recorded'})),false);
 assert.deepEqual(filterTimelineEvents([pending,administered],{filter:'unfinished',isUnfinished:e=>e.id==='med'}).map(e=>e.id),['med']);
 const html=timelineControlsHTML({events:[pending,administered],filter:'meds',query:'<script>'});
 assert.match(html,/data-timeline-filter="meds" aria-pressed="true"/);
 assert.match(html,/value="&lt;script&gt;"/);
 assert.match(html,/0 of 2 events/);
 assert.equal((html.match(/data-timeline-filter=/g)||[]).length,7);
 assert.match(html,/data-timeline-filter="operations"/);
});

test('row labels and summaries expose actual clinical content without implying performed care',()=>{
 const procedure=event('p','Treatment worksheet',{Worksheet:'Procedure',Procedure:'Chest decompression','Site / side':'Left','Procedure result':'No result obtained','Care status':'Attempted','Worksheet status':'In progress',Attempts:[{id:'a1',Result:'Unsuccessful'},{id:'a2',Result:'Aborted'}],Reassessments:[{'Observed response':'Unchanged'}]});
 assert.equal(timelineEventLabel(procedure),'Chest decompression');
 const summary=timelineEventSummary(procedure);
 for(const text of ['Left','No result obtained','2 attempt entries','Last result: Aborted','Reassessment: Unchanged','Care: Attempted','Documentation in progress'])assert.ok(summary.includes(text),text);
 assert.ok(!summary.includes('Performed'));
 assert.ok(!timelineEventSummary(event('empty','Treatment worksheet',{Worksheet:'Intubation',Attempts:[{id:'empty-row'}]})).includes('attempt entr'));
 assert.equal(timelineEventLabel(event('n','Treatment worksheet',{Worksheet:'Note','Note title':'Consent discussion'})),'Consent discussion');
 assert.match(timelineEventSummary(administered),/Administered · Actual 1 mg · IV · Bolus/);
 assert.equal(timelineEventSummary(event('p','Medication',{Drug:'Epinephrine'})),'Status pending · Dose pending');
 assert.match(timelineEventSummary(event('w','Medication',{Drug:'Other','Other drug / fluid':'Fluid',Status:'Withheld','Indication / reason withheld':'Not indicated'})),/^Withheld · Not indicated$/);
 assert.match(timelineEventSummary(event('v','Vitals',{'Heart rate (beats/min)':'0','SpO2 (%)':'0'})),/HR 0 · SpO₂ 0%/);
});

test('electrical worksheet summaries distinguish documented rows, delivered shocks and separate capture findings',()=>{
 const blank=event('blank','Treatment worksheet',{Worksheet:'Defibrillation','Worksheet status':'Completed','Care status':'Not recorded',Deliveries:[{id:'empty'}]});
 assert.equal(timelineEventSummary(blank),'Documentation complete');
 const unknown=event('unknown','Treatment worksheet',{Worksheet:'Defibrillation',Deliveries:[{id:'energy-only','Energy actually delivered (J)':'200'}]});
 assert.match(timelineEventSummary(unknown),/1 delivery entry/);assert.match(timelineEventSummary(unknown),/Delivery status not recorded/);assert.ok(!timelineEventSummary(unknown).includes('shock'));
 const cardioversion=event('cardioversion','Treatment worksheet',{Worksheet:'Synchronized cardioversion',Deliveries:[
  {id:'blank'},{id:'confirmed','Delivery status':'Delivered','Energy actually delivered (J)':'100',Synchronization:'Confirmed before delivery'},
  {id:'not-delivered','Delivery status':'Attempted; not delivered','Energy actually delivered (J)':'150',Synchronization:'Not confirmed'}
 ]});
 const summary=timelineEventSummary(cardioversion);assert.match(summary,/1 shock recorded as delivered/);assert.match(summary,/2 delivery entries/);assert.match(summary,/Attempted; not delivered/);assert.match(summary,/Synchronization: Not confirmed/);
 const pacing=timelineEventSummary(event('pacing','Treatment worksheet',{Worksheet:'Transcutaneous pacing','Pacing observations':[
  {id:'empty'},{id:'p1','Observation type':'Reassessment','Rate (beats/min)':'70','Output (mA)':'80','Electrical capture':'Present','Mechanical capture':'Absent'}
 ]}));
 for(const phrase of ['1 pacing observation','Latest entry: Reassessment','Rate: 70 beats/min','Output: 80 mA','Electrical capture: Present','Mechanical capture: Absent'])assert.ok(pacing.includes(phrase),phrase);
 assert.match(timelineEventSummary(event('legacy','Electrical therapy',{'Energy actually delivered (J)':'200',Therapy:'Defibrillation'})),/200 J delivered/);
});

test('ECG documentation stays an assessment and separates acquisition, machine interpretation and clinical review',()=>{
 const ecg=event('ecg','Treatment worksheet',{Worksheet:'12-lead ECG','Worksheet status':'Completed','Care status':'Performed','ECG recordings':[
  {id:'empty'},{id:'trace','Acquisition status':'Acquired','Lead configuration':'12-lead','Tracing quality':'Limited','Machine interpretation':'Machine statement','Clinician interpretation':'Clinical review uncertain','Transmission status':'Not sent'}
 ]});
 assert.equal(timelineCategory(ecg),'assessments');assert.deepEqual(filterTimelineEvents([ecg],{filter:'treatments'}),[]);
 const summary=timelineEventSummary(ecg);for(const phrase of ['1 recording entry','Acquisition: Acquired','Machine interpretation: Machine statement','Clinician interpretation: Clinical review uncertain','Transmission: Not sent','Documentation complete'])assert.ok(summary.includes(phrase),phrase);
 assert.ok(!summary.includes('Care: Performed'));
 const blank=event('blank-ecg','Treatment worksheet',{Worksheet:'12-lead ECG','Worksheet status':'Completed','ECG recordings':[{id:'blank'}]});
 assert.equal(timelineEventSummary(blank),'Documentation complete');
 const details=eventDetailHTML(event('rows','Treatment worksheet',{Worksheet:'Procedure',Deliveries:[{id:'empty'}],'Pacing observations':[{id:'p','Mechanical capture':'Absent'}],'ECG recordings':[{id:'e','Acquisition status':'Not acquired'}]}));
 for(const label of ['Delivery entry 1','Pacing observation 1','ECG recording entry 1','Not acquired','Absent'])assert.ok(details.includes(label),label);
 assert.ok(!details.includes('Shock 1'));assert.ok(!details.includes('id: empty'));
});

test('procedure-specific summaries expose recorded site, device and response without claiming success',()=>{
 const needle=timelineEventSummary(event('needle','Treatment worksheet',{Worksheet:'Needle decompression',Attempts:[{id:'a1',Side:'Left',Site:'Explicitly documented site','Device / technique':'Recorded catheter',Result:'Uncertain','Air release':'Not observed','Observed response':'Unchanged'}]}));
 for(const phrase of ['Side: Left','Site: Explicitly documented site','Air release: Not observed','Observed response: Unchanged','Last result: Uncertain'])assert.ok(needle.includes(phrase),phrase);
 const sga=timelineEventSummary(event('sga','Treatment worksheet',{Worksheet:'Supraglottic airway',Attempts:[{id:'a1','Device / technique':'Recorded device','Device size':'4',Result:'Position uncertain'}],'Position / ventilation status':'Uncertain','Waveform capnography':'Absent'}));
 for(const phrase of ['Device: Recorded device','Size: 4','Uncertain','Capnography: Absent','Position uncertain'])assert.ok(sga.includes(phrase),phrase);
 const hemorrhage=timelineEventSummary(event('bleeding','Treatment worksheet',{Worksheet:'Hemorrhage control','Hemorrhage applications':[{id:'blank'},{id:'application',Method:'Tourniquet',Side:'Right',Site:'Recorded site','Hemostasis observation':'Bleeding continuing'}]}));
 for(const phrase of ['1 application entry','Method: Tourniquet','Hemostasis: Bleeding continuing'])assert.ok(hemorrhage.includes(phrase),phrase);
 const splint=timelineEventSummary(event('splint','Treatment worksheet',{Worksheet:'Splinting / stabilization','Site / side':'Left arm','Splint / stabilization type':'Recorded splint','Distal pulse / perfusion after':'Uncertain','Sensation after':'Reduced','Motor findings after':'Not assessed'}));
 for(const phrase of ['Left arm','Recorded splint','Distal perfusion after: Uncertain','Sensation after: Reduced','Motor findings after: Not assessed'])assert.ok(splint.includes(phrase),phrase);
 for(const summary of [needle,sga,hemorrhage,splint])assert.ok(!summary.includes('Care: Performed'));
});

test('assessment summaries categorize MSE and never derive a displayed total from component fields',()=>{
 const components={'GCS eye':'4 · Spontaneous','GCS verbal':'5 · Oriented','GCS motor':'6 · Obeys commands','Assessment completion':'Complete'};
 const unscored=event('components','GCS assessment',components),scored=event('total','GCS assessment',{...components,'GCS total':'15'});
 assert.match(timelineEventSummary(unscored),/Total not recorded/);assert.ok(!timelineEventSummary(unscored).includes('15/15'));
 assert.match(timelineEventSummary(scored),/GCS 15\/15/);
 assert.match(timelineEventSummary(event('zero','RACE assessment',{'RACE total':'0'})),/RACE 0\/9/);
 const partial=event('partial','Mental status examination',{'Speech':'Explicit speech observation'}),complete=event('complete','Mental status examination',{'Assessment tool ID':'mse','Assessment context':'Clinical context','Assessment limitations':'Recorded limitation','Speech':'Explicit speech observation','Mood (reported)':'Reported mood','Affect (observed)':'Observed affect','MSE documentation status':'Complete'});
 assert.equal(timelineCategory(partial),'assessments');assert.equal(eventUnfinished(partial),true);assert.equal(eventUnfinished(complete),false);
 assert.match(timelineEventSummary(partial),/Speech: Explicit speech observation/);
 assert.match(timelineEventSummary(complete),/^Speech: Explicit speech observation/);assert.ok(!timelineEventSummary(complete).includes('Assessment tool ID'));
 assert.ok(!timelineEventSummary(complete).includes('Total'));assert.ok(!timelineEventSummary(complete).includes('/'));
 assert.deepEqual(filterTimelineEvents([partial,scored,event('note','Note',{})],{filter:'assessments'}).map(e=>e.id),['partial','total']);
});

test('clinical details hide bookkeeping in collapsed history and render linked and repeated records safely',()=>{
 const record=event('procedure','Treatment worksheet',{Worksheet:'Procedure',Procedure:'<script>alert(1)</script>','Site / side':'Left','Team member ID':'private-id','Team color':'red','Quick entry':true,Attempts:[{id:'attempt-secret',Time:'2026-01-01T12:00',Result:'Unsuccessful'}],'Linked records':['med','absent']});
 const correction={...event('c','Correction',{Reason:'Recorder correction'},2000),target:'procedure'};
 const html=eventDetailHTML(record,{events:[record,administered,correction],clock:String});
 const [clinical,history]=html.split('<details class="record-history">');
 assert.ok(!clinical.includes('private-id'));assert.ok(!clinical.includes('Team color'));assert.ok(!clinical.includes('attempt-secret'));
 assert.ok(clinical.includes('Unsuccessful'));assert.ok(clinical.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
 assert.match(clinical,/data-action="open-linked-record" data-kind="med"/);assert.match(clinical,/Linked record unavailable/);
 assert.match(history,/private-id/);assert.match(history,/Recorder correction/);assert.match(history,/Record history · 1 amendment/);
 assert.ok(!html.includes('<details class="record-history" open'));
});

test('trend model preserves exact values, zero, missing measurements and selected units without conversion',()=>{
 const events=[event('one','Vitals',{'Heart rate (beats/min)':'80','Blood glucose':'90','Glucose units':'mg/dL'},1000),event('two','Vitals',{'SpO2 (%)':'95','Blood glucose':'5.1','Glucose units':'mmol/L'},2000),event('three','Vitals',{'Heart rate (beats/min)':'0','Blood glucose':'HI','Glucose units':'mg/dL'},3000)];
 const hr=vitalTrendModel(events,{variable:'heart-rate'});
 assert.deepEqual(hr.points.map(p=>[p.id,p.value]),[['one',80],['three',0]]);
 assert.deepEqual(hr.gaps.map(p=>p.id),['two']);assert.deepEqual(hr.domain,[1000,3000]);
 const glucose=vitalTrendModel(events,{variable:'glucose',unit:'mg/dL'});
 assert.deepEqual(glucose.points.map(p=>p.value),[90]);
 assert.deepEqual(glucose.gaps.map(p=>p.reason),['Recorded in mmol/L','Recorded as HI']);
 const other=vitalTrendModel(events,{variable:'glucose',unit:'mmol/L'});
 assert.deepEqual(other.points.map(p=>p.value),[5.1]);assert.equal(other.measurements[0].raw,'90');
});

test('new untimed vital measurements remain unplotted and legacy events retain their timestamp',()=>{
 const events=[event('legacy','Vitals',{'Heart rate (beats/min)':'80'},1000),event('untimed','Vitals',{'Heart rate (beats/min)':'150','Measurement time status':'Not recorded','Time certainty':'Not entered'},2000),event('explicit','Vitals',{'Heart rate (beats/min)':'90','Measurement time status':'Recorded'},3000)];
 const model=vitalTrendModel(events);
 assert.deepEqual(model.points.map(p=>p.id),['legacy','explicit']);
 assert.deepEqual(model.untimedMeasurements.map(p=>p.id),['untimed']);assert.equal(model.untimedMeasurements[0].t,null);
 assert.equal(model.gaps.length,0);assert.deepEqual(model.domain,[1000,3000]);
 const html=vitalTrendsHTML({events,clock:String});
 assert.ok(!html.includes('data-measured-value="150"'));assert.match(html,/Record created 2000/);assert.match(html,/no recorded measurement time/);
 assert.match(html,/150 beats\/min/);
});

test('assessment trends preserve legacy scores and use only each separate record explicit assessment time',()=>{
 const start=Date.parse('2026-11-30T12:00:00Z'),at=minutes=>new Date(start+minutes*60000).toISOString();
 const events=[
  event('legacy','Vitals',{'GCS total':'14'},start),
  event('ordinary-vitals','Vitals',{'Heart rate (beats/min)':'90'},start+30000),
  event('legacy-nt','Vitals',{'GCS eye':'NT · Not testable'},start+60000),
  event('newer-exam','GCS assessment',{'GCS total':'13','Assessment time':at(3),'Assessment time status':'Recorded'},start+240000),
  event('late-older-exam','GCS assessment',{'GCS total':'12','Assessment time':at(2),'Assessment time status':'Recorded'},start+300000),
  event('untimed','GCS assessment',{'GCS total':'11','Assessment time status':'Not recorded'},start+360000),
  event('invalid-time','GCS assessment',{'GCS total':'10','Assessment time':'invalid'},start+420000),
  event('components-only','GCS assessment',{'GCS eye':'4 · Spontaneous','GCS verbal':'5 · Oriented','GCS motor':'6 · Obeys commands','Assessment time':at(4)},start+480000)
 ];
 const before=structuredClone(events),model=vitalTrendModel(events,{variable:'gcs'});
 assert.deepEqual(model.points.map(point=>[point.id,point.value,point.t]),[['legacy',14,start],['late-older-exam',12,start+120000],['newer-exam',13,start+180000]]);
 assert.deepEqual(model.gaps.map(point=>point.id),['legacy-nt','components-only']);
 assert.deepEqual(model.untimedMeasurements.map(point=>point.id),['untimed','invalid-time']);
 assert.ok(!model.measurements.some(point=>point.id==='ordinary-vitals'));assert.deepEqual(model.domain,[start,start+240000]);
 const html=vitalTrendsHTML({events,variable:'gcs',clock:String});
 assert.match(html,/Assessment time/);assert.match(html,/Measurement time/);assert.match(html,/data-kind="untimed"/);
 assert.match(html,/11 points/);assert.ok(!html.includes('data-measured-value="11"'));assert.ok(!html.includes('data-measured-value="15"'));
 assert.equal((html.match(/class="trend-point"/g)||[]).length,3);assert.deepEqual(events,before);
});

test('RASS, NIHSS and RACE trends keep recorded zero and negative scores and never convert unknown values to zero',()=>{
 const start=Date.parse('2026-11-30T12:00:00Z'),time='2026-11-30T12:01:00Z';
 const events=[
  event('legacy-rass','Vitals',{RASS:'-2 · Light sedation'},start),
  event('legacy-rass-nt','Vitals',{RASS:'NT · Not assessable'},start+1000),
  event('rass-zero','RASS assessment',{RASS:'0 · Alert / calm','RASS score':'0','Assessment time':time},start+2000),
  event('rass-no-score','RASS assessment',{RASS:'-1 · Drowsy','Assessment time':time},start+3000),
  event('nihss-zero','NIHSS assessment',{'NIHSS total':'0','Assessment time':time},start+4000),
  event('nihss-partial','NIHSS assessment',{'Assessment limitations':'Not fully testable','Assessment time':time},start+5000),
  event('legacy-race','Vitals',{'RACE total':'3'},start),
  event('race-zero','RACE assessment',{'RACE total':'0','Assessment time':time},start+6000),
  event('race-invalid','RACE assessment',{'RACE total':'1e','Assessment time':time},start+7000),
  event('mse','Mental status examination',{'Speech':'Observed speech','Assessment time':time},start+8000)
 ];
 const rass=vitalTrendModel(events,{variable:'rass'});
 assert.deepEqual(rass.points.map(point=>[point.id,point.value]),[['legacy-rass',-2],['rass-zero',0]]);
 assert.equal(rass.points[0].raw,'-2 · Light sedation');assert.deepEqual(rass.gaps.map(point=>point.id),['legacy-rass-nt','rass-no-score']);
 assert.deepEqual(vitalTrendModel(events,{variable:'nihss'}).points.map(point=>[point.id,point.value]),[['nihss-zero',0]]);
 assert.deepEqual(vitalTrendModel(events,{variable:'race'}).points.map(point=>[point.id,point.value]),[['legacy-race',3],['race-zero',0]]);
 assert.equal(vitalTrendModel(events,{variable:'race'}).gaps[0].raw,'1e');
 for(const variable of ['rass','nihss','race'])assert.ok(!vitalTrendModel(events,{variable}).measurements.some(point=>point.id==='mse'));
});

test('intervention markers require explicit administration or performed care and use care time rather than worksheet start',()=>{
 const start=Date.parse('2026-01-01T12:00:00Z'),end=start+120000;
 const events=[event('v1','Vitals',{'Heart rate (beats/min)':'100'},start),event('v2','Vitals',{'Heart rate (beats/min)':'80'},end),{...administered,t:start+30000},event('ordered','Medication',{Drug:'Drug',Status:'Ordered'},start+40000),event('pending','Treatment worksheet',{Worksheet:'Procedure','Care status':'Not recorded'},start+50000),event('done','Treatment worksheet',{Worksheet:'Procedure',Procedure:'Procedure A','Care status':'Performed','Procedure time':'2026-01-01T12:01:00Z'},start),event('unknown-time','Treatment worksheet',{Worksheet:'Intubation','Care status':'Performed'},start+70000)];
 const model=vitalTrendModel(events);
 assert.deepEqual(model.interventions.map(p=>p.id),['med','done']);
 assert.equal(model.interventions[1].t,start+60000);
 assert.deepEqual(model.unplacedInterventions.map(p=>p.id),['unknown-time']);
 const html=vitalTrendsHTML({events,clock:String});
 assert.equal((html.match(/class="trend-point"/g)||[]).length,2);
 assert.equal((html.match(/class="trend-intervention"/g)||[]).length,2);
 assert.ok(!html.includes('<polyline'));assert.ok(!html.includes('<path'));
 assert.match(html,/No connecting line or interpolation/);assert.match(html,/without an actual time/);
 assert.match(html,/data-action="open-linked-record" data-kind="done"/);
});

test('new electrical markers use explicit delivery or pacing action times without duplicate parent markers or ECG treatment effects',()=>{
 const start=Date.parse('2026-11-30T12:00:00Z'),at=minutes=>new Date(start+minutes*60000).toISOString();
 const events=[
  event('v1','Vitals',{'Heart rate (beats/min)':'100'},start),event('v2','Vitals',{'Heart rate (beats/min)':'80'},start+600000),
  event('legacy-shock','Electrical therapy',{Therapy:'Defibrillation','Energy actually delivered (J)':'200'},start+60000),
  event('cardioversion','Treatment worksheet',{Worksheet:'Synchronized cardioversion','Care status':'Performed','Procedure time':at(0.1),Deliveries:[
   {id:'blank'},{id:'not-given','Delivery status':'Not delivered',Time:at(2),'Energy actually delivered (J)':'100'},
   {id:'given','Delivery status':'Delivered',Time:at(3),'Energy actually delivered (J)':'100',Synchronization:'Confirmed before delivery'},
   {id:'untimed','Delivery status':'Delivered','Energy actually delivered (J)':'150'},
   {id:'attempted','Delivery status':'Attempted; not delivered',Time:at(4),'Energy actually delivered (J)':'200'},
   {id:'uncertain','Delivery status':'Uncertain',Time:at(4.5)}
  ]},start+1000),
  event('parent-only-shock','Treatment worksheet',{Worksheet:'Defibrillation','Care status':'Performed','Procedure time':at(5),Deliveries:[]},start+2000),
  event('pacing','Treatment worksheet',{Worksheet:'Transcutaneous pacing','Care status':'Performed','Procedure time':at(0.2),'Pacing observations':[
   {id:'start','Observation type':'Pacing started',Time:at(2),'Rate (beats/min)':'70','Output (mA)':'80'},
   {id:'adjust','Observation type':'Settings adjusted',Time:at(6),'Output (mA)':'90'},
   {id:'recheck','Observation type':'Reassessment',Time:at(7),'Electrical capture':'Present','Mechanical capture':'Absent'},
   {id:'stop','Observation type':'Pacing stopped'},
   {id:'capture-only',Time:at(8),'Electrical capture':'Present'}
  ]},start+3000),
  event('ecg','Treatment worksheet',{Worksheet:'12-lead ECG','Care status':'Performed','Procedure time':at(4),'ECG recordings':[{id:'trace','Acquisition status':'Acquired','Acquisition time':at(4)}]},start+4000),
  event('needle','Treatment worksheet',{Worksheet:'Needle decompression','Care status':'Performed','Procedure time':at(8),Attempts:[{id:'a1',Result:'Documented result'}]},start+5000),
  event('blank-completed','Treatment worksheet',{Worksheet:'Defibrillation','Worksheet status':'Completed','Care status':'Not recorded',Deliveries:[{id:'only-id'}]},start+6000)
 ];
 const before=structuredClone(events),model=vitalTrendModel(events);
 assert.deepEqual(model.interventions.map(marker=>[marker.id,marker.rowId||null,marker.t]),[
  ['legacy-shock',null,start+60000],['pacing','start',start+120000],['cardioversion','given',start+180000],['pacing','adjust',start+360000],['needle',null,start+480000]
 ]);
 assert.deepEqual(model.unplacedInterventions.map(marker=>[marker.id,marker.rowId,marker.t]),[['cardioversion','untimed',null],['pacing','stop',null]]);
 assert.equal(model.unplacedInterventions[0].timeBasis,'Delivery time not recorded');assert.equal(model.unplacedInterventions[1].timeBasis,'Pacing action time not recorded');
 assert.ok(!model.interventions.some(marker=>marker.id==='ecg'||marker.id==='parent-only-shock'||marker.rowId==='recheck'||marker.rowId==='capture-only'));
 const html=vitalTrendsHTML({events,clock:String});assert.equal((html.match(/class="trend-intervention"/g)||[]).length,5);
 assert.match(html,/data-action="open-linked-record" data-kind="cardioversion"/);assert.match(html,/Delivery time not recorded/);assert.match(html,/Pacing action time not recorded/);
 assert.deepEqual(events,before);
});

test('new medication records use explicit administration time and never card selection time for markers',()=>{
 const start=Date.parse('2026-01-01T12:00:00Z');
 const events=[event('v1','Vitals',{'Heart rate (beats/min)':'100'},start),event('v2','Vitals',{'Heart rate (beats/min)':'90'},start+120000),
  {...administered,id:'untimed-med',t:start+10000,data:{...administered.data,'Administration time status':'Not recorded','Administration time':''}},
  {...administered,id:'timed-med',t:start+20000,data:{...administered.data,'Administration time status':'Recorded','Administration time':'2026-01-01T12:01:30Z'}},
  {...administered,id:'legacy-med',t:start+30000}];
 const model=vitalTrendModel(events);
 assert.deepEqual(model.interventions.map(e=>[e.id,e.t]),[['legacy-med',start+30000],['timed-med',start+90000]]);
 assert.deepEqual(model.unplacedInterventions.map(e=>e.id),['untimed-med']);
 assert.equal(model.unplacedInterventions[0].timeBasis,'Administration time not recorded');
 const html=vitalTrendsHTML({events,clock:String});assert.match(html,/Administration time not recorded/);assert.match(html,/data-kind="untimed-med"/);
});

test('timeline and trend control listeners preserve input and deliver caller-owned state',()=>{
 const listeners=new Map(),changes=[],filters=['all','meds'].map(id=>({dataset:{timelineFilter:id},pressed:id==='all',hasAttribute:key=>key==='data-timeline-filter',setAttribute(key,value){if(key==='aria-pressed')this.pressed=value==='true';}}));
 const input={value:'',focus(){this.focused=true;}},clear={hidden:true};
 const element={addEventListener:(type,fn)=>listeners.set(type,fn),removeEventListener:type=>listeners.delete(type),contains:()=>true,querySelector:selector=>selector.includes('search')?input:selector.includes('clear')?clear:filters.find(f=>f.pressed),querySelectorAll:()=>filters};
 const cleanup=wireTimelineControls(element,{onChange:v=>changes.push(v)});
 listeners.get('click')({target:{closest:()=>filters[1]}});
 input.value='epi';listeners.get('input')({target:{matches:()=>true,value:input.value}});
 assert.deepEqual(changes,[{filter:'meds',query:''},{filter:'meds',query:'epi'}]);assert.equal(input.value,'epi');assert.equal(clear.hidden,false);
 cleanup();assert.equal(listeners.size,0);
 const trendRoot={...element,querySelector:selector=>({value:selector.includes('variable')?'glucose':'mmol/L'})};
 const dispose=wireVitalTrends(trendRoot,{onChange:v=>changes.push(v)});
 listeners.get('change')({target:{matches:selector=>selector.includes('variable')}});
 assert.deepEqual(changes.at(-1),{variable:'glucose',unit:undefined});dispose();
});


test('Apgar timeline labels distinguish independently scored birth intervals',()=>{
 const findings=Object.fromEntries(assessmentToolFields('apgar').filter(field=>field.scored).map(field=>[field.label,field.options.find(option=>option.startsWith('2 ·'))]));
 const first=event('apgar-1','Apgar assessment',normalizeAssessmentTool('apgar',{...findings,'Apgar interval after birth':'1 minute'}));
 const later=event('apgar-5','Apgar assessment',normalizeAssessmentTool('apgar',{...findings,'Apgar interval after birth':'5 minutes'}));
 assert.equal(timelineCategory(first),'assessments');
 assert.match(timelineEventSummary(first),/Apgar 10\/10 · Interval: 1 minute/);
 assert.match(timelineEventSummary(later),/Apgar 10\/10 · Interval: 5 minutes/);
 assert.equal(eventUnfinished(first),false);
 assert.equal(first.data['Apgar interval after birth'],'1 minute');
});
