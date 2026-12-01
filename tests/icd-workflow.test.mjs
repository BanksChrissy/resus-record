import test from 'node:test';
import assert from 'node:assert/strict';
import {clinicalProblems,validateWorkstationEvent,workstationHTML} from '../workstation.mjs';
import {timelineCategory,eventUnfinished,timelineEventSummary,filterTimelineEvents,eventDetailHTML} from '../timeline-ui.mjs';
import {effectiveEvents,buildHandoffSummary,createEncounterBackup,validateEncounterBackup} from '../encounter-workflow.mjs';

const event=(id,data,t=1000)=>({id,type:'Clinical problem',t,entered:t,data});
const base=events=>({run:{'Run name / number':'Synthetic differential check',Mode:'Adult'},start:1000,end:null,events,team:[]});
const clock=time=>String(time);
const coding={'ICD-10-CM code':'R06.02','ICD-10-CM description':'Shortness of breath','ICD-10-CM catalogue':'Supplied FY2027 list'};

test('a free-text differential remains valid and complete without a code or an inferred status',()=>{
 const uncoded=event('free',{'Problem / working differential':'Mixed respiratory process; cause uncertain'}),before=structuredClone(uncoded);
 assert.doesNotThrow(()=>validateWorkstationEvent(uncoded.type,uncoded.data));
 assert.equal(eventUnfinished(uncoded),false);
 assert.equal(timelineCategory(uncoded),'assessments');
 assert.equal(timelineEventSummary(uncoded),'Mixed respiratory process; cause uncertain');
 assert.equal(clinicalProblems([uncoded])[0].status,'Not assessed');
 assert.ok(!workstationHTML('Clinical problems',base([uncoded]),[uncoded],clock).includes('class="cw-problem-code"'));
 assert.deepEqual(uncoded,before);
});

test('coded problem cards preserve the clinician wording and status with escaped optional code detail',()=>{
 const coded=event('coded',{'Problem / working differential':'Breathlessness after exertion',Status:'Under evaluation',...coding}),before=structuredClone(coded);
 const html=workstationHTML('Clinical problems',base([coded]),[coded],clock);
 assert.match(html,/<strong>Breathlessness after exertion<\/strong>/);
 assert.match(html,/class="cw-problem-code">ICD-10-CM R06\.02 · Shortness of breath/);
 assert.match(html,/class="cw-state">Under evaluation<\/span>/);
 assert.match(html,/data-action="update-problem" data-kind="coded"/);
 assert.deepEqual(coded,before);
 const unsafe=event('unsafe',{'Problem / working differential':'<script>label</script>',Status:'Suspected','ICD-10-CM code':'<code>','ICD-10-CM description':'<img src=x onerror=alert(1)>'});
 const escaped=workstationHTML('Clinical problems',base([unsafe]),[unsafe],clock);
 assert.ok(!escaped.includes('<script>'));assert.ok(!escaped.includes('<img'));assert.ok(escaped.includes('&lt;code&gt;'));assert.ok(escaped.includes('&lt;img'));
});

test('timeline summaries show optional coding regardless of field order and code queries accept punctuation variants',()=>{
 const coded=event('coded',{'Problem / working differential':'Breathlessness after exertion',Status:'Suspected','Supporting findings':'Explicit clinician observation','Clinician interpretation / rationale':'Still evaluating alternatives',...coding});
 assert.equal(timelineEventSummary(coded),'Breathlessness after exertion · Suspected · ICD-10-CM R06.02 · Shortness of breath');
 const raw=event('raw',{'Problem / working differential':'Other hypothesis',Status:'Under evaluation',...coding,'ICD-10-CM code':'R0602'});
 for(const query of ['R0602','r06.02','R06.','R06','shortness breath','r06.02 evaluation']){
  const found=filterTimelineEvents([coded,raw],{filter:'assessments',query}).map(item=>item.id);
  assert.deepEqual(found,query.endsWith('evaluation')?['raw']:['coded','raw'],query);
 }
 for(const query of ['R06.03','R06.02 Confirmed','R06.02 free-text other unavailable'])assert.deepEqual(filterTimelineEvents([coded,raw],{query}),[],query);
 const suppliedPrefix=event('qa-prefix',{'Problem / working differential':'Supplied list entry','ICD-10-CM code':'QA0.0101'});
 assert.deepEqual(filterTimelineEvents([suppliedPrefix],{query:'QA00101'}).map(item=>item.id),['qa-prefix']);
 const detail=eventDetailHTML(coded,{clock});
 for(const phrase of ['Breathlessness after exertion','Suspected','R06.02','Shortness of breath','Supplied FY2027 list','Still evaluating alternatives'])assert.ok(detail.includes(phrase),phrase);
});

test('handoff retains separately named hypotheses sharing a code and uses only each latest explicit record',()=>{
 const old=event('old',{'Problem / working differential':'Breathlessness after exertion',Status:'Suspected',...coding}),newer=event('new',{'Problem / working differential':'Breathlessness after exertion',Status:'Less likely','Clinician interpretation / rationale':'New findings reduce concern'},2000),other=event('other',{'Problem / working differential':'Separate respiratory hypothesis',Status:'Under evaluation',...coding},3000);
 const state=base([old,newer,other]),before=structuredClone(state),summary=buildHandoffSummary(state),items=summary.sections.find(section=>section.id==='problems').items;
 assert.equal(items.length,2);
 const latest=items.find(item=>item.sourceId==='new'),separate=items.find(item=>item.sourceId==='other');
 assert.equal(latest.label,'Breathlessness after exertion');
 assert.equal(latest.fields.find(field=>field.label==='Status').value,'Less likely');
 assert.ok(!latest.fields.some(field=>field.label.startsWith('ICD-10-CM')),'a later uncoded update must not inherit an earlier code');
 assert.equal(separate.label,'Separate respiratory hypothesis');
 assert.equal(separate.fields.find(field=>field.label==='ICD-10-CM code').value,'R06.02');
 assert.equal(separate.fields.find(field=>field.label==='ICD-10-CM catalogue').value,'Supplied FY2027 list');
 assert.equal(separate.fields.find(field=>field.label==='Status').value,'Under evaluation');
 assert.deepEqual(state,before);
});

test('backup and effective correction history retain optional coding snapshots and explicit removal',()=>{
 const original=event('original',{'Problem / working differential':'Breathlessness after exertion',Status:'Under evaluation',...coding});
 const removed={...original.data,'ICD-10-CM code':'','ICD-10-CM description':'','ICD-10-CM catalogue':''};
 const correction={id:'amend',type:'Correction',t:2000,entered:2000,target:original.id,correctedTime:original.t,replacement:removed,voided:false,data:{Reason:'Remove optional coding; retain differential'}};
 const state=base([original,correction]),backup=createEncounterBackup(state,{now:3000}),restored=validateEncounterBackup(JSON.stringify(backup));
 assert.deepEqual(restored,state);
 assert.equal(restored.events[0].data['ICD-10-CM code'],'R06.02');
 const effective=effectiveEvents(restored.events);
 assert.equal(effective.length,1);assert.equal(effective[0].data['ICD-10-CM code'],'');
 assert.equal(effective[0].data['Problem / working differential'],'Breathlessness after exertion');
 assert.equal(effective[0].data.Status,'Under evaluation');
 assert.ok(!timelineEventSummary(effective[0]).includes('ICD-10-CM'));
 assert.deepEqual(filterTimelineEvents(effective,{query:'R06.02'}),[]);
});
