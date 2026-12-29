import {agencyButton} from './agency-guide.mjs';
// Operational documentation only. These sheets record an observed assessment,
// a clinician's decision, communication and follow-up. They do not determine
// eligibility, pronounce death, authorize a deviation or change patient care.
const text=(label,extra={})=>({label,type:'text',...extra});
const area=(label,extra={})=>({label,type:'textarea',wide:true,...extra});
const select=(label,options,extra={})=>({label,type:'select',options:['',...options],...extra});
const time=label=>({label,type:'datetime-local'});
const many=choices=>({choices,choiceMode:'multiple'});
const one=choices=>({choices,choiceMode:'single'});
const section=(id,title,fields)=>({id,title,fields});
const basis=()=>[
 text('Policy / protocol reference',{hint:'Record the source and version used for this decision.'}),
 text('Decision maker / role'),area('Decision basis / rationale'),
 text('Consulted clinician / service'),time('Consultation time'),area('Advice / order received')
];
const followup=()=>[
 text('Receiving clinician / service'),time('Handoff / notification time'),
 area('Handoff / notification details'),area('Outstanding concerns / follow-up')
];

export const operationsSheetDefinitions={
 'Communications':{
  description:'Contact attempts, information shared and advice received.',
  sections:[
   section('contact','Contact',[
    select('Communication status',['Attempted','Connected','Message left','No response','Connection failed']),
    text('Contact role',one(['Dispatch','Medical control','Receiving facility','Supervisor','Other agency'])),
    text('Communication method',one(['Radio','Telephone','In person','Electronic message'])),
    time('Contact time'),text('Contact / service')
   ]),
   section('exchange','Information & response',[
    area('Information communicated'),area('Request / question'),area('Advice / order received'),
    select('Read-back status',['Read back and confirmed','Read back; clarification needed','Not completed','Not applicable']),
    area('Read-back / clarification details'),text('Policy / protocol reference'),...followup()
   ])
  ]
 },
 'DNR / POLST':{
  description:'Directive review, actual care decision and consultation.',
  sections:[
   section('review','Directive review',[
    select('Directive availability',['Document present','Reported; not available','No directive located','Uncertain']),
    select('Review status',['Review pending','Review documented','Conflicting information','Unable to verify']),
    select('Care decision',['Resuscitation initiated','Resuscitation continued','Resuscitation withheld','Treatment limits documented','Decision pending']),
    time('Decision time'),area('Directive / treatment-limit details')
   ]),
   section('basis','Decision & basis',[
    text('Directive type',many(['DNR','POLST','Other directive'])),area('Document identity / applicability findings'),area('Patient / representative discussion'),...basis(),...followup()
   ])
  ]
 },
 'Documentation':{
  description:'Late entry, correction, missing information or record handoff.',
  sections:[
   section('entry','Record entry',[
    text('Documentation purpose',one(['Contemporaneous entry','Late entry','Additional information','Correction explanation','Record handoff'])),
    time('Actual event time'),
    select('Time certainty',['Exact','Approximate','Unknown']),
    area('Entry / clarification'),text('Related record reference')
   ]),
   section('context','Source & follow-up',[
    text('Information source'),area('Reason for late / additional entry'),
    text('Policy / protocol reference'),area('Unresolved documentation gaps'),...followup()
   ])
  ]
 },
 'Hostile mass casualty incident':{
  description:'Scene status, coordination, actions and patient movement.',
  sections:[
   section('scene','Scene & coordination',[
    select('Scene access status',['Awaiting clearance','Access permitted by scene command','Access restricted','Withdrawing','Uncertain']),
    text('Assigned role',one(['Staging','Triage','Treatment','Transport','Patient care','Other assignment'])),
    text('Command / coordinating agency'),time('Operational action time'),
    area('Action / assignment details')
   ]),
   section('handoff','Observations & handoff',[
    area('Observed hazards / access limitations'),text('Triage system used'),text('Recorded triage category'),
    text('Patient movement / destination'),area('Resource request / response'),
    text('Policy / protocol reference'),...followup()
   ])
  ]
 },
 'Inter-facility transfer':{
  description:'Transfer request, handoff, orders and destination.',
  sections:[
   section('transfer','Transfer',[
    select('Transfer status',['Requested','Preparing','Departed','Arrived','Care transferred','Deferred','Cancelled']),
    text('Sending facility / service'),text('Receiving facility / service'),
    time('Transfer action time'),area('Reason for transfer')
   ]),
   section('requirements','Handoff & requirements',[
    select('Receiving acceptance',['Confirmed','Pending','Unable to confirm','Not documented']),
    text('Accepting clinician / role'),area('Transfer orders / care requirements'),
    area('Patient condition / required monitoring'),area('Documents / equipment received'),
    area('Transfer limitations / unresolved issues'),...basis(),...followup()
   ])
  ]
 },
 'Pediatric destination':{
  description:'Selected destination, consultation and transfer of care.',
  sections:[
   section('destination','Destination decision',[
    select('Destination decision',['Selected','Pending consultation','Destination changed','Unable to confirm']),
    text('Selected destination'),
    text('Destination considerations',many(['Patient condition','Pediatric capability','Transport time','Specialty service','Receiving availability','Family / caregiver input'])),
    time('Decision time'),area('Patient needs / findings')
   ]),
   section('basis','Decision & handoff',[
    area('Caregiver communication'),area('Transport / access limitations'),...basis(),...followup()
   ])
  ]
 },
 'Prehospital death determination':{
  description:'Observed findings, clinician determination and notifications.',
  sections:[
   section('determination','Assessment & determination',[
    select('Determination status',['Assessment underway','Determination documented','Determination deferred','Unable to determine']),
    time('Assessment time'),time('Determination time'),text('Determining clinician / role'),
    area('Observed findings supporting determination')
   ]),
   section('basis','Basis & notifications',[
    area('Assessment limitations / conflicting findings'),area('Care provided / withheld'),
    text('Patient disposition / custody'),...basis(),...followup()
   ])
  ]
 },
 'Public intoxication / mental health crisis':{
  description:'Observed presentation, capacity assessment and disposition.',
  sections:[
   section('assessment','Presentation & assessment',[
    text('Observed presentation',many(['Possible intoxication','Behavioral distress','Altered mental status','Safety concern','Other / unclear'])),
    select('Capacity assessment status',['Assessed; findings documented','Assessment incomplete','Unable to assess','Not assessed']),
    select('Disposition status',['Transport planned','Transported','Care transferred','Remained at scene','Disposition pending']),
    time('Assessment / decision time'),area('Observed behavior / clinical findings')
   ]),
   section('decision','Decision & follow-up',[
    area('Capacity findings / patient wishes'),area('Safety concerns / actions'),
    area('Consent / refusal / legal authority details'),area('Alternatives considered / offered'),
    ...basis(),...followup()
   ])
  ]
 },
 'Quality improvement review':{
  description:'Factual concern, referral status and follow-up reference.',
  sections:[
   section('review','Review item',[
    text('Review reason',many(['Clinical concern','Policy deviation','Communication issue','Medication discrepancy','Documentation issue','Equipment / system issue','Learning opportunity'])),
    select('Review status',['Identified','Review requested','Under review','Follow-up assigned','Review completed']),
    time('Review / notification time'),text('Review owner / role'),area('Review concern / factual summary')
   ]),
   section('followup','Findings & follow-up',[
    area('Observed facts / supporting record references'),area('Unresolved factual information'),
    text('Review / follow-up reference'),area('Follow-up actions'),text('Action owner / role'),
    text('Follow-up due / review plan'),text('Policy / protocol reference'),
    select('Notification status',['Pending','Sent','Acknowledged','Unable to notify']),
    text('Notified person / service'),area('Notification / follow-up evidence')
   ])
  ]
 },
 'Termination of resuscitation':{
  description:'Recorded decision, consultation, actual stop time and handoff.',
  sections:[
   section('decision','Termination decision',[
    select('Decision status',['Under consideration','Continue resuscitation','Termination decision recorded','Decision deferred']),
    time('Decision time'),time('Actual resuscitation stop time'),
    text('Decision maker / role'),area('Observed findings / resuscitation course')
   ]),
   section('basis','Basis & notifications',[
    text('Policy / protocol reference'),area('Criteria reviewed / supporting findings'),area('Decision basis / rationale'),
    text('Consulted clinician / service'),time('Consultation time'),area('Advice / order received'),
    area('Patient / representative discussion'),text('Patient disposition / custody'),...followup()
   ])
  ]
 },
 'Transport destinations':{
  description:'Destination choice, receiving notification and actual handoff.',
  sections:[
   section('destination','Destination',[
    select('Destination decision',['Selected','Pending consultation','Destination changed','Unable to confirm']),
    text('Selected destination'),
    text('Destination considerations',many(['Patient condition','Specialty capability','Transport time','Receiving availability','Patient preference','Medical-control direction'])),
    time('Decision time'),area('Patient needs / reason for destination')
   ]),
   section('basis','Decision & handoff',[
    area('Alternate destination / reason for change'),area('Transport limitations'),...basis(),...followup()
   ])
  ]
 },
 'Trauma field triage':{
  description:'Recorded triage findings, selected destination and consultation.',
  sections:[
   section('triage','Triage findings',[
    select('Triage assessment status',['Assessed','Partially assessed','Unable to assess','Reassessment recorded']),
    text('Findings considered',many(['Physiologic findings','Anatomic injury','Mechanism','Special considerations'])),
    text('Recorded triage category'),text('Selected destination'),time('Triage / decision time')
   ]),
   section('basis','Evidence & decision',[
    area('Measured findings / injury details'),area('Criteria met / not met / uncertain'),
    area('Transport limitations / destination availability'),...basis(),...followup()
   ])
  ]
 },
 'Waiting room criteria':{
  description:'Observed condition, receiving decision and handoff location.',
  sections:[
   section('handoff','Handoff decision',[
    select('Handoff decision',['Waiting-room placement accepted','Alternate placement selected','Receiving assessment pending','Placement declined']),
    select('Receiving agreement',['Confirmed','Pending','Not obtained','Uncertain']),
    text('Receiving clinician / role'),time('Handoff decision time'),area('Observed condition / monitoring needs')
   ]),
   section('basis','Basis & follow-up',[
    area('Criteria reviewed / supporting findings'),area('Outstanding risks / access needs'),
    text('Actual handoff location'),time('Actual transfer-of-care time'),
    text('Policy / protocol reference'),area('Decision basis / rationale'),
    area('Handoff communication / instructions'),area('Outstanding concerns / follow-up')
   ])
  ]
 }
};

