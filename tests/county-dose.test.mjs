import test from 'node:test';
import assert from 'node:assert/strict';
import {countyRegimens,countyDoseResult,countyDoseSeed,countyDoseLevel,countyFormularyPage} from '../county-dose.mjs';
import {medicationOptions} from '../med-catalog.mjs';
import {prepareMedicationRecord} from '../medication-entry.mjs';

const ctx=(name,weightKg=70,mode='Adult',provider='Paramedic')=>({name,patient:{mode,weightKg,weightBasis:'Measured'},provider});
const fent=ctx('Fentanyl');
const label={index:0,route:'IV',amount:'100',amountUnit:'micrograms',volume:'2'};

test('only local regimens with scope, source and explicit route enter the volume tool',()=>{
  let total=0;
  for(const name of medicationOptions)for(const mode of ['Adult','Pediatric']){
    const context=ctx(name,mode==='Adult'?70:15,mode);
    const rows=countyRegimens(context);
    for(const r of rows){
      const input={...label,index:r.index,route:r.routes[0],amountUnit:r.unit,amount:r.concentration||1,volume:1,dose:r.values[0],age:true,order:true};
      if (r.manual || r.supplemental || r.disabled){
        assert.equal(countyDoseResult(context,input).ok,false,name);
        continue;
      }
      assert.ok(countyFormularyPage(name)>=160 && countyFormularyPage(name)<=176,name);
      assert.ok(r.level && r.pages.length && !r.unavailable,name);
      assert.equal(countyDoseResult(context,{...input,route:''}).ok,false);
      assert.equal(countyDoseResult(context,{...input,route:'Other'}).ok,false);
      if(name==='Lidocaine, IO analgesia')input.amount=10;
      const result=countyDoseResult(context,input);
      assert.equal(result.ok,true,name+' '+r.label+' '+result.message);
      total++;
    }
  }
  assert.ok(total>90);
});

test('scope differentiates concentrations, modes, routes, and indications',()=>{
  assert.equal(countyDoseLevel('Epinephrine 0.1 mg/mL','Adult'),'AEMT');
  assert.equal(countyDoseLevel('Epinephrine 0.1 mg/mL','Pediatric'),'Paramedic');
  assert.equal(countyDoseLevel('Epinephrine 1 mg/mL','Pediatric'),'Varies');
  assert.equal(countyDoseLevel('Ketamine (Ketalar)','Adult'),'Paramedic');
  assert.equal(countyDoseLevel('Rocuronium','Adult'),'');
  const nausea=countyRegimens(ctx('Ondansetron (Zofran)',18,'Pediatric','AEMT'));
  assert.equal(nausea[0].unavailable,'');
  assert.match(nausea[1].unavailable,/Outside selected level/);
  assert.match(countyRegimens(ctx('Droperidol (Inapsine)',24,'Pediatric'))[0].label,/≥6 and <12/);
  assert.equal(countyDoseResult({...fent,provider:'AEMT'},label).ok,false);
  const gluc=countyRegimens(ctx('Glucagon',19,'Pediatric','AEMT'));
  assert.equal(gluc.find(r=>r.label.includes('<20')).level,'AEMT');
  assert.equal(gluc.at(-1).level,'Paramedic');
  const p=ctx('Dextrose 10% (D10W)',12,'Pediatric','AEMT');
  assert.equal(countyDoseResult(p,{index:0,route:'IO'}).ok,false);
  assert.equal(countyDoseResult(p,{index:0,route:'IO',io:true}).result.volumeMl,60);
});

test('weight caps, minima, equivalent mass units and no zero-volume rounding',()=>{
  assert.equal(countyDoseResult(fent,label).result.volumeMl,1.4);
  const high=ctx(fent.name,130);
  assert.equal(countyDoseResult(high,{...label,amount:0.1,amountUnit:'mg'}).result.volumeMl,2);
  const neonate=ctx('Atropine',3,'Pediatric');
  assert.equal(countyDoseResult(neonate,{...label,amount:1,amountUnit:'mg',volume:10}).result.volumeMl,1);
  const epi=ctx('Epinephrine 0.1 mg/mL',15,'Pediatric');
  assert.equal(countyDoseResult(epi,label).ok,false);
  assert.equal(countyDoseResult(epi,{...label,volume:1}).result.volumeMl,1.5);
  assert.equal(countyDoseResult(epi,{...label,amountUnit:'mg',amount:1,volume:1}).ok,false);
  assert.equal(countyDoseResult(epi,{...label,amountUnit:'mg',amount:1,volume:10}).result.volumeMl,1.5);
});

