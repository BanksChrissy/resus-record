import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDifferentialEvidence,deriveDifferentials,differentialProblemSeed} from '../differential-engine.mjs';
import {differentialFindingSeed,reconcileDifferentialSnapshot} from '../differential-state.mjs';
import {assessmentSeed} from '../assessment-data.mjs';

const base=Date.parse('2026-12-01T12:00:00Z');
const event=(id,type,data,t=base)=>({id,type,data,t,entered:t,mode:'Adult'});
const findings=(id,values,t=base,extra={})=>event(id,'Diagnostic assessment',differentialFindingSeed({findings:values,...extra}),t);
const adult={Mode:'Adult','Clinical scope':'General medical'};
const derive=(events=[],extra={})=>deriveDifferentials({events,run:adult,...extra});
const candidate=(result,id)=>result.candidates.find(item=>item.id===id);

test('blank encounter has no inferred findings, diagnoses, priors or numerical estimates',()=>{
 const result=derive();
 assert.deepEqual(result.candidates,[]);assert.deepEqual(result.evidence.findings,[]);
 assert.equal(result.evidence.hasDraft,false);
 for(const model of result.models){assert.equal(model.applicable,false);assert.equal(model.priorPercent,null);assert.equal(model.posteriorPercent,null);}
 assert.match(result.method,/qualitative|Related findings/);
});

test('present and absent findings stay explicit; missing observations are not negatives',()=>{
 const result=derive([findings('exam',{'Bilateral crackles':'present','Orthopnea':'absent','Abrupt dyspnea':'uncertain'})]);
 const hf=candidate(result,'003');assert.ok(hf);
 assert.deepEqual(hf.supporting.map(item=>item.id),['Bilateral crackles']);
 assert.deepEqual(hf.opposing.map(item=>item.id),['Orthopnea']);
 assert.ok(hf.missing.every(item=>!['Bilateral crackles','Orthopnea'].includes(item.id)));
 assert.equal(hf.probability,null);assert.equal(hf.supportCount,1);
 assert.equal(derive([findings('negative',{'Orthopnea':'absent'})]).candidates.length,0);
});

test('latest global snapshot replaces removed findings and survives blank reset',()=>{
 const first=findings('old',{'Orthopnea':'present','Focal weakness, speech or vision deficit':'present'});
 const last=findings('new',{'Orthopnea':'absent'},base+1000);
 const result=derive([first,last]);
 assert.deepEqual(result.evidence.assessment.findings,{'Orthopnea':'absent'});
 assert.deepEqual(result.candidates,[]);
 const cleared=derive([first,last,findings('clear',{},base+2000)]);
 assert.deepEqual(cleared.evidence.findings,[]);
});

test('gated snapshot replaces only its covered observations and merges duplicate finding definitions',()=>{
 const first=findings('old',{'Orthopnea':'present','Focal weakness, speech or vision deficit':'present'},base,{gates:['focal']});
 const focused=event('focused','Diagnostic assessment',assessmentSeed({gates:['lower'],findings:{'Fever':'present'}}),base+1000);
 const result=derive([first,focused]);
 assert.equal(result.evidence.assessment.findings.Orthopnea,undefined);
 assert.equal(result.evidence.assessment.findings['Focal weakness, speech or vision deficit'],'present');
 assert.equal(result.evidence.findings.filter(item=>item.id==='Fever').length,1);
 assert.ok(result.evidence.findings.find(item=>item.id==='Fever').refs.includes('053'));
 assert.equal(result.evidence.contexts.find(item=>item.gateId==='focal').source.eventId,'old');
 assert.equal(result.evidence.contexts.find(item=>item.gateId==='lower').source.eventId,'focused');
});

test('unrecorded draft replaces selected findings without creating a clinical record',()=>{
 const old=findings('old',{'Orthopnea':'present'});
 const draft={findings:{'Wheeze / prolonged expiration':'present'},customNotes:'Nocturnal symptoms'};
 const result=derive([old],{draftAssessment:draft});
 assert.equal(result.evidence.hasDraft,true);
 assert.equal(candidate(result,'003'),undefined);
 assert.ok(candidate(result,'030'));
 assert.ok(result.evidence.findings.every(item=>item.source.draft));
 assert.equal(result.evidence.notes.at(-1).text,'Nocturnal symptoms');
 assert.equal(derive([old],{draftAssessment:{}}).candidates.length,0);
 assert.equal(derive([old],{draftAssessment:{}}).evidence.hasDraft,true);
});