export const operationsQuickFieldLabels=Object.freeze({
 'Communications':['Communication status','Contact role','Communication method','Contact time','Contact / service'],
 'DNR / POLST':['Directive availability','Review status','Care decision','Decision time'],
 'Documentation':['Documentation purpose','Actual event time','Time certainty','Entry / clarification'],
 'Hostile mass casualty incident':['Scene access status','Assigned role','Command / coordinating agency','Operational action time'],
 'Inter-facility transfer':['Transfer status','Sending facility / service','Receiving facility / service','Transfer action time'],
 'Pediatric destination':['Destination decision','Selected destination','Destination considerations','Decision time'],
 'Prehospital death determination':['Determination status','Assessment time','Determination time','Determining clinician / role'],
 'Public intoxication / mental health crisis':['Observed presentation','Capacity assessment status','Disposition status','Assessment / decision time'],
 'Quality improvement review':['Review reason','Review status','Review / notification time','Review owner / role'],
 'Termination of resuscitation':['Decision status','Decision time','Actual resuscitation stop time','Decision maker / role'],
 'Transport destinations':['Destination decision','Selected destination','Destination considerations','Decision time'],
 'Trauma field triage':['Triage assessment status','Findings considered','Recorded triage category','Selected destination','Triage / decision time'],
 'Waiting room criteria':['Handoff decision','Receiving agreement','Receiving clinician / role','Handoff decision time']
});

