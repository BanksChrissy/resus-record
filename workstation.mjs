// Patient-centered shell over the existing encounter event model. No inferred diagnoses.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const workspaceGroups=[
 {label:'Encounter',items:[['Overview','Overview','Current state & active problems'],['History','History','Presentation & background'],['Primary survey','Primary assessment','Immediate threats'],['Diagnostics','Focused assessment','Interactive clinical pathways'],['Physical assessment','Physical examination','Body map & findings'],['Vitals','Physiology & vitals','Measure and reassess']]},
 {label:'Clinical reasoning',items:[['Investigations','Investigations','Tests & results'],['Clinical problems','Problems & differential','Clinician-entered hypotheses'],['Management','Procedures','Quick procedure worksheets'],['Operations','Operations','Communication and operational decisions'],['Reassessment','Reassessment','Trajectory & response']]},
 {label:'Record',items:[['Encounter record','Record & handoff','Narrative, closure & export'],['Narrative','Narrative','Document clinical course'],['Handoff','Disposition','Transfer or close encounter']]},
 {label:'Tools',items:[['Medication calculator','Dose calculator','Order and preparation math'],['Patient weight','Medication library','Weight-based reference'],['Interventions','Resuscitation','Original emergency controls'],['Finish details','Pending entries','Review quick events'],['H’s & T’s','Arrest causes','Reversible causes'],['Post-ROSC','Post-ROSC','Post-arrest assessment'],['Reference','Protocol references','Original clinical references']]}
];
export const workspaceNames=['Timeline','Medication entry',...workspaceGroups.flatMap(g=>g.items.map(i=>i[0]))];
const nestedWorkspaces={'Narrative':'Encounter record','Handoff':'Encounter record','Finish details':'Encounter record','H’s & T’s':'Interventions','Post-ROSC':'Interventions','Reference':'Interventions'};

