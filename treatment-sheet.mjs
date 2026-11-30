// Documentation worksheets only. Opening or completing a worksheet does not
// record performed care, an order, a medication administration or a finding.
const textField=(label,extra={})=>({label,type:'text',...extra});
const area=(label,extra={})=>({label,type:'textarea',wide:true,...extra});
const numberField=(label,extra={})=>({label,type:'number',min:0,...extra});
const select=(label,options,extra={})=>({label,type:'select',options:['',...options],...extra});
const timeField=label=>({label,type:'datetime-local'});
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
    select('Tube position status',['Confirmed by recorded findings','Uncertain','Incorrect position identified','Not assessed']),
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
    ...careFields('Care time'),textField('Clinical problem / goal'),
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
    ...careFields('Care time'),textField('Note title'),
    select('Note category',['Observation','Clinical reasoning','Communication','Handoff','Other']),
    area('Clinical note',{rows:8}),area('Follow-up / related events')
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

// Patch only named worksheet controls. Existing event attribution/provenance is
// retained. A cleared optional field is removed; an omitted field is unchanged.
export function normalizeTreatmentWorksheet(kind,patch={},originalData={}, {now=Date.now()}={}){
 const fields=treatmentWorksheetFields(kind);
 if(patch?.Worksheet!==undefined&&patch.Worksheet!==kind)throw Error('The worksheet type cannot change.');
 if(originalData?.Worksheet!==undefined&&originalData.Worksheet!==kind)throw Error('The worksheet type cannot change.');
 const data={...originalData,Worksheet:kind};
 for(const field of fields)if(Object.prototype.hasOwnProperty.call(patch,field.label))data[field.label]=patch[field.label];
 const status=Object.prototype.hasOwnProperty.call(patch,'Worksheet status')?patch['Worksheet status']:originalData['Worksheet status']??'In progress';
 if(!worksheetStatuses.includes(status))throw Error('Choose In progress or Completed for documentation status.');
 data['Worksheet status']=status;
 for(const field of fields){
  const raw=data[field.label];
  if(raw!==undefined&&raw!==null&&!['string','number'].includes(typeof raw))throw Error('Enter a valid '+field.label.toLowerCase()+'.');
  let value=string(raw);
  if(value===''||(field.type==='select'&&value==='Not recorded'&&field.label!=='Care status')){
   if(field.label==='Care status')data[field.label]='Not recorded';else delete data[field.label];
   continue;
  }
  if(field.type==='select'&&!field.options.includes(value))throw Error('Choose a valid '+field.label.toLowerCase()+'.');
  if(field.type==='number'){
   if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))throw Error('Enter a valid '+field.label.toLowerCase()+' or leave it blank.');
   const [whole='',fraction='']=value.split('.');
   const canonical=(whole.replace(/^0+(?=\d)/,'')||'0')+(fraction.replace(/0+$/,'')?'.'+fraction.replace(/0+$/,''):'');
   const n=Number(value);
   if(!Number.isFinite(n)||(field.min!==undefined&&n<field.min)||(field.max!==undefined&&n>field.max)||(field.integer&&canonical.includes('.')))throw Error('Enter a valid '+field.label.toLowerCase()+' or leave it blank.');
   value=canonical;
  }
  if(field.type==='datetime-local')value=enteredTime(value,field.label,Number(now));
  data[field.label]=value;
 }
 return data;
}
export function treatmentWorksheetHasDetails(kind,data={}){
 return treatmentWorksheetFields(kind).some(field=>{
  const value=string(data[field.label]);
  return value!==''&&!(field.type==='select'&&value==='Not recorded');
 });
}

function clockText(clock,time){
 if(time===undefined||time===null||!Number.isFinite(Number(time)))return 'Time not recorded';
 return clock?String(clock(Number(time))):new Date(Number(time)).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
}
function documentationStatus(data){return data?.['Worksheet status']==='Completed'?'Completed':'In progress';}
function statusSlug(status){return status==='Completed'?'completed':'in-progress';}
function worksheetRow(event,clock){
 const kind=event.data.Worksheet,status=documentationStatus(event.data),care=event.data['Care status']||'Not recorded';
 return `<button type="button" class="treatment-resume-card" data-tool="treatment" data-action="open-treatment-sheet" data-kind="${esc(event.id)}" data-worksheet-id="${esc(event.id)}" data-status="${statusSlug(status)}"><span><strong>${esc(kind)}</strong><small>Started ${esc(clockText(clock,event.t))} · Care: ${esc(care)}</small></span><span class="worksheet-state" data-status="${statusSlug(status)}">${status==='Completed'?'Documentation completed':'In progress'}</span><span aria-hidden="true">›</span></button>`;
}
export function treatmentHubHTML({worksheets=[],clock,closed=false}={}){
 const events=worksheets.filter(e=>!e.voided&&treatmentSheetTypes.includes(e.data?.Worksheet)).slice().sort((a,b)=>Number(b.t)-Number(a.t));
 const active=events.filter(e=>documentationStatus(e.data)!=='Completed'),completed=events.filter(e=>documentationStatus(e.data)==='Completed');
 const cards=treatmentSheetTypes.map(kind=>{
  const current=active.find(e=>e.data.Worksheet===kind),disabled=closed&&!current;
  return `<article class="treatment-quick-card" data-tool="treatment"><button type="button" class="treatment-quick-main" data-action="start-treatment-sheet" data-kind="${esc(kind)}" ${disabled?'disabled':''}><strong>${esc(kind)}</strong><span>${current?'Resume worksheet':'Start worksheet'}</span><small>${current?'Started '+esc(clockText(clock,current.t)):esc(definition(kind).description)}</small></button>${current?`<button type="button" class="treatment-quick-new" data-action="new-treatment-sheet" data-kind="${esc(kind)}" aria-label="Start a new ${esc(kind)} worksheet" ${closed?'disabled':''}>New worksheet</button>`:''}</article>`;
 }).join('');
 return `<section class="treatment-hub" data-tool="treatment"><div class="sheet-heading"><div><h1>Treatment</h1><p>Open a worksheet and document care as it happens.</p></div><button type="button" data-action="worksheet-timeline">Timeline</button></div>${closed?'<div class="notice"><p>Encounter closed. Existing worksheets remain available for review.</p><button type="button" data-action="reopen">Reopen encounter</button></div>':''}<div class="treatment-quick-grid">${cards}</div><section class="treatment-sheet-list"><h2>In progress</h2>${active.length?active.map(e=>worksheetRow(e,clock)).join(''):'<p class="muted">No active worksheets. Choose an option to start one.</p>'}</section>${completed.length?`<section class="treatment-sheet-list"><h2>Completed documentation</h2>${completed.map(e=>worksheetRow(e,clock)).join('')}</section>`:''}</section>`;
}

