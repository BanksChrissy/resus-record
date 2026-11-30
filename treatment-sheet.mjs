// Documentation worksheets only. Opening or completing a worksheet does not
// record performed care, an order, a medication administration or a finding.
const textField=(label,extra={})=>({label,type:'text',...extra});
const area=(label,extra={})=>({label,type:'textarea',wide:true,...extra});
const numberField=(label,extra={})=>({label,type:'number',min:0,...extra});
const select=(label,options,extra={})=>({label,type:'select',options:['',...options],...extra});
const timeField=(label,extra={})=>({label,type:'datetime-local',...extra});
const careStatuses=['Not recorded','Planned','In progress','Attempted','Performed','Not performed','Stopped'];
const careFields=(timeLabel='Procedure time')=>[
 {label:'Care status',type:'select',options:careStatuses,defaultValue:'Not recorded',hint:'Actual care, separate from documentation completion.'},
 timeField(timeLabel),textField('Performed by',{hint:'Actual operator or clinician, if known.'}),area('Indication / goal')
];
const responseFields=()=>[
 timeField('Reassessment time'),
 select('Observed response',['Improved','Unchanged','Worsened','Mixed / uncertain','Not assessed']),
 select('Complication status',['None observed','Complication observed','Uncertain','Not assessed']),
 area('Complications / action'),area('Ongoing concerns / next step')
];
const section=(id,title,fields)=>({id,title,fields});

export const treatmentSheetDefinitions={
 'Intubation':{
  description:'Preparation, attempt, confirmation and ventilation.',
  sections:[
   section('preparation','Preparation',[
    ...careFields(),area('Airway assessment / concerns'),textField('Patient position'),
    textField('Preoxygenation method'),numberField('Preoxygenation SpO2 (%)',{max:100}),
    area('Preparation / equipment checks'),area('Hemodynamic preparation'),
    area('Medication event references',{hint:'Medication administrations are recorded separately under Meds.'})
   ]),
   section('attempt','Attempt & device',[
    numberField('Attempt count',{integer:true}),select('Technique',['Direct laryngoscopy','Video laryngoscopy','Flexible endoscopy','Other']),
    textField('Laryngoscope / device'),textField('Blade / size'),textField('Adjunct / technique details'),
    numberField('Tube size (mm ID)'),select('Tube type',['Cuffed','Uncuffed','Other']),
    select('Attempt result',['Tube inserted; confirmation pending','Unsuccessful','Aborted','Other']),area('Attempt details')
   ]),
   section('confirmation','Confirmation',[
    select('Tube position status',['Confirmed by recorded findings','Uncertain','Incorrect position identified','Not assessed'],{quick:false}),
    textField('Confirmation methods'),select('Waveform capnography',['Present','Absent','Uncertain','Not available']),
    numberField('ETCO2 (mm Hg)'),select('Chest rise',['Bilateral','Asymmetric','Absent','Uncertain','Not assessed']),
    select('Breath sounds',['Bilateral','Unilateral / asymmetric','Absent','Uncertain','Not assessed']),
    numberField('Tube depth (cm)'),select('Depth landmark',['Teeth','Lips','Other']),
    textField('Tube securement'),area('Confirmation findings / limitations')
   ]),
   section('ventilation','Ventilation & reassessment',[
    textField('Ventilation mode / device'),numberField('FiO2 (%)',{max:100}),
    numberField('Set ventilation rate (breaths/min)'),numberField('Tidal volume (mL)'),
    numberField('PEEP (cm H2O)'),area('Other ventilator settings'),numberField('SpO2 (%)',{max:100}),
    ...responseFields()
   ])
  ]
 },
 'Oxygen/ventilation':{
  description:'Oxygen support, settings and observed response.',
  sections:[
   section('support','Support',[
    ...careFields('Care time'),select('Support method',['Nasal cannula','Mask oxygen','High-flow nasal oxygen','Bag-mask ventilation','CPAP','Bilevel noninvasive ventilation','Mechanical ventilation','Other']),
    textField('Interface / device'),numberField('Flow (L/min)'),numberField('FiO2 (%)',{max:100}),area('Support details')
   ]),
   section('settings','Ventilation settings',[
    textField('Ventilation mode'),numberField('Set ventilation rate (breaths/min)'),numberField('Tidal volume (mL)'),
    numberField('PEEP / EPAP (cm H2O)'),numberField('Inspiratory pressure / IPAP (cm H2O)'),
    numberField('Pressure support (cm H2O)'),numberField('Inspiratory time (seconds)'),area('Other settings / changes')
   ]),
   section('response','Response & reassessment',[
    numberField('Observed respiratory rate (breaths/min)'),numberField('SpO2 (%)',{max:100}),numberField('ETCO2 (mm Hg)'),
    textField('Work of breathing'),select('Chest rise',['Bilateral','Asymmetric','Absent','Uncertain','Not assessed']),
    textField('Mask seal / leak'),select('Tolerance',['Tolerated','Poorly tolerated','Uncertain','Not assessed']),...responseFields()
   ])
  ]
 },
 'Vascular access':{
  description:'Access site, attempts, patency and reassessment.',
  sections:[
   section('setup','Access setup',[
    ...careFields(),select('Access type',['Peripheral IV','IO','Central venous','Arterial','Other']),
    textField('Site / side'),textField('Device / size'),select('Guidance method',['Landmarks','Ultrasound','Other']),area('Preparation / technique')
   ]),
   section('placement','Placement & patency',[
    numberField('Attempt count',{integer:true}),select('Access result',['Access placed','Unsuccessful','Deferred','Removed','Other']),
    area('Placement / patency findings'),textField('Securement / dressing'),area('Procedure details'),
    area('Infusion / medication event references',{hint:'Reference separately documented fluids or medications.'})
   ]),
   section('reassessment','Reassessment',[
    area('Site reassessment'),...responseFields()
   ])
  ]
 },
 'Procedure':{
  description:'Procedure details, findings and follow-up.',
  sections:[
   section('setup','Procedure setup',[
    ...careFields(),textField('Procedure'),textField('Site / side'),textField('Device / equipment'),area('Preparation / approach')
   ]),
   section('details','Details & findings',[
    numberField('Attempt count',{integer:true}),area('Procedure details'),
    select('Procedure result',['Intended result obtained','Partial result','No result obtained','Uncertain','Not assessed']),
    area('Findings'),textField('Device / record reference'),area('Medication event references')
   ]),
   section('reassessment','Reassessment',responseFields())
  ]
 },
 'Management plan':{
  description:'Clinical goals, planned care and next review.',
  sections:[
   section('goal','Goal & context',[
    ...careFields('Care time').filter(field=>field.label!=='Indication / goal'),textField('Clinical problem / goal'),
    select('Plan status',['Draft','Discussed','Agreed','Revised','Deferred']),area('Reasoning / uncertainty')
   ]),
   section('plan','Planned care',[
    area('Planned care / investigations'),area('Timing / priorities'),area('Constraints / contraindications'),
    area('Alternatives considered'),area('Medication plan / related records',{hint:'A plan here does not create medication orders or administrations.'}),
    textField('Responsible clinician / team'),textField('Next review')
   ]),
   section('handoff','Escalation & follow-up',[
    area('Escalation criteria / plan'),area('Destination / consultation plan'),area('Communication'),area('Follow-up / unresolved items')
   ])
  ]
 },
 'Note':{
  description:'A focused clinical note attached to the timeline.',
  sections:[
   section('note','Clinical note',[
    textField('Note title'),
    select('Note category',['Observation','Clinical reasoning','Communication','Handoff','Other']),
    timeField('Care time'),area('Clinical note',{rows:8}),area('Follow-up / related events')
   ])
  ]
 }
};
export const treatmentSheetTypes=Object.freeze(Object.keys(treatmentSheetDefinitions));
const worksheetStatuses=['In progress','Completed'];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const string=value=>String(value??'').trim();
const slug=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function definition(kind){
 if(!Object.prototype.hasOwnProperty.call(treatmentSheetDefinitions,kind))throw Error('Choose a recognized treatment worksheet.');
 return treatmentSheetDefinitions[kind];
}
export function treatmentWorksheetFields(kind){return definition(kind).sections.flatMap(s=>s.fields);}
export function treatmentWorksheetSectionId(kind,sectionId){definition(kind);return 'worksheet-'+slug(kind)+'-'+sectionId;}

