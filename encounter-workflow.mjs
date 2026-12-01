import {medicationName,medicationPending} from './medication-entry.mjs';
import {gates,normalizeAssessment} from './assessment-data.mjs';
import {activeObservationCount,observationSignature} from './touch-flow.mjs';
import {policySheetTypes,policyDocumentationGaps} from './policy-variance.mjs';
import {assessmentTools,assessmentToolForType,assessmentToolSummary} from './assessment-tools.mjs';
import {differentialDraftPending} from './differential-state.mjs';

// These helpers describe documentation. They never supply a clinical finding,
// administration status, result, operator or treatment time.
export function effectiveEvents(events=[]){
 const latest=new Map();
 for(const event of events)if(event.type==='Correction'&&event.target)latest.set(event.target,event);
 return events.filter(event=>event.type!=='Correction').map(event=>{
  const correction=latest.get(event.id);
  return correction?{...event,t:correction.correctedTime??event.t,data:correction.replacement??event.data,voided:correction.voided,correction:correction.id}:event;
 }).filter(event=>!event.voided).sort((a,b)=>a.t-b.t||(a.entered??a.t)-(b.entered??b.t));
}

const present=value=>value!==undefined&&value!==null&&String(value).trim()!=='';
const emptyDefaults=new Set(['','Not entered','Not assessed','Not recorded','Select outcome']);
function meaningful(value){
 if(Array.isArray(value))return value.some(meaningful);
 if(value&&typeof value==='object')return Object.values(value).some(meaningful);
 return present(value)&&!emptyDefaults.has(String(value).trim());
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(key=>value[key]!==undefined).map(key=>[key,canonical(value[key])]));
 return value;
}
const signature=value=>JSON.stringify(canonical(value));
const comparable=value=>value===undefined||value===null||value===''||value==='Not entered'?'':value;
function changed(draft,original={}){return Object.entries(draft||{}).some(([key,value])=>signature(comparable(value))!==signature(comparable(original[key])));}
const flowDestinations={
 'Run details':['Encounter record','sheet-details','Encounter details'],
 'Patient history':['Diagnostics','sheet-history','History'],
 'Primary survey':['Diagnostics','sheet-primary','Primary survey'],
 'Lab / investigation':['Diagnostics','sheet-test','Investigation'],
 'Clinical problem':['Diagnostics','sheet-problem','Clinical problem'],
 'Clinical reassessment':['Reassessment','sheet-reassessment','Reassessment'],
 'Handoff / closure':['Encounter record','sheet-disposition','Disposition / handoff'],
 'Debrief':['Encounter record','sheet-debrief','Debrief'],
 'Airway & breathing':['Management','','Airway / respiratory care'],
 'Vascular access / procedure':['Management','','Access / procedure'],
 'Management plan':['Management','','Management plan'],
 'Note':['Management','','Clinical note']
};
function eventTitle(event){
 const data=event.data||{};
 return event.type==='Medication'?(medicationName(data)||'Medication'):
  ['Treatment worksheet','Operations worksheet'].includes(event.type)?(data.Worksheet||'Clinical')+' worksheet':
  event.type==='Lab / investigation'?(data['Test / investigation']||'Investigation'):
  event.type==='Clinical problem'?(data['Problem / working differential']||'Clinical problem'):
  event.type==='Vitals'?'Vital set':assessmentToolForType(event.type)?.title||event.type;
}
function eventAction(event){return event.type==='Medication'?'edit-med-event':['Treatment worksheet','Operations worksheet'].includes(event.type)?'open-treatment-sheet':event.type==='Vitals'?'edit-vitals':'edit-event';}
function medicationReason(data){
 const missing=[];
 if(!medicationName(data))missing.push('medication name');
 if(!['Ordered','Prepared','Administered','Withheld'].includes(data.Status))missing.push('status');
 if(data.Status==='Withheld'&&!present(data['Indication / reason withheld']))missing.push('reason withheld');
 if(data.Status==='Administered'){
  if(!present(data.Route)||['Not entered','Unknown'].includes(data.Route))missing.push('route');
  if(data.Delivery!=='Infusion stop'&&(!present(data['Actual dose / rate'])||!present(data['Dose units'])||data['Dose units']==='Not entered'))missing.push('dose / rate and units');
 }
 return missing.length?'Medication details incomplete: '+missing.join(', ')+'.':'Medication context, delivery or order details need review.';
}
function investigationReason(data){
 const status=data['Investigation status'];
 if(status==='Requested')return 'Requested investigation; collection or performance has not been documented.';
 if(status==='Collected / performed')return 'Collection / performance recorded; result or follow-up is outstanding.';
 if(status==='Result available')return 'Result available; review has not been documented.';
 if(['Reviewed','Not obtained','Cancelled'].includes(status))return '';
 // Older result records have no lifecycle field. Preserve that history rather
 // than turning every previously recorded result into a new pending task.
 if(!status&&present(data.Result))return '';
 return 'Investigation lifecycle or result has not been documented.';
}
export function focusedAssessmentDraft(state={}){
 const assessment=normalizeAssessment(state.diagnosticsUi?.assessment),count=activeObservationCount(assessment.gates,assessment.findings,gates);
 const signature=observationSignature(assessment.gates,assessment.findings,gates);
 if(!count||(assessment.recordedAt&&assessment.recordedSignature===signature))return null;
 const active=new Set(gates.filter(gate=>assessment.gates.includes(gate.id)).flatMap(gate=>gate.findings.map(finding=>finding.id)));
 return {gates:assessment.gates,findings:Object.fromEntries(Object.entries(assessment.findings).filter(([id])=>active.has(id))),count,signature};
}