function fieldHTML(field,value,id,disabled){
 const current=value??field.defaultValue??'',common=`id="${esc(id)}" name="${esc(field.label)}" aria-label="${esc(field.label)}" ${disabled?'disabled':''}`;
 let control;
 if(field.type==='select'){
  const options=field.options.includes(String(current))?field.options:[String(current),...field.options];
  control=`<select ${common}>${options.map(option=>`<option value="${esc(option)}" ${String(current)===option?'selected':''}>${esc(option||'Not recorded')}</option>`).join('')}</select>`;
 }else if(field.type==='textarea')control=`<textarea ${common} rows="${field.rows||3}">${esc(current)}</textarea>`;
 else control=`<input ${common} type="${field.type==='number'?'text':field.type}" value="${esc(current)}" ${field.type==='number'?`inputmode="${field.integer?'numeric':'decimal'}"`:field.type==='datetime-local'?'step="0.001"':''}>`;
 return `<label class="worksheet-field ${field.wide?'wide':''} ${field.label==='Care status'?'worksheet-status-field':''}" for="${esc(id)}"><span>${esc(field.label)}</span>${control}${field.hint?`<small>${esc(field.hint)}</small>`:''}</label>`;
}
export function treatmentWorksheetHTML({kind,data={},event={},saveState='',clock}={}){
 const sheet=definition(kind),status=documentationStatus(data),completed=status==='Completed',id=event.id||'';
 const saveLabel=typeof saveState==='string'?saveState:saveState?.message||'';
 const tabs=sheet.sections.map(s=>`<a href="#${treatmentWorksheetSectionId(kind,s.id)}">${esc(s.title)}</a>`).join('');
 const sections=sheet.sections.map(s=>{
  const sectionId=treatmentWorksheetSectionId(kind,s.id);
  return `<section class="worksheet-section" id="${sectionId}"><div class="worksheet-section-heading"><h2>${esc(s.title)}</h2></div><div class="worksheet-field-grid">${s.fields.map((field,index)=>fieldHTML(field,data[field.label],sectionId+'-field-'+index,completed)).join('')}</div></section>`;
 }).join('');
 return `<section class="treatment-worksheet" data-tool="treatment" data-worksheet-id="${esc(id)}" data-status="${statusSlug(status)}"><header class="worksheet-header worksheet-head"><div class="worksheet-heading"><h1>${esc(kind)}</h1><div class="worksheet-meta"><span>Worksheet started ${esc(clockText(clock,event.t))}</span>${data['Worksheet created by']?`<span>Created by ${esc(data['Worksheet created by'])}</span>`:''}<span class="worksheet-state" data-status="${statusSlug(status)}">${completed?'Documentation completed':'In progress'}</span></div><p class="worksheet-save-state" role="status" aria-live="polite">${esc(saveLabel)}</p><p class="worksheet-error notice danger" data-worksheet-error role="alert"></p></div><div class="worksheet-header-actions"><button type="button" data-action="worksheet-timeline" data-kind="${esc(id)}">Timeline</button><button type="button" data-action="worksheet-library" data-kind="${esc(id)}">Treatment</button></div></header><nav class="worksheet-tabs" aria-label="${esc(kind)} worksheet sections">${tabs}</nav><form id="treatment-worksheet-form" autocomplete="off" novalidate data-worksheet-id="${esc(id)}"><input type="hidden" name="Worksheet" value="${esc(kind)}"><input type="hidden" name="Worksheet status" value="${status}">${sections}<footer class="worksheet-actions"><div><strong>${completed?'Documentation completed':'Details may remain incomplete'}</strong><small>Documentation status does not establish that care was performed.</small></div><div class="worksheet-action-buttons">${completed?`<button type="button" class="worksheet-complete" data-action="reopen-treatment-sheet" data-kind="${esc(id)}">Reopen documentation</button>`:`<button type="button" class="worksheet-complete" data-action="finish-treatment-sheet" data-kind="${esc(id)}">Complete documentation</button>`}<button type="button" class="worksheet-remove" data-action="remove-treatment-sheet" data-kind="${esc(id)}">Remove worksheet</button></div></footer></form></section>`;
}