test('correction replaces the source observation; voiding removes it without duplicating history',()=>{
 const original=findings('exam',{'Orthopnea':'present'});
 const correction={id:'edit',type:'Correction',t:base+1000,target:original.id,replacement:differentialFindingSeed({findings:{'Orthopnea':'absent'}})};
 const result=derive([original,correction]);
 assert.equal(result.evidence.findings[0].state,'absent');
 assert.equal(result.evidence.findings[0].source.eventId,'exam');
 assert.equal(result.evidence.findings[0].source.correctionId,'edit');
 assert.deepEqual(derive([original,{...correction,voided:true}]).evidence.findings,[]);
 assert.equal(derive([original,original]).evidence.findings.length,1);
});

test('text amendment creates scoped tombstone, preventing stale positive resurrection',()=>{
 const initial=findings('initial',{'Orthopnea':'present','Focal weakness, speech or vision deficit':'present'});
 const gated=event('gated','Diagnostic assessment',assessmentSeed({gates:['lower'],findings:{'Bilateral crackles':'present'}}),base+1000);
 const amended=reconcileDifferentialSnapshot(gated.data,{...gated.data,'Supporting findings':'Lungs clear on repeat examination'});
 assert.equal(amended['Finding-state snapshot'].invalidated,true);
 assert.deepEqual(amended['Finding-state snapshot'].findings,{});
 const result=derive([initial,{...gated,data:amended}]);
 assert.equal(result.evidence.assessment.findings.Orthopnea,undefined);
 assert.equal(result.evidence.assessment.findings['Bilateral crackles'],undefined);
 assert.equal(result.evidence.assessment.findings['Focal weakness, speech or vision deficit'],'present');
 assert.match(result.evidence.limitations.join(' '),/cleared after a text amendment/);
});

test('time-only and additional-note edits retain structured findings but unmarked prose mismatch is rejected',()=>{
 const original=findings('exam',{'Orthopnea':'present'});
 const note=reconcileDifferentialSnapshot(original.data,{...original.data,'Additional observations':'Patient reports baseline function'});
 assert.deepEqual(note['Finding-state snapshot'].findings,{'Orthopnea':'present'});
 assert.equal(note['Finding-state snapshot'].customNotes,'Patient reports baseline function');
 assert.equal(reconcileDifferentialSnapshot(original.data,original.data),original.data);
 const mismatched={...original,data:{...original.data,'Supporting findings':'No orthopnea'}};
 assert.deepEqual(derive([mismatched]).evidence.findings,[]);
});

test('explicit observation chronology prevents late entry of an older assessment from becoming current',()=>{
 const latest=findings('latest',{'Orthopnea':'absent'});latest.data['Assessment time']='2026-12-01T11:00:00Z';
 const lateOld=findings('late-old',{'Orthopnea':'present'},base+1000);lateOld.data['Assessment time']='2026-12-01T10:00:00Z';
 const result=derive([latest,lateOld]);assert.equal(result.evidence.findings[0].state,'absent');assert.equal(result.evidence.findings[0].source.eventId,'latest');
 const invalid=findings('invalid',{'Orthopnea':'present'},base+2000);invalid.data['Assessment time']='bad time';
 assert.equal(derive([latest,invalid]).evidence.findings.length,0);
});

test('adult measured values add transparent associations once without identifying a rhythm or a cause',()=>{
 const vitals=event('vitals','Vitals',{'Heart rate (beats/min)':'120','Temperature (°C)':'39','Systolic BP (mm Hg)':'80','Blood glucose':'50','Glucose units':'mg/dL'});
 const result=derive([vitals,findings('exam',{'Fever':'present'},base+1000)]);
 assert.equal(result.evidence.measurements.length,4);
 assert.ok(result.evidence.findings.some(item=>item.findingId==='Fast measured heart rate'));
 const pneumonia=candidate(result,'035');assert.equal(pneumonia.supportCount,1);assert.equal(pneumonia.supporting.length,2);
 assert.ok(candidate(result,'082'));
 assert.ok(result.evidence.findings.filter(item=>item.derived).every(item=>item.reference.url.startsWith('https://')));
 assert.ok(result.candidates.every(item=>item.probability===null));
});

test('normal measurements are not negative evidence; non-adult, ambiguous and estimated measurements are bounded',()=>{
 const normal=event('normal','Vitals',{'Heart rate (beats/min)':'80','Temperature (°C)':'37','Systolic BP (mm Hg)':'120','Blood glucose':'100','Glucose units':'mg/dL'});
 assert.deepEqual(derive([normal]).candidates,[]);
 const abnormal=event('abnormal','Vitals',{'Heart rate (beats/min)':'130','Blood glucose':'50','Glucose units':'mg/dL'});
 assert.equal(derive([abnormal],{run:{Mode:'Pediatric'}}).evidence.findings.length,0);
 assert.equal(derive([{...abnormal,mode:'Pediatric'}]).evidence.findings.length,0);
 assert.equal(derive([abnormal],{run:{Mode:'Adult','Clinical scope':'Neonatal'}}).evidence.findings.length,0);
 const ambiguous=event('invalid','Vitals',{'Heart rate (beats/min)':'1e2','Blood glucose':'LO','Glucose units':'unknown'});
 assert.equal(derive([ambiguous]).evidence.findings.length,0);
});

