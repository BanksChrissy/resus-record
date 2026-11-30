import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineCategory,eventUnfinished,timelineEventLabel,timelineEventSummary,filterTimelineEvents,timelineControlsHTML,eventDetailHTML,vitalTrendModel,vitalTrendsHTML,wireTimelineControls,wireVitalTrends} from '../timeline-ui.mjs';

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
 assert.equal((html.match(/data-timeline-filter=/g)||[]).length,6);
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
