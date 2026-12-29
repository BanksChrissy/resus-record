// Documentation support. No field, calculation, completed worksheet or contact
// attempt grants authority, records administration, witnesses waste, or submits
// an agency/OEMSTS report. Source dates describe the reviewed documents only.
const text=(label,extra={})=>({label,type:'text',...extra});
const area=(label,extra={})=>({label,type:'textarea',wide:true,...extra});
const select=(label,options,extra={})=>({label,type:'select',options:['',...options],...extra});
const time=label=>({label,type:'datetime-local'});
const number=(label,extra={})=>({label,type:'number',min:0,...extra});
const section=(id,title,fields)=>({id,title,fields});
const many=choices=>({choices,choiceMode:'multiple'});
const notification=['Pending','Attempted; not reached','Notified','Not required per documented policy','Unknown'];
const followup=['Pending','In progress','Completed in official system','Not required per documented policy','Unknown'];
const check=['Confirmed','Not confirmed','Unable to verify'];

export const POLICY_VARIANCE='Policy variance / medical control';
export const CONTROLLED_RECONCILIATION='Controlled substance reconciliation';
export const policyQuickOptions=[
 {kind:POLICY_VARIANCE,label:'Policy variance / medical control',description:'Reason, physician direction, actual action and follow-up.',category:'communication'},
 {kind:CONTROLLED_RECONCILIATION,label:'Controlled substances · waste / discrepancy',description:'Witnessed waste, reconciliation and official record follow-up.',category:'scene'}
];
export const policySheetDefinitions={
 [POLICY_VARIANCE]:{
  description:'Record the variance, consultation and actual actions.',
  quickFields:['Situation','Action status','Medical control status','Brief factual account / rationale'],
  sections:[
   section('situation','Situation',[
    select('Situation',['Physician-directed extraordinary care','Order cannot be carried out','Clinical / operational variance','Documentation / equipment issue','Other']),
    select('Action status',['Proposed / not yet performed','Performed','Modified','Not performed','Stopped','Unknown']),
    select('Medical control status',['Not contacted','Attempting contact','Unable to reach','Advice received','Specific order received','Request declined']),
    area('Brief factual account / rationale',{hint:'State the specific variance and why it occurred. Tap choices do not replace this account.'}),
    text('Context',many(['Medication','Procedure','Destination','Consent / refusal','DNR / resuscitation','Documentation','Equipment / supplies','Other'])),
    text('Reason categories',many(['Patient-specific circumstances','Patient deterioration','Patient refusal','Unavailable medication','Equipment problem','Scene / transport constraint','Conflicting instruction','Error / near miss'])),
    text('Agency / incident reference'),text('Policy / protocol and section'),text('Policy version / effective date'),
    select('Current policy verification',['Verified against current agency source','Verification pending','Unable to verify']),
    area('Usual policy requirement'),area('Specific variance / requested action'),area('Alternatives considered')
   ]),
   section('medical-control','Medical control & order',[
    text('Ordering / consulting physician'),text('Physician facility / service'),
    time('Order / advice time'),select('Consultation timing',['Before action','During action','After action','Unknown']),
    area('Exact order / advice received'),select('Order read-back',['Read back and confirmed','Clarification requested','Not completed','Unknown']),
    select('Not addressed elsewhere in protocols',['Physician and provider agreed','Agreement not established','Uncertain']),
    select('Best interest of patient agreement',['Physician and provider agreed','Agreement not established','Uncertain']),
    select('Provider capability',['Provider confirmed capability','Provider unable to perform','Uncertain']),
    select('Scope / credential verification',['Within verified scope','Scope concern raised','Unable to verify']),
    area('Reason order could not be carried out'),
    select('Ordering physician notified of unfulfilled order',notification),time('Unfulfilled order notification time'),
    area('Consultation limitations / unresolved concerns')
   ]),
   section('action','Actual action & response',[
    time('Actual action time'),text('Acting clinician / role'),area('Action actually taken'),
    area('Patient response / observed findings'),time('Response assessment time'),
    text('Original destination'),text('Actual destination'),area('Consent / refusal / patient discussion'),area('Ongoing care / handoff')
   ]),
   section('follow-up','Notifications & official follow-up',[
    select('Provider OEMSTS notification',notification),time('Provider OEMSTS notification time'),
    select('Physician OEMSTS notification',notification),time('Physician OEMSTS notification time'),
    select('Supervisor notification',notification),time('Supervisor notification time'),text('Supervisor / contact'),
    select('Care record made available to OEMSTS',followup),time('Care record availability time'),
    select('Protocol deviation form status',followup),text('Official report / submission reference'),
    select('QI referral status',followup),text('QI referral / follow-up reference'),
    area('Follow-up owner / outstanding tasks'),area('Follow-up exception / policy basis'),area('Later clarification / addendum')
   ])
  ],
  rows:[{
   key:'Contact attempts',label:'Contact attempts',singular:'Contact attempt',section:'medical-control',quick:false,
   fields:[time('Time'),text('Contact / role'),select('Method',['Radio','Recorded telephone','Telephone','In person','Other']),select('Result',['No answer','Connection failed','Message left','Advice received','Order received','Request declined']),area('Request / response'),text('Recorded communication reference')],
   core:['Time','Contact / role','Result'],detailsLabel:'Method, request & response',statusKeys:['Result']
  }]
 },
 [CONTROLLED_RECONCILIATION]:{
  description:'Document actual witnessed waste and reconciliation; track official records.',
  quickFields:['Medication / product','Waste status','Witness presence','Volume comparison result','Brief factual account / concern'],
  sections:[
   section('waste','Waste / concern',[
    text('Medication / product'),select('Waste status',['Pending','Completed','Stopped because of concern','No remainder to waste','Not completed','Unknown'],{agencyNotice:'stopped'}),
    select('Witness presence',['In person / face-to-face','Not in person','Unknown'],{agencyNotice:'presence'}),
    select('Volume comparison result',['Both parties agree','Discrepancy identified','Not compared','Unknown'],{agencyNotice:'comparison'}),
    area('Brief factual account / concern'),text('Vial / inventory reference'),text('Administering provider'),
    text('Policy version / reference'),select('Current policy verification',['Verified against current agency source','Verification pending','Unable to verify'])
   ]),
   section('reconciliation','Witness & quantities',[
    text('Witness name'),select('Witness role',['AMR / MWA Paramedic','AMR / MWA Critical Care Paramedic','AMR / MWA EMS RN','Receiving hospital RN','On-duty operations supervisor','Other / requires verification'],{agencyNotice:'role'}),
    select('Vial presented to witness',check),select('Remainder drawn or syringe volume compared in person',check),
    number('Available vial volume (mL)'),number('Administered volume (mL)'),number('Remaining / waste volume (mL)'),
    number('Other accounted volume (mL)',{agencyNotice:'volumes',hint:'Enter 0 if none. A blank stays unknown.'}),area('Other volume / reconciliation explanation'),
    select('Approved medication disposal container',['Used','Unavailable','Not used','Unknown']),
    time('Actual waste time'),text('Waste location / disposal device'),time('Transfer of care time'),time('Facility clear time'),
    area('Timing / transaction exceptions')
   ]),
   section('official-records','Official records',[
    select('ePCR administration documentation',followup),text('ePCR reference'),
    select('Witness signature in ePCR',['Pending','Recorded in ePCR','Not obtained','Unknown']),
    select('Approved controlled-substance tracking entry',followup),text('Tracking transaction reference'),
    area('Record reconciliation / addendum')
   ]),
   section('concern','Discrepancy & review',[
    select('Transaction response',['Stopped','Continued','Corrected before disposal','Other','Unknown']),
    select('Operations supervisor notification',notification),time('Operations supervisor notification time'),text('Operations supervisor / contact'),
    text('Official incident report reference'),select('Clinical department review',followup),select('Operations department review',followup),
    select('Medical Director notification',notification),time('Medical Director notification time'),
    select('Clinical Manager notification',notification),time('Clinical Manager notification time'),
    select('Operations Manager notification',notification),time('Operations Manager notification time'),
    area('Follow-up owner / outstanding tasks'),area('Follow-up exception / policy basis')
   ])
  ]
 }
};
export const policySheetTypes=Object.freeze(Object.keys(policySheetDefinitions));
export const POLICY_SOURCE_LINKS={
 protocols:'https://media.southernnevadahealthdistrict.org/download/ems/ems-protocol-manual.pdf#page=5',
 current:'https://www.southernnevadahealthdistrict.org/programs/emergency-medical-services-trauma-system/regulations-manuals-protocols/',
 deviation:'https://media.southernnevadahealthdistrict.org/download/ems/2021/20210713-protocol-deviation-form.pdf'
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const known=v=>v!==undefined&&v!==null&&String(v).trim()!=='';

const VOLUME_FIELDS=['Available vial volume (mL)','Administered volume (mL)','Remaining / waste volume (mL)','Other accounted volume (mL)'];
const actualActionStatuses=['Performed','Modified','Stopped'];
const pendingFollowup=['Pending','In progress','Attempted; not reached','Not obtained','Unknown'];
const NOT_REQUIRED='Not required per documented policy';

// Keep absence distinct from an explicit negative/unknown answer. These are
// review reminders only; neither missing information nor a reported concern
// prevents the factual entry from being saved.
export function policyDocumentationGaps(kind,data={}){
 if(!policySheetTypes.includes(kind))return [];
 const gaps=[];
 const need=(key,label=key)=>{if(!known(data[key]))gaps.push(label+' not documented');};
 const concern=(key,accepted,label=key)=>{
  if(known(data[key])&&!accepted.includes(data[key]))gaps.push(label+': '+String(data[key]).toLowerCase()+'; review documented circumstances');
 };
 const requireNotification=(key,timeKey=key+' time')=>{
  need(key);
  if(data[key]==='Notified')need(timeKey);
  if(data[key]===NOT_REQUIRED)gaps.push(key+' marked not required; review the selected pathway and policy basis');
 };
 if(kind===POLICY_VARIANCE){
  for(const key of ['Situation','Action status','Medical control status'])need(key);
  need('Brief factual account / rationale','Specific variance and rationale');
  need('Policy / protocol and section');
  const extraordinary=data.Situation==='Physician-directed extraordinary care';
  const unfulfilled=data.Situation==='Order cannot be carried out';
  const actual=actualActionStatuses.includes(data['Action status']);
  if(['Advice received','Specific order received'].includes(data['Medical control status'])||extraordinary||unfulfilled){
   for(const key of ['Ordering / consulting physician','Exact order / advice received','Order / advice time'])need(key);
  }
  if(extraordinary){
   for(const key of ['Not addressed elsewhere in protocols','Best interest of patient agreement','Provider capability','Scope / credential verification'])need(key);
   concern('Not addressed elsewhere in protocols',['Physician and provider agreed']);
   concern('Best interest of patient agreement',['Physician and provider agreed']);
   concern('Provider capability',['Provider confirmed capability']);
   concern('Scope / credential verification',['Within verified scope']);
   if(known(data['Medical control status'])&&data['Medical control status']!=='Specific order received')gaps.push('A specific extraordinary-care order is not documented');
  }
  if(unfulfilled){
   need('Reason order could not be carried out');
   requireNotification('Ordering physician notified of unfulfilled order','Unfulfilled order notification time');
  }
  if(actual)for(const key of ['Actual action time','Acting clinician / role','Action actually taken','Patient response / observed findings'])need(key);
  // Extraordinary-care reporting is triggered by actual care, not merely
  // opening a proposed-action sheet. An unfulfilled order has its own pathway.
  if((extraordinary&&actual)||unfulfilled){
   requireNotification('Provider OEMSTS notification');
   for(const key of ['Care record made available to OEMSTS','QI referral status'])need(key);
   if(extraordinary&&actual)requireNotification('Physician OEMSTS notification');
   for(const key of ['Care record made available to OEMSTS','QI referral status'])if(data[key]===NOT_REQUIRED)gaps.push(key+' marked not required; review the selected pathway and policy basis');
  }
  if(data['Care record made available to OEMSTS']==='Completed in official system')need('Care record availability time');
  if(data['Protocol deviation form status']==='Completed in official system')need('Official report / submission reference');
  if(data['QI referral status']==='Completed in official system')need('QI referral / follow-up reference');
  if(data['Supervisor notification']==='Notified')need('Supervisor / contact');
 }else{
  need('Medication / product');need('Waste status');
  const completed=data['Waste status']==='Completed',noRemainder=data['Waste status']==='No remainder to waste';
  const volume=controlledVolumeCheck(data);
  for(const key of VOLUME_FIELDS)if(known(data[key])&&!volumeDecimal(data[key]))gaps.push(key+' needs a finite nonnegative decimal value');
  if(completed||noRemainder){
   for(const key of ['Administering provider',...VOLUME_FIELDS,'ePCR administration documentation','Approved controlled-substance tracking entry'])need(key);
  }
  if(completed){
   for(const key of ['Witness presence','Witness name','Witness role','Volume comparison result','Vial presented to witness','Remainder drawn or syringe volume compared in person','Actual waste time','Waste location / disposal device','Transfer of care time','Approved medication disposal container','Witness signature in ePCR'])need(key);
   concern('Witness presence',['In person / face-to-face']);
   concern('Volume comparison result',['Both parties agree']);
   concern('Vial presented to witness',['Confirmed']);
   concern('Remainder drawn or syringe volume compared in person',['Confirmed']);
   concern('Approved medication disposal container',['Used']);
   if(data['Witness role']==='Other / requires verification')gaps.push('Witness role requires verification');
   const waste=Date.parse(data['Actual waste time']),transfer=Date.parse(data['Transfer of care time']),clear=Date.parse(data['Facility clear time']);
   if(Number.isFinite(waste)&&((Number.isFinite(transfer)&&waste<transfer)||(Number.isFinite(clear)&&waste>clear))){
    gaps.push('Recorded waste time falls outside transfer-of-care / facility-clear times; review documented circumstances');
    need('Timing / transaction exceptions');
   }
  }
  if(['Pending','Not completed','Unknown'].includes(data['Waste status']))gaps.push('Waste status: '+data['Waste status'].toLowerCase());
  if(noRemainder&&volumeDecimal(data['Remaining / waste volume (mL)'])?.integer>0n)gaps.push('No remainder is selected but a nonzero remaining / waste volume is recorded');
  if(volumeDecimal(data['Other accounted volume (mL)'])?.integer>0n)need('Other volume / reconciliation explanation');
  if(volume&&!volume.balanced)gaps.push('Entered volume difference: '+volume.differenceText+' mL; review recorded quantities');
  if(data['Volume comparison result']==='Discrepancy identified'||data['Waste status']==='Stopped because of concern'||(volume&&!volume.balanced)){
   for(const key of ['Brief factual account / concern','Transaction response','Clinical department review','Operations department review'])need(key);
   requireNotification('Operations supervisor notification');
   for(const key of ['Medical Director notification','Clinical Manager notification','Operations Manager notification'])requireNotification(key);
  }
  if(data['Operations supervisor notification']==='Notified')need('Operations supervisor / contact');
  if(data['ePCR administration documentation']==='Completed in official system'||data['Witness signature in ePCR']==='Recorded in ePCR')need('ePCR reference');
  if(data['Approved controlled-substance tracking entry']==='Completed in official system')need('Tracking transaction reference');
  if(['Clinical department review','Operations department review'].some(key=>data[key]==='Completed in official system'))need('Official incident report reference');
 }
 for(const [key,value] of Object.entries(data)){
  if(/notification|referral|official|tracking entry|witness signature|made available|department review|deviation form|ePCR administration documentation/i.test(key)&&pendingFollowup.includes(value))gaps.push(key+': '+value.toLowerCase());
  if(/notification$/.test(key)&&value==='Notified')need(key+' time');
  if(value===NOT_REQUIRED)need('Follow-up exception / policy basis');
 }
 if(['Verification pending','Unable to verify'].includes(data['Current policy verification']))gaps.push('Current policy verification: '+data['Current policy verification'].toLowerCase());
 return [...new Set(gaps)];
}

function volumeDecimal(value){
 if(!known(value)||!['string','number'].includes(typeof value))return null;
 let raw=String(value).trim();
 // Imported numeric values may stringify with an exponent; expand their own
 // decimal representation. Typed exponent syntax remains an incomplete input.
 if(typeof value==='number'){
  if(!Number.isFinite(value)||value<0)return null;
  if(raw.includes('e')){
   const [coefficient,power]=raw.split('e'),[whole,fraction='']=coefficient.split('.'),digits=whole+fraction,point=whole.length+Number(power);
   raw=point<=0?'0.'+'0'.repeat(-point)+digits:point>=digits.length?digits+'0'.repeat(point-digits.length):digits.slice(0,point)+'.'+digits.slice(point);
  }
 }
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))return null;
 const n=Number(raw);
 if(!Number.isFinite(n)||(n===0&&/[1-9]/.test(raw)))return null;
 const [whole,fraction='']=raw.split('.');
 return {integer:BigInt((whole||'0')+fraction),scale:fraction.length};
}