test('latest measurement and explicit time win; blank or invalid new value never revives an old value',()=>{
 const old=event('old','Vitals',{'Heart rate (beats/min)':'130','Measured at':'2026-12-01T10:00:00Z'},base+1000);
 const current=event('current','Vitals',{'Heart rate (beats/min)':'80','Measured at':'2026-12-01T11:00:00Z'},base);
 assert.deepEqual(derive([old,current]).candidates,[]);
 assert.equal(derive([old,current]).evidence.measurements[0].source.eventId,'current');
 const invalid=event('invalid','Vitals',{'Heart rate (beats/min)':'unknown'},base+2000);
 assert.equal(derive([old,invalid]).evidence.findings.length,0);
 const badTime=event('badtime','Vitals',{'Heart rate (beats/min)':'130','Measured at':'unknown'},base+3000);
 assert.equal(derive([badTime]).evidence.findings.length,0);
});

test('structured primary survey contributes explicit observations while normal or unknown choices do not',()=>{
 const primary=event('survey','Primary survey',{Circulation:'Poor perfusion / suspected shock',Breathing:'Inadequate ventilation',Disability:'Focal deficit'});
 const result=derive([primary]);
 assert.ok(result.evidence.findings.some(item=>item.findingId==='Weak pulses / poor perfusion'));
 assert.ok(result.evidence.findings.some(item=>item.findingId==='Hypoventilation'));
 assert.ok(result.evidence.contexts.some(item=>item.gateId==='focal'));
 const normal=event('normal','Primary survey',{Airway:'Patent on examination',Breathing:'Adequate on examination',Circulation:'Perfusion adequate on examination',Disability:'At reported baseline'},base+1000);
 assert.equal(derive([primary,normal]).evidence.findings.length,0);
 assert.equal(derive([primary,normal]).evidence.contexts.length,0);
});

test('history and narrative retain context without interpreting negation, diagnosis words or medication indications',()=>{
 const history=event('history','Patient history',{'Presenting concern':'No chest pain','History of present illness':'Denies orthopnea. Family member has asthma.','Medications':'Furosemide'});
 const result=derive([history,event('note','Note',{'Clinical note':'Pulmonary embolism ruled out?'})]);
 assert.deepEqual(result.candidates,[]);assert.equal(result.evidence.notes.length,3);
 assert.match(result.evidence.notes[1].text,/Denies orthopnea/);
});

test('Bayesian model uses explicit prior and applicable test only, with no invented general posterior',()=>{
 const bnp=event('bnp','Lab / investigation',{'Test / investigation':'BNP','Investigation status':'Reviewed',Result:'100',Units:'pg/mL'});
 const without=derive([bnp]);assert.equal(without.models[1].applicable,false);
 const result=derive([bnp],{priors:{'bnp-heart-failure':'20'},contexts:{'bnp-heart-failure':true}});
 assert.equal(result.models[1].applicable,true);assert.ok(Math.abs(result.models[1].posteriorPercent-48.38709677419355)<1e-9);
 assert.ok(candidate(result,'003'));assert.equal(candidate(result,'003').probability,null);
 assert.equal(derive([bnp],{run:{Mode:'Adult','Clinical scope':'Obstetric / perinatal'},priors:{'bnp-heart-failure':'20'},contexts:{'bnp-heart-failure':true}}).models[1].applicable,false);
});

test('adding a possible differential preserves draft status, provenance, uncertainty and clinician review',()=>{
 const recorded=findings('exam',{'Bilateral crackles':'present'});
 const result=derive([recorded],{draftAssessment:{findings:{'Orthopnea':'present','Bilateral crackles':'absent'}}});
 const seed=differentialProblemSeed(candidate(result,'003'),result);
 assert.equal(seed.Status,'Under evaluation');assert.match(seed['Supporting findings'],/unrecorded draft/);
 assert.match(seed['Conflicting findings / alternatives'],/does not exclude/);
 assert.match(seed['Clinician interpretation / rationale'],/verify and record/);
 assert.deepEqual(seed['Linked records'],[]);
 assert.equal(seed['Actual diagnosis'],undefined);
});