test('route, unit, label, and range changes fail closed',()=>{
  for(const amount of [0,'','1e1',-1,Infinity,'1 mg',true,'1,000','.','2.']){
    assert.equal(countyDoseResult(fent,{...label,amount}).ok,false,String(amount));
    assert.equal(countyDoseResult(fent,{...label,volume:amount}).ok,false,String(amount));
  }
  assert.equal(countyDoseResult(fent,{...label,amountUnit:'mEq'}).ok,false);
  assert.equal(countyDoseResult(fent,{...label,route:'Oral'}).ok,false);
  assert.equal(countyDoseResult(fent,{...label,amount:20}).moreThanOne,true);
  const ket=ctx('Ketamine (Ketalar)',110);
  const range={...label,index:3,route:'IM',amountUnit:'mg',amount:50,volume:1};
  assert.equal(countyDoseResult(ket,range).ok,false);
  for(const dose of [329,401,'','1e2']) assert.equal(countyDoseResult(ket,{...range,dose}).ok,false);
  assert.equal(countyDoseResult(ket,{...range,dose:350}).result.volumeMl,7);
  assert.equal(countyDoseResult(ket,{...range,dose:400}).result.volumeMl,8);
});

test('age and order confirmations, disputed pathways and glucagon boundary',()=>{
  const p=ctx('Droperidol (Inapsine)',28,'Pediatric');
  assert.equal(countyDoseResult(p,label).ok,false);
  assert.equal(countyDoseResult(p,{...label,age:true}).dose,5);
  const ad=ctx('Adenosine (Adenocard)',12,'Pediatric');
  assert.equal(countyDoseResult(ad,label).ok,false);
  assert.equal(countyDoseResult(ad,{...label,order:true}).dose,1.2);
  assert.equal(countyDoseResult(ctx('Atropine',50,'Pediatric'),{...label,index:1}).ok,false);
  assert.equal(countyDoseResult(ctx('Naloxone (Narcan)',50,'Pediatric'),label).ok,false);
  assert.ok(countyRegimens(ctx('Glucagon',20,'Pediatric')).filter(r=>r.label.includes('Hypoglycemia')).every(r=>r.unavailable));
});

test('patient context and unsaved weight invalidate dose and transfer, including basis-only changes',()=>{
  for (const delta of [{weightKg:75},{mode:'Pediatric'},{weightBasis:'Estimated'},{weightDraft:{weight:'40'}}]){
    const current={...fent.patient,...delta};
    assert.equal(countyDoseResult(fent,label,current).ok,false);
    assert.equal(countyDoseSeed(fent,label,current),null);
  }
  for (const weightKg of [null,0,501,'0x20','',{},Infinity])
    assert.equal(countyDoseResult({...fent,patient:{...fent.patient,weightKg}},label).ok,false);
  assert.equal(countyDoseResult({...fent,patient:{...fent.patient,weightDraft:{}}},label).ok,false);
  const seed=countyDoseSeed(fent,label);
  assert.equal(seed.Route,'IV');
  assert.equal(seed._catalog.countyRoute,'IV');
  assert.equal(seed._catalog.weight,70);
  const entry=prepareMedicationRecord(seed,70,'Measured');
  assert.equal(entry.Status,'Not entered');
  assert.equal(entry['Details status'],'Pending');
  for(const key of ['Ordered dose / rate','Actual dose / rate','Administered volume (mL)']) assert.equal(entry[key],'');
});

test('linked page is pinned without selected route or index, shared adult and pediatric rows stay scoped',()=>{
  const ref=countyRegimens({...ctx('Ketamine (Ketalar)'),page:21})[0];
  assert.equal(ref.index,3);assert.equal(ref.matched,true);
  assert.deepEqual(countyRegimens(ctx('Lidocaine'))[0].pages,[27]);
  assert.deepEqual(countyRegimens(ctx('Lidocaine',25,'Pediatric'))[0].pages,[89]);
  assert.equal(countyDoseResult(fent,{}).ok,false);
});