function enteredTime(value,label,now){
 const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
 if(!match)throw Error('Enter a valid '+label.toLowerCase()+' or leave it blank.');
 const date=new Date(value),parts=match.slice(1,7).map(n=>Number(n||0));
 if(!Number.isFinite(date.getTime())||date.getFullYear()!==parts[0]||date.getMonth()+1!==parts[1]||date.getDate()!==parts[2]||date.getHours()!==parts[3]||date.getMinutes()!==parts[4]||date.getSeconds()!==parts[5])throw Error('Enter a valid '+label.toLowerCase()+' or leave it blank.');
 if(date.getTime()>now)throw Error(label+' cannot be in the future.');
 return value;
}

const has=(object,key)=>Object.prototype.hasOwnProperty.call(object||{},key);
const rowKinds=['Attempts','Reassessments'];
const interventionKinds=['Intubation','Oxygen/ventilation','Vascular access','Procedure'];
const attemptKinds=['Intubation','Vascular access','Procedure'];
const rowFieldName=(rowKind,id,label)=>`${rowKind}[${id}][${label}]`;
const rowIdValid=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(id);
const rowSupported=(kind,rowKind)=>rowKind==='Attempts'?attemptKinds.includes(kind):rowKind==='Reassessments'&&interventionKinds.includes(kind);
const rowFields=rowKind=>rowKind==='Attempts'?[
 timeField('Time'),textField('Operator'),textField('Device / technique'),textField('Result'),area('Details')
]:[
 timeField('Time'),textField('Operator',{displayLabel:'Assessed by'}),textField('Device / technique',{displayLabel:'Support / device'}),
 select('Observed response',['Improved','Unchanged','Worsened','Mixed / uncertain','Not assessed']),
 area('Findings / measurements'),area('Next step')
];

export class TreatmentWorksheetValidationError extends Error{
 constructor(issues){
  super(Object.values(issues)[0]||'Review the worksheet fields.');
  this.name='TreatmentWorksheetValidationError';this.field=Object.keys(issues)[0]||'';this.issues={...issues};
 }
}
export function treatmentWorksheetValidationIssues(error){
 if(error?.issues&&typeof error.issues==='object'&&!Array.isArray(error.issues))return Object.fromEntries(Object.entries(error.issues).map(([key,value])=>[key,String(value)]));
 return error?.field?{[error.field]:String(error.message||'Review this field.')} : {};
}
function normalizedField(field,raw,now){
 if(raw!==undefined&&raw!==null&&!['string','number'].includes(typeof raw))throw Error('Enter a valid '+field.label.toLowerCase()+'.');
 let value=string(raw);
 if(value===''||(field.type==='select'&&value==='Not recorded'&&field.label!=='Care status'))return field.label==='Care status'?'Not recorded':undefined;
 if(field.type==='select'&&!field.options.includes(value))throw Error('Choose a valid '+field.label.toLowerCase()+'.');
 if(field.type==='number'){
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))throw Error('Enter a valid '+field.label.toLowerCase()+' or leave it blank.');
  const [whole='',fraction='']=value.split('.');
  const canonical=(whole.replace(/^0+(?=\d)/,'')||'0')+(fraction.replace(/0+$/,'')?'.'+fraction.replace(/0+$/,''):'');
  const n=Number(value);
  if(!Number.isFinite(n)||(field.min!==undefined&&n<field.min)||(field.max!==undefined&&n>field.max)||(field.integer&&canonical.includes('.')))throw Error('Enter a valid '+field.label.toLowerCase()+' or leave it blank.');
  value=canonical;
 }
 return field.type==='datetime-local'?enteredTime(value,field.label,Number(now)):value;
}

