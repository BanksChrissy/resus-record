import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {buildDifferentialEvidence,deriveDifferentials,differentialProblemSeed} from '../differential-engine.mjs';
import {normalizeDifferentialAssessment,normalizeDifferentialSession,differentialFindingSeed} from '../differential-state.mjs';
import {differentialSummaryHTML} from '../differential-ui.mjs';
import {effectiveEvents,createEncounterBackup,validateEncounterBackup,unfinishedItems} from '../encounter-workflow.mjs';
import {freshRun,hasEncounterContent,validateSaved} from '../storage.mjs';

const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
function productionFunction(name){
 const start=new RegExp('^(?:async )?function '+name+'\\(','m').exec(app);assert.ok(start,'Production function '+name+' exists');
 const rest=app.slice(start.index),next=/\n(?:async )?function \w+\(/.exec(rest);
 return rest.slice(0,next?.index??rest.length);
}
function blank(){
 const definition=app.split('\n').find(line=>line.startsWith('const initial='));assert.ok(definition);
 const context={};runInNewContext(definition+'\nresult=initial();',context);return structuredClone(context.result);
}
function summaryMount(){
 return {html:'',button:null,set innerHTML(value){this.html=value;this.button={listeners:[],addEventListener(type,callback){if(type==='click')this.listeners.push(callback);},click(){this.listeners.forEach(callback=>callback());}};},querySelector(){return this.button;}};
}
function mount(savedState){
 const state=structuredClone(savedState||{...blank(),start:1000}),snapshots=[],opened=[],messages=[],pages=[],summaries=[summaryMount(),summaryMount()];
 let nextId=0,timestamp=Date.now(),wired,refreshes=0;
 class Clock extends Date{static now(){return ++timestamp;}}
 const context={state,api:{},Date:Clock,crypto:{randomUUID:()=>`generated-${++nextId}`},
  normalizeDifferentialAssessment,normalizeDifferentialSession,differentialFindingSeed,
  buildDifferentialEvidence,deriveDifferentials,differentialProblemSeed,differentialSummaryHTML,
  effective:()=>effectiveEvents(state.events),clock:String,storageConflict:false,storageReady:true,encounterBusy:false,saveMessage:'Saved',differentialController:null,
  autosave:()=>snapshots.push(structuredClone(state)),render:()=>snapshots.push(structuredClone(state)),
  refreshTouchChrome(){context.api.refresh();},toast:message=>messages.push(message),openRecord:id=>opened.push(id),openAssessmentPage:page=>pages.push(page),
  document:{querySelectorAll:selector=>selector==='[data-live-differential-summary]'?summaries:[]},$:()=>({}),
  wireDifferentialWorkspace(root,callbacks){wired=callbacks;return {refresh(){refreshes++;}};}
 };
 const functions=['append','canRecord','differentialViewState','differentialSummaryMountHTML','refreshDifferentialPanel','recordDifferentialFindings','addSuggestedDifferential','wireLiveDifferential'];
 runInNewContext(functions.map(productionFunction).join('\n')+'\napi={view:differentialViewState,summary:differentialSummaryMountHTML,refresh:refreshDifferentialPanel,record:recordDifferentialFindings,add:addSuggestedDifferential,wire:wireLiveDifferential};',context);
 context.api.wire();
 return {state,context,api:context.api,snapshots,opened,messages,pages,summaries,get wired(){return wired;},get refreshes(){return refreshes;}};
}

test('live finding edits autosave a draft; explicit Record produces one audited observation snapshot',()=>{
 const x=mount();x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present','Orthopnea':'uncertain'},customNotes:'Duration unclear'});
 assert.equal(x.state.events.length,0);assert.equal(x.snapshots.length,1);assert.equal(x.api.view().result.evidence.hasDraft,true);
 assert.ok(x.api.view().result.candidates.some(candidate=>candidate.id==='003'));
 assert.equal(x.api.record(),true);assert.equal(x.state.events.length,1);assert.equal(x.state.events[0].type,'Diagnostic assessment');
 assert.equal(x.state.events[0].data['Finding-state snapshot'].findings['Bilateral crackles'],'present');
 assert.equal(x.state.events[0].data['Assessment status'],'Not assessed');assert.equal(x.state.events[0].data['Working diagnosis / physiological problem'],undefined);
 assert.equal(x.state.differentialUi.assessment,null);assert.equal(x.api.view().result.evidence.hasDraft,false);
 assert.equal(x.api.view().assessment.findings.Orthopnea,'uncertain');assert.equal(x.api.view().assessment.customNotes,'Duration unclear');
 assert.equal(x.api.record(),false);assert.equal(x.state.events.length,1,'No duplicate clinical event on repeated Record');
});

test('clear plus Record withdraws one current observation and preserves other observations and prior audit snapshots',()=>{
 const x=mount();x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present','Orthopnea':'present'},customNotes:'Original note'});x.api.record();
 const first=structuredClone(x.state.events[0]),current=x.api.view().assessment;
 delete current.findings['Bilateral crackles'];x.wired.onAssessmentChange(current);
 assert.equal(x.api.view().assessment.findings['Bilateral crackles'],undefined);assert.equal(x.api.view().assessment.findings.Orthopnea,'present');
 x.api.record();assert.equal(x.state.events.length,2);assert.deepEqual(structuredClone(x.state.events[0]),first);
 const restored=mount(x.snapshots.at(-1)),view=restored.api.view();
 assert.equal(view.assessment.findings['Bilateral crackles'],undefined);assert.equal(view.assessment.findings.Orthopnea,'present');
 assert.equal(view.result.evidence.findings.some(item=>item.id==='Bilateral crackles'),false);
 assert.equal(view.result.evidence.findings.find(item=>item.id==='Orthopnea').source.eventId,x.state.events[1].id);
 assert.equal(view.assessment.customNotes,'Original note');
});

test('adding a live possibility records Under evaluation with source links; the next tap opens the same problem',()=>{
 const x=mount();x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present','Orthopnea':'present'}});x.api.record();
 const source=x.state.events[0],candidate=x.api.view().result.candidates.find(item=>item.id==='003');assert.ok(candidate);
 assert.equal(x.api.add(candidate.id),true);assert.equal(x.state.events.length,2);
 const problem=x.state.events[1];assert.equal(problem.type,'Clinical problem');assert.equal(problem.data.Status,'Under evaluation');
 assert.equal(problem.data['Problem / working differential'],candidate.title);assert.deepEqual(problem.data['Linked records'],[source.id]);
 assert.match(problem.data['Supporting findings'],/Bilateral crackles/);assert.match(problem.data['Clinician interpretation / rationale'],/not diagnostic probability/i);
 assert.deepEqual(x.opened,[problem.id]);assert.equal(x.api.add(candidate.id),true);assert.equal(x.state.events.length,2);assert.deepEqual(x.opened,[problem.id,problem.id]);
 x.wired.onOpenSource(source.id);assert.equal(x.opened.at(-1),source.id);
});

test('draft-sourced candidates retain their unrecorded qualification and cannot manufacture recorded source links',()=>{
 const x=mount();x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present'}});
 assert.equal(x.api.add('003'),true);const problem=x.state.events[0];
 assert.equal(problem.data.Status,'Under evaluation');assert.match(problem.data['Clinician interpretation / rationale'],/unrecorded finding selections/);
 assert.deepEqual(problem.data['Linked records'],[]);assert.equal(x.state.differentialUi.assessment.findings['Bilateral crackles'],'present');
});

test('closure and storage locks block app callbacks, recording and candidate creation',()=>{
 for(const mode of ['closed','conflict','not-ready']){
  const x=mount();x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present'}});
  if(mode==='closed')x.state.end=Date.now();if(mode==='conflict')x.context.storageConflict=true;if(mode==='not-ready')x.context.storageReady=false;
  const before=structuredClone(x.state),saves=x.snapshots.length;
  x.wired.onAssessmentChange({findings:{Orthopnea:'present'}});x.wired.onSettingsChange({priors:{'race-lvo':'25'},contexts:{'race-lvo':true}});
  assert.equal(x.api.record(),false);assert.equal(x.api.add('003'),false);assert.deepEqual(structuredClone(x.state),before);assert.equal(x.snapshots.length,saves);
  assert.equal(x.api.view().closed,mode==='closed');assert.equal(x.api.view().locked,mode!=='closed');
 }
});

test('replacing live summary markup rebinds its Review findings button on every refresh',()=>{
 const x=mount();x.api.refresh();const first=x.summaries[0].button;
 assert.equal(first.listeners.length,1);first.click();assert.deepEqual(x.pages,['differential']);
 x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present'}});x.api.refresh();const second=x.summaries[0].button;
 assert.notEqual(first,second);assert.equal(second.listeners.length,1);assert.match(x.summaries[0].html,/Heart failure/);assert.match(x.summaries[0].html,/Includes draft findings/);
 second.click();assert.deepEqual(x.pages,['differential','differential']);assert.ok(x.refreshes>=2);
 for(const mount of x.summaries)assert.equal(mount.button.listeners.length,1);
});

test('saved reload and backup retain differential observations and priors; a fresh encounter clears patient-specific state',()=>{
 const x=mount();x.wired.onAssessmentChange({findings:{'Bilateral crackles':'present'},customNotes:'Review this observation'});
 x.wired.onSettingsChange({priors:{'bnp-heart-failure':'30'},contexts:{'bnp-heart-failure':true}});
 const saved=validateSaved({version:1,revision:2,state:structuredClone(x.state)}),reloaded=mount(saved.state);
 assert.deepEqual(reloaded.state.differentialUi,x.state.differentialUi);
 const backup=createEncounterBackup(x.state),restored=validateEncounterBackup(JSON.stringify(backup));
 assert.deepEqual(restored.differentialUi,x.state.differentialUi);assert.ok(unfinishedItems(restored).some(item=>item.id==='draft:differential-findings'));
 const draftOnly={...blank(),differentialUi:structuredClone(x.state.differentialUi)};assert.equal(hasEncounterContent(draftOnly),true);
 const next=freshRun(restored,blank());assert.deepEqual(next.differentialUi,{assessment:null,priors:{},contexts:{}});assert.equal(next.events.length,0);
 assert.equal(restored.differentialUi.assessment.findings['Bilateral crackles'],'present','Starting a fresh encounter does not mutate the archived source');
});