test('adult fever does not suggest infant-specific conditions or workflow reference chapters',()=>{
 const result=derive([event('fever','Vitals',{'Temperature (°C)':'39'})]);
 assert.ok(candidate(result,'035'));
 for(const id of ['045','077','131','149','199','200','202','204','210','211','212','213','219'])assert.equal(candidate(result,id),undefined,id);
 const disposition=derive([],{draftAssessment:{gates:['disposition'],findings:{'Handoff / notification needs review':'present'}}});
 assert.deepEqual(disposition.candidates,[]);
 const pediatric=derive([findings('pediatric',{'Fever':'present'})],{run:{Mode:'Pediatric'}});
 assert.ok(candidate(pediatric,'045'));
});

test('malformed dates that Date.parse would accept cannot silently revive earlier positive observations',()=>{
 const earlier=event('earlier','Vitals',{'Heart rate (beats/min)':'130','Measured at':'2026-12-01T10:00:00Z'});
 const later=event('later','Vitals',{'Heart rate (beats/min)':'130','Measured at':'123'},base+1000);
 assert.equal(derive([earlier,later]).evidence.findings.length,0);
 const first=findings('first',{'Orthopnea':'present'});
 const bad=findings('bad',{'Orthopnea':'present'},base+1000);bad.data['Assessment time']='123';
 assert.equal(derive([first,bad]).evidence.findings.length,0);
});

test('clinically estimated vital inputs retain that label in associated evidence and seed narratives',()=>{
 const estimated=event('estimate','Vitals',{'Heart rate (beats/min)':'130','Measurement source':'Clinical estimate'});
 const result=derive([estimated]);assert.match(result.evidence.findings[0].label,/Clinically estimated/);
 const seed=differentialProblemSeed(result.candidates[0],result);
 assert.match(seed['Supporting findings'],/Clinically estimated/);
 assert.doesNotMatch(seed['Supporting findings'],/source estimate/);
 assert.deepEqual(seed['Linked records'],['estimate']);
});

test('persisted numerical estimates do not round small residual probabilities to exclusion or certainty',()=>{
 const bnp=event('bnp','Lab / investigation',{'Test / investigation':'BNP','Investigation status':'Reviewed',Result:'100',Units:'pg/mL'});
 const result=derive([bnp],{priors:{'bnp-heart-failure':'99.999'},contexts:{'bnp-heart-failure':true}});
 const seed=differentialProblemSeed(candidate(result,'003'),result);
 assert.match(seed['Clinician interpretation / rationale'],/>99\.9%/);
 assert.doesNotMatch(seed['Clinician interpretation / rationale'],/100\.0%/);
 const low=derive([{...bnp,data:{...bnp.data,Result:'50'}}],{priors:{'bnp-heart-failure':'0.001'},contexts:{'bnp-heart-failure':true}});
 assert.match(differentialProblemSeed(candidate(low,'003'),low)['Clinician interpretation / rationale'],/<0\.1%/);
});

test('new pulse and ROSC checkpoints supersede an older pulseless primary survey',()=>{
 const pulseless=event('primary','Primary survey',{Circulation:'Pulseless'});
 assert.ok(candidate(derive([pulseless]),'015'));
 for(const Pulse of ['Present','Unknown','Uncertain','']){
  const repeat=event('repeat','Rhythm & pulse',{Pulse},base+1000);
  const result=derive([pulseless,repeat]);
  assert.equal(result.evidence.findings.some(item=>item.findingId==='Pulseless on arrest assessment'),false,Pulse);
  assert.equal(candidate(result,'015'),undefined,Pulse);
 }
 const rosc=event('rosc','ROSC',{},base+1000);
 assert.equal(candidate(derive([pulseless,rosc]),'015'),undefined);
 const uncertainRearrest=event('rearrest','Rearrest',{},base+2000);
 assert.equal(candidate(derive([pulseless,rosc,uncertainRearrest]),'015'),undefined);
 const absent=event('repeat','Rhythm & pulse',{Pulse:'Absent'},base+1000);
 const source=derive([pulseless,absent]).evidence.findings.find(item=>item.findingId==='Pulseless on arrest assessment').source;
 assert.equal(source.eventId,'repeat');
 const oldPresent=event('old','Rhythm & pulse',{Pulse:'Present'},base-1000);
 assert.ok(candidate(derive([oldPresent,pulseless]),'015'));
 const voidPresent={id:'void',type:'Correction',target:'repeat',t:base+2000,voided:true};
 assert.ok(candidate(derive([pulseless,event('repeat','Rhythm & pulse',{Pulse:'Present'},base+1000),voidPresent]),'015'));
});
