import test from 'node:test';
import assert from 'node:assert/strict';
import {GCS_CHOICES,RASS_CHOICES} from '../clinical.mjs';
import {localDateTime} from '../record-editor.mjs';
import {assessmentTools,assessmentToolForType,assessmentToolFields,assessmentToolSummary,normalizeAssessmentTool,assessmentToolHTML,updateAssessmentToolControls} from '../assessment-tools.mjs';

const scored=id=>assessmentToolFields(id).filter(field=>field.scored);
const option=(field,number)=>field.options.find(value=>value.startsWith(number+' · '));
function answers(id,maximum=false){
 return Object.fromEntries(scored(id).map(field=>{
  const options=field.options.filter(value=>/^[+-]?\d+ · /.test(value)).sort((a,b)=>Number.parseInt(a)-Number.parseInt(b));
  return [field.label,maximum?options.at(-1):options[0]];
 }));
}
const reasonFor=(id,label)=>assessmentToolFields(id).find(field=>field.reasonFor===label).label;

test('six separate tool types expose reusable field definitions with no normal default',()=>{
 assert.deepEqual(assessmentTools.map(tool=>tool.id),['nihss','apgar','race','mse','gcs','rass']);
 assert.equal(new Set(assessmentTools.map(tool=>tool.eventType)).size,6);
 for(const tool of assessmentTools){
  assert.equal(assessmentToolForType(tool.eventType).id,tool.id);
  const fields=assessmentToolFields(tool.id);assert.equal(new Set(fields.map(field=>field.label)).size,fields.length);
  for(const field of fields.filter(field=>field.type==='select'))assert.equal(field.options[0],'');
  assert.equal(assessmentToolSummary(tool.id).complete,false);assert.equal(assessmentToolSummary(tool.id).score,null);
 }
 assert.equal(assessmentToolForType('Vitals'),null);assert.throws(()=>assessmentToolFields('unknown'));
 for(const [label,options]of Object.entries(GCS_CHOICES))assert.deepEqual(scored('gcs').find(field=>field.label===label).options,['',...options]);
 assert.deepEqual(scored('rass')[0].options,['',...RASS_CHOICES]);
});

test('NIHSS uses all 15 numeric slots for complete totals from 0 to 42 and ignores supplied totals',()=>{
 const zero=answers('nihss'),maximum=answers('nihss',true);assert.equal(scored('nihss').length,15);
 assert.equal(normalizeAssessmentTool('nihss',{...zero,'NIHSS total':'42'})['NIHSS total'],'0');
 const complete=normalizeAssessmentTool('nihss',{...maximum,'NIHSS total':'0'});
 assert.equal(complete['NIHSS total'],'42');assert.equal(complete['Assessment completion'],'Complete');assert.equal(complete['Assessment time status'],'Not recorded');
 const first=scored('nihss')[0].label,partial=normalizeAssessmentTool('nihss',{...complete,[first]:''},{allowEmpty:true});
 assert.equal(partial['NIHSS total'],undefined);assert.equal(partial['Assessment completion'],'In progress');
 assert.equal(assessmentToolSummary('nihss',partial).answered,14);assert.ok(assessmentToolSummary('nihss',partial).missing.includes(first));
 assert.equal(complete[first],maximum[first]);
});

test('NIHSS UN is limited to the permitted items, needs its reason, and never contributes zero',()=>{
 const fields=scored('nihss'),un=fields.filter(field=>field.options.some(value=>value.startsWith('UN · ')));
 assert.equal(un.length,6);
 for(const field of un){
  const values={...answers('nihss'),[field.label]:field.options.find(value=>value.startsWith('UN · '))};
  assert.throws(()=>normalizeAssessmentTool('nihss',values),error=>error.field===reasonFor('nihss',field.label));
  values[reasonFor('nihss',field.label)]='Physical limitation documented';
  const normalized=normalizeAssessmentTool('nihss',values);assert.equal(normalized['NIHSS total'],undefined);assert.equal(assessmentToolSummary('nihss',normalized).complete,false);
 }
 const language=fields.find(field=>field.label.includes('Best language'));
 assert.throws(()=>normalizeAssessmentTool('nihss',{...answers('nihss'),[language.label]:'UN · Intubated'}),error=>error.field===language.label);
 const face=fields.find(field=>field.label.includes('Facial palsy'));assert.match(option(face,2),/near-complete lower-face paralysis/);assert.match(option(face,3),/one or both sides/);
 assert.match(fields.find(field=>field.label.includes('Best gaze')).hint,/Horizontal gaze only/);
});

