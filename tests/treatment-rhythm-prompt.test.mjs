import test from 'node:test';
import assert from 'node:assert/strict';
import {rhythmPrompt} from '../clinical.mjs';

const assessed=Date.parse('2026-11-30T12:00:00Z'),now=assessed+60000;
const time=offset=>new Date(assessed+offset).toISOString();
const rhythm=(offset=0)=>({id:'rhythm-'+offset,type:'Rhythm & pulse',t:assessed+offset,mode:'Adult',data:{Rhythm:'SVT',Pulse:'Present','Hemodynamic condition':'Compromise attributable to arrhythmia'}});
const sheet=(kind,data={},offset=-300000)=>({id:'sheet',type:'Treatment worksheet',t:assessed+offset,data:{Worksheet:kind,'Worksheet status':'In progress','Care status':'Not recorded',...data}});
const prompt=events=>rhythmPrompt('Adult',events,false,now);
const noEnergy=result=>{assert.ok(result);assert.equal(result.energy,undefined);assert.equal(result.therapy,undefined);};

test('opening or completing electrical documentation does not assert a delivered treatment',()=>{
 const current=rhythm(),baseline=prompt([current]);assert.ok(Number.isFinite(baseline.energy));
 for(const status of [undefined,'Not delivered','Attempted; not delivered','Uncertain']){
  const worksheet=sheet('Synchronized cardioversion',{'Worksheet status':'Completed','Care status':'Performed',Deliveries:[{id:'delivery',Time:time(10000),'Delivery status':status,'Energy actually delivered (J)':'100'}]},20000);
  assert.deepEqual(prompt([current,worksheet]),baseline);
 }
});

test('actual shock time gates a stale assessment even when its worksheet was opened earlier',()=>{
 for(const kind of ['Defibrillation','Synchronized cardioversion'])for(const offset of [0,10000]){
  const worksheet=sheet(kind,{Deliveries:[{id:'delivery',Time:time(offset),'Delivery status':'Delivered'}]});
  const result=prompt([worksheet,rhythm()]);noEnergy(result);assert.match(result.title,/reassess/i);
 }
});

test('a later current assessment recognizes previously delivered cardioversion without recommending an initial energy',()=>{
 const worksheet=sheet('Synchronized cardioversion',{Deliveries:[{id:'delivery',Time:time(-10000),'Delivery status':'Delivered','Synchronization':'Confirmed before delivery'}]});
 const result=prompt([worksheet,rhythm()]);assert.equal(result.repeat,true);assert.equal(result.therapy,'Synchronized cardioversion');assert.equal(result.energy,undefined);
 const defib=sheet('Defibrillation',{Deliveries:[{id:'delivery',Time:time(-10000),'Delivery status':'Delivered'}]});
 assert.equal(prompt([defib,rhythm()]).repeat,undefined);
});

test('missing invalid or future actual delivery times never fall back to documentation time',()=>{
 for(const value of [undefined,'','not a time','2026-02-30T12:00',time(70000)]){
  const worksheet=sheet('Defibrillation',{Deliveries:[{id:'delivery',Time:value,'Delivery status':'Delivered'}]});
  const result=prompt([worksheet,rhythm()]);noEnergy(result);assert.match(result.text,/reliable treatment time/);
 }
});

test('multiple deliveries use each actual time and a subsequent rhythm restores the prior-treatment guard',()=>{
 const worksheet=sheet('Synchronized cardioversion',{Deliveries:[{id:'early',Time:time(-30000),'Delivery status':'Delivered'},{id:'late',Time:time(10000),'Delivery status':'Delivered'}]}),events=[worksheet,rhythm()],before=structuredClone(events);
 noEnergy(prompt(events));assert.deepEqual(events,before);
 const later=prompt([...events,rhythm(30000)]);assert.equal(later.repeat,true);assert.equal(later.energy,undefined);
});

test('explicit pacing start adjustment and stop invalidate an older assessment, while observation-only rows do not',()=>{
 for(const kind of ['Pacing started','Settings adjusted','Pacing stopped']){
  const worksheet=sheet('Transcutaneous pacing',{'Pacing observations':[{id:'pacing',Time:time(10000),'Observation type':kind,'Rate (beats/min)':'70','Output (mA)':'60'}]});
  noEnergy(prompt([worksheet,rhythm()]));
 }
 const observation=sheet('Transcutaneous pacing',{'Pacing observations':[{id:'check',Time:time(10000),'Observation type':'Reassessment','Electrical capture':'Present'}]});
 assert.deepEqual(prompt([observation,rhythm()]),prompt([rhythm()]));
 const untimed=sheet('Transcutaneous pacing',{'Pacing observations':[{id:'start','Observation type':'Pacing started'}]});noEnergy(prompt([untimed,rhythm()]));
});

test('voided worksheets and deliveries corrected to not delivered do not gate the current prompt',()=>{
 const original=sheet('Defibrillation',{Deliveries:[{id:'delivery',Time:time(10000),'Delivery status':'Delivered'}]});
 assert.deepEqual(prompt([{...original,voided:true},rhythm()]),prompt([rhythm()]));
 const corrected=sheet('Defibrillation',{Deliveries:[{id:'delivery',Time:time(10000),'Delivery status':'Not delivered'}]});
 assert.deepEqual(prompt([corrected,rhythm()]),prompt([rhythm()]));
});

test('legacy electrical records retain their existing reassessment and prior-cardioversion behavior',()=>{
 const legacy={id:'legacy',type:'Electrical therapy',t:assessed-10000,data:{Therapy:'Synchronized cardioversion'}};
 assert.equal(prompt([legacy,rhythm()]).repeat,true);
 noEnergy(prompt([rhythm(),{...legacy,t:assessed+10000}]));
 assert.equal(rhythmPrompt('Adult',[legacy,rhythm()],true,now),null);
});