// Patch only named worksheet controls. Existing event attribution/provenance is
// retained. A cleared optional field is removed; an omitted field is unchanged.
export function normalizeTreatmentWorksheet(kind,patch={},originalData={}, {now=Date.now()}={}){
 const fields=treatmentWorksheetFields(kind),issues={};
 if(patch?.Worksheet!==undefined&&patch.Worksheet!==kind)issues.Worksheet='The worksheet type cannot change.';
 if(originalData?.Worksheet!==undefined&&originalData.Worksheet!==kind)issues.Worksheet='The worksheet type cannot change.';
 const data={...originalData,Worksheet:kind};
 for(const field of fields)if(Object.prototype.hasOwnProperty.call(patch,field.label))data[field.label]=patch[field.label];
 const status=Object.prototype.hasOwnProperty.call(patch,'Worksheet status')?patch['Worksheet status']:originalData['Worksheet status']??'In progress';
 if(!worksheetStatuses.includes(status))issues['Worksheet status']='Choose In progress or Completed for documentation status.';
 data['Worksheet status']=status;
 for(const field of fields){
  try{const value=normalizedField(field,data[field.label],now);if(value===undefined)delete data[field.label];else data[field.label]=value;}
  catch(error){issues[field.label]=error.message;}
 }
 for(const rowKind of rowKinds){
  if(!rowSupported(kind,rowKind))continue;
  const incoming=has(patch,rowKind)?patch[rowKind]:originalData[rowKind];
  if(incoming===undefined)continue;
  if(!Array.isArray(incoming)){issues[rowKind]='Review the '+rowKind.toLowerCase()+' rows.';continue;}
  const previous=Array.isArray(originalData[rowKind])?originalData[rowKind]:[],seen=new Set();
  data[rowKind]=incoming.map((row,index)=>{
   const id=row?.id,key=rowFieldName(rowKind,id||index,'id');
   if(!row||typeof row!=='object'||Array.isArray(row)||!rowIdValid(id)||seen.has(id)){
    issues[key]='Each '+(rowKind==='Attempts'?'attempt':'reassessment')+' needs a unique row identifier.';return row;
   }
   seen.add(id);
   const prior=previous.find(old=>old?.id===id)||{},result={...prior,id};
   for(const field of rowFields(rowKind)){
    const raw=has(row,field.label)?row[field.label]:prior[field.label];
    try{const value=normalizedField(field,raw,now);if(value===undefined)delete result[field.label];else result[field.label]=value;}
    catch(error){issues[rowFieldName(rowKind,id,field.label)]=error.message;}
   }
   return result;
  });
 }
 if(has(patch,'Linked records')||has(originalData,'Linked records')){
  const links=has(patch,'Linked records')?patch['Linked records']:originalData['Linked records'];
  if(!Array.isArray(links)||links.some(id=>typeof id!=='string'||!id.trim()))issues['Linked records']='Choose valid source records to link.';
  else data['Linked records']=[...new Set(links.map(id=>id.trim()))];
 }
 if(Object.keys(issues).length)throw new TreatmentWorksheetValidationError(issues);
 return data;
}
export function treatmentWorksheetHasDetails(kind,data={}){
 return treatmentWorksheetFields(kind).some(field=>{
  const value=string(data[field.label]);
  return value!==''&&!(field.type==='select'&&value==='Not recorded');
 })||rowKinds.some(rowKind=>Array.isArray(data[rowKind])&&data[rowKind].some(row=>rowFields(rowKind).some(field=>string(row?.[field.label])&&!['Not recorded'].includes(string(row?.[field.label])))))||
  (Array.isArray(data['Linked records'])&&data['Linked records'].length>0)||
  (['Note','Management plan'].includes(kind)&&['Performed by','Indication / goal'].some(key=>string(data[key])));
}

// A row is a documentation container. Adding one supplies only its identity,
// never an actual time, operator, device, result or performed-care assertion.
export function addTreatmentWorksheetRow(kind,data={},rowKind,{id}={}){
 definition(kind);
 if(!rowSupported(kind,rowKind))throw Error('This worksheet does not support that row type.');
 if(!rowIdValid(id))throw Error('Supply a unique worksheet row identifier.');
 const rows=Array.isArray(data[rowKind])?data[rowKind]:[];
 if(rows.some(row=>row?.id===id))throw Error('That worksheet row already exists.');
 return {...data,[rowKind]:[...rows.map(row=>({...row})),{id}]};
}
export function removeTreatmentWorksheetRow(kind,data={},rowKind,rowId){
 definition(kind);
 if(!rowSupported(kind,rowKind))throw Error('This worksheet does not support that row type.');
 return {...data,[rowKind]:(Array.isArray(data[rowKind])?data[rowKind]:[]).filter(row=>row?.id!==rowId).map(row=>({...row}))};
}