test('Apgar totals require all five explicit findings and retain interval and concurrent support context',()=>{
 const fields=scored('apgar');assert.equal(fields.length,5);
 for(const field of fields)assert.deepEqual(field.options.map(value=>value.split(' · ')[0]),['','0','1','2']);
 const minimum=normalizeAssessmentTool('apgar',answers('apgar'));
 assert.equal(minimum['Apgar total'],'0');assert.equal(minimum['Assessment time'],'');
 assert.equal(minimum['Apgar interval after birth'],undefined);
 const values={...answers('apgar',true),'Apgar interval after birth':'5 minutes','Resuscitation during Apgar assessment':'Receiving resuscitation','Apgar interval / concurrent support notes':'Assisted ventilation in progress','Apgar total':'1'};
 const complete=normalizeAssessmentTool('apgar',values);assert.equal(complete['Apgar total'],'10');assert.equal(complete['Assessment completion'],'Complete');
 assert.equal(complete['Apgar interval after birth'],'5 minutes');assert.equal(complete['Apgar interval / concurrent support notes'],values['Apgar interval / concurrent support notes']);
 for(const field of fields){
  const partial=normalizeAssessmentTool('apgar',{...complete,[field.label]:''});
  assert.equal(partial['Apgar total'],undefined);assert.equal(assessmentToolSummary('apgar',partial).answered,4);
  assert.throws(()=>normalizeAssessmentTool('apgar',{...complete,[field.label]:'3 · Other'}),error=>error.field===field.label);
 }
 assert.match(fields.find(field=>field.label==='Apgar P · Pulse').options[3],/At least 100/);
 assert.throws(()=>normalizeAssessmentTool('apgar',{'Apgar interval after birth':'1 minute','Resuscitation during Apgar assessment':'Receiving resuscitation'}),/at least one assessment finding/);
 assert.equal(normalizeAssessmentTool('apgar',{'Apgar total':'10'},{allowEmpty:true})['Apgar total'],undefined);
});