for(const [kind,sheet] of Object.entries(operationsSheetDefinitions))sheet.quickFields=operationsQuickFieldLabels[kind];
export const operationsSheetTypes=Object.freeze(Object.keys(operationsSheetDefinitions));
export const operationsQuickOptions=Object.freeze([
 {kind:'Communications',label:'Communications',category:'communication'},
 {kind:'DNR / POLST',label:'DNR / POLST',category:'decisions'},
 {kind:'Documentation',label:'Documentation',category:'communication'},
 {kind:'Hostile mass casualty incident',label:'Hostile mass casualty incident',category:'scene'},
 {kind:'Inter-facility transfer',label:'Inter-facility transfer',category:'transport'},
 {kind:'Pediatric destination',label:'Pediatric patient destination',category:'transport'},
 {kind:'Prehospital death determination',label:'Prehospital death determination',category:'decisions'},
 {kind:'Public intoxication / mental health crisis',label:'Public intoxication / mental health crisis',category:'decisions'},
 {kind:'Quality improvement review',label:'Quality improvement review',category:'scene'},
 {kind:'Termination of resuscitation',label:'Termination of resuscitation',category:'decisions'},
 {kind:'Transport destinations',label:'Transport destinations',category:'transport'},
 {kind:'Trauma field triage',label:'Trauma field triage criteria',category:'transport'},
 {kind:'Waiting room criteria',label:'Waiting room criteria',category:'transport'}
].map(option=>({...option,description:operationsSheetDefinitions[option.kind].description})));