export function unfinishedItems(state={},events=effectiveEvents(state.events||[])){
 const items=new Map(),byId=new Map(events.map(event=>[event.id,event]));
 function add(item,content){
  const fingerprint=signature(content),ack=state.unfinishedAcknowledgements?.[item.id];
  const acknowledged=!!ack&&ack.fingerprint===fingerprint&&present(ack.reason);
  const acknowledgement=acknowledged?{reason:String(ack.reason),at:ack.at}:null;
  items.set(item.id,{...item,fingerprint,acknowledged,acknowledgement,acknowledgementReason:acknowledgement?.reason||'',blocking:!acknowledged});
 }
 function addEvent(event,reason,{draft=null,draftKind='',extra={}}={}){
  const old=items.get('event:'+event.id),reasons=[old?.reason,reason].filter(Boolean);
  const draftSources={...old?.draftSources};if(draft)draftSources[draftKind||'event']=draft;
  const item={id:'event:'+event.id,kind:draft?'amendment':(old?.kind||'recorded'),title:eventTitle(event),reason:[...new Set(reasons)].join(' '),action:eventAction(event),eventId:event.id,time:event.t,draft:!!draft||!!old?.draft,recorded:true,draftKind:draftKind||old?.draftKind||'',draftSources,...extra};
  add(item,{eventId:event.id,data:event.data,drafts:draftSources,reason:item.reason});
 }
 const differentialDraft=differentialDraftPending(state);
 if(differentialDraft)add({id:'draft:differential-findings',kind:'draft',title:'Findings & differential draft',reason:'The current observation selection has not been recorded.',action:'open-differential-draft',tab:'Vitals',section:'sheet-assessment-differential',draft:true,recorded:false},differentialDraft);
 for(const event of events){
  const data=event.data||{},tool=assessmentToolForType(event.type);
  if(event.type==='Medication'&&medicationPending(data))addEvent(event,medicationReason(data));
  else if(['Treatment worksheet','Operations worksheet'].includes(event.type)&&data['Worksheet status']!=='Completed')addEvent(event,'Worksheet documentation is still in progress.');
  else if(tool&&!assessmentToolSummary(tool.id,data).complete)addEvent(event,'Assessment documentation is incomplete.',{extra:{toolId:tool.id}});
  else if(event.type==='Lab / investigation'){
   const reason=investigationReason(data);if(reason)addEvent(event,reason);
  }else if(data['Quick entry']&&data['Details status']!=='Added')addEvent(event,'This recorded quick event still needs its known details reviewed.');
  if(event.type==='Operations worksheet'&&policySheetTypes.includes(data.Worksheet)){const gaps=policyDocumentationGaps(data.Worksheet,data);if(gaps.length)addEvent(event,'Documentation follow-up: '+gaps.join('; ')+'.');}
 }
 for(const [formType,draft] of Object.entries(state.flowDrafts||{})){
  const tool=assessmentToolForType(formType);
  if(tool){
   const entered=Object.fromEntries(Object.entries(draft||{}).filter(([key,value])=>!['Assessment tool','Assessment tool ID','Assessment completion','Assessment time status','Time certainty','Missing values','Recorder initials','Team member'].includes(key)&&!(key==='MSE documentation status'&&value==='In progress')));
   if(meaningful(entered))add({id:'flow:'+formType,kind:'draft',title:tool.label+' draft',reason:'Saved assessment entries have not been recorded in the timeline.',action:'open-assessment-draft',formType,toolId:tool.id,tab:'Vitals',section:'sheet-assessment-'+tool.id,draft:true,recorded:false},draft);
   continue;
  }
  const isChanged=formType==='Run details'?changed(draft,state.run||{}):meaningful(draft);
  if(!isChanged)continue;
  const [tab,section,title]=flowDestinations[formType]||['Encounter record','sheet-pending',formType];
  add({id:'flow:'+formType,kind:'draft',title:title+' draft',reason:'Saved draft has not been recorded in the timeline.',action:'open-flow-draft',formType,tab,section,draft:true,recorded:false},draft);
 }
 for(const [formType,draft] of Object.entries(state.modalDrafts||{})){
  const entered=Object.fromEntries(Object.entries(draft||{}).filter(([key])=>!['Time certainty','Missing values','Recorder initials','Team member','Event time (blank = entry opened)'].includes(key)));
  if(!meaningful(entered))continue;
  add({id:'modal:'+formType,kind:'draft',title:formType+' draft',reason:'Saved form entries have not been recorded in the timeline.',action:'open-modal-draft',formType,draft:true,recorded:false},draft);
 }
 if(meaningful(state.vitalsDraft))add({id:'draft:vitals',kind:'draft',title:'New vital set',reason:'A saved measurement draft has not been recorded.',action:'new-vitals',tab:'Vitals',section:'sheet-vitals',draft:true,recorded:false},state.vitalsDraft);
 if(present(state.narrativeDraft))add({id:'draft:narrative',kind:'draft',title:'Narrative draft',reason:'Saved narrative has not been recorded or included as a clinical fact.',action:'open-narrative',tab:'Encounter record',section:'sheet-narrative',draft:true,recorded:false},state.narrativeDraft);
 if(present(state.handoffDraft))add({id:'draft:handoff',kind:'draft',title:'Handoff wording draft',reason:'Handoff wording has not been reviewed and recorded.',action:'open-handoff-draft',tab:'Encounter record',section:'sheet-handoff-summary',draft:true,recorded:false},state.handoffDraft);
 const focused=focusedAssessmentDraft(state);
 if(focused)add({id:'draft:focused-assessment',kind:'draft',title:'Focused assessment findings',reason:focused.count+' selected observation'+(focused.count===1?' has':'s have')+' not been recorded.',action:'open-focused-draft',tab:'Diagnostics',section:'sheet-exam',draft:true,recorded:false},focused.signature);
 const medDraft=Object.fromEntries(Object.entries(state.medEntryDraft||{}).filter(([key])=>!['Context','Time certainty','Missing values','Recorder initials','Team member','Weight basis (snapshot)','Entry timing','Entry method','Details status','Details reviewed'].includes(key)));
 if(meaningful(medDraft))add({id:'draft:medication',kind:'draft',title:'Medication entry draft',reason:'A saved medication entry has not been recorded.',action:'open-medication-draft',tab:'Medication entry',draft:true,recorded:false},state.medEntryDraft);
 for(const [id,draft] of Object.entries(state.eventDrafts||{})){
  const event=byId.get(id);if(event&&changed(draft,event.data))addEvent(event,'Saved edits have not been recorded.',{draft,draftKind:'event'});
 }
 const vitalEdit=state.vitalsAmendment;
 if(vitalEdit?.eventId&&byId.has(vitalEdit.eventId)&&changed(vitalEdit.draft,byId.get(vitalEdit.eventId).data))addEvent(byId.get(vitalEdit.eventId),'Saved vital amendments have not been recorded.',{draft:vitalEdit.draft,draftKind:'vitals'});
 for(const [id,draft] of Object.entries(state.worksheetDrafts||{})){
  const event=byId.get(id);if(event&&Object.keys(draft||{}).length)addEvent(event,'Live worksheet changes still need validation or saving.',{draft,draftKind:'worksheet'});
 }
 for(const [id,draft] of Object.entries(state.doseDrafts||{})){
  const event=byId.get(id);if(event&&meaningful(draft))addEvent(event,'Saved dose / route changes have not been recorded.',{draft,draftKind:'dose'});
 }
 return [...items.values()].sort((a,b)=>Number(b.draft)-Number(a.draft)||(b.time||0)-(a.time||0)||a.title.localeCompare(b.title));
}

