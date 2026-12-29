import {GCS_CHOICES,RASS_CHOICES} from './clinical.mjs';
import {recordFieldHTML,linkedRecordsHTML,validateEnteredTimes} from './record-editor.mjs';

// Dedicated assessment records. A blank or untestable item never becomes zero.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=value=>typeof value==='string'?value:typeof value==='number'?String(value):'';
const present=value=>text(value).trim()!=='';
const area=(label,extra={})=>({label,type:'textarea',...extra});
const select=(label,options,extra={})=>({label,type:'select',options:['',...options],...extra});
const scoreField=(label,options,extra={})=>select(label,options,{scored:true,...extra});
const reasonLabel=field=>field.label+' — untestable reason';
const unable='Unable to assess';
const reasonFields=fields=>fields.filter(field=>field.untestable).map(field=>area(reasonLabel(field),{reasonFor:field.label}));

export const assessmentTools=Object.freeze([
 {id:'nihss',label:'NIHSS',title:'NIH Stroke Scale',eventType:'NIHSS assessment'},
 {id:'apgar',label:'Apgar',title:'Apgar score',eventType:'Apgar assessment'},
 {id:'race',label:'RACE',title:'Rapid Arterial oCclusion Evaluation',eventType:'RACE assessment'},
 {id:'mse',label:'MSE',title:'Mental status examination',eventType:'Mental status examination'},
 {id:'gcs',label:'GCS',title:'Glasgow Coma Scale',eventType:'GCS assessment'},
 {id:'rass',label:'RASS',title:'Richmond Agitation–Sedation Scale',eventType:'RASS assessment'}
].map(Object.freeze));
export const assessmentToolForType=type=>assessmentTools.find(tool=>tool.eventType===type)||null;
const toolFor=id=>{const tool=assessmentTools.find(item=>item.id===id);if(!tool)throw Error('Choose a supported assessment tool.');return tool;};