export const operationsCategories=Object.freeze([
 {id:'communication',label:'Communications & records'},
 {id:'decisions',label:'Patient decisions'},
 {id:'transport',label:'Transport & triage'},
 {id:'scene',label:'Scene & review'}
]);

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const operationsSourcePages=Object.freeze({
 'Communications':122,
 'DNR / POLST':124,
 'Documentation':126,
 'Hostile mass casualty incident':127,
 'Inter-facility transfer':128,
 'Pediatric destination':129,
 'Prehospital death determination':130,
 'Public intoxication / mental health crisis':131,
 'Quality improvement review':132,
 'Termination of resuscitation':133,
 'Transport destinations':134,
 'Trauma field triage':135,
 'Waiting room criteria':138
});
export const OPERATIONS_PROTOCOL_URL='https://media.southernnevadahealthdistrict.org/download/ems/ems-protocol-manual.pdf';
export const OPERATIONS_CURRENT_INDEX_URL='https://www.southernnevadahealthdistrict.org/programs/emergency-medical-services-trauma-system/regulations-manuals-protocols/';
for(const [kind,sheet] of Object.entries(operationsSheetDefinitions)){
 const page=operationsSourcePages[kind],url=OPERATIONS_PROTOCOL_URL+'#page='+page;
 sheet.source={title:'SNHD Emergency Medical Care Protocols',edition:'July 1, 2026',page,url,indexURL:OPERATIONS_CURRENT_INDEX_URL};
 sheet.sourceHTML=`<details class="worksheet-more operations-source-guide"><summary>Protocol reference</summary><p>SNHD Emergency Medical Care Protocols · effective July 1, 2026 · page ${page}. Record your findings and decision here; this sheet does not determine eligibility.</p><p><a href="${url}" target="_blank" rel="noopener noreferrer">${esc(operationsQuickOptions.find(option=>option.kind===kind)?.label||kind)} protocol · online</a> · <a href="${OPERATIONS_CURRENT_INDEX_URL}" target="_blank" rel="noopener noreferrer">Current protocol index · online</a></p></details>`;
}
const complete=event=>event.data?.['Worksheet status']==='Completed';
function clockText(clock,time){
 if(time===undefined||time===null||!Number.isFinite(Number(time)))return 'Time not recorded';
 return clock?String(clock(Number(time))):new Date(Number(time)).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
}
function worksheetRow(event,clock,options){
 const done=complete(event),label=options.find(option=>option.kind===event.data.Worksheet)?.label||event.data.Worksheet;
 return `<button type="button" class="treatment-resume-card operations-resume-card" data-tool="operations" data-action="open-treatment-sheet" data-kind="${esc(event.id)}" data-worksheet-id="${esc(event.id)}" data-status="${done?'completed':'in-progress'}"><span><strong>${esc(label)}</strong><small>Started ${esc(clockText(clock,event.t))}</small></span><span class="worksheet-state" data-status="${done?'completed':'in-progress'}">${done?'Documentation completed':'In progress'}</span><span aria-hidden="true">›</span></button>`;
}

