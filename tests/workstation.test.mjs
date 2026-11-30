import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceNames,generalWorkspaces,normalizeWorkspace,isResuscitationWorkspace,clinicalProblems,vitalSnapshot,validateWorkstationEvent,navigationHTML,workstationHTML,vitalStripHTML,serialVitalsHTML} from '../workstation.mjs';
import {validateReferencePack,referenceSearch,titles} from '../assessment-data.mjs';
import {referencePartPaths,loadBundledReference} from '../reference-bundle.mjs';
import {freshRun,validateSaved} from '../storage.mjs';
const base={run:{Mode:'Adult','Clinical scope':'General medical'},events:[],team:[],start:null,end:null};
const clock=n=>String(n);
const event=(type,t,data,id='e'+t)=>({type,t,data,id,entered:t});
test('general encounter is the default; active or paused CPR remains accessible',()=>{
 assert.equal(normalizeWorkspace({tab:'Interventions',events:[]},true),'Overview');
 assert.equal(normalizeWorkspace({tab:'Interventions',events:[event('CPR started',1,{})]},true),'Interventions');
 assert.equal(normalizeWorkspace({tab:'Interventions',events:[event('CPR started',1,{}),event('ROSC',2,{})]},true),'Overview');
 assert.equal(normalizeWorkspace({tab:'Interventions'},false),'Interventions');
 assert.equal(normalizeWorkspace({tab:'unknown'},false),'Overview');
 assert.equal(isResuscitationWorkspace('Overview',{}),false);
 assert.equal(isResuscitationWorkspace('Overview',{active:true}),true);
 assert.equal(isResuscitationWorkspace('Overview',{paused:1}),true);
 assert.equal(isResuscitationWorkspace('Interventions',{}),true);
});
test('workspaces render and legacy subviews remain routable without crowding navigation',()=>{
 assert.equal(new Set(workspaceNames).size,workspaceNames.length);
 for(const tab of generalWorkspaces)assert.ok(workstationHTML(tab,base,[],clock).length>100,tab);
 for(const tab of ['H’s & T’s','Post-ROSC','Reference','Narrative','Finish details'])assert.ok(workspaceNames.includes(tab));
 const nav=navigationHTML('Post-ROSC');assert.ok(nav.includes('class="active" data-tab="Interventions"'));assert.ok(!nav.includes('data-tab="Post-ROSC"'));
 assert.ok(workstationHTML('Encounter record',base,[],clock).includes('data-action="open-timeline"'));
});
test('vital strip uses latest single measurement set without backfilling or invented values',()=>{
 const empty=vitalSnapshot([]);assert.ok(empty.metrics.every(m=>m.value===''));assert.equal(empty.time,null);
 const events=[event('Vitals',10,{'Heart rate (beats/min)':'82','SpO2 (%)':'96'}),event('Vitals',20,{'SpO2 (%)':'91','Blood glucose':'7.1','Glucose units':'mmol/L'})];
 const recent=vitalSnapshot(events);assert.equal(recent.time,20);assert.equal(recent.metrics.find(m=>m.label==='HR').value,'');assert.equal(recent.metrics.find(m=>m.label==='SpO₂').value,'91');assert.equal(recent.metrics.find(m=>m.label==='Glucose').unit,'mmol/L');assert.ok(vitalStripHTML(events,clock).includes('91'));assert.ok(!vitalStripHTML(events,clock).includes('>82<'));assert.ok(serialVitalsHTML(events,clock).includes('>82<'));
});
test('explicit problem updates use recorded labels and preserve the newest status',()=>{
 const events=[event('Clinical problem',1,{'Problem / working differential':'Dyspnea',Status:'Under evaluation'}),event('Diagnostic assessment',2,{'Working diagnosis / physiological problem':'Not a confirmed diagnosis'}),event('Clinical problem',3,{'Problem / working differential':'dyspnea',Status:'Unresolved'})];
 const list=clinicalProblems(events);assert.equal(list.length,1);assert.equal(list[0].status,'Unresolved');assert.equal(list[0].event.id,'e3');assert.ok(workstationHTML('Clinical problems',base,events,clock).includes('data-action="update-problem" data-kind="e3"'));
});
test('new clinical event types reject empty records and permit explicit limitations',()=>{
 assert.throws(()=>validateWorkstationEvent('Patient history',{}));
 validateWorkstationEvent('Patient history',{'Onset / progression / provoking or relieving factors':'Uncertain onset'});
 validateWorkstationEvent('Patient history',{'History limitations':'No reliable source'});
 assert.throws(()=>validateWorkstationEvent('Primary survey',{Airway:'Not assessed'}));
 validateWorkstationEvent('Primary survey',{Airway:'Uncertain'});
 assert.throws(()=>validateWorkstationEvent('Clinical problem',{'Problem / working differential':' '}));
 validateWorkstationEvent('Clinical problem',{'Problem / working differential':'Dyspnea',Status:'Under evaluation'});
 assert.throws(()=>validateWorkstationEvent('Management plan',{}));validateWorkstationEvent('Management plan',{'Clinical goal / problem':'Assess oxygenation'});
 assert.throws(()=>validateWorkstationEvent('Clinical reassessment',{Response:'Not assessed'}));validateWorkstationEvent('Clinical reassessment',{Response:'Mixed / uncertain'});
});
test('workstation output escapes all user-entered text and keeps plans separate from interventions',()=>{
 const events=[event('Patient history',1,{'Presenting concern':'<script>alert(1)</script>'}),event('Management plan',2,{'Planned care / investigations':'Plan only'}),event('Medication',3,{Drug:'Test drug',Status:'Withheld'})];
 const html=workstationHTML('Overview',base,events,clock);assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));const strip=vitalStripHTML([event('Vitals',4,{'Blood glucose':'<script>bad</script>'})],clock);assert.ok(!strip.includes('<script>'));assert.ok(strip.includes('&lt;script&gt;'));
 const management=workstationHTML('Management',base,events,clock);assert.ok(management.includes('Documented plan'));assert.ok(management.includes('Recorded care'));assert.ok(management.includes('Plan only'));assert.ok(management.includes('Withheld'));
});
test('existing saved schema and encounter reset keep old clinical records compatible',()=>{
 const saved={version:1,revision:5,state:{...base,preferences:{theme:'dark'},worksheetDrafts:{old:{'Clinical note':'Previous encounter'}},activeTreatmentSheet:'old',events:[event('Vitals',10,{'SpO2 (%)':'94'})],team:[]}};
 assert.equal(validateSaved(saved),saved);
 const next=freshRun(saved.state,{...base,preferences:{theme:'system'},worksheetDrafts:{},activeTreatmentSheet:'',tab:'Overview',workstationVersion:2,diagnosticsUi:{view:'assessment'}});
 assert.deepEqual(next.events,[]);assert.equal(next.tab,'Overview');assert.equal(next.workstationVersion,2);
 assert.equal(next.preferences.theme,'dark');assert.deepEqual(next.worksheetDrafts,{});assert.equal(next.activeTreatmentSheet,'');
});
test('all 219 complete chapters load from bundled assets with matching cache coverage',async()=>{
 const prior=globalThis.fetch;
 try{
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(readFileSync(url,'utf8'))});
  const pack=validateReferencePack(await loadBundledReference());
  assert.equal(pack.chapters.length,219);assert.equal(pack.assessment.length,25);assert.equal(pack.supplements.length,92);
  assert.equal(pack.chapters.reduce((n,c)=>n+c.pages.length,0)+pack.assessment.length+pack.supplements.length,362);
  assert.ok(pack.chapters.every(c=>titles[c.id]===c.title));assert.equal(referenceSearch(pack,'SCAPE')[0].id,'026');
  const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8'),app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
  for(const path of referencePartPaths)assert.ok(sw.includes(path),path);
  assert.ok(sw.includes("'./workstation.mjs'"));assert.ok(sw.includes("'./workstation.css'"));assert.ok(sw.includes("'./reference-bundle.mjs'"));assert.ok(sw.includes("'./touch-flow.mjs'"));assert.ok(sw.includes("'./touch-flow.css'"));assert.ok(sw.includes("'./sheet-flow.css'"));assert.ok(sw.includes("'./medication-entry.mjs'"));
  const appCache=app.match(/caches\.open\(['"](resus-shell-v\d+)['"]\)/)?.[1];
  const workerCache=sw.match(/\bCACHE\s*=\s*['"](resus-shell-v\d+)['"]/)?.[1];
  assert.ok(appCache,'Application declares a versioned offline cache');
  assert.ok(workerCache,'Service worker declares a versioned offline cache');
  assert.equal(appCache,workerCache,'Application readiness checks use the current service-worker cache');
  for(const asset of ['./ux-theme.css','./treatment-sheet.mjs']){assert.ok(sw.includes(asset));assert.ok(app.includes(asset));}
 }finally{globalThis.fetch=prior;}
});