const limbScores=['0 · Holds position throughout','1 · Drifts, stays off support','2 · Falls to support; some antigravity effort','3 · No antigravity effort','4 · No movement'];
const nihss=[
 scoreField('NIHSS 1a · Level of consciousness',['0 · Alert','1 · Responds to slight stimulation','2 · Needs repeated or strong stimulation','3 · Reflex responses only or none']),
 scoreField('NIHSS 1b · LOC questions',['0 · Both correct','1 · One correct','2 · Neither correct'],{hint:'Month and age. Follow the official first-answer and speech-barrier rules.'}),
 scoreField('NIHSS 1c · LOC commands',['0 · Both tasks','1 · One task','2 · Neither task'],{hint:'Open/close eyes and grip/release the nonparetic hand; use the official adaptations when needed.'}),
 scoreField('NIHSS 2 · Best gaze',['0 · Unrestricted','1 · Partial gaze palsy','2 · Forced deviation or total gaze paresis'],{hint:'Horizontal gaze only; follow the official eye-movement assessment.'}),
 scoreField('NIHSS 3 · Visual fields',['0 · Intact','1 · Partial field loss','2 · Complete hemianopia','3 · Bilateral hemianopia / blindness']),
 scoreField('NIHSS 4 · Facial palsy',['0 · Symmetric','1 · Minor weakness','2 · Complete or near-complete lower-face paralysis','3 · Absent upper and lower movement on one or both sides']),
 scoreField('NIHSS 5a · Left arm',[...limbScores,'UN · Amputation or shoulder fusion'],{untestable:true,hint:'Arm motor assessment: 10 seconds. UN is limited to amputation or shoulder fusion.'}),
 scoreField('NIHSS 5b · Right arm',[...limbScores,'UN · Amputation or shoulder fusion'],{untestable:true,hint:'Arm motor assessment: 10 seconds. UN is limited to amputation or shoulder fusion.'}),
 scoreField('NIHSS 6a · Left leg',[...limbScores,'UN · Amputation or hip fusion'],{untestable:true,hint:'Leg motor assessment: 5 seconds. UN is limited to amputation or hip fusion.'}),
 scoreField('NIHSS 6b · Right leg',[...limbScores,'UN · Amputation or hip fusion'],{untestable:true,hint:'Leg motor assessment: 5 seconds. UN is limited to amputation or hip fusion.'}),
 scoreField('NIHSS 7 · Limb ataxia',['0 · Absent','1 · One limb','2 · Two limbs','UN · Amputation or joint fusion'],{untestable:true,hint:'Assess ataxia out of proportion to weakness. Paralysis or inability to understand does not itself qualify for UN; follow the official rules.'}),
 scoreField('NIHSS 8 · Sensory',['0 · Intact','1 · Reduced; still detects touch','2 · Severe or complete sensory loss']),
 scoreField('NIHSS 9 · Best language',['0 · No aphasia','1 · Some loss; useful communication','2 · Fragmented communication requiring inference','3 · No usable language / global aphasia'],{hint:'Assess language separately from articulation. Use the official picture, naming and reading materials and permitted adaptations.'}),
 scoreField('NIHSS 10 · Dysarthria',['0 · Clear articulation','1 · Slurred but understandable','2 · Unintelligible or absent articulation','UN · Intubation or physical speech barrier'],{untestable:true,hint:'UN requires intubation or another physical barrier to speech, with the reason recorded.'}),
 scoreField('NIHSS 11 · Extinction / inattention',['0 · Absent','1 · One modality','2 · Profound one-sided or multimodal inattention'])
];
// Five observed components, not a treatment algorithm. Missing findings remain
// blank; the interval is entered explicitly and never inferred from record time.
const apgar=[
 scoreField('Apgar A · Appearance',['0 · Blue or pale throughout','1 · Pink body, blue extremities','2 · Pink throughout']),
 scoreField('Apgar P · Pulse',['0 · Absent','1 · Below 100 beats/min','2 · At least 100 beats/min']),
 scoreField('Apgar G · Grimace',['0 · No response to stimulation','1 · Grimace / weak response','2 · Cries or pulls away with stimulation']),
 scoreField('Apgar A · Activity',['0 · Limp','1 · Some flexion','2 · Active movement / well-flexed limbs']),
 scoreField('Apgar R · Respiration',['0 · Absent','1 · Slow or irregular breathing / weak cry','2 · Breathing well / strong cry'])
];
const apgarInterval=select('Apgar interval after birth',['1 minute','5 minutes','10 minutes','15 minutes','20 minutes','Other / not known']);
const apgarContext=[select('Resuscitation during Apgar assessment',['No resuscitation','Receiving resuscitation','Unknown']),area('Apgar interval / concurrent support notes',{hint:'Record a different interval, support being provided or factors affecting this assessment. Link the recorded interventions below.'})];
const raceSide=select('RACE motor side',['Right-sided weakness','Left-sided weakness','No motor impairment','Bilateral / uncertain'],{hint:'Right-sided weakness or no motor impairment uses aphasia. Left-sided weakness uses agnosia. An uncertain branch has no complete total.'});
const race=[
 scoreField('RACE facial palsy',['0 · Symmetric','1 · Mild asymmetry','2 · Complete facial asymmetry',unable],{untestable:true}),
 scoreField('RACE arm motor',['0 · Holds against gravity for 10 seconds','1 · Drops to support before 10 seconds; antigravity effort','2 · No antigravity movement',unable],{untestable:true,hint:'Arm: 90° sitting or 45° supine, 10 seconds. Drift that stays against gravity throughout remains in category 0; dropping to support during the interval with some antigravity effort is category 1.'}),
 scoreField('RACE leg motor',['0 · Holds against gravity for 5 seconds','1 · Drops to support before 5 seconds; antigravity effort','2 · No antigravity movement',unable],{untestable:true,hint:'Leg: 30° supine, 5 seconds. Drift that stays against gravity throughout remains in category 0; dropping to support during the interval with some antigravity effort is category 1.'}),
 scoreField('RACE head / gaze deviation',['0 · Absent','1 · Present',unable],{untestable:true}),
 scoreField('RACE aphasia',['0 · Both tasks performed','1 · One task performed','2 · Neither task performed',unable],{untestable:true,branch:'aphasia',hint:'Commands: close the eyes and make a fist with the LEFT hand. This branch applies to right-sided weakness or no motor impairment.'}),
 scoreField('RACE agnosia',['0 · Recognizes affected arm and weakness','1 · Fails one recognition task','2 · Fails both recognition tasks',unable],{untestable:true,branch:'agnosia',hint:'Assess recognition of the affected arm and of the weakness. This branch applies to left-sided weakness.'})
];
const gcs=Object.entries(GCS_CHOICES).map(([label,options])=>scoreField(label,options,{untestable:true}));
const rass=[scoreField('RASS',RASS_CHOICES,{untestable:true})];
const mse=[
 area('Appearance / behavior',{domain:true}),area('Psychomotor activity',{domain:true}),area('Speech',{domain:true}),
 area('Mood (reported)',{domain:true}),area('Affect (observed)',{domain:true}),area('Thought process',{domain:true}),
 area('Thought content',{domain:true}),area('Perception',{domain:true}),
 {label:'Orientation (A&O)',type:'text',domain:true},area('Attention / memory',{domain:true}),
 {label:'Alertness',type:'text',domain:true},area('Insight / judgment',{domain:true}),
 area('Safety observations / response',{domain:true}),
 select('MSE documentation status',['In progress','Complete','Unable to assess']),
 area('Information source / interpreter'),area('Baseline / confounders'),area('Direct statements / supporting examples')
];
const common=[{label:'Assessment time',type:'datetime-local'},select('Time certainty',['Actual','Estimated']),area('Assessment context'),area('Assessment limitations'),{label:'Recorder initials',type:'text'}];
const scoredByTool={nihss,apgar,race,gcs,rass};
const totals={nihss:'NIHSS total',apgar:'Apgar total',race:'RACE total',gcs:'GCS total',rass:'RASS score'};
const maxima={nihss:42,apgar:10,race:9,gcs:15,rass:4};
const derivedKeys=new Set(['NIHSS total','Apgar total','RACE total','GCS total','RASS score','RASS total','MSE total','MSE score','Assessment score','Assessment total','Assessment completion','Assessment tool','Assessment tool ID','Assessment time status']);
const branchFor=values=>values['RACE motor side']==='Left-sided weakness'?'agnosia':['Right-sided weakness','No motor impairment'].includes(values['RACE motor side'])?'aphasia':null;
const activeScores=(id,values)=>id==='race'?race.filter(field=>!field.branch||field.branch===branchFor(values)):scoredByTool[id]||[];
const numericChoice=(field,value)=>field.options.includes(value)&&/^[+-]?\d+ · /.test(value)?Number.parseInt(value,10):null;
const contradictoryRaceSide=values=>values['RACE motor side']==='No motor impairment'&&race.filter(field=>['RACE arm motor','RACE leg motor'].includes(field.label)).some(field=>numericChoice(field,values[field.label])>0);
const isUntestable=(field,value)=>!!field.untestable&&field.options.includes(value)&&(/^(?:UN|NT) · /.test(value)||value===unable);
const mseDomains=()=>mse.filter(field=>field.domain);