test('NIHSS and Apgar expose every scored meaning as a tap choice with one raw scalar control and explicit clearing',()=>{
 for(const id of ['nihss','apgar']){
  const html=assessmentToolHTML({toolId:id});
  for(const field of scored(id)){
   const label=field.label.replaceAll('&','&amp;');
   assert.equal(html.split('name="'+label+'"').length-1,1);
   assert.match(html,new RegExp('<input type="hidden" name="'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'"'));
   for(const value of field.options)assert.ok(html.includes('data-field="'+label+'" data-value="'+value.replaceAll('&','&amp;')+'"'),field.label+' '+value);
  }
  assert.match(html,/assessment-choice-score/);assert.match(html,/data-assessment-next/);
  assert.doesNotMatch(html,/<select[^>]+name="(?:NIHSS|Apgar)/);
 }
 const raw='<script>old imported value</script>',html=assessmentToolHTML({toolId:'nihss',values:{'NIHSS 1a · Level of consciousness':raw}});
 assert.doesNotMatch(html,/<script>/);assert.match(html,/Saved entry: &lt;script&gt;old imported value&lt;\/script&gt;/);
 assert.match(html,/value="&lt;script&gt;old imported value&lt;\/script&gt;"/);
});

test('Next unscored item follows explicit Apgar findings and disappears only after all five are numeric',()=>{
 const fields=assessmentToolFields('apgar'),controls=Object.fromEntries(fields.map(field=>[field.label,{value:''}])),next={hidden:false,setAttribute(key,value){this[key]=value;}};
 const form={dataset:{tool:'apgar'},elements:{namedItem:name=>controls[name]},querySelector:selector=>selector==='[data-assessment-next]'?next:null,querySelectorAll:()=>[]};
 updateAssessmentToolControls(form);assert.equal(next.href,'#assessment-item-apgar-a-appearance');assert.equal(next.hidden,false);
 controls['Apgar A · Appearance'].value='0 · Blue or pale throughout';updateAssessmentToolControls(form);assert.equal(next.href,'#assessment-item-apgar-p-pulse');
 for(const [key,value]of Object.entries(answers('apgar',true)))controls[key].value=value;
 assert.equal(updateAssessmentToolControls(form).score,10);assert.equal(next.hidden,true);
 controls['Apgar P · Pulse'].value='';assert.equal(updateAssessmentToolControls(form).score,null);assert.equal(next.hidden,false);assert.equal(next.href,'#assessment-item-apgar-p-pulse');
});

test('GCS preserves E/V/M and removes a stale total when a component is blank or NT',()=>{
 assert.equal(normalizeAssessmentTool('gcs',answers('gcs'))['GCS total'],'3');
 assert.equal(normalizeAssessmentTool('gcs',answers('gcs',true))['GCS total'],'15');
 const values={...answers('gcs',true),'GCS verbal':'NT · Not testable','GCS total':'15',[reasonFor('gcs','GCS verbal')]:'Intubated',Pupils:'Unequal; observation recorded'};
 const result=normalizeAssessmentTool('gcs',values);assert.equal(result['GCS verbal'],'NT · Not testable');assert.equal(result['GCS total'],undefined);assert.equal(result.Pupils,values.Pupils);
 assert.equal(assessmentToolSummary('gcs',result).score,null);assert.equal(assessmentToolSummary('gcs',result).answered,2);
 assert.equal(normalizeAssessmentTool('gcs',{...answers('gcs',true),'GCS eye':''},{allowEmpty:true})['GCS total'],undefined);
});

test('RASS records -5 through +4 separately from NT without assuming zero',()=>{
 for(const value of RASS_CHOICES.filter(value=>!value.startsWith('NT'))){
  const result=normalizeAssessmentTool('rass',{RASS:value});assert.equal(result['RASS score'],String(Number.parseInt(value)));assert.equal(result.RASS,value);
 }
 const values={RASS:'NT · Not assessable',[reasonFor('rass','RASS')]:'Neuromuscular blockade','RASS score':'-5'};
 assert.equal(normalizeAssessmentTool('rass',values)['RASS score'],undefined);
 assert.equal(assessmentToolSummary('rass',{}).score,null);assert.equal(assessmentToolSummary('rass',values).complete,false);
 assert.throws(()=>normalizeAssessmentTool('rass',{RASS:'+5 · Combative'}));
});

test('RACE scores exactly one cortical branch and keeps inactive answers intact',()=>{
 const fields=scored('race'),values={...answers('race'),'RACE motor side':'Right-sided weakness'};
 assert.match(option(fields.find(field=>field.label==='RACE arm motor'),0),/10 seconds/);assert.match(option(fields.find(field=>field.label==='RACE leg motor'),0),/5 seconds/);
 assert.match(option(fields.find(field=>field.label==='RACE arm motor'),1),/Drops to support/);assert.match(option(fields.find(field=>field.label==='RACE facial palsy'),2),/Complete facial asymmetry/);
 assert.match(fields.find(field=>field.label==='RACE aphasia').hint,/LEFT hand/);
 values['RACE aphasia']=option(fields.find(field=>field.label==='RACE aphasia'),2);
 const right=normalizeAssessmentTool('race',values);assert.equal(right['RACE total'],'2');
 const left=normalizeAssessmentTool('race',{...right,'RACE motor side':'Left-sided weakness'});assert.equal(left['RACE total'],'0');assert.equal(left['RACE aphasia'],right['RACE aphasia']);
 assert.equal(normalizeAssessmentTool('race',{...values,'RACE motor side':'No motor impairment'})['RACE total'],'2');
 assert.equal(normalizeAssessmentTool('race',{...answers('race',true),'RACE motor side':'Left-sided weakness'})['RACE total'],'9');
 const unresolved=normalizeAssessmentTool('race',{...right,'RACE motor side':'Bilateral / uncertain'});assert.equal(unresolved['RACE total'],undefined);assert.equal(assessmentToolSummary('race',unresolved).complete,false);
});

test('RACE rejects explicit no-motor-impairment contradictions without changing entered findings',()=>{
 for(const label of ['RACE arm motor','RACE leg motor'])for(const score of [1,2]){
  const values={...answers('race'),'RACE motor side':'No motor impairment',[label]:option(scored('race').find(field=>field.label===label),score)},before=structuredClone(values);
  assert.equal(assessmentToolSummary('race',values).complete,false);assert.equal(assessmentToolSummary('race',values).score,null);
  assert.throws(()=>normalizeAssessmentTool('race',values),error=>error.field==='RACE motor side');assert.deepEqual(values,before);
 }
});

test('MSE records descriptive domains and explicit documentation review, never a cognitive score',()=>{
 const values={'Mood (reported)':'  Patient reports feeling worried.  ','Orientation (A&O)':'Oriented to person and location','Alertness':'Awake during interview','MSE documentation status':'In progress','MSE total':'30'};
 const draft=normalizeAssessmentTool('mse',values);assert.equal(draft['Mood (reported)'],values['Mood (reported)']);assert.equal(draft['MSE total'],undefined);assert.equal(assessmentToolSummary('mse',draft).score,null);assert.equal(assessmentToolSummary('mse',draft).complete,false);
 const complete=normalizeAssessmentTool('mse',{...values,'MSE documentation status':'Complete'});assert.equal(complete['Assessment completion'],'Complete');assert.equal(assessmentToolSummary('mse',complete).domainsDocumented,3);
 assert.equal(assessmentToolSummary('mse',{'MSE documentation status':'Complete'}).complete,false);
 assert.throws(()=>normalizeAssessmentTool('mse',{'MSE documentation status':'Complete'}),/at least one assessment finding/);
 assert.throws(()=>normalizeAssessmentTool('mse',{'MSE documentation status':'Unable to assess'}),error=>error.field==='Assessment limitations');
 const unable=normalizeAssessmentTool('mse',{'MSE documentation status':'Unable to assess','Assessment limitations':'Unable to engage at this time'});assert.equal(unable['Assessment completion'],'In progress');
});

test('time or context alone does not create a new assessment, and optional context never supplies findings',()=>{
 for(const tool of assessmentTools){
  assert.throws(()=>normalizeAssessmentTool(tool.id,{'Assessment time':localDateTime(1000),'Assessment context':'Review requested'}),/at least one assessment finding/);
  const empty=normalizeAssessmentTool(tool.id,{'Assessment time':'','Assessment time status':'Recorded','Assessment completion':'Complete','NIHSS total':'42','RACE total':'9','GCS total':'15','RASS score':'0'},{allowEmpty:true});
  assert.equal(empty['Assessment time status'],'Not recorded');assert.equal(empty['Assessment completion'],'In progress');
  for(const key of ['NIHSS total','RACE total','GCS total','RASS score'])assert.equal(empty[key],undefined,key);
 }
});

test('normalization validates exact choices, links and actual assessment time while preserving attribution metadata',()=>{
 const values={...answers('gcs',true),'Assessment time':localDateTime(1000),'Performed by':'Original clinician','Team member ID':'old-id','Team color':'#123456','Source metadata':{id:'source'},'Linked records':['one','one','two'],'Assessment limitations':'Existing injury'};
 const before=structuredClone(values),result=normalizeAssessmentTool('gcs',values);assert.deepEqual(values,before);assert.equal(result['Assessment time status'],'Recorded');assert.equal(result['Performed by'],'Original clinician');assert.deepEqual(result['Source metadata'],{id:'source'});assert.deepEqual(result['Linked records'],['one','two']);
 for(const value of ['4','0x4','1e1',4,{},['4 · Spontaneous']])assert.throws(()=>normalizeAssessmentTool('gcs',{...values,'GCS eye':value}),error=>error.field==='GCS eye');
 assert.throws(()=>normalizeAssessmentTool('gcs',{...values,'Linked records':'one'}),error=>error.field==='Linked records');
 assert.throws(()=>normalizeAssessmentTool('gcs',{...values,'Assessment time':localDateTime(Date.now()+3600000)}),error=>error.field==='Assessment time');
});

test('clearing the assessment time also clears its old certainty without removing findings',()=>{
 const original=normalizeAssessmentTool('gcs',{...answers('gcs',true),'Assessment time':localDateTime(1000),'Time certainty':'Estimated'});
 const cleared=normalizeAssessmentTool('gcs',{...original,'Assessment time':''});
 assert.equal(cleared['Assessment time status'],'Not recorded');assert.equal(cleared['Time certainty'],'');assert.equal(cleared['GCS total'],'15');
 assert.equal(original['Time certainty'],'Estimated');assert.equal(original['Assessment time status'],'Recorded');
});

test('dedicated forms render blank controls, a compact readonly score, sources, time shortcuts and record links',()=>{
 for(const tool of assessmentTools){
  const html=assessmentToolHTML({toolId:tool.id});
  assert.match(html,/id="assessment-tool-form"/);assert.ok(html.includes('data-tool="'+tool.id+'"'));assert.ok(html.includes('Record '+tool.label));assert.match(html,/data-record-error/);assert.match(html,/class="record-save-state" data-draft-save-state/);
  assert.match(html,/data-action="worksheet-time-now" data-field="Assessment time"/);assert.match(html,/data-link-search/);assert.match(html,/Instructions &amp; sources/);
  for(const field of scored(tool.id))assert.equal(html.split('name="'+field.label+'"').length-1,1,field.label);
  for(const key of ['NIHSS total','RACE total','GCS total','RASS score','MSE total'])assert.ok(!html.includes('name="'+key+'"'));
  assert.ok(!html.includes('data-record-id='));
 }
 const html=assessmentToolHTML({toolId:'nihss'}),progress=/data-assessment-progress>([^<]*)</.exec(html)[1];assert.ok(progress.length<100);assert.ok(!progress.includes('NIHSS 1a'));
 assert.match(assessmentToolHTML({toolId:'gcs'}),/name="Pupils"/);
 const mse=assessmentToolHTML({toolId:'mse'});assert.match(mse,/name="Orientation \(A&amp;O\)"/);assert.match(mse,/name="Alertness"/);assert.match(mse,/no numeric score/);
});

test('existing records expose save/history/new-assessment actions and escape text; closed fresh forms are disabled',()=>{
 const entry={id:'saved',type:'GCS assessment',t:1234,entered:1240,data:{}};
 const html=assessmentToolHTML({toolId:'gcs',entry,values:{Pupils:'<script>bad</script>'},clock:String,closed:true,saveState:'Recorded',mode:'Pediatric'});
 assert.match(html,/data-record-id="saved"/);assert.match(html,/data-action="new-assessment" data-kind="gcs"/);assert.match(html,/Save &amp; return/);assert.match(html,/data-action="record-correction"/);assert.match(html,/data-action="reassess-record"/);assert.match(html,/development/);
 assert.ok(!html.includes('<script>'));assert.match(html,/&lt;script&gt;bad&lt;\/script&gt;/);assert.ok(!/<fieldset class="assessment-tool-fields" disabled/.test(html));
 assert.match(assessmentToolHTML({toolId:'gcs',closed:true}),/<fieldset class="assessment-tool-fields" disabled/);
});

test('score preview switches RACE branches without clearing hidden raw answers or writing totals',()=>{
 const values={...answers('race'),'RACE motor side':'Right-sided weakness'},fields=assessmentToolFields('race');values['RACE aphasia']=option(fields.find(field=>field.label==='RACE aphasia'),2);
 const controls=Object.fromEntries(fields.map(field=>[field.label,{value:values[field.label]||''}]));
 const preview={dataset:{}},score={},progress={},notice={},branches=['aphasia','agnosia'].map(branch=>({dataset:{raceBranch:branch}})),reasons=fields.filter(field=>field.reasonFor).map(field=>({dataset:{scoreReasonFor:field.reasonFor}}));
 const form={dataset:{tool:'race'},elements:{namedItem:name=>controls[name]},querySelector:selector=>({'[data-assessment-preview]':preview,'[data-assessment-score]':score,'[data-assessment-progress]':progress,'[data-race-branch-note]':notice}[selector]),querySelectorAll:selector=>selector==='[data-race-branch]'?branches:selector==='[data-score-reason-for]'?reasons:[]};
 const right=updateAssessmentToolControls(form);assert.equal(right.score,2);assert.deepEqual(branches.map(row=>row.hidden),[false,true]);
 controls['RACE motor side'].value='Left-sided weakness';const left=updateAssessmentToolControls(form);assert.equal(left.score,0);assert.deepEqual(branches.map(row=>row.hidden),[true,false]);assert.equal(controls['RACE aphasia'].value,values['RACE aphasia']);assert.equal(controls['RACE total'],undefined);
 controls['RACE motor side'].value='Bilateral / uncertain';assert.equal(updateAssessmentToolControls(form).score,null);assert.equal(notice.hidden,false);assert.deepEqual(branches.map(row=>row.hidden),[true,true]);
});