// Also accepts FormData/entry iterables for deterministic tests and adapters.
export function readTreatmentWorksheetForm(form){
 const entries=Array.isArray(form)?form:typeof form?.entries==='function'?[...form.entries()]:[...new FormData(form).entries()];
 const data={},rows={Attempts:new Map(),Reassessments:new Map()},present=new Set();let linksPresent=false;
 for(const [name,raw] of entries){
  const value=typeof raw==='string'?raw:String(raw??'');
  if(name==='__linked-records'){linksPresent=true;continue;}
  if(name==='linked-record'){linksPresent=true;(data['Linked records']||=[]).push(value);continue;}
  if(name.startsWith('__rows:')&&rowKinds.includes(name.slice(7))){present.add(name.slice(7));continue;}
  const match=/^(Attempts|Reassessments)\[([^\]]+)\]\[([^\]]+)\]$/.exec(name);
  if(match){
   const [,rowKind,id,key]=match;present.add(rowKind);
   if(!rows[rowKind].has(id))rows[rowKind].set(id,{id});
   if(key!=='id'&&rowFields(rowKind).some(field=>field.label===key))rows[rowKind].get(id)[key]=value;
   continue;
  }
  if(!['__proto__','constructor','prototype'].includes(name))data[name]=value;
 }
 for(const rowKind of present)data[rowKind]=[...rows[rowKind].values()];
 if(linksPresent)data['Linked records']=[...new Set(data['Linked records']||[])];
 return data;
}