export function assessmentToolFields(id){
 toolFor(id);let fields;
 if(id==='mse')fields=mse;
 else fields=[...(id==='race'?[raceSide]:id==='apgar'?[apgarInterval]:[]),...scoredByTool[id],...reasonFields(scoredByTool[id]),...(id==='gcs'?[{label:'Pupils',type:'text'},area('Other neurological observations')]:id==='apgar'?apgarContext:[])];
 return [...fields,...common].map(field=>({...field,...(field.options?{options:[...field.options]}:{})}));
}

export function assessmentToolSummary(id,values={}){
 const tool=toolFor(id);
 if(id==='mse'){
  const domains=mseDomains().filter(field=>present(values[field.label])),complete=domains.length>0&&values['MSE documentation status']==='Complete';
  const missing=[];if(!domains.length)missing.push('MSE observations');if(values['MSE documentation status']!=='Complete')missing.push('MSE documentation status');
  return {score:null,max:null,answered:complete?1:0,required:1,complete,label:complete?'MSE documentation complete':'MSE in progress',missing,domainsDocumented:domains.length};
 }
 const fields=activeScores(id,values),required=id==='race'?5:fields.length,missing=fields.filter(field=>numericChoice(field,values[field.label])===null).map(field=>field.label);
 const answered=fields.length-missing.length;
 if(id==='race'&&!branchFor(values))missing.push('RACE motor side','RACE cortical assessment');
 if(id==='race'&&contradictoryRaceSide(values))missing.push('RACE motor side');
 const complete=answered===required&&missing.length===0;
 const score=complete?fields.reduce((sum,field)=>sum+numericChoice(field,values[field.label]),0):null;
 return {score,max:maxima[id],answered,required,complete,label:complete?`${tool.label} ${score}${id==='rass'?'':' / '+maxima[id]}`:`${tool.label} incomplete · ${answered} of ${required} scored`,missing};
}