export function unfinishedSummary(state={},events=effectiveEvents(state.events||[])){
 const items=unfinishedItems(state,events),unresolved=items.filter(item=>!item.acknowledged);
 return {items,unresolved,drafts:items.filter(item=>item.draft),recorded:items.filter(item=>item.recorded),count:items.length,unresolvedCount:unresolved.length,acknowledgedCount:items.length-unresolved.length};
}
export function acknowledgeUnfinished(state,id,reason,at=Date.now()){
 const item=unfinishedItems(state).find(candidate=>candidate.id===id);
 if(!item)throw Error('This unfinished item is no longer available.');
 if(!String(reason||'').trim())throw Error('Enter why this documentation is being left incomplete.');
 if(!Number.isFinite(at))throw Error('Choose a valid acknowledgement time.');
 return {...state.unfinishedAcknowledgements,[id]:{fingerprint:item.fingerprint,reason:String(reason).trim(),at}};
}

const internalFields=new Set(['Finding-state snapshot','Team member ID','Team color','Documenter ID','Assessment tool ID','Quick entry','Details status','Details reviewed','Entry method','Missing values']);
export function clinicalDataEntries(data={}, {includeInternal=false}={}){
 return Object.entries(data).filter(([key,value])=>present(value)&&(includeInternal||(!internalFields.has(key)&&!key.startsWith('_'))));
}
export function formatRecordValue(value,{eventLabels=null}={}){
 if(value===undefined||value===null)return '';
 if(Array.isArray(value))return value.map((entry,index)=>entry&&typeof entry==='object'?`${index+1}. ${formatRecordValue(entry,{eventLabels})}`:eventLabels?.get(String(entry))||String(entry)).join('\n');
 if(typeof value==='object')return Object.entries(value).filter(([,entry])=>present(entry)).map(([key,entry])=>`${key}: ${formatRecordValue(entry,{eventLabels})}`).join(' · ');
 return String(value);
}
function handoffItem(event,label=eventTitle(event),keys=null){
 const entries=clinicalDataEntries(event.data).filter(([key])=>!keys||keys.includes(key));
 return {sourceId:event.id,sourceIds:[event.id],time:event.t,label,fields:entries.map(([key,value])=>({label:key,value:structuredClone(value)}))};
}
function assessmentTime(event){
 const data=event.data||{},raw=data['Assessment time'];
 if(!present(raw)||data['Assessment time status']==='Not recorded')return null;
 const value=new Date(raw).getTime();return Number.isFinite(value)?value:null;
}
export function buildHandoffSummary(state={},events=effectiveEvents(state.events||[])){
 const sections=[],latest=type=>events.filter(event=>event.type===type).at(-1);
 const add=(id,title,items)=>{if(items.length)sections.push({id,title,items});};
 const history=latest('Patient history');if(history)add('presentation','Recorded presentation / history',[handoffItem(history,'History',['Presenting concern','History of present illness','Onset / progression / provoking or relieving factors','Relevant medical / surgical history','Medications','Allergies / reactions','History limitations','Information source'])]);
 const primary=latest('Primary survey');if(primary)add('primary','Latest primary survey',[handoffItem(primary)]);
 const vitals=latest('Vitals');if(vitals)add('vitals','Latest measured observations',[handoffItem(vitals,'Vital set')]);
 add('assessment-tools','Latest assessment tool records',assessmentTools.flatMap(tool=>{
  const records=events.filter(event=>event.type===tool.eventType),timed=records.filter(event=>assessmentTime(event)!==null).sort((a,b)=>assessmentTime(a)-assessmentTime(b)||a.t-b.t).at(-1),untimed=records.filter(event=>assessmentTime(event)===null).at(-1);
  return [timed,untimed].filter(Boolean).map(event=>({...handoffItem(event,tool.title+(event===untimed?' · assessment time not recorded':'')),timeLabel:'Recorded',assessmentTime:assessmentTime(event)}));
 }));
 const assessments=new Map();for(const event of events)if(event.type==='Diagnostic assessment')assessments.set(String(event.data['Pathway reviewed']||event.id),event);
 add('assessments','Recorded clinical assessments',[...assessments.values()].map(event=>handoffItem(event)));
 const problems=new Map();for(const event of events)if(event.type==='Clinical problem')problems.set(String(event.data['Problem / working differential']||event.id).toLowerCase(),event);
 add('problems','Recorded clinical problems',[...problems.values()].map(event=>handoffItem(event)));
 add('medications','Medication records',events.filter(event=>event.type==='Medication').map(event=>handoffItem(event,eventTitle(event),['Drug','Other drug / fluid','Status','Context','Delivery','Administration time','Administration time status','Actual dose / rate','Dose units','Route','Ordered dose / rate','Indication / reason withheld','Response / reassessment','Safety concern / adverse event','Performed by','Time certainty','Linked records'])));
 add('treatment','Treatment documentation',events.filter(event=>['Treatment worksheet','Airway & breathing','Vascular access / procedure','Management plan'].includes(event.type)&&!(event.type==='Treatment worksheet'&&event.data.Worksheet==='12-lead ECG')).map(event=>handoffItem(event)));
 add('operations','Operations documentation',events.filter(event=>event.type==='Operations worksheet').map(event=>handoffItem(event)));
 add('investigations','Investigation records',events.filter(event=>event.type==='Lab / investigation'||(event.type==='Treatment worksheet'&&event.data.Worksheet==='12-lead ECG')).map(event=>handoffItem(event)));
 const reassessment=latest('Clinical reassessment');if(reassessment)add('reassessment','Latest reassessment',[handoffItem(reassessment)]);
 const handoff=latest('Handoff / closure');if(handoff)add('handoff','Recorded disposition / handoff',[handoffItem(handoff)]);
 const narrative=latest('Narrative');if(narrative)add('narrative','Recorded narrative',[handoffItem(narrative)]);
 const reviewedHandoff=latest('Handoff summary');if(reviewedHandoff)add('reviewed-handoff','Reviewed handoff wording',[handoffItem(reviewedHandoff)]);
 return {encounterLabel:state.run?.['Run name / number']||'Unnamed encounter',sections,unfinished:unfinishedItems(state,events),sourceIds:[...new Set(sections.flatMap(section=>section.items.flatMap(item=>item.sourceIds)))]};
}

