import test from 'node:test';
import assert from 'node:assert/strict';
import {bayesianModels,evaluateBayesianModel} from '../differential-models.mjs';
import {assessmentToolFields,normalizeAssessmentTool} from '../assessment-tools.mjs';

const base=Date.parse('2026-12-01T12:00:00Z');
const ev=(id,type,data,t=base)=>({id,type,data,t,entered:t,mode:'Adult'});
function race(id='race',scores=[0,0,0,0,0],t=base){
 const labels=['RACE facial palsy','RACE arm motor','RACE leg motor','RACE head / gaze deviation','RACE aphasia'];
 const fields=assessmentToolFields('race');
 const data={'RACE motor side':'Right-sided weakness'};
 labels.forEach((label,index)=>{data[label]=fields.find(field=>field.label===label).options.find(value=>value.startsWith(scores[index]+' · '));});
 return ev(id,'RACE assessment',normalizeAssessmentTool('race',data),t);
}
const bnp=(result='100',overrides={},id='bnp',t=base)=>ev(id,'Lab / investigation',{'Test / investigation':'BNP','Investigation status':'Result available',Result:result,Units:'pg/mL',...overrides},t);
const run=(id,events,extra={})=>evaluateBayesianModel(id,{priorPercent:20,confirmedContext:true,mode:'Adult',events,...extra});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} ≠ ${b}`);

test('model metadata retains evidence sources, applicability and explicit limitations without a default prior',()=>{
 assert.deepEqual(bayesianModels.map(model=>[model.id,model.chapterId]),[['race-lvo','078'],['bnp-heart-failure','003']]);
 for(const model of bayesianModels){assert.ok(model.expectedContext);assert.match(model.source.url,/^https:\/\//);assert.ok(model.source.detail);assert.ok(model.limitations.length);assert.equal(model.priorPercent,undefined);}
});

test('RACE threshold 5 uses the published sensitivity/specificity once and correct Bayesian odds',()=>{
 const positive=run('race-lvo',[race('r',[2,1,1,1,0])]);
 assert.equal(positive.applicable,true);close(positive.likelihoodRatio,2.65625);close(positive.posteriorPercent,39.90610328638498);assert.equal(positive.direction,'increases');
 const negative=run('race-lvo',[race('r',[2,1,1,0,0])]);
 close(negative.likelihoodRatio,0.15/0.68);close(negative.posteriorPercent,5.226480836236934);assert.equal(negative.direction,'decreases');
 assert.equal(positive.evidence.length,1);assert.equal(positive.evidence[0].eventId,'r');
});

test('RACE requires component completeness and the correct cortical branch instead of trusting a supplied total',()=>{
 const complete=race();complete.data['RACE total']='9';
 assert.match(run('race-lvo',[complete]).evidence[0].label,/RACE 0/);
 const incomplete=race();delete incomplete.data['RACE leg motor'];incomplete.data['RACE total']='8';
 assert.equal(run('race-lvo',[incomplete]).applicable,false);
 const ambiguous=race();ambiguous.data['RACE motor side']='Bilateral / uncertain';assert.equal(run('race-lvo',[ambiguous]).applicable,false);
 const contradictory=race('r',[2,1,1,1,0]);contradictory.data['RACE motor side']='No motor impairment';assert.equal(run('race-lvo',[contradictory]).applicable,false);
});

test('a newer incomplete RACE prevents stale complete-score fallback and serial scores are not multiplied',()=>{
 const earlier=race('old',[2,2,2,1,2]);const newer=race('new',[0,0,0,0,0],base+1000);
 const result=run('race-lvo',[earlier,newer,newer]);close(result.likelihoodRatio,0.15/0.68);assert.equal(result.evidence.length,1);assert.equal(result.evidence[0].eventId,'new');
 delete newer.data['RACE arm motor'];const blocked=run('race-lvo',[earlier,newer]);assert.equal(blocked.applicable,false);assert.match(blocked.reason,/latest RACE assessment is incomplete/);
});

test('BNP at and below 100 pg/mL uses the single dichotomous study threshold',()=>{
 const positive=run('bnp-heart-failure',[bnp('100')]);assert.equal(positive.applicable,true);close(positive.likelihoodRatio,3.75);close(positive.posteriorPercent,48.38709677419355);
 const negative=run('bnp-heart-failure',[bnp('99.9')]);close(negative.likelihoodRatio,0.10/0.76);close(negative.posteriorPercent,3.184713375796178);
 assert.equal(run('bnp-heart-failure',[bnp('0',{Units:'PG / ML','Investigation status':'Reviewed'})]).applicable,true);
});

test('BNP never infers a result from prose, inequalities, alternate tests or incompatible units',()=>{
 for(const result of ['100 pg/mL','BNP 100','>100','<100','1e2','',null,true,'-1'])assert.equal(run('bnp-heart-failure',[bnp(result)]).applicable,false,String(result));
 for(const name of ['NT-proBNP','BNP / troponin','B-type natriuretic peptide'])assert.equal(run('bnp-heart-failure',[bnp('100',{'Test / investigation':name})]).applicable,false,name);
 for(const units of ['',undefined,'ng/L','mg/dL'])assert.equal(run('bnp-heart-failure',[bnp('100',{Units:units})]).applicable,false,String(units));
});

test('only available or reviewed BNP results qualify; a later pending test does not reuse an old result',()=>{
 for(const status of ['',undefined,'Requested','Collected / performed','Not obtained','Cancelled','Final'])assert.equal(run('bnp-heart-failure',[bnp('100',{'Investigation status':status})]).applicable,false,String(status));
 const latest=bnp('',{},'pending',base+1000);latest.data['Investigation status']='Requested';
 const blocked=run('bnp-heart-failure',[bnp('200'),latest]);assert.equal(blocked.applicable,false);assert.equal(blocked.evidence[0].eventId,'pending');
});

test('no mode, study context or prior is inferred, including extreme and invalid prior values',()=>{
 for(const model of bayesianModels){const events=model.id==='race-lvo'?[race()]:[bnp()];
  for(const mode of ['Pediatric','Neonatal','Newborn','adult','',undefined])assert.equal(run(model.id,events,{mode}).applicable,false,String(mode));
  for(const confirmedContext of [false,undefined,'true',1])assert.equal(run(model.id,events,{confirmedContext}).applicable,false,String(confirmedContext));
  for(const priorPercent of [0,100,-1,101,NaN,Infinity,'','1e1','20%',true,null,undefined]){const result=run(model.id,events,{priorPercent});assert.equal(result.applicable,false,String(priorPercent));assert.equal(result.posteriorPercent,null);assert.equal(result.priorPercent,null);}
  assert.equal(run(model.id,events,{priorPercent:'20.5'}).applicable,true);
 }
});

test('corrections replace current evidence and voided source records disappear',()=>{
 const original=bnp('200'),corrected={id:'correction',type:'Correction',t:base+1000,target:'bnp',replacement:{...original.data,Result:'50'}};
 const result=run('bnp-heart-failure',[original,corrected]);assert.equal(result.direction,'decreases');assert.equal(result.evidence[0].eventId,'bnp');
 corrected.voided=true;assert.equal(run('bnp-heart-failure',[original,corrected]).applicable,false);
});

test('latest explicit test time beats later documentation of an older measurement',()=>{
 const older=bnp('200',{'Result time':'2026-12-01T10:00:00Z'},'older',base+5000);
 const newer=bnp('50',{'Result time':'2026-12-01T11:00:00Z'},'newer',base);
 const result=run('bnp-heart-failure',[newer,older]);assert.equal(result.evidence[0].eventId,'newer');assert.equal(result.evidence[0].eventTime,Date.parse('2026-12-01T11:00:00Z'));assert.equal(result.direction,'decreases');
 assert.equal(result.evidence[0].timeBasis,'result');assert.equal(result.evidence[0].observedAt,Date.parse('2026-12-01T11:00:00Z'));assert.equal(result.evidence[0].documentedAt,base);
});

test('provenance distinguishes documentation time from an actual assessment or result time',()=>{
 for(const [id,event] of [['race-lvo',race()],['bnp-heart-failure',bnp()]]){
  const source=run(id,[event]).evidence[0];
  assert.equal(source.timeBasis,'documentation');assert.equal(source.observedAt,null);assert.equal(source.documentedAt,base);
 }
 const source=race();source.data['Assessment time']='2026-12-01T11:50:00Z';
 const result=run('race-lvo',[source]);assert.equal(result.evidence[0].timeBasis,'assessment');assert.equal(result.evidence[0].observedAt,Date.parse('2026-12-01T11:50:00Z'));
});

test('unrelated observations do not alter the single-test posterior and unknown models fail closed',()=>{
 const original=run('race-lvo',[race()]);
 const extra=run('race-lvo',[race(),ev('n','NIHSS assessment',{'NIHSS total':'20'}),ev('v','Vitals',{'Heart rate (beats/min)':'130'})]);
 assert.equal(original.posteriorPercent,extra.posteriorPercent);assert.equal(extra.evidence.length,1);
 assert.equal(evaluateBayesianModel('other').applicable,false);assert.equal(run('race-lvo',null).applicable,false);
});

test('a source recorded for a child or with an invalid populated time cannot become an adult numerical estimate',()=>{
 const childRace=race();childRace.mode='Pediatric';assert.equal(run('race-lvo',[childRace]).applicable,false);
 const childBnp=bnp();childBnp.mode='Neonatal';assert.equal(run('bnp-heart-failure',[childBnp]).applicable,false);
 const badRace=race();badRace.data['Assessment time']='unknown';assert.equal(run('race-lvo',[badRace]).applicable,false);
 assert.equal(run('bnp-heart-failure',[bnp('100',{'Result time':'not a time'})]).applicable,false);
 for(const time of [true,123,'123','2026-12-01',{},[]]){
  assert.equal(run('bnp-heart-failure',[bnp('100',{'Result time':time})]).applicable,false,String(time));
  const source=race();source.data['Assessment time']=time;assert.equal(run('race-lvo',[source]).applicable,false,String(time));
 }
 const older=bnp('200',{},'older'),invalidLatest=bnp('50',{'Result time':'123'},'latest',base+1000);
 const blocked=run('bnp-heart-failure',[older,invalidLatest]);assert.equal(blocked.applicable,false);assert.equal(blocked.evidence[0].eventId,'latest');
});