function invalid(field,message){const error=Error(message);error.field=field;throw error;}
export function normalizeAssessmentTool(id,values={}, {allowEmpty=false}={}){
 const tool=toolFor(id);if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Enter assessment fields.');
 const normalized={...values},fields=assessmentToolFields(id);
 for(const key of derivedKeys)delete normalized[key];
 for(const field of fields){
  const raw=values[field.label];if(raw===undefined||raw===null){delete normalized[field.label];continue;}
  if(typeof raw!=='string'&&typeof raw!=='number')invalid(field.label,'Check '+field.label+'.');
  const value=String(raw);
  if(field.type==='select'&&!field.options.includes(value))invalid(field.label,'Choose a listed option for '+field.label+'.');
  if(field.type!=='select'&&value.length>5000)invalid(field.label,field.label+' is too long.');
  normalized[field.label]=value;
 }
 const active=activeScores(id,normalized);
 if(id==='race'&&contradictoryRaceSide(normalized))invalid('RACE motor side','No motor impairment conflicts with the recorded arm or leg impairment. Review the motor findings and side.');
 for(const field of active)if(isUntestable(field,normalized[field.label])&&!present(normalized[reasonLabel(field)]))invalid(reasonLabel(field),'Record why '+field.label+' could not be tested.');
 if(id==='mse'&&normalized['MSE documentation status']==='Unable to assess'&&!present(normalized['Assessment limitations']))invalid('Assessment limitations','Record why the mental status examination could not be assessed.');
 const hasFindings=id==='mse'?mseDomains().some(field=>present(normalized[field.label]))||(normalized['MSE documentation status']==='Unable to assess'&&present(normalized['Assessment limitations'])):scoredByTool[id].some(field=>present(normalized[field.label])&&field.options.includes(normalized[field.label]));
 if(!allowEmpty&&!hasFindings)invalid(id==='mse'?'Appearance / behavior':scoredByTool[id][0].label,'Enter at least one assessment finding before recording.');
 validateEnteredTimes({'Assessment time':normalized['Assessment time']});
 const time=text(normalized['Assessment time']).trim();normalized['Assessment time']=time;normalized['Assessment time status']=time?'Recorded':'Not recorded';if(!time)normalized['Time certainty']='';
 if(Object.hasOwn(normalized,'Linked records')){
  if(!Array.isArray(normalized['Linked records'])||normalized['Linked records'].some(value=>typeof value!=='string'))invalid('Linked records','Choose existing records to link.');
  normalized['Linked records']=[...new Set(normalized['Linked records'].filter(Boolean))];
 }
 const summary=assessmentToolSummary(id,normalized);
 normalized['Assessment tool']=tool.label;normalized['Assessment tool ID']=id;normalized['Assessment completion']=summary.complete?'Complete':'In progress';
 if(summary.score!==null)normalized[totals[id]]=String(summary.score);
 return normalized;
}