export const BACKUP_FORMAT='resus-record-backup';
export const BACKUP_VERSION=1;
export const MAX_BACKUP_BYTES=25*1024*1024;
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const validTime=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=8640000000000000;
function invalid(message){throw Error('Invalid encounter backup: '+message);}
function assertJson(value,path='state',depth=0,budget={nodes:0}){
 if(++budget.nodes>500000||depth>40)invalid('the record is too large or deeply nested.');
 if(value===null||typeof value==='boolean')return;
 if(typeof value==='string'){if(value.length>1000000)invalid(path+' contains an oversized text field.');return;}
 if(typeof value==='number'){if(!Number.isFinite(value))invalid(path+' contains a non-finite number.');return;}
 if(Array.isArray(value)){for(let i=0;i<value.length;i++)assertJson(value[i],path+'['+i+']',depth+1,budget);return;}
 if(!plain(value))invalid(path+' is not JSON data.');
 for(const [key,entry] of Object.entries(value)){
  if(['__proto__','prototype','constructor'].includes(key))invalid('unsafe object key at '+path+'.');
  assertJson(entry,path+'.'+key,depth+1,budget);
 }
}
function assertId(value,label){if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(value))invalid(label+' needs a valid identifier.');}
export function validateEncounterState(state){
 if(!plain(state))invalid('state is missing.');assertJson(state);
 if(!plain(state.run)||!Array.isArray(state.events)||!Array.isArray(state.team))invalid('run, events and team are required.');
 if(state.events.length>100000||state.team.length>1000)invalid('too many events or team members.');
 if(state.run['Run name / number']!==undefined&&typeof state.run['Run name / number']!=='string')invalid('encounter label must be text.');
 if(state.run.Mode!==undefined&&!['Adult','Pediatric'].includes(state.run.Mode))invalid('unsupported encounter mode.');
 for(const key of ['start','end'])if(state[key]!==undefined&&state[key]!==null&&!validTime(state[key]))invalid(key+' must be a timestamp or null.');
 if(state.preferences!==undefined){
  if(!plain(state.preferences))invalid('preferences must be an object.');
  if(state.preferences.theme!==undefined&&!['system','light','dark'].includes(state.preferences.theme))invalid('unsupported display theme.');
  if(state.preferences.pinnedMeds!==undefined&&(!Array.isArray(state.preferences.pinnedMeds)||state.preferences.pinnedMeds.some(value=>typeof value!=='string')))invalid('pinned medication preferences must be a list of names.');
 }
 const eventIds=new Set(),originalIds=new Set();
 for(const event of state.events){
  if(!plain(event))invalid('each event must be an object.');assertId(event.id,'Event');
  if(eventIds.has(event.id))invalid('duplicate event identifier '+event.id+'.');eventIds.add(event.id);
  if(typeof event.type!=='string'||!event.type.trim()||event.type.length>200||!validTime(event.t)||!plain(event.data))invalid('event '+event.id+' has invalid type, time or fields.');
  if(event.entered!==undefined&&!validTime(event.entered))invalid('event '+event.id+' has an invalid entry time.');
  if(event.type!=='Correction')originalIds.add(event.id);
 }
 function validateLinks(data){if(data?.['Linked records']!==undefined){if(!Array.isArray(data['Linked records'])||data['Linked records'].some(id=>typeof id!=='string'||!originalIds.has(id)))invalid('a linked record is missing or invalid.');}}
 for(const event of state.events){
  validateLinks(event.data);
  if(event.type!=='Correction')continue;
  if(!originalIds.has(event.target))invalid('correction '+event.id+' refers to a missing original event.');
  if(event.voided!==undefined&&typeof event.voided!=='boolean')invalid('correction void state must be true or false.');
  if(event.correctedTime!==undefined&&!validTime(event.correctedTime))invalid('correction time is invalid.');
  if(event.replacement!==undefined&&!plain(event.replacement))invalid('correction replacement must be an object.');
  if(!event.voided&&!plain(event.replacement))invalid('an amendment needs replacement fields.');
  validateLinks(event.replacement);
 }
 const teamIds=new Set();for(const member of state.team){if(!plain(member))invalid('team member must be an object.');assertId(member.id,'Team member');if(teamIds.has(member.id))invalid('duplicate team member identifier.');teamIds.add(member.id);if(typeof member.name!=='string'||!member.name.trim()||member.name.length>1000)invalid('team member name is invalid.');}
 for(const key of ['worksheetDrafts','eventDrafts','doseDrafts'])if(state[key]!==undefined){
  if(!plain(state[key]))invalid(key+' must be an object.');
  for(const [id,draft] of Object.entries(state[key]))if(!originalIds.has(id)||!plain(draft))invalid(key+' contains an invalid event draft.');
 }
 for(const key of ['flowDrafts','modalDrafts','vitalsDraft','medEntryDraft','medicationCalculator','diagnosticsUi','differentialUi','unfinishedAcknowledgements','timelineUi','trendsUi'])if(state[key]!==undefined&&!plain(state[key]))invalid(key+' must be an object.');
 for(const key of ['flowDrafts','modalDrafts'])for(const [type,draft] of Object.entries(state[key]||{}))if(!type.trim()||type.length>200||!plain(draft))invalid(key+' contains an invalid form draft.');
 if(state.vitalsAmendment!==undefined&&state.vitalsAmendment!==null&&(!plain(state.vitalsAmendment)||!originalIds.has(state.vitalsAmendment.eventId)||!plain(state.vitalsAmendment.draft)))invalid('vital amendment is invalid.');
 if(state.narrativeDraft!==undefined&&typeof state.narrativeDraft!=='string')invalid('narrative draft must be text.');
 if(state.handoffDraft!==undefined&&typeof state.handoffDraft!=='string')invalid('handoff draft must be text.');
 if(state.activeTreatmentSheet!==undefined&&typeof state.activeTreatmentSheet!=='string')invalid('active worksheet identifier must be text.');
 return state;
}
export function createEncounterBackup(state,{now=Date.now()}={}){
 let copy;try{copy=JSON.parse(JSON.stringify(state,function(key,value){
  if(typeof value==='number'&&!Number.isFinite(value))invalid('state contains a non-finite number.');
  if(['function','symbol','bigint'].includes(typeof value)||(value===undefined&&Array.isArray(this)))invalid('state contains a value that cannot be preserved as JSON.');
  return value;
 }));}catch(error){if(error.message?.startsWith('Invalid encounter backup:'))throw error;invalid('state cannot be serialized.');}
 validateEncounterState(copy);if(!validTime(now))invalid('backup creation time is invalid.');
 const backup={format:BACKUP_FORMAT,version:BACKUP_VERSION,createdAt:now,state:copy};
 if(new TextEncoder().encode(JSON.stringify(backup)).length>MAX_BACKUP_BYTES)invalid('backup exceeds the 25 MB limit.');
 return backup;
}
export function validateEncounterBackup(input){
 let backup=input;
 if(typeof input==='string'){
  if(new TextEncoder().encode(input).length>MAX_BACKUP_BYTES)invalid('backup exceeds the 25 MB limit.');
  try{backup=JSON.parse(input);}catch{invalid('file is not valid JSON.');}
 }
 if(!plain(backup)||backup.format!==BACKUP_FORMAT||backup.version!==BACKUP_VERSION)invalid('unsupported file format or version.');
 if(!validTime(backup.createdAt))invalid('backup creation time is missing or invalid.');
 validateEncounterState(backup.state);
 if(new TextEncoder().encode(JSON.stringify(backup)).length>MAX_BACKUP_BYTES)invalid('backup exceeds the 25 MB limit.');
 return structuredClone(backup.state);
}