export const generalWorkspaces=['Overview','History','Primary survey','Investigations','Clinical problems','Management','Reassessment','Encounter record'];
export function isResuscitationWorkspace(tab,cpr={}){return ['Interventions','H’s & T’s','Post-ROSC','Reference'].includes(tab)||!!cpr.active||!!cpr.paused;}
export function normalizeWorkspace(state,legacy=false){
 const next=workspaceNames.includes(state?.tab)?state.tab:'Overview';
 if(legacy&&next==='Interventions'){
  const last=(state?.events||[]).filter(e=>['CPR started','CPR resumed','CPR paused','CPR stopped','ROSC','Run closed'].includes(e.type)).at(-1);
  if(!last||!['CPR started','CPR resumed','CPR paused'].includes(last.type))return 'Overview';
 }
 return next;
}
export function workspaceName(id){return workspaceGroups.flatMap(g=>g.items).find(i=>i[0]===id)?.[1]||'Overview';}
const usable=v=>v!==null&&v!==undefined&&String(v).trim()!=='';
const value=(d,k)=>usable(d?.[k])?String(d[k]):'';
const last=(events,type)=>events.filter(e=>e.type===type).at(-1);
const byType=(events,types)=>events.filter(e=>types.includes(e.type)).slice().reverse();
const fieldNames=[['HR','Heart rate (beats/min)','bpm'],['SBP','Systolic BP (mm Hg)','mmHg'],['DBP','Diastolic BP (mm Hg)','mmHg'],['SpO₂','SpO2 (%)','%'],['RR','Respiratory rate (breaths/min)','/min'],['EtCO₂','EtCO2 (mm Hg)','mmHg'],['MAP','MAP (mm Hg)','mmHg'],['Temp','Temperature (°C)','°C'],['GCS','GCS total','/15'],['Glucose','Blood glucose','']];
export function vitalSnapshot(events){
 const e=last(events,'Vitals');
 if(!e)return {time:null,metrics:fieldNames.map(([label,,unit])=>({label,value:'',unit})),source:'',oxygen:''};
 const d=e.data||{};
 const metrics=fieldNames.map(([label,key,unit])=>({label,value:label==='GCS'?value(d,'GCS total')||value(d,'GCS Total')||value(d,'GCS'):value(d,key),unit:label==='Glucose'?value(d,'Glucose units'):unit}));
 return {time:e.t,metrics,source:value(d,'Measurement source'),oxygen:value(d,'Oxygen device'),eventId:e.id};
}
export function clinicalProblems(events){
 // A problem name is a user-entered label. Updates are grouped only by exact normalized label.
 const map=new Map();
 for(const e of events.filter(e=>e.type==='Clinical problem')){
  const name=value(e.data,'Problem / working differential').trim();
  if(!name)continue;
  map.set(name.toLocaleLowerCase(),{name,status:value(e.data,'Status')||'Not assessed',event:e});
 }
 return [...map.values()].sort((a,b)=>b.event.t-a.event.t);
}
export function recordedHistory(events){return last(events,'Patient history')||null;}
export function validateWorkstationEvent(type,data){
 const d=data||{};
 if(type==='Patient history'&&!['Presenting concern','History of present illness','Onset / progression / provoking or relieving factors','Quality / location / radiation / severity','Associated symptoms and pertinent negatives','Relevant medical / surgical history','Medications','Allergies / reactions','Last oral intake','Events preceding complaint','Baseline function / context','History limitations'].some(k=>value(d,k).trim()))throw Error('Enter at least one history item or limitation.');
 if(type==='Primary survey'){
  const assessed=['Airway','Breathing','Circulation','Disability','Exposure / environment'].some(k=>value(d,k)&&value(d,k)!=='Not assessed');
  if(!assessed&&!['Immediate threats / observations','Immediate care already performed (summary)','Examination limitations'].some(k=>value(d,k).trim()))throw Error('Record an assessed domain, observation or examination limitation.');
 }
 if(type==='Clinical problem'&&!value(d,'Problem / working differential').trim())throw Error('Name the problem or differential you are evaluating.');
 if(type==='Management plan'&&!['Clinical goal / problem','Planned care / investigations','Constraints / contraindications / uncertainty','Escalation / destination plan'].some(k=>value(d,k).trim()))throw Error('Enter a clinical goal or planned action.');
 if(type==='Clinical reassessment'&&!['Problem / intervention reviewed','Current findings / measurements','Clinical change since last assessment','Ongoing concerns / next step'].some(k=>value(d,k).trim())&&(!value(d,'Response')||value(d,'Response')==='Not assessed'))throw Error('Enter a reassessment finding, response or limitation.');
}
const fmtTime=(time,clock)=>time===null||time===undefined?'Not recorded':clock(time);
const button=(label,attr,cls='')=>'<button type="button" class="'+esc(cls)+'" '+attr+'>'+esc(label)+'</button>';
const tab=(label,id,cls='')=>button(label,'data-tab="'+esc(id)+'"',cls);
const form=(label,type,closed=false,cls='')=>button(label,'data-action="form" data-kind="'+esc(type)+'" '+(closed?'disabled':''),cls);
const action=(label,id,cls='')=>button(label,'data-action="'+esc(id)+'"',cls);
const actionTile=(label,sub,attr)=>'<button class="cw-action" type="button" '+attr+'><strong>'+esc(label)+'</strong><small>'+esc(sub)+'</small><span aria-hidden="true">›</span></button>';
const tileTab=(label,sub,id)=>actionTile(label,sub,'data-tab="'+esc(id)+'"');
const tileForm=(label,sub,type,closed)=>actionTile(label,sub,'data-action="form" data-kind="'+esc(type)+'" '+(closed?'disabled':''));
const panel=(title,body,extra='')=>'<section class="cw-panel"><div class="cw-panel-head"><h3>'+esc(title)+'</h3>'+extra+'</div>'+body+'</section>';
const heading=(kicker,title,sub,buttons='')=>'<div class="cw-page-head"><div><p class="cw-kicker">'+esc(kicker)+'</p><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div>'+(buttons?'<div class="cw-actions">'+buttons+'</div>':'')+'</div>';
const blank=(s)=>'<p class="cw-blank">'+esc(s)+'</p>';
const excluded=new Set(['Performed by','Team member ID','Team color','Team role','Recorder initials','Time certainty','Missing values','Entry timing','Quick entry','Details status','Details reviewed','Team member']);
function fieldRows(d,keys=null){const items=(keys||Object.keys(d||{})).filter(k=>!excluded.has(k)&&usable(d?.[k]));return items.length?'<dl class="cw-data">'+items.map(k=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(d[k])+'</dd></div>').join('')+'</dl>':blank('No details entered.');}
function eventCards(items,clock,{limit=20,empty='Nothing recorded yet.',keys=null}={}){
 if(!items.length)return blank(empty);
 return '<div class="cw-records">'+items.slice(0,limit).map(e=>'<article class="cw-record"><div class="cw-record-head"><div><strong>'+esc(e.type==='Clinical problem'?e.data['Problem / working differential']:e.type==='Lab / investigation'?e.data['Test / investigation']:e.type==='Medication'?e.data.Drug:e.type)+'</strong><small>'+esc(fmtTime(e.t,clock))+(e.correction?' · amended':'')+'</small></div>'+button('Correct','data-correct="'+esc(e.id)+'"','cw-quiet')+'</div>'+fieldRows(e.data,keys)+'</article>').join('')+(items.length>limit?'<p class="cw-muted">'+(items.length-limit)+' earlier entries are available in the timeline.</p>':'')+'</div>';
}
function historySummary(events,clock){
 const e=recordedHistory(events);
 if(!e)return blank('History has not been recorded. Do not assume absent symptoms or history.');
 return '<p class="cw-muted">Last history entry · '+esc(fmtTime(e.t,clock))+'</p>'+fieldRows(e.data,['Presenting concern','History of present illness','Relevant medical / surgical history','Medications','Allergies / reactions','Baseline function / context','History limitations']);
}
function primarySummary(events,clock){
 const e=last(events,'Primary survey');
 if(!e)return blank('Primary survey not documented.');
 const labels=['Airway','Breathing','Circulation','Disability','Exposure / environment'];
 return '<p class="cw-muted">Last recorded survey · '+esc(fmtTime(e.t,clock))+'</p><div class="cw-survey">'+labels.map(k=>'<div><strong>'+esc(k)+'</strong><span>'+esc(value(e.data,k)||'Not assessed')+'</span></div>').join('')+'</div>'+fieldRows(e.data,['Immediate threats / observations','Examination limitations']);
}
function problemSummary(events,clock){
 const probs=clinicalProblems(events);
 if(!probs.length)return blank('No clinician-entered problems. Reference browsing never creates a diagnosis.');
 return '<div class="cw-problems">'+probs.map(p=>{
  const code=value(p.event.data,'ICD-10-CM code'),description=value(p.event.data,'ICD-10-CM description');
  const coding=code?'<small class="cw-problem-code">ICD-10-CM '+esc(code)+(description?' · '+esc(description):'')+'</small>':'';
  return '<article><div><strong>'+esc(p.name)+'</strong>'+coding+'<small>'+esc(fmtTime(p.event.t,clock))+'</small></div><div class="cw-problem-actions"><span class="cw-state">'+esc(p.status)+'</span>'+button('Update','data-action="update-problem" data-kind="'+esc(p.event.id)+'"','cw-quiet')+'</div></article>';
 }).join('')+'</div>';
}
export const clinicalProblemListHTML=problemSummary;
export function encounterOverviewHTML(state,events,clock){
 const closed=!!state.end;
 return '<div class="cw-status-line"><span>'+esc(state.start?(closed?'Encounter closed':'Encounter in progress'):'No encounter opened')+'</span><span>'+events.length+' logged events</span><span>'+esc(state.run?.['Clinical scope']||'Context not selected')+'</span></div>'+
 '<div class="cw-two">'+panel('Patient story',historySummary(events,clock),tab('History','History','cw-quiet'))+panel('Primary assessment',primarySummary(events,clock),tab('ABCDE','Primary survey','cw-quiet'))+'</div>'+
 panel('Clinical problem list',problemSummary(events,clock),tab('Problems','Clinical problems','cw-quiet'));
}
export function vitalStripHTML(events,clock){
 const s=vitalSnapshot(events),bp=s.metrics.find(m=>m.label==='SBP'),dbp=s.metrics.find(m=>m.label==='DBP');
 const metrics=[s.metrics[0],{label:'BP',value:bp.value||dbp.value?(bp.value||'—')+'/'+(dbp.value||'—'):'',unit:'mmHg'},...s.metrics.slice(3)];
 return '<section class="cw-vital-strip" aria-label="Latest documented vital set"><div class="cw-vital-head"><div><strong>Latest documented vitals</strong> <span>'+esc(s.time!==null?fmtTime(s.time,clock)+(s.source?' · '+s.source:''):'No measurements logged')+'</span></div>'+tab('Record vitals','Vitals','cw-quiet')+'</div><div class="cw-metrics">'+metrics.map(m=>'<div class="cw-metric"><span>'+esc(m.label)+'</span><strong>'+esc(m.value||'—')+'</strong><small>'+esc(m.unit)+'</small></div>').join('')+'</div>'+(s.oxygen?'<small class="cw-oxygen">Documented oxygen support: '+esc(s.oxygen)+'</small>':'')+'</section>';
}
export function serialVitalsHTML(events,clock){
 const rows=byType(events,['Vitals']).slice(0,16);
 const cols=[['HR','Heart rate (beats/min)'],['SBP','Systolic BP (mm Hg)'],['DBP','Diastolic BP (mm Hg)'],['SpO₂','SpO2 (%)'],['RR','Respiratory rate (breaths/min)'],['EtCO₂','EtCO2 (mm Hg)'],['MAP','MAP (mm Hg)'],['Temp °C','Temperature (°C)'],['GCS','GCS total'],['Glucose','Blood glucose']];
 if(!rows.length)return blank('No serial measurements have been logged.');
 return '<p class="cw-muted">Most recent 16 vital sets, newest first. Blank measurements are not carried forward; compare units, source, oxygen support and times before interpreting change.</p><div class="cw-table-scroll"><table class="cw-trends"><thead><tr><th>Time</th>'+cols.map(([label])=>'<th>'+esc(label)+'</th>').join('')+'<th>Support / source</th></tr></thead><tbody>'+rows.map(e=>'<tr><th scope="row">'+esc(fmtTime(e.t,clock))+'</th>'+cols.map(([label,key])=>'<td>'+esc(value(e.data,key)||'—')+(label==='Glucose'&&value(e.data,key)&&value(e.data,'Glucose units')?' '+esc(e.data['Glucose units']):'')+'</td>').join('')+'<td>'+esc([value(e.data,'Oxygen device'),value(e.data,'Measurement source')].filter(Boolean).join(' · ')||'—')+'</td></tr>').join('')+'</tbody></table></div>';
}
export function navigationHTML(tabId){
 return workspaceGroups.map(g=>'<div class="cw-nav-group"><span>'+esc(g.label)+'</span>'+g.items.filter(([id])=>!nestedWorkspaces[id]).map(([id,label,sub])=>'<button type="button" class="'+(id===(nestedWorkspaces[tabId]||tabId)?'active':'')+'" data-tab="'+esc(id)+'" aria-current="'+(id===(nestedWorkspaces[tabId]||tabId)?'page':'false')+'" title="'+esc(sub)+'">'+esc(label)+'</button>').join('')+'</div>').join('');
}
export function overviewHTML(state,events,clock){
 const closed=!!state.end,h=recordedHistory(events),chief=value(h?.data,'Presenting concern');
 const recent=events.filter(e=>!['Run started','Run opened','Run details','Run details updated','Run closed'].includes(e.type)).slice(-4).reverse();
 return heading('Clinical encounter','Overview',chief||'Start with the patient: establish the presenting concern and immediate threats.',action(state.start?'Encounter details':'Start encounter',state.start?'details':'start','primary'))+
 '<div class="cw-status-line"><span>'+esc(state.start?(closed?'Encounter closed':'Encounter in progress'):'No encounter opened')+'</span><span>'+events.length+' logged events</span><span>'+esc(state.run?.['Clinical scope']||'Context not selected')+'</span></div>'+
 '<div class="cw-two">'+panel('Patient story',historySummary(events,clock),tab('History','History','cw-quiet'))+panel('Immediate assessment',primarySummary(events,clock),tab('Primary assessment','Primary survey','cw-quiet'))+'</div>'+
 panel('Clinical problem list',problemSummary(events,clock),tab('Review problems','Clinical problems','cw-quiet'))+
 '<section class="cw-panel"><div class="cw-panel-head"><h3>Work the encounter</h3></div><div class="cw-tiles">'+tileTab('Focused assessment','Branch by presentation; document observed findings and open related pathology.','Diagnostics')+tileTab('Physical examination','Record regional findings and focused observations.','Physical assessment')+tileTab('Physiology & vitals','Record and compare measured patient variables.','Vitals')+tileTab('Investigations','Document tests, findings and interpretation.','Investigations')+tileTab('Management','Plan care and record delivered interventions.','Management')+tileTab('Reassessment','Compare serial observations and treatment response.','Reassessment')+'</div></section>'+
 panel('Latest recorded activity',eventCards(recent,clock,{limit:4,empty:'No clinical activity recorded.'}),action('Timeline','open-timeline','cw-quiet'))+
 '<p class="cw-muted">Clinical reference workspace · evaluation build. No automatic diagnosis, prescription, or inferred patient state. Use current protocols and independently verified guidance.</p>';
}
export function workstationHTML(tabId,state,events,clock){
 const closed=!!state.end;
 if(tabId==='Overview')return overviewHTML(state,events,clock);
 if(tabId==='History')return heading('Encounter / history','Patient history','Record the presenting concern, symptom course, background and limitations. Keep all information non-identifying.',form('Record history','Patient history',closed,'primary'))+panel('Presentation and background',eventCards(byType(events,['Patient history']),clock,{empty:'History has not been recorded.'}))+panel('Related assessment','<div class="cw-tiles">'+tileTab('Primary assessment','Check for immediate threats.','Primary survey')+tileTab('Focused assessment','Choose the relevant clinical pathway.','Diagnostics')+'</div>');
 if(tabId==='Primary survey')return heading('Encounter / primary assessment','Immediate assessment','Recognize immediate threats and act without waiting for documentation. Unassessed domains remain unknown.',form('Record primary survey','Primary survey',closed,'primary'))+panel('Latest explicit survey',primarySummary(events,clock))+
 '<div class="cw-tiles">'+tileTab('Focused assessment','Findings, discriminating assessments, linked clinical chapters.','Diagnostics')+tileTab('Vitals','Record measured physiology.','Vitals')+tileTab('Resuscitation','Dedicated time-critical arrest controls.','Interventions')+'</div>'+panel('Previous assessments',eventCards(byType(events,['Primary survey','Initial assessment']),clock,{empty:'No primary assessment events.'}));
 if(tabId==='Investigations')return heading('Reasoning / investigations','Investigations','Record actual test results, units, times and clinician interpretation. Do not infer results from reference browsing.',form('Record test / investigation','Lab / investigation',closed,'primary'))+
 panel('Bedside and definitive tests','<div class="cw-tiles">'+tileForm('Test or diagnostic result','ECG interpretation, lab value, ultrasound, imaging, other.','Lab / investigation',closed)+tileForm('Procedure / investigation performed','Record an actual ECG, ultrasound or other procedure.','Vascular access / procedure',closed)+tileTab('Clinical reference & tools','Review test limitations and targeted examination.','Diagnostics')+'</div>')+
 panel('Recorded results',eventCards(byType(events,['Lab / investigation']),clock,{empty:'No test results logged.'}))+panel('Investigations performed',eventCards(byType(events,['Vascular access / procedure']).filter(e=>['Ultrasound','ECG','Imaging'].includes(e.data.Procedure)),clock,{empty:'No investigation procedure logged.'}));
 if(tabId==='Clinical problems')return heading('Reasoning / problem list','Clinical problems & differential','Maintain your own working hypotheses. Related reference topics are not probabilities, diagnoses or exclusion rules.',form('Add / update problem','Clinical problem',closed,'primary'))+panel('Problem list',problemSummary(events,clock))+
 '<div class="cw-tiles">'+tileTab('Evidence and clinical chapters','Select assessment branches and review related references.','Diagnostics')+tileTab('Investigations','Record evidence and test results.','Investigations')+'</div>'+panel('Problem history',eventCards(byType(events,['Clinical problem','Diagnostic assessment']),clock,{empty:'No documented reasoning entries.'}));
 if(tabId==='Management')return heading('Management / patient care','Clinical management','Separate clinical intent, ordered treatment and actual delivery. Nothing is administered by browsing a reference.',form('Document management plan','Management plan',closed,'primary'))+
 panel('Plan and interventions','<div class="cw-tiles">'+tileTab('Medication library','Find a medication by name and indication; verify order and route.','Patient weight')+tileTab('Dose calculator','Calculate from explicit order and preparation inputs.','Medication calculator')+actionTile('Record medication / fluid','Record the actual status, dose, route and indication.','data-action="general-med" '+(closed?'disabled':''))+tileForm('Airway / respiratory care','Document oxygen, ventilation or other support actually provided.','Airway & breathing',closed)+tileForm('Access / procedure','Document a procedure and result.','Vascular access / procedure',closed)+tileForm('Other treatment / note','Document actual care and relevant context.','Note',closed)+tileTab('Resuscitation','Original CPR, rhythm, electrical and arrest workflows.','Interventions')+'</div>')+
 panel('Documented plan',eventCards(byType(events,['Management plan']),clock,{empty:'No management plan entered.'}))+panel('Recorded care',eventCards(byType(events,['Medication','Airway & breathing','Vascular access / procedure','Electrical therapy','Note']),clock,{limit:12,empty:'No interventions recorded.'}));
 if(tabId==='Reassessment')return heading('Clinical trajectory','Reassessment','Recheck the patient after treatment or change. Compare explicitly measured findings; a response alone does not establish the diagnosis.',form('Record reassessment','Clinical reassessment',closed,'primary')+tab('Record vitals','Vitals'))+
 panel('Serial vital sets',serialVitalsHTML(events,clock))+panel('Reassessment history',eventCards(byType(events,['Clinical reassessment','Diagnostic assessment','Post-ROSC assessment']),clock,{empty:'No reassessment entries.'}))+panel('Continue reasoning','<div class="cw-tiles">'+tileTab('Reopen focused assessment','Review observations and unresolved alternatives.','Diagnostics')+tileTab('Update working problem','Record a revised interpretation and rationale.','Clinical problems')+'</div>');
 if(tabId==='Encounter record')return heading('Record / disposition','Encounter record','The timeline preserves actual observations, clinical decisions, delivered care and corrections.',action('Export PDF','export','primary'))+
 panel('Documentation and disposition','<div class="cw-tiles">'+actionTile('Full timeline','Review timestamped observations and actions.','data-action="open-timeline"')+tileTab('Clinical narrative','Write the presentation, care, response and handoff.','Narrative')+tileTab('Disposition / handoff','Record destination, pending issues and closure.','Handoff')+tileTab('Pending quick entries','Complete optional details without changing event time.','Finish details')+'</div><div class="cw-actions">'+action('Show / hide timeline','timeline')+'</div>')+
 panel('Encounter summary',historySummary(events,clock)+problemSummary(events,clock))+
 panel('Local storage & encounter controls','<p class="cw-muted">One encounter is saved on this device. Export before starting another. Clear everything removes saved encounter data and preferences; the static educational library is separate.</p><div class="cw-actions">'+action('New encounter','clear')+action('Clear all saved encounter data','clear-everything','danger-outline')+'</div>');
 return '';
}