export function treatmentWorksheetTimeValue(action,{now=Date.now(),value=''}={}){
 const short=String(action).replace(/^worksheet-time-/,'');
 if(short==='clear')return '';
 if(short==='earlier')return String(value||'');
 if(short!=='now')throw Error('Choose Now, Earlier or Not recorded.');
 const date=new Date(now);if(!Number.isFinite(date.getTime()))throw Error('The current time is unavailable.');
 const pad=(n,width=2)=>String(n).padStart(width,'0');
 return `${pad(date.getFullYear(),4)}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function clockText(clock,time){
 if(time===undefined||time===null||!Number.isFinite(Number(time)))return 'Time not recorded';
 return clock?String(clock(Number(time))):new Date(Number(time)).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
}
function documentationStatus(data){return data?.['Worksheet status']==='Completed'?'Completed':'In progress';}
function statusSlug(status){return status==='Completed'?'completed':'in-progress';}
function worksheetRow(event,clock){
 const data=event.data,kind=data.Worksheet,status=documentationStatus(data),care=data['Care status']||'Not recorded';
 const title=kind==='Note'?data['Note title']:kind==='Procedure'?data.Procedure:kind==='Management plan'?data['Clinical problem / goal']:'';
 const context=kind==='Note'?(data['Note category']||''):kind==='Management plan'?(data['Plan status']||''):'Care: '+care;
 return `<button type="button" class="treatment-resume-card" data-tool="treatment" data-action="open-treatment-sheet" data-kind="${esc(event.id)}" data-worksheet-id="${esc(event.id)}" data-status="${statusSlug(status)}"><span><strong>${esc(title?kind+' · '+title:kind)}</strong><small>Started ${esc(clockText(clock,event.t))}${context?' · '+esc(context):''}</small></span><span class="worksheet-state" data-status="${statusSlug(status)}">${status==='Completed'?'Documentation completed':'In progress'}</span><span aria-hidden="true">›</span></button>`;
}
export function treatmentHubHTML({worksheets=[],clock,closed=false}={}){
 const events=worksheets.filter(e=>!e.voided&&treatmentSheetTypes.includes(e.data?.Worksheet)).slice().sort((a,b)=>Number(b.t)-Number(a.t));
 const active=events.filter(e=>documentationStatus(e.data)!=='Completed'),completed=events.filter(e=>documentationStatus(e.data)==='Completed');
 const cards=treatmentSheetTypes.map(kind=>{
  const current=active.some(e=>e.data.Worksheet===kind);
  return `<article class="treatment-quick-card" data-tool="treatment"><button type="button" class="treatment-quick-main" data-action="${current?'new-treatment-sheet':'start-treatment-sheet'}" data-kind="${esc(kind)}" aria-label="Start a new ${esc(kind)} worksheet" ${closed?'disabled':''}><strong>${esc(kind)}</strong><span>New worksheet</span></button></article>`;
 }).join('');
 return `<section class="treatment-hub" data-tool="treatment"><div class="sheet-heading"><div><h1>Treatment</h1><p>Continue a worksheet or start one for a new intervention.</p></div><button type="button" data-action="worksheet-timeline">Timeline</button></div>${closed?'<div class="notice"><p>Encounter closed. Existing worksheets remain available for review.</p><button type="button" data-action="reopen">Reopen encounter</button></div>':''}<section class="treatment-sheet-list treatment-active-list"><h2>In progress</h2>${active.length?active.map(e=>worksheetRow(e,clock)).join(''):'<p class="muted">No active worksheets.</p>'}</section><section class="treatment-start"><h2>New worksheet</h2><div class="treatment-quick-grid">${cards}</div></section>${completed.length?`<details class="worksheet-more treatment-sheet-list treatment-completed-list"><summary>Completed documentation <span class="worksheet-populated-count">${completed.length}</span></summary>${completed.map(e=>worksheetRow(e,clock)).join('')}</details>`:''}</section>`;
}

const coreFields={
 Intubation:{
  preparation:['Care status','Procedure time','Indication / goal','Preoxygenation method'],
  attempt:['Tube size (mm ID)','Tube type'],
  confirmation:['Tube position status','Waveform capnography','ETCO2 (mm Hg)','Tube depth (cm)'],
  ventilation:['Ventilation mode / device','FiO2 (%)','SpO2 (%)']
 },
 'Oxygen/ventilation':{
  support:['Care status','Care time','Support method','Interface / device'],settings:[],
  response:['SpO2 (%)','Observed respiratory rate (breaths/min)','Work of breathing']
 },
 'Vascular access':{
  setup:['Care status','Procedure time','Access type','Site / side','Device / size'],
  placement:['Access result','Placement / patency findings'],reassessment:[]
 },
 Procedure:{setup:['Procedure','Care status','Procedure time','Site / side'],details:['Procedure result','Findings'],reassessment:[]},
 'Management plan':{
  goal:['Clinical problem / goal','Plan status','Care time'],
  plan:['Planned care / investigations','Timing / priorities','Responsible clinician / team','Next review'],
  handoff:['Escalation criteria / plan','Follow-up / unresolved items']
 },
 Note:{note:['Note title','Note category','Care time','Clinical note']}
};
const legacyFields={
 Intubation:['Attempt count','Attempt result','Attempt details','Reassessment time','Observed response','Ongoing concerns / next step'],
 'Oxygen/ventilation':['Reassessment time','Observed response','Ongoing concerns / next step'],
 'Vascular access':['Attempt count','Reassessment time','Observed response','Ongoing concerns / next step'],
 Procedure:['Attempt count','Reassessment time','Observed response','Ongoing concerns / next step']
};
const supportMethods=treatmentSheetDefinitions['Oxygen/ventilation'].sections[0].fields.find(f=>f.label==='Support method').options.filter(Boolean);
const oxygenFields={
 'Flow (L/min)':['Nasal cannula','Mask oxygen','High-flow nasal oxygen','Bag-mask ventilation','Other'],
 'FiO2 (%)':supportMethods,
 'Ventilation mode':['Bilevel noninvasive ventilation','Mechanical ventilation','Other'],
 'Set ventilation rate (breaths/min)':['Bag-mask ventilation','Bilevel noninvasive ventilation','Mechanical ventilation','Other'],
 'Tidal volume (mL)':['Mechanical ventilation','Other'],
 'PEEP / EPAP (cm H2O)':['Bag-mask ventilation','CPAP','Bilevel noninvasive ventilation','Mechanical ventilation','Other'],
 'Inspiratory pressure / IPAP (cm H2O)':['Bilevel noninvasive ventilation','Mechanical ventilation','Other'],
 'Pressure support (cm H2O)':['Mechanical ventilation','Other'],
 'Inspiratory time (seconds)':['Mechanical ventilation','Other']
};
function populated(value){return value!==undefined&&value!==null&&string(value)!==''&&string(value)!=='Not recorded';}
function populatedLabel(count){return count?`${count} entered`:'Optional';}
function fieldHTML(field,value,id,disabled,{name=field.label,issues={},adaptiveMethods}={}){
 const current=value??field.defaultValue??'',label=field.displayLabel||field.label,error=issues[name]||'';
 const common=`id="${esc(id)}" name="${esc(name)}" aria-label="${esc(label)}" aria-invalid="${error?'true':'false'}" aria-describedby="${esc(id)}-error${field.hint?' '+esc(id)+'-hint':''}" ${disabled?'disabled':''}`;
 let control;
 if(field.type==='select'){
  const options=field.options.includes(String(current))?field.options:[String(current),...field.options];
  const choices=field.options.filter(option=>option&&option!=='Not recorded');
  if(field.quick!==false&&choices.length<=4){
   control=`<input ${common} type="hidden" value="${esc(current)}" data-worksheet-choice><div class="worksheet-choice-group" role="group" aria-label="${esc(label)}">${choices.map(option=>`<button type="button" data-action="worksheet-choice" data-field="${esc(name)}" data-value="${esc(option)}" aria-pressed="${String(current)===option}" ${disabled?'disabled':''}>${esc(option)}</button>`).join('')}</div><button type="button" class="worksheet-choice-clear" data-action="worksheet-choice" data-field="${esc(name)}" data-value="" aria-pressed="${!populated(current)}" ${disabled?'disabled':''}>Not recorded</button>${current&&!field.options.includes(String(current))?`<small class="worksheet-invalid-value">Entered value: ${esc(current)}</small>`:''}`;
  }else control=`<select ${common}>${options.map(option=>`<option value="${esc(option)}" ${String(current)===option?'selected':''}>${esc(option||'Not recorded')}</option>`).join('')}</select>`;
 }else if(field.type==='textarea')control=`<textarea ${common} rows="${field.rows||3}">${esc(current)}</textarea>`;
 else{
  control=`<input ${common} type="${field.type==='number'?'text':field.type}" value="${esc(current)}" ${field.type==='number'?`inputmode="${field.integer?'numeric':'decimal'}"`:field.type==='datetime-local'?'step="0.001"':''}>`;
  if(field.type==='datetime-local')control=`<div class="worksheet-time-control">${control}<div class="worksheet-time-actions" role="group" aria-label="Set ${esc(label.toLowerCase())}">${[['now','Now'],['earlier','Earlier'],['clear','Not recorded']].map(([action,title])=>`<button type="button" data-action="worksheet-time-${action}" data-field="${esc(name)}" ${disabled?'disabled':''}>${title}</button>`).join('')}</div></div>`;
 }
 return `<div class="worksheet-field ${field.wide?'wide':''} ${field.label==='Care status'?'worksheet-status-field':''}" data-field="${esc(name)}"${adaptiveMethods?` data-support-methods="${esc(JSON.stringify(adaptiveMethods))}"`:''}><label for="${esc(id)}">${esc(label)}</label>${control}${field.hint?`<small id="${esc(id)}-hint">${esc(field.hint)}</small>`:''}<p class="worksheet-field-error" id="${esc(id)}-error" data-field-error="${esc(name)}" role="alert">${esc(error)}</p></div>`;
}

function moreFieldsHTML(fields,{kind,data,sectionId,completed,issues,label='Additional details',legacy=false,adaptive=false}={}){
 if(!fields.length&&!adaptive)return '';
 const count=fields.filter(field=>populated(data[field.label])).length,errors=fields.some(field=>issues[field.label]);
 return `<details class="worksheet-more${legacy?' worksheet-legacy-details':''}" ${errors?'open':''}${!fields.length?' hidden':''}><summary>${esc(label)} <span class="worksheet-populated-count" data-populated-count>${populatedLabel(count)}</span></summary>${legacy?'<p class="muted">Earlier single-entry fields are retained. Add new attempts or reassessments below.</p>':''}<div class="worksheet-field-grid" ${adaptive?'data-additional-fields':''}>${fields.map(field=>fieldHTML(field,data[field.label],sectionId+'-'+slug(field.label),completed,{issues,adaptiveMethods:kind==='Oxygen/ventilation'?oxygenFields[field.label]:undefined})).join('')}</div></details>`;
}
function repeatRowsHTML(kind,rowKind,data,event,completed,issues){
 if(!rowSupported(kind,rowKind))return '';
 const rows=Array.isArray(data[rowKind])?data[rowKind]:[],attempt=rowKind==='Attempts',title=attempt?'Attempts':'Reassessments',singular=attempt?'Attempt':'Reassessment';
 const core=attempt?['Time','Result']:['Time','Observed response','Findings / measurements'];
 const rowHTML=rows.map((row,index)=>{
  const id=String(row?.id||'invalid-'+index),prefix='worksheet-'+slug(kind)+'-'+rowKind.toLowerCase()+'-'+slug(id),fields=rowFields(rowKind);
  const renderField=field=>fieldHTML(field,row?.[field.label],prefix+'-'+slug(field.label),completed,{name:rowFieldName(rowKind,id,field.label),issues});
  const extra=fields.filter(field=>!core.includes(field.label)),count=extra.filter(field=>populated(row?.[field.label])).length;
  return `<fieldset class="worksheet-repeat-row ${attempt?'worksheet-attempt':'worksheet-reassessment'}" data-worksheet-row data-row-kind="${rowKind}" data-row-id="${esc(id)}"><legend>${singular} ${index+1}</legend><input type="hidden" name="${esc(rowFieldName(rowKind,id,'id'))}" value="${esc(id)}"><div class="worksheet-row-head"><span>${esc(row?.Result||row?.['Observed response']||'Result not recorded')}</span><button type="button" class="worksheet-row-remove" data-action="remove-treatment-row" data-kind="${esc(event.id)}" data-row-kind="${rowKind}" data-row-id="${esc(id)}" aria-label="Remove ${singular.toLowerCase()} ${index+1}" ${completed?'disabled':''}>Remove row</button></div><div class="worksheet-field-grid">${fields.filter(field=>core.includes(field.label)).map(renderField).join('')}</div><details class="worksheet-more" ${extra.some(field=>issues[rowFieldName(rowKind,id,field.label)])?'open':''}><summary>${attempt?'Operator, device & details':'Assessor, support & next step'} <span class="worksheet-populated-count" data-populated-count>${populatedLabel(count)}</span></summary><div class="worksheet-field-grid">${extra.map(renderField).join('')}</div></details></fieldset>`;
 }).join('');
 return `<div class="worksheet-repeat-list" data-row-list="${rowKind}"><div class="worksheet-section-heading"><h3>${title}</h3><button type="button" data-action="${attempt?'add-treatment-attempt':'add-treatment-reassessment'}" data-kind="${esc(event.id)}" data-row-kind="${rowKind}" ${completed?'disabled':''}>+ Add ${singular.toLowerCase()}</button></div><input type="hidden" name="__rows:${rowKind}" value="1"><p class="worksheet-field-error" data-field-error="${rowKind}" role="alert">${esc(issues[rowKind]||'')}</p>${rowHTML||`<p class="muted">No ${title.toLowerCase()} documented here.</p>`}</div>`;
}
function recordLabel(record){
 const data=record?.data||{};
 if(record?.type==='Medication')return data.Drug==='Other'?(data['Other drug / fluid']||'Other medication / fluid'):(data.Drug||'Medication');
 if(record?.type==='Lab / investigation')return data['Test / investigation']||'Investigation';
 if(record?.type==='Treatment worksheet')return data['Note title']||data.Procedure||data.Worksheet||'Treatment worksheet';
 return record?.type||'Record';
}
function recordDetail(record){
 const data=record?.data||{};
 if(record?.type==='Medication')return !data.Status||data.Status==='Not entered'?'Status not recorded':data.Status;
 if(record?.type==='Vitals')return ['Heart rate (beats/min)','SpO2 (%)','Blood pressure (mm Hg)'].filter(key=>populated(data[key])).map(key=>`${key}: ${data[key]}`).join(' · ')||'Open recorded measurements';
 if(record?.type==='Lab / investigation')return data['Investigation status']||data['Test status']||(populated(data.Result)?'Result recorded':'Result not recorded');
 return data.Response||'';
}
function recordLinkRow(record,id,checked,completed,clock,{checkbox=true}={}){
 const name=record?recordLabel(record):'Source no longer available',detail=record?recordDetail(record):'The link is retained; no values were copied.';
 return `<div class="worksheet-linked-row" data-linked-record="${esc(id)}">${checkbox?`<label><input type="checkbox" name="linked-record" value="${esc(id)}" ${checked?'checked':''} ${completed?'disabled':''}><span><strong>${esc(name)}</strong><small>${record?esc(clockText(clock,record.t))+' · ':''}${esc(detail)}</small></span></label>`:`<span><strong>${esc(name)}</strong><small>${record?esc(clockText(clock,record.t))+' · ':''}${esc(detail)}</small></span>`}${record?`<button type="button" data-action="open-linked-record" data-kind="${esc(id)}" aria-label="Open source record: ${esc(name)}">Open source</button>`:''}</div>`;
}
export function treatmentLinkedRecordChoicesHTML({records=[],currentRecord='',selected=[],query='',completed=false,clock,limit=40}={}){
 const sources=records.filter(record=>record&&record.id!==currentRecord&&!record.voided&&record.type!=='Correction'),byId=new Map(sources.map(record=>[record.id,record]));
 const chosen=[...new Set(Array.isArray(selected)?selected:[])],needle=string(query).toLocaleLowerCase();
 const matches=sources.filter(record=>['Medication','Vitals','Lab / investigation'].includes(record.type)&&!chosen.includes(record.id)&&(!needle||[recordLabel(record),recordDetail(record),record.type,clockText(clock,record.t)].join(' ').toLocaleLowerCase().includes(needle))).sort((a,b)=>Number(b.t)-Number(a.t));
 const maximum=Math.max(1,Math.floor(Number(limit)||40)),recent=matches.slice(0,maximum);
 return chosen.map(id=>recordLinkRow(byId.get(id),id,true,completed,clock)).join('')+recent.map(record=>recordLinkRow(record,record.id,false,completed,clock)).join('')+(!chosen.length&&!recent.length?'<p class="muted">No matching source records.</p>':'')+(matches.length>maximum?`<p class="muted">Showing ${maximum} of ${matches.length} ${needle?'matching':'recent'} records. Search to narrow the list; linked records stay selected.</p>`:'');
}
function linkedRecordsHTML(kind,data,event,records,completed,clock,issues){
 const sources=records.filter(record=>record&&record.id!==event.id&&!record.voided&&record.type!=='Correction'),byId=new Map(sources.map(record=>[record.id,record]));
 const linked=Array.isArray(data['Linked records'])?[...new Set(data['Linked records'])]:[];
 const available=sources.filter(record=>['Medication','Vitals','Lab / investigation'].includes(record.type)&&!linked.includes(record.id));
 const responses=sources.filter(record=>Array.isArray(record.data?.['Linked records'])&&record.data['Linked records'].includes(event.id)&&!linked.includes(record.id));
 return `<section class="worksheet-section worksheet-links" id="${treatmentWorksheetSectionId(kind,'links')}"><div class="worksheet-section-heading"><h2>Linked records</h2>${interventionKinds.includes(kind)?`<button type="button" data-action="reassess-treatment-sheet" data-kind="${esc(event.id)}">Reassess this intervention</button>`:''}</div><p class="muted">Source records keep their own time and values.</p><input type="hidden" name="__linked-records" value="1"><p class="worksheet-field-error" data-field-error="Linked records" role="alert">${esc(issues['Linked records']||'')}</p>${linked.map(id=>recordLinkRow(byId.get(id),id,true,completed,clock,{checkbox:false})).join('')}${!linked.length?'<p class="muted">No source records linked.</p>':''}<details class="worksheet-more worksheet-record-picker"><summary>Link medication, vitals or investigation <span class="worksheet-populated-count">${linked.length} linked · ${available.length} available</span></summary><label class="worksheet-link-search"><span>Find a source record</span><input type="search" placeholder="Medication, measurement or test" aria-label="Find a source record" data-link-search data-current-record="${esc(event.id)}" data-link-scope="treatment"></label><div data-link-choices data-current-record="${esc(event.id)}" data-link-scope="treatment">${treatmentLinkedRecordChoicesHTML({records:sources,currentRecord:event.id,selected:linked,completed,clock})}</div></details>${responses.length?`<div class="worksheet-linked-responses"><h3>Related observations & records</h3>${responses.map(record=>recordLinkRow(record,record.id,false,completed,clock,{checkbox:false})).join('')}</div>`:''}</section>`;
}

// Update the active form in place: preserve focus, unsaved raw text and every
// hidden value while showing only settings relevant to an explicitly selected device.
export function updateTreatmentWorksheetControls(form,{issues={}}={}){
 if(!form?.querySelectorAll)return;
 const controls=[...form.querySelectorAll('input[name],select[name],textarea[name]')];
 const valueOf=name=>controls.find(control=>control.name===name)?.value??'';
 for(const button of form.querySelectorAll('[data-action="worksheet-choice"]'))button.setAttribute('aria-pressed',String(String(valueOf(button.dataset.field))===button.dataset.value));
 if(form.dataset?.worksheetKind==='Oxygen/ventilation'){
  const method=valueOf('Support method');
  for(const hint of form.querySelectorAll('[data-support-hint]'))hint.hidden=Boolean(method);
  for(const wrapper of form.querySelectorAll('[data-support-methods]')){
   const section=wrapper.closest('.worksheet-section'),methods=JSON.parse(wrapper.dataset.supportMethods||'[]');
   const target=section?.querySelector(methods.includes(method)?'[data-core-fields]':'[data-additional-fields]');
   if(target&&wrapper.parentElement!==target)target.append(wrapper);
  }
 }
 for(const control of controls){
  control.setAttribute('aria-invalid',String(Boolean(issues[control.name])));
  if(issues[control.name]){let parent=control.parentElement;while(parent&&parent!==form){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}}
 }
 for(const target of form.querySelectorAll('[data-field-error]'))target.textContent=issues[target.dataset.fieldError]||'';
 for(const disclosure of form.querySelectorAll('.worksheet-more')){
  const counter=disclosure.querySelector('[data-populated-count]');if(!counter)continue;
  const fields=[...disclosure.querySelectorAll('input[name],select[name],textarea[name]')].filter(control=>control.type!=='checkbox'&&control.closest('.worksheet-more')===disclosure);
  const count=fields.filter(control=>populated(control.value)).length;
  counter.textContent=populatedLabel(count);
  const adaptive=disclosure.querySelector('[data-additional-fields]');if(adaptive)disclosure.hidden=!adaptive.children.length;
 }
}

export function treatmentWorksheetHTML({kind,data={},event={},saveState='',clock,records=[],issues={}}={}){
 const sheet=definition(kind),status=documentationStatus(data),completed=status==='Completed',id=event.id||'';
 const saveLabel=typeof saveState==='string'?saveState:saveState?.message||'';
 const tabs=sheet.sections.map(s=>`<a href="#${treatmentWorksheetSectionId(kind,s.id)}">${esc(s.title)}</a>`).join('')+`<a href="#${treatmentWorksheetSectionId(kind,'links')}">Linked records</a>`;
 const sections=sheet.sections.map(s=>{
  const sectionId=treatmentWorksheetSectionId(kind,s.id),legacy=s.fields.filter(field=>(legacyFields[kind]||[]).includes(field.label));
  const regular=s.fields.filter(field=>!legacy.includes(field)),adaptive=kind==='Oxygen/ventilation'&&['support','settings'].includes(s.id);
  const core=regular.filter(field=>kind==='Oxygen/ventilation'&&oxygenFields[field.label]?oxygenFields[field.label].includes(data['Support method']):(coreFields[kind]?.[s.id]||[]).includes(field.label));
  const additional=regular.filter(field=>!core.includes(field));
  const legacyPresent=legacy.some(field=>populated(data[field.label]));
  const attemptSection=(kind==='Intubation'&&s.id==='attempt')||(kind==='Vascular access'&&s.id==='placement')||(kind==='Procedure'&&s.id==='details');
  const reassessmentSection=(kind==='Intubation'&&s.id==='ventilation')||(kind==='Oxygen/ventilation'&&s.id==='response')||(['Vascular access','Procedure'].includes(kind)&&s.id==='reassessment');
  return `<section class="worksheet-section" id="${sectionId}"><div class="worksheet-section-heading"><h2>${esc(s.title)}</h2></div>${adaptive&&s.id==='settings'&&!data['Support method']?'<p class="muted" data-support-hint>Choose a support method to show its settings. Other settings remain under Additional details.</p>':''}<div class="worksheet-field-grid" ${adaptive?'data-core-fields':''}>${core.map(field=>fieldHTML(field,data[field.label],sectionId+'-'+slug(field.label),completed,{issues,adaptiveMethods:adaptive?oxygenFields[field.label]:undefined})).join('')}</div>${moreFieldsHTML(additional,{kind,data,sectionId,completed,issues,adaptive})}${legacyPresent?moreFieldsHTML(legacy,{kind,data,sectionId:sectionId+'-earlier',completed,issues,label:'Earlier single-entry details',legacy:true}):''}${attemptSection?repeatRowsHTML(kind,'Attempts',data,event,completed,issues):''}${reassessmentSection?repeatRowsHTML(kind,'Reassessments',data,event,completed,issues):''}</section>`;
 }).join('');
 return `<section class="treatment-worksheet" data-tool="treatment" data-worksheet-id="${esc(id)}" data-status="${statusSlug(status)}"><header class="worksheet-header worksheet-head"><div class="worksheet-heading"><h1>${esc(kind)}</h1><div class="worksheet-meta"><span>Worksheet started ${esc(clockText(clock,event.t))}</span><span class="worksheet-state" data-status="${statusSlug(status)}">${completed?'Documentation completed':'In progress'}</span></div><p class="worksheet-error notice danger" data-worksheet-error role="alert"></p></div><div class="worksheet-header-actions"><button type="button" data-action="worksheet-timeline" data-kind="${esc(id)}">Timeline</button><button type="button" data-action="worksheet-library" data-kind="${esc(id)}">Treatment</button></div></header><nav class="worksheet-tabs" aria-label="${esc(kind)} worksheet sections">${tabs}</nav><form id="treatment-worksheet-form" autocomplete="off" novalidate data-worksheet-id="${esc(id)}" data-worksheet-kind="${esc(kind)}"><input type="hidden" name="Worksheet" value="${esc(kind)}"><input type="hidden" name="Worksheet status" value="${status}">${sections}${linkedRecordsHTML(kind,data,event,records,completed,clock,issues)}<details class="worksheet-options"><summary>Worksheet details</summary><dl><dt>Worksheet started</dt><dd>${esc(clockText(clock,event.t))}</dd>${data['Worksheet created by']?`<dt>Created by</dt><dd>${esc(data['Worksheet created by'])}</dd>`:''}<dt>Documentation</dt><dd>${status}</dd></dl><p class="muted">${kind==='Note'?'Completing this note closes documentation only.':'Documentation status does not establish that care was performed.'}</p><button type="button" class="worksheet-remove" data-action="remove-treatment-sheet" data-kind="${esc(id)}">Remove worksheet</button></details><footer class="worksheet-actions worksheet-save-footer"><p class="worksheet-save-state" role="status" aria-live="polite">${esc(saveLabel)}</p><div class="worksheet-action-buttons">${completed?`<button type="button" class="worksheet-complete" data-action="reopen-treatment-sheet" data-kind="${esc(id)}">Reopen documentation</button>`:`<button type="button" class="worksheet-complete" data-action="finish-treatment-sheet" data-kind="${esc(id)}">Complete documentation</button>`}</div></footer></form></section>`;
}