const sources={
 nihss:[['NINDS · full NIHSS instructions and examination materials','https://www.ninds.nih.gov/sites/default/files/2025-03/KnowStroke_NIHStrokeScale_March2025_508c.pdf']],
 apgar:[['AAP / ACOG · Apgar score and concurrent resuscitation documentation','https://publications.aap.org/pediatrics/article/136/4/819/73821/The-Apgar-Score'],['Ghana Health Service · Apgar component table (WHO-hosted, PDF page 65)','https://platform.who.int/docs/default-source/mca-documents/policy-documents/operational-guidance/GHA-CC-10-02-OPERATIONALGUIDANCE-eng-National-Safe-Motherhood-Protocol.pdf#page=65']],
 race:[['RACE creators · assessment table','https://racescale.org/how-to-use/table/'],['New Jersey EMS · RACE instruction sheet','https://www.nj.gov/health/ems/documents/education/RACE%20Scale_ED%20Info%20Sheet_Jun21_Final.pdf']],
 gcs:[['Glasgow Coma Scale · structured assessment aid','https://www.glasgowcomascale.org/downloads/GCS-Assessment-Aid-English.pdf?v=3'],['GCS · untestable components and limitations','https://www.glasgowcomascale.org/faq/']],
 rass:[['Virginia Commonwealth University · RASS assessment table','https://techtransfer.research.vcu.edu/technologies/biomedical/richmond-agitation-sedation-scale-rass.html']],
 mse:[['APA · adult psychiatric evaluation guidance','https://psychiatryonline.org/pb/assets/raw/sitewide/practice_guidelines/guidelines/psychevaladults.pdf'],['Royal Children’s Hospital · developmental context and MSE domains','https://www.rch.org.au/clinicalguide/guideline_index/mental_state_examination/']]
};
const guidance={
 nihss:'Use the official administration sequence, scoring rules and examination materials. UN is available only for the specified physical limitations and requires a reason. A missing or untestable item has no numeric contribution and prevents a complete total.',
 apgar:'Record the five observed components for this assessment and select its interval after birth. Each assessment has its own event; previous findings are not copied into a new score. Note concurrent resuscitation and relevant limitations. Apgar does not determine the initial need for resuscitation or predict an individual infant’s outcome.',
 race:'Assess facial, arm, leg and head/gaze findings, then the appropriate cortical branch. Right-sided weakness or no motor impairment uses aphasia; left-sided weakness uses agnosia. Bilateral or uncertain motor findings leave the branch unresolved. Only one cortical branch contributes.',
 gcs:'Document eye, verbal and motor responses separately. Use NT when an interfering factor prevents assessment, with the reason recorded. NT is not a score of 1; a combined total is shown only when all three responses are numeric.',
 rass:'Observe first, then use the prescribed verbal and physical assessment sequence. Sustained eye contact to voice is distinguished from brief contact; response without eye contact is separate. Use the source table. NT is an unassessable entry, not a score of -5.',
 mse:'Record observed findings, the patient’s reported experience and relevant limitations. No domain is filled as normal and no numeric score is calculated. Mark documentation complete after reviewing the recorded observations. This is a descriptive MSE, not the Mini-Mental State Examination.'
};
const progressText=(id,summary,values)=>id==='mse'?`${summary.domainsDocumented} descriptive domain${summary.domainsDocumented===1?'':'s'} entered · no numeric score`:id==='race'&&contradictoryRaceSide(values)?'Review the motor side: it conflicts with the recorded motor impairment.':summary.complete?'All required numeric items entered':'A total requires a numeric response for every scored item.';
function summaryHTML(id,values){
 const summary=assessmentToolSummary(id,values);
 return `<div class="assessment-score-preview" data-assessment-preview data-complete="${summary.complete}" role="status" aria-live="polite"><strong data-assessment-score>${esc(summary.label)}</strong><span data-assessment-progress>${esc(progressText(id,summary,values))}</span>${['nihss','apgar'].includes(id)?`<a class="assessment-next-item" data-assessment-next href="#${scoreItemId(summary.missing[0]||scoredByTool[id][0].label)}" ${summary.complete?'hidden':''}>Next unscored item ↓</a>`:''}</div>`;
}
const scoreItemId=label=>'assessment-item-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
function tapFieldHTML(field,value=''){
 const actual=text(value),label=field.label,id=scoreItemId(label),options=field.options.filter(Boolean),unknown=actual!==''&&!options.includes(actual);
 const button=(option,clear=false)=>{const parts=option.split(' · '),score=!clear&&parts.length>1?parts.shift():'';return `<button type="button" class="${clear?'assessment-tap-clear':'assessment-tap-choice'}" data-action="record-choice" data-field="${esc(label)}" data-value="${esc(option)}" aria-label="${esc((clear?'Not recorded':option)+': '+label)}" aria-pressed="${actual===option}">${score?`<b class="assessment-choice-score" aria-hidden="true">${esc(score)}</b>`:''}<span>${esc(clear?'Not recorded':score?parts.join(' · '):option)}</span>${clear?'':'<span class="assessment-choice-mark" aria-hidden="true">✓</span>'}</button>`;};
 return `<div class="field assessment-tap-field" data-editor-field="${esc(label)}"><div class="assessment-tap-heading"><span class="field-label" id="${id}-label">${esc(label)}</span>${button('',true)}</div><input type="hidden" name="${esc(label)}" aria-label="${esc(label)}" data-field-label="${esc(label)}" value="${esc(actual)}"><div class="assessment-tap-options" role="group" aria-labelledby="${id}-label">${options.map(option=>button(option)).join('')}</div><p class="assessment-tap-unrecognized" data-assessment-unrecognized="${esc(label)}" ${unknown?'':'hidden'}>${unknown?'Saved entry: '+esc(actual)+'. Choose a listed finding to update it.':''}</p><small class="field-error" data-field-error="${esc(label)}" role="alert"></small></div>`;
}
function renderItem(field,values,{tap=false}={}){
 const hasReason=!!field.untestable,untestable=isUntestable(field,values[field.label]);
 return `<section class="assessment-tool-item" id="${scoreItemId(field.label)}" tabindex="-1" data-score-item="${esc(field.label)}">${tap?tapFieldHTML(field,values[field.label]??''):recordFieldHTML(field,values[field.label]??'')}${field.hint?`<p class="assessment-item-hint">${esc(field.hint)}</p>`:''}${hasReason?`<div class="assessment-untestable-reason" data-score-reason-for="${esc(field.label)}" ${untestable?'':'hidden'}>${recordFieldHTML(area(reasonLabel(field)),values[reasonLabel(field)]??'')}</div>`:''}</section>`;
}
export function assessmentToolHTML({toolId,values={},entry=null,records=[],clock=time=>new Date(time).toLocaleTimeString(),closed=false,saveState='New assessment',attribution='',mode=''}={}){
 const tool=toolFor(toolId),fields=assessmentToolFields(toolId),editing=!!entry,locked=closed&&!editing;
 let items='';
 if(toolId==='mse'){
  const groups=[['Presentation and communication',mse.slice(0,5)],['Thought, perception and cognition',mse.slice(5,12)],['Safety observations',mse.slice(12,13)]];
  items=groups.map(([title,group])=>`<section class="assessment-domain-section"><h2>${esc(title)}</h2><div class="assessment-domain-grid">${group.map(field=>recordFieldHTML(field,values[field.label]??'')).join('')}</div></section>`).join('')+`<section class="assessment-domain-section"><h2>Documentation review</h2>${recordFieldHTML(mse.find(field=>field.label==='MSE documentation status'),values['MSE documentation status']??'')}<p class="assessment-item-hint">This records your documentation review; it does not infer normal findings or completed care.</p></section>`;
 }else if(toolId==='race'){
  const branch=branchFor(values);
  items=`<div class="assessment-score-grid">${race.filter(field=>!field.branch).map(field=>renderItem(field,values)).join('')}</div><section class="assessment-race-side">${recordFieldHTML(raceSide,values[raceSide.label]??'')}<p class="assessment-item-hint">${esc(raceSide.hint)}</p></section>${race.filter(field=>field.branch).map(field=>`<div data-race-branch="${field.branch}" ${branch===field.branch?'':'hidden'}>${renderItem(field,values)}</div>`).join('')}<p class="assessment-branch-note" data-race-branch-note ${branch?'hidden':''}>Choose the motor findings to identify the applicable cortical assessment. No complete score is available while the branch is unresolved.</p>`;
 }else items=(toolId==='apgar'?`<section class="assessment-apgar-interval">${tapFieldHTML(apgarInterval,values[apgarInterval.label]??'')}</section>`:'')+`<div class="assessment-score-grid ${toolId==='apgar'?'assessment-apgar-grid':''}">${scoredByTool[toolId].map(field=>renderItem(field,values,{tap:['nihss','apgar'].includes(toolId)})).join('')}</div>`;
 const context=fields.filter(field=>!field.scored&&!field.reasonFor&&!field.domain&&!['RACE motor side','Apgar interval after birth','MSE documentation status','Assessment time','Time certainty','Recorder initials'].includes(field.label));
 const history=editing?`<details class="record-history"><summary>Record history &amp; corrections</summary><p>Original record ${esc(clock(entry.entered??entry.t))}${entry.correction?' · amended':''}. Earlier values remain in the full audit.</p><button type="button" data-action="record-correction" data-kind="${esc(entry.id)}">Correct event time / remove from timeline</button></details>`:'';
 return `<section class="sheet-card continuous-record-editor assessment-tool-page" data-assessment-tool="${toolId}"><form id="assessment-tool-form" data-tool="${toolId}" ${editing?`data-record-id="${esc(entry.id)}"`:''} autocomplete="off" novalidate><div class="sheet-heading"><div><h1>${esc(tool.title)}</h1><p>${editing?'Recorded '+esc(clock(entry.t)):'New assessment · findings start blank'}</p></div><div class="sheet-heading-actions">${toolId==='race'?'<button type="button" data-action="county-stroke">SNHD destinations</button>':''}${editing?`<button type="button" data-action="new-assessment" data-kind="${toolId}">New ${tool.label}</button>`:''}<button type="button" data-tab="Timeline">Timeline</button></div></div>${locked?'<p class="notice">Encounter closed. Reopen the encounter to record a new assessment.</p>':''}${mode==='Pediatric'&&toolId!=='apgar'?'<p class="notice assessment-developmental-note">Consider age, development, baseline ability and communication when assessing this child. Record limitations; do not assume adult responses or score thresholds apply.</p>':''}<p class="record-editor-error" data-record-error role="alert"></p>${summaryHTML(toolId,values)}<details class="assessment-tool-instructions"><summary>Instructions &amp; sources</summary><p>${esc(guidance[toolId])}</p><div class="assessment-tool-sources">${sources[toolId].map(([title,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`).join('')}</div>${['nihss','race'].includes(toolId)?'<p>Totals describe the recorded assessment; they do not select treatment, activate a pathway or choose a destination.</p>':''}</details><fieldset class="assessment-tool-fields" ${locked?'disabled':''}>${attribution}<div class="assessment-tool-time">${recordFieldHTML(common[0],values['Assessment time']??'')}${recordFieldHTML(common[1],values['Time certainty']??'')}</div>${items}<details class="record-additional assessment-tool-context"><summary>Context, limitations &amp; additional observations</summary><div class="form-grid">${context.map(field=>recordFieldHTML(field,values[field.label]??'')).join('')}${recordFieldHTML(common.at(-1),values['Recorder initials']??'')}</div></details>${linkedRecordsHTML({records,links:values['Linked records']||[],currentId:entry?.id||'',clock})}</fieldset>${history}<footer class="sheet-save record-editor-footer assessment-tool-footer"><span class="record-save-state" ${editing?'':'data-draft-save-state'} role="status">${esc(saveState)}</span><div class="secondary-actions">${editing?`<button type="button" data-action="reassess-record" data-kind="${esc(entry.id)}">Reassess this event</button>`:''}<button class="primary" type="submit" ${locked?'disabled':''}>${editing?'Save &amp; return':'Record '+tool.label}</button></div></footer></form></section>`;
}

export function updateAssessmentToolControls(form){
 const id=form?.dataset?.tool;if(!assessmentTools.some(tool=>tool.id===id))return null;
 const values=Object.fromEntries(assessmentToolFields(id).map(field=>[field.label,form.elements.namedItem(field.label)?.value??'']));
 const summary=assessmentToolSummary(id,values),preview=form.querySelector('[data-assessment-preview]');
 if(preview)preview.dataset.complete=String(summary.complete);
 const score=form.querySelector('[data-assessment-score]'),progress=form.querySelector('[data-assessment-progress]');
 if(score)score.textContent=summary.label;
 if(progress)progress.textContent=progressText(id,summary,values);
 const next=form.querySelector('[data-assessment-next]');if(next){next.hidden=summary.complete;if(summary.missing[0])next.setAttribute('href','#'+scoreItemId(summary.missing[0]));}
 for(const row of form.querySelectorAll('[data-assessment-unrecognized]')){const field=assessmentToolFields(id).find(item=>item.label===row.dataset.assessmentUnrecognized),value=values[field?.label]||'',unknown=!!field&&value!==''&&!field.options.includes(value);row.hidden=!unknown;row.textContent=unknown?'Saved entry: '+value+'. Choose a listed finding to update it.':'';}
 for(const row of form.querySelectorAll('[data-score-reason-for]')){const field=(scoredByTool[id]||[]).find(item=>item.label===row.dataset.scoreReasonFor);row.hidden=!field||!isUntestable(field,values[field.label]);}
 if(id==='race'){
  const branch=branchFor(values);for(const row of form.querySelectorAll('[data-race-branch]'))row.hidden=row.dataset.raceBranch!==branch;
  const notice=form.querySelector('[data-race-branch-note]');if(notice)notice.hidden=!!branch;
 }
 return summary;
}
