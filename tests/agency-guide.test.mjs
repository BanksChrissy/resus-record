import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {agencySources,agencyTopics,findAgencyTopics} from '../agency-topics.mjs';
import {agencyIndexHTML,topicHTML,agencyMedicationButton,agencyButton,agencyRecordButton} from '../agency-guide.mjs';
import {isAgencyMedication} from '../agency-context.mjs';
import {agencyNoticeHTML,CONTROLLED_RECONCILIATION} from '../policy-variance.mjs';
import {operationsWorksheetTypes,treatmentWorksheetHTML} from '../treatment-sheet.mjs';

test('context reorders the offline index without duplicating or hiding any topic',()=>{
 const html=agencyIndexHTML(['waste','waste','chart','<bad>']);
 const ids=Array.from(html.matchAll(/data-ag-topic="([^"]+)"/g),m=>m[1]);
 assert.deepEqual(ids.slice(0,2),['waste','chart']);
 assert.equal(ids.length,19);
 assert.deepEqual(ids.sort(),agencyTopics.map(t=>t.id).sort());
 assert.doesNotMatch(html,/<bad>|<form|data-action=/);
 assert.match(agencyIndexHTML([],'<img onerror=alert(1)>'),/No matching topic/);
 for(const [term,id] of [['witness','waste'],['1200.500','waste'],['WAVEFORM','airway'],['AMA','refusal'],['waved off','cancel'],['HIPAA','privacy'],['handoff','transfer']]){
  assert.ok(findAgencyTopics(term).includes(id),term);
 }
});

test('all local references are dated or marked undated and carry a verification prompt',()=>{
 for(const {id,blocks} of agencyTopics){
  const html=topicHTML(id);
  assert.ok(blocks.length);
  for(const {source,pages} of blocks){
   assert.match(pages,/\d+/);
   assert.ok(agencySources[source]);
   if(['mwa','amr'].includes(source)){
    assert.equal(agencySources[source].url,undefined);
    assert.match(html,/Review questions only/);
    assert.match(html,source==='amr'?/Undated/:/2015/);
   }else assert.ok(html.includes(agencySources[source].url+'#page='));
  }
  assert.doesNotMatch(html,/<form|data-action=|<input|data-kind=/);
 }
 assert.match(topicHTML('waste'),/two-employee/);
 assert.match(topicHTML('waste'),/1200\.500/);
 assert.match(agencyButton('practice'),/fictional cases only/);
 assert.match(agencyButton('export'),/approved systems/);
});

test('all Operations screens offer review outside the chart form, with no narrative copied to the link',()=>{
 for(const view of ['quick','full'])for(const kind of operationsWorksheetTypes){
  const html=treatmentWorksheetHTML({kind,view});
  assert.ok(html.split('<form')[0].includes('data-agency-open="sheet"'),kind);
 }
 const button=agencyRecordButton([{type:'Medication',data:{Drug:'Fentanyl',Status:'Prepared',Notes:'synthetic sensitive string'}}]);
 assert.match(button,/data-topics="controlled waste"/);
 assert.doesNotMatch(button,/sensitive|Fentanyl/);
});

test('witness and discrepancy prompts are conditional, inline in either view and advisory',()=>{
 const data=Object.freeze({'Witness role':'On-duty operations supervisor','Volume comparison result':'Discrepancy identified','Witness presence':'Not in person'});
 for(const view of ['quick','full']){
  const html=treatmentWorksheetHTML({kind:CONTROLLED_RECONCILIATION,view,data});
  assert.match(html,/data-agency-concern="comparison"><p class="agency-urgent">Report count/);
  assert.match(html,/data-agency-concern="role"><p class="agency-urgent">A title alone/);
  assert.match(html,/data-agency-concern="presence"><p class="agency-urgent">The undated/);
  assert.match(html,/This app sends nothing/);
 }
 assert.match(agencyNoticeHTML('role',{'Witness role':'Receiving hospital RN'}),/employee participation/);
 assert.equal(agencyNoticeHTML('comparison',{}),'');
 const quantities={'Available vial volume (mL)':'2','Administered volume (mL)':'1.1','Remaining / waste volume (mL)':'0.9'};
 assert.equal(agencyNoticeHTML('volumes',quantities),'');
 assert.equal(agencyNoticeHTML('volumes',{...quantities,'Other accounted volume (mL)':'0'}),'');
 assert.match(agencyNoticeHTML('volumes',{...quantities,'Other accounted volume (mL)':'0.01'}),/on-duty supervisor immediately/);
 assert.match(agencyNoticeHTML('stopped',{'Waste status':'Stopped because of concern'}),/on-duty supervisor immediately/);
});

test('library cards only add handling shortcuts for known examples and keep the unnamed event',()=>{
 const code=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const render=code.slice(code.indexOf('function weightDosePreview('),code.indexOf('function patientWeightHTML('));
 const html=runInNewContext(render+'\nweightDosePreview();',{
  state:{},medicationCatalog:[{name:'Fentanyl'},{name:'Aspirin'}],medReferences:()=>[],medicationRows:()=>'',
  medicationWeightValid:()=>false,currentMedicationWeight:()=>({}),isAgencyMedication,agencyMedicationButton,esc:String
 });
 assert.equal((html.match(/data-agency-open="drug"/g)||[]).length,1);
 assert.match(html,/Other medication \/ fluid/);
 assert.match(html,/Add unnamed medication event/);
 assert.match(agencyMedicationButton({Drug:'Aspirin'}),/data-agency-open="meds"/);
});

test('offline setup checks and caches every agency module',()=>{
 for(const file of ['sw.js','app.mjs']){
  const src=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  for(const path of ['agency-guide.mjs','agency-guide.css','agency-topics.mjs','agency-context.mjs'])assert.ok(src.includes("'./"+path+"'"),file+' '+path);
 }
});