// Extra options let the app add a separately sourced exception / deviation
// workflow without making this catalogue depend on a specific agency policy.
export function operationsHubHTML({worksheets=[],clock,closed=false,extraOptions=[]}={}){
 const all=[...operationsQuickOptions,...extraOptions].filter(option=>typeof option?.kind==='string'&&option.kind.trim());
 const options=[...new Map(all.map(option=>[option.kind,{...option,label:option.label||option.kind,category:operationsCategories.some(category=>category.id===option.category)?option.category:'scene'}])).values()];
 const kinds=new Set(options.map(option=>option.kind));
 const events=worksheets.filter(event=>!event.voided&&kinds.has(event.data?.Worksheet)).slice().sort((a,b)=>Number(b.t)-Number(a.t));
 const active=events.filter(event=>!complete(event)),completed=events.filter(complete);
 const categories=operationsCategories.map(category=>{
  const items=options.filter(option=>option.category===category.id);
  if(!items.length)return '';
  const cards=items.map(option=>`<article class="treatment-quick-card operations-quick-card" data-tool="operations"><button type="button" class="treatment-quick-main" data-action="${active.some(event=>event.data.Worksheet===option.kind)?'new-treatment-sheet':'start-treatment-sheet'}" data-kind="${esc(option.kind)}" aria-label="Start a new ${esc(option.label)} worksheet" ${closed?'disabled':''}><strong>${esc(option.label)}</strong><span>${esc(option.description||'Record the decision, communication and follow-up.')}</span></button></article>`).join('');
  return `<section class="operations-category" id="operations-category-${category.id}"><h3>${esc(category.label)}</h3><div class="treatment-quick-grid operations-quick-grid">${cards}</div></section>`;
 }).join('');
 const jumps=`<nav class="operations-category-jumps" aria-label="Operations categories"><a href="#operations-in-progress">In progress</a>${operationsCategories.map(category=>`<a href="#operations-category-${category.id}">${esc(category.label)}</a>`).join('')}</nav>`;
 return `<section class="operations-hub treatment-hub" data-tool="operations"><div class="sheet-heading"><div><h1>Operations</h1><p>Record decisions, communication and handoff. Choose a worksheet to create a timeline entry.</p></div><button type="button" data-action="worksheet-timeline">Timeline</button></div>${jumps}${agencyButton('library')}${closed?'<div class="notice"><p>Encounter closed. Existing worksheets remain available for review.</p><button type="button" data-action="reopen">Reopen encounter</button></div>':''}<section class="treatment-sheet-list operations-active-list" id="operations-in-progress"><h2>In progress</h2>${active.length?active.map(event=>worksheetRow(event,clock,options)).join(''):'<p class="muted">No active operations sheets.</p>'}</section><section class="operations-start"><h2>New worksheet</h2>${categories}</section>${completed.length?`<details class="worksheet-more treatment-sheet-list operations-completed-list"><summary>Completed documentation <span class="worksheet-populated-count">${completed.length}</span></summary>${completed.map(event=>worksheetRow(event,clock,options)).join('')}</details>`:''}</section>`;
}