// Four explicitly entered volumes in mL are required, including an explicit 0
// for other accounted volume when none exists. Decimal arithmetic avoids
// rounding a small difference to zero. A balance never proves witnessed waste.
export function controlledVolumeCheck(data={}){
 const values=VOLUME_FIELDS.map(key=>volumeDecimal(data[key]));
 if(values.some(value=>!value))return null;
 const scale=Math.max(...values.map(value=>value.scale));
 const units=values.map(value=>value.integer*10n**BigInt(scale-value.scale));
 const result=units[0]-units[1]-units[2]-units[3],negative=result<0n;
 let digits=(negative?-result:result).toString().padStart(scale+1,'0');
 let differenceText=scale?digits.slice(0,-scale)+'.'+digits.slice(-scale):digits;
 if(scale)differenceText=differenceText.replace(/\.?0+$/,'');
 if(negative)differenceText='-'+differenceText;
 const difference=Number(differenceText);
 if(!Number.isFinite(difference)||(result!==0n&&difference===0))return null;
 return {difference,differenceText,balanced:result===0n,unit:'mL'};
}

// Local to the triggering control. Never change a record, verify a role or send a report.
export function agencyNoticeHTML(key,data={}){
 let message='';
 if(key==='role'){
  switch(data['Witness role']){
   case 'On-duty operations supervisor':
   case 'Other / requires verification':
    message='A title alone cannot establish eligibility. Check both credentials for leftover unit-dose waste under SNHD \u00a7 1200.500 and the two-employee rule in GMR p. 10.';
    break;
   case 'Receiving hospital RN':
    message='An RN credential alone does not establish GMR employee participation. Verify two employees and both signatures under GMR p. 10, plus SNHD \u00a7 1200.500.';
    break;
  }
 }
 if(key==='presence'&&data['Witness presence']==='Not in person')message='The undated local copy (p. 3) describes in-person witnessing. Check current policy. This entry cannot witness waste.';
 const volume=key==='volumes'?controlledVolumeCheck(data):null;
 const stopped=key==='stopped'&&data['Waste status']==='Stopped because of concern';
 const discrepancy=key==='comparison'&&data['Volume comparison result']==='Discrepancy identified';
 if(stopped||discrepancy||(volume&&!volume.balanced)){
  const prefix=volume?'Entered volumes differ by '+esc(volume.differenceText)+' mL. Check the figures. ':'';
  message=prefix+'Report count or record discrepancies to the on-duty supervisor immediately (GMR p. 10). This app sends nothing.';
 }
 return message?'<p class="agency-urgent">'+message+'</p>':'';
}
export function policyReviewHTML(kind,data={}){
 if(!policySheetTypes.includes(kind))return '';
 const gaps=policyDocumentationGaps(kind,data),volume=kind===CONTROLLED_RECONCILIATION?controlledVolumeCheck(data):null;
 return `<section class="policy-review" aria-label="Documentation follow-up"><strong>Documentation follow-up</strong><p>${gaps.length?`${gaps.length} item${gaps.length===1?'':'s'} to review. Entries can be saved while information is pending.`:'No contextual gaps detected. Current policy, credentials and official reporting remain unverified. This is a documentation check, not authorization or submission.'}</p>${gaps.length?`<ul>${gaps.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:''}${volume?`<p class="policy-volume-check">Entered volume arithmetic: ${volume.balanced?'balances':'difference '+esc(volume.differenceText)+' mL'}. This does not confirm witnessed reconciliation.</p>`:''}</section>`;
}

export function policyGuidanceHTML(kind){
 if(kind===POLICY_VARIANCE)return `<details class="policy-source-guide"><summary>Policy pathway &amp; sources</summary><p>Document the circumstances, actual direction and care, and follow-up. Saving this sheet grants no exception and does not expand scope.</p><p>The SNHD July 1, 2026 foreword (p. 5) describes rare physician-directed extraordinary care to maintain life: physician and provider agreement that the situation is not covered elsewhere and the order serves the patient, plus provider capability. It calls for immediate provider and physician OEMSTS notification, care-record availability immediately after the call, and QI review. Orders that cannot be carried out also require the reason, time, physician notification, OEMSTS notification and record review.</p><p>Agency source reviewed: MedicWest Clinical Policy and Procedure Manual, effective April 6, 2015; PDF pp. 13–14, 20–23, 37–38, 44–48, 55. Its dated criteria are not automated here. Confirm the agency version that applies.</p><a href="${POLICY_SOURCE_LINKS.protocols}" target="_blank" rel="noopener noreferrer">SNHD foreword · online</a><a href="${POLICY_SOURCE_LINKS.current}" target="_blank" rel="noopener noreferrer">Current protocol index · online</a><a href="${POLICY_SOURCE_LINKS.deviation}" target="_blank" rel="noopener noreferrer">Official deviation form · online</a><p>Record follow-up in the approved agency systems. This app does not contact a physician or submit a report.</p></details>`;
 if(kind===CONTROLLED_RECONCILIATION)return `<details class="policy-source-guide"><summary>Waste / discrepancy policy &amp; sources</summary><p>Record a transaction that occurred in person. A typed witness name does not provide a signature or digital witnessing.</p><p>The undated AMR / MedicWest copy, pp. 1–4, describes face-to-face comparison of the vial and volumes between handoff and facility clearance, an approved disposal device, an ePCR witness signature and a tracking entry. Verify the current procedure. A job title alone cannot establish witness eligibility. Check SNHD § 1200.500 and the GMR Code, p. 10, in Agency review.</p><p>The GMR Code calls for immediate notification of the on-duty supervisor for count or record discrepancies. Verify the current local escalation chain and joint clinical and operations review process.</p><p>No effective date is visible in the supplied policy. Record the verified agency version. This worksheet does not replace the official ePCR, signature, tracking system or incident report.</p></details>`;
 return '';
}

export function policyContextSeed(event,run={}){
 const seed={};if(run['Run name / number'])seed['Agency / incident reference']=String(run['Run name / number']);
 if(!event?.id)return seed;
 seed['Linked records']=[event.id];
 if(event.type==='Medication'){
  seed.Context='Medication';
  const name=event.data?.Drug==='Other'?event.data?.['Other drug / fluid']:event.data?.Drug;
  if(name)seed['Medication / product']=String(name);
 }else if(event.type==='Treatment worksheet')seed.Context='Procedure';
 return seed;
}
