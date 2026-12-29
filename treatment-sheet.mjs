// Documentation worksheets only. Opening or completing a worksheet does not
// record performed care, an order, a medication administration or a finding.
import {assessmentToolForType} from './assessment-tools.mjs';
import {treatmentChoiceControlHTML,updateTreatmentChoiceControls} from './treatment-controls.mjs';
import {extraTreatmentSheetDefinitions,treatmentQuickOptions,treatmentQuickFieldLabels} from './treatment-catalogue.mjs';
import {operationsSheetDefinitions,operationsSheetTypes} from './operations-catalogue.mjs';
import {agencyWorksheetButton} from './agency-guide.mjs';
import {policySheetDefinitions,policySheetTypes,policyGuidanceHTML,policyReviewHTML,agencyNoticeHTML} from './policy-variance.mjs';
import {ecgLeadFields,isECGLeadField,ecgLeadPickerHTML,updateECGLeadPickers} from './ecg-lead-picker.mjs';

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
const followupFields=()=>[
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
 },
 'Needle decompression':{
  alias:'Chest dart',
  description:'Needle chest decompression, side, attempts and response.',
  sections:[
   section('setup','Needle decompression',[
    ...careFields(),area('Assessment / indication findings'),area('Preparation / checks')
   ]),
   section('attempts','Needle attempts',[]),
   section('reassessment','Response & reassessment',[
    select('Recurrence of concerning findings',['Observed','Not observed','Uncertain','Not assessed']),
    area('Catheter reassessment'),...followupFields()
   ])
  ]
 },
 'Defibrillation':{
  description:'Each delivery, actual energy, rhythm and response.',
  sections:[
   section('setup','Context & preparation',[
    ...careFields(),area('Rhythm / clinical context'),area('Preparation / safety checks')
   ]),
   section('deliveries','Deliveries',[]),
   section('reassessment','Response & reassessment',followupFields())
  ]
 },
 'Synchronized cardioversion':{
  description:'Each synchronized delivery, energy and response.',
  sections:[
   section('setup','Context & preparation',[
    ...careFields(),area('Rhythm / clinical context'),area('Preparation / safety checks'),
    area('Medication event references',{hint:'Link separately recorded medications below.'})
   ]),
   section('deliveries','Deliveries',[]),
   section('reassessment','Response & reassessment',followupFields())
  ]
 },
 'Transcutaneous pacing':{
  description:'Settings, electrical capture and perfusion evidence.',
  sections:[
   section('setup','Pacing context',[
    ...careFields('Care time'),textField('Device / pads'),
    area('Preparation / checks'),area('Medication event references',{hint:'Link separately recorded medications below.'})
   ]),
   section('observations','Pacing observations',[]),
   section('reassessment','Response & reassessment',followupFields())
  ]
 },
 '12-lead ECG':{
  description:'Acquisition, interpretation, review and transmission.',
  sections:[
   section('setup','ECG context',[
    ...careFields(),area('Symptoms / acquisition context'),textField('Device / service')
   ]),
   section('recordings','ECG recordings',[]),
   section('followup','Communication & follow-up',[
    area('Communication / action'),area('Ongoing concerns / next step')
   ])
  ]
 },
 'Supraglottic airway':{
  description:'Device, insertion attempts and ventilation findings.',
  sections:[
   section('setup','Airway preparation',[
    ...careFields(),area('Airway assessment / concerns'),textField('Patient position'),
    textField('Preoxygenation method'),area('Preparation / checks'),area('Medication event references')
   ]),
   section('attempts','Insertion attempts',[]),
   section('confirmation','Position & ventilation',[
    select('Position / ventilation status',['Confirmed by recorded findings','Uncertain','Incorrect position identified','Not assessed'],{quick:false}),
    textField('Confirmation methods'),select('Waveform capnography',['Present','Absent','Uncertain','Not available']),
    numberField('ETCO2 (mm Hg)'),textField('Seal / leak'),textField('Securement'),
    numberField('Cuff volume (mL)',{hint:'Actual volume only, when applicable to the recorded device.'}),
    area('Confirmation findings / limitations')
   ]),
   section('reassessment','Ventilation & reassessment',[
    textField('Ventilation mode / device'),numberField('SpO2 (%)',{max:100}),
    select('Tolerance',['Tolerated','Poorly tolerated','Uncertain','Not assessed']),
    area('Displacement / device reassessment'),...followupFields()
   ])
  ]
 },
 'Hemorrhage control':{
  description:'Methods, application times and observed bleeding.',
  sections:[
   section('setup','Bleeding context',[
    ...careFields('Care time'),area('Injury / bleeding findings'),area('Preparation / checks')
   ]),
   section('applications','Methods & applications',[]),
   section('reassessment','Bleeding & reassessment',[
    area('Continued / recurrent bleeding'),...followupFields()
   ])
  ]
 },
 'Splinting / stabilization':{
  description:'Site, device and neurovascular findings before / after.',
  sections:[
   section('setup','Injury & device',[
    ...careFields(),textField('Site / side'),textField('Splint / stabilization type'),textField('Device / material'),
    area('Injury / alignment / skin findings'),area('Preparation / approach')
   ]),
   section('before','Before application',[
    timeField('Pre-application assessment time'),area('Distal pulse / perfusion before'),
    area('Sensation before'),area('Motor findings before'),area('Pain / tolerance before')
   ]),
   section('application','Application & adjustment',[
    timeField('Application time'),area('Placement / technique'),textField('Securement'),
    timeField('Adjustment time'),area('Adjustment details'),timeField('Removal time'),area('Removal reason / findings')
   ]),
   section('after','After application & reassessment',[
    timeField('Post-application assessment time'),area('Distal pulse / perfusion after'),
    area('Sensation after'),area('Motor findings after'),area('Pain / tolerance after'),...followupFields()
   ])
  ]
 }
};

Object.assign(treatmentSheetDefinitions,extraTreatmentSheetDefinitions,operationsSheetDefinitions,policySheetDefinitions);

// These are documentation choices, not treatment defaults. Existing scalar keys
// and any custom wording stay compatible with drafts, the audit log and exports.
const one=choices=>({choices,choiceMode:'single'});
const many=choices=>({choices,choiceMode:'multiple'});
const presets=values=>({presets:values,hint:'Tap the actual value or enter another. No value is selected automatically.'});
const positionChoices=one(['Supine','Head-elevated','Ramped','Sniffing position','Cervical precautions']);
const preoxygenationChoices=many(['Nasal cannula','Non-rebreather mask','Bag-mask ventilation','Bag-mask with PEEP','Noninvasive ventilation','High-flow nasal oxygen','Apneic oxygenation']);
const airwayPreparationChoices=many(['Suction checked','Oxygen available','Bag-mask checked','Laryngoscope checked','Tube / cuff checked','Backup airway ready','Capnography ready','Monitoring applied']);
const confirmationChoices=many(['Waveform capnography','Direct visualization','Bilateral chest rise','Bilateral breath sounds','Ultrasound','Chest X-ray']);
const ventilationChoices=one(['Bag-mask ventilation','Bag-mask with PEEP','Volume control','Pressure control','SIMV','Pressure support','PRVC']);
const padDeviceChoices=one(['LIFEPAK 15','LIFEPAK 20','LIFEPAK 35','ZOLL X Series','ZOLL R Series','Philips monitor']);
const padPositionChoices=one(['Anterolateral','Anteroposterior']);
const safetyChoices=many(['Pads applied','Pad contact checked','Patient / team clear','Oxygen source clear','Monitoring reviewed']);
const postRhythmChoices=one(['Sinus rhythm','Sinus tachycardia','Sinus bradycardia','Atrial fibrillation','Atrial flutter','VT','VF','Asystole','PEA','Paced rhythm','Uncertain']);
const commonTreatmentChoices={
 'Patient position':positionChoices,'Preoxygenation method':preoxygenationChoices,
 'Airway assessment / concerns':many(['Limited mouth opening','Limited neck movement','Blood / vomit','Secretions','Trauma / anatomic concern']),
 'Preparation / equipment checks':airwayPreparationChoices,
 'Hemodynamic preparation':many(['Blood pressure reviewed','Vascular access checked','Fluid plan reviewed','Vasoactive plan reviewed','Monitoring applied']),
 'Laryngoscope / device':one(['Direct laryngoscope','Video: standard geometry','Video: hyperangulated','Flexible endoscope']),
 'Blade / size':one(['Macintosh 2','Macintosh 3','Macintosh 4','Miller 0','Miller 1','Miller 2','Miller 3']),
 'Adjunct / technique details':many(['Bougie','Stylet','External laryngeal manipulation','Suction','Magill forceps']),
 'Tube size (mm ID)':presets(['3','3.5','4','4.5','5','5.5','6','6.5','7','7.5','8','8.5']),
 'Confirmation methods':confirmationChoices,
 'Tube securement':one(['Commercial tube holder','Tape','Ties']),
 'Ventilation mode / device':ventilationChoices,'Ventilation mode':ventilationChoices,
 'Device / pads':padDeviceChoices,'Pad position':padPositionChoices,
 'Energy actually delivered (J)':presets(['50','70','100','120','150','200','300','360']),
 'Rate (beats/min)':presets(['50','60','70','80','90','100']),
 'Output (mA)':presets(['20','40','60','80','100','120','140','160']),
 'Post-delivery rhythm':postRhythmChoices,
 'Pulse / response':one(['Pulse palpable','No palpable pulse','Pulse uncertain']),
 'Mechanical capture / perfusion evidence':many(['Pulse matches pacing rate','Blood pressure obtained','Pleth waveform matches pacing','Perfusion reassessed']),
 'Work of breathing':one(['Normal effort','Increased effort','Reduced effort','Apnea','Uncertain']),
 'Mask seal / leak':one(['Good seal','Leak present','Intermittent leak','Uncertain']),
 'Seal / leak':one(['Good seal','Leak present','Intermittent leak','Uncertain']),
 'Securement':one(['Commercial holder','Tape','Ties','Dressing']),
 'Quality limitations':many(['Motion artifact','Baseline wander','Poor electrode contact','Electrical interference','Incomplete leads']),
 'Complications / action':many(['Hypoxemia','Hypotension','Bleeding','Equipment issue','Displacement','Escalated for assistance'])
};
const specificTreatmentChoices={
 Intubation:{
  'Indication / goal':many(['Airway protection','Ventilatory failure','Oxygenation failure','Cardiac arrest','Anticipated deterioration']),
  'Device / technique':one(['Direct laryngoscopy','Video laryngoscopy','Flexible endoscopy']),
  Result:one(['Tube inserted; confirmation pending','Unsuccessful','Aborted'])
 },
 'Supraglottic airway':{
  'Indication / goal':many(['Ventilation support','Oxygenation support','Cardiac arrest','Rescue airway']),
  'Preparation / checks':airwayPreparationChoices,
  'Device / technique':one(['i-gel','King LT','Laryngeal mask airway','LMA Supreme','Air-Q']),
  'Device size':one(['1','1.5','2','2.5','3','4','5']),Result:one(['Inserted; confirmation pending','Unsuccessful','Aborted'])
 },
 Defibrillation:{
  'Indication / goal':one(['Ventricular fibrillation','Pulseless ventricular tachycardia','Refractory shockable rhythm']),
  'Rhythm / clinical context':one(['VF','Pulseless VT','Uncertain']),
  'Preparation / safety checks':safetyChoices,'Pre-delivery rhythm':one(['VF','Pulseless VT','Uncertain'])
 },
 'Synchronized cardioversion':{
  'Indication / goal':one(['Tachyarrhythmia with instability','Planned cardioversion']),
  'Rhythm / clinical context':one(['SVT','Atrial fibrillation','Atrial flutter','VT with pulse','Uncertain']),
  'Preparation / safety checks':many([...safetyChoices.choices,'Synchronization markers checked']),
  'Pre-delivery rhythm':one(['SVT','Atrial fibrillation','Atrial flutter','VT with pulse','Uncertain'])
 },
 'Transcutaneous pacing':{
  'Indication / goal':one(['Bradycardia with poor perfusion','High-grade AV block','Backup pacing']),
  'Preparation / checks':safetyChoices
 },
 'Oxygen/ventilation':{
  'Indication / goal':many(['Hypoxemia','Increased work of breathing','Hypoventilation','Apnea','Ventilation support']),
  'Interface / device':one(['Nasal cannula','Simple mask','Non-rebreather mask','Bag-mask','NIV mask','Endotracheal tube','Supraglottic airway'])
 },
 'Needle decompression':{
  Site:one(['2nd ICS, midclavicular','4th ICS, anterior axillary','5th ICS, anterior axillary','5th ICS, midaxillary']),
  Result:one(['Catheter placed','Unsuccessful','Aborted']),
  'Catheter securement':one(['Tape','Dressing','Commercial securement'])
 }
};
function treatmentFieldShortcuts(kind,fields){return fields.map(field=>({...field,...commonTreatmentChoices[field.label],...specificTreatmentChoices[kind]?.[field.label]}));}
for(const [kind,sheet] of Object.entries(treatmentSheetDefinitions))for(const part of sheet.sections)part.fields=treatmentFieldShortcuts(kind,part.fields);
export const operationsWorksheetTypes=Object.freeze([...operationsSheetTypes,...policySheetTypes]);
export const clinicalWorksheetTypes=Object.freeze(Object.keys(treatmentSheetDefinitions));
export const treatmentSheetTypes=Object.freeze(clinicalWorksheetTypes.filter(kind=>!operationsWorksheetTypes.includes(kind)));
export const treatmentSheetCategories=Object.freeze([
 {id:'cardiac',label:'Cardiac',types:['Defibrillation','Synchronized cardioversion','Transcutaneous pacing','12-lead ECG','Vagal maneuvers']},
 {id:'airway',label:'Airway & breathing',types:['Intubation','Supraglottic airway','Oxygen/ventilation','Noninvasive ventilation','Needle cricothyrotomy','Tracheostomy tube replacement']},
 {id:'trauma',label:'Trauma',types:['Needle decompression','Hemorrhage control','Cervical stabilization','Traction splint','Splinting / stabilization']},
 {id:'access',label:'Access',types:['Vascular access']},
 {id:'other',label:'Other care',types:['Patient restraint','First response evaluate / release','Procedure','Management plan','Note']}
]);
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
const rowKinds=['Attempts','Reassessments','Deliveries','Pacing observations','ECG recordings','Hemorrhage applications','Contact attempts'];
const interventionKinds=['Intubation','Oxygen/ventilation','Vascular access','Procedure','Needle decompression','Defibrillation','Synchronized cardioversion','Transcutaneous pacing','Supraglottic airway','Hemorrhage control','Splinting / stabilization',...Object.keys(extraTreatmentSheetDefinitions)];
const rowFieldName=(rowKind,id,label)=>`${rowKind}[${id}][${label}]`;
const rowIdValid=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(id);
const genericAttemptFields=()=>[
 timeField('Time'),textField('Operator'),textField('Device / technique'),textField('Result'),area('Details')
];
const reassessmentFields=()=>[
 timeField('Time'),textField('Operator',{displayLabel:'Assessed by'}),textField('Device / technique',{displayLabel:'Support / device'}),
 select('Observed response',['Improved','Unchanged','Worsened','Mixed / uncertain','Not assessed']),
 area('Findings / measurements'),area('Next step')
];
const attemptSections={Intubation:'attempt','Vascular access':'placement',Procedure:'details','Needle decompression':'attempts','Supraglottic airway':'attempts'};
const reassessmentSections={Intubation:'ventilation','Oxygen/ventilation':'response','Vascular access':'reassessment',Procedure:'reassessment','Needle decompression':'reassessment',Defibrillation:'reassessment','Synchronized cardioversion':'reassessment','Transcutaneous pacing':'reassessment','Supraglottic airway':'reassessment','Hemorrhage control':'reassessment','Splinting / stabilization':'after'};
const sideField=()=>select('Side',['Left','Right','Midline','Other']);
const responseChoice=()=>select('Observed response',['Improved','Unchanged','Worsened','Mixed / uncertain','Not assessed']);
const captureField=label=>select(label,['Present','Absent','Intermittent','Uncertain','Not assessed']);
function attemptFields(kind){
 if(kind==='Intubation')return [
  timeField('Time'),textField('Operator'),textField('Device / technique',{displayLabel:'Technique'}),textField('Blade / size'),
  textField('Adjunct / technique details'),textField('Result'),area('Details')
 ];
 if(kind==='Needle decompression')return [
  timeField('Time'),sideField(),textField('Site',{hint:'Actual needle insertion site; no site is assumed.'}),
  textField('Device / technique',{displayLabel:'Needle / catheter device'}),textField('Catheter size / length',{hint:'Include gauge and length units for the device used.'}),
  textField('Result'),select('Air release',['Observed','Not observed','Uncertain','Not assessed']),responseChoice(),
  textField('Catheter securement'),textField('Operator'),area('Details')
 ];
 if(kind==='Supraglottic airway')return [
  timeField('Time'),textField('Device / technique',{displayLabel:'Supraglottic device / technique'}),textField('Device size'),
  textField('Result'),area('Position / ventilation findings'),select('Waveform capnography',['Present','Absent','Uncertain','Not available']),
  numberField('ETCO2 (mm Hg)'),textField('Seal / leak'),textField('Securement'),textField('Operator'),area('Details')
 ];
 return genericAttemptFields();
}
function deliveryFields(kind){
 return [
  select('Delivery status',['Delivered','Attempted; not delivered','Not delivered','Uncertain']),timeField('Time',{displayLabel:'Actual delivery time'}),
  numberField('Energy actually delivered (J)',{positive:true,hint:'Actual delivered energy only; leave blank if unknown.'}),
  ...(kind==='Synchronized cardioversion'?[select('Synchronization',['Confirmed before delivery','Not confirmed','Uncertain','Not assessed'],{hint:'Record confirmation for this delivery.'})]:[]),
  textField('Pre-delivery rhythm'),textField('Post-delivery rhythm'),area('Pulse / response'),
  textField('Operator'),textField('Device / pads'),select('Waveform',['Monophasic','Biphasic','Other','Uncertain']),textField('Pad position'),area('Details')
 ];
}
const pacingFields=()=>[
 select('Observation type',['Pacing started','Settings adjusted','Reassessment','Pacing stopped','Uncertain']),timeField('Time'),
 numberField('Rate (beats/min)'),numberField('Output (mA)'),captureField('Electrical capture'),captureField('Mechanical capture'),
 area('Mechanical capture / perfusion evidence',{hint:'Observed pulse, perfusion or other supporting findings.'}),responseChoice(),
 select('Tolerance',['Tolerated','Poorly tolerated','Uncertain','Not assessed']),textField('Operator'),textField('Device / pads'),area('Details')
];
const ecgFields=()=>[
 select('Acquisition status',['Acquired','Attempted; not acquired','Not acquired','Uncertain']),timeField('Acquisition time'),
 select('Lead configuration',['12-lead','Right-sided','Posterior','Other']),textField('Lead configuration details'),
 select('Tracing quality',['Adequate','Limited','Uninterpretable','Not assessed']),area('Quality limitations'),
 area('Machine interpretation',{hint:'Record machine wording separately from clinician interpretation.'}),area('Clinician interpretation'),
 select('Review status',['Reviewed','Pending review','Not reviewed','Uncertain']),textField('Reviewed by'),timeField('Review time'),
 select('Transmission status',['Transmitted','Pending transmission','Transmission failed','Not transmitted','Uncertain']),
 timeField('Transmission time'),textField('Recipient'),area('Receipt / acknowledgement'),
 timeField('Notification time'),textField('Notified clinician / service'),area('Notification details'),
 textField('Tracing / device reference'),textField('Operator'),...ecgLeadFields()
];
const hemorrhageFields=()=>[
 timeField('Time',{displayLabel:'Application time'}),select('Method',['Direct pressure','Wound packing','Hemostatic dressing','Tourniquet','Other']),
 sideField(),textField('Site'),textField('Device / material'),
 timeField('Tourniquet application time',{hint:'Actual application time for this tourniquet, if used.'}),
 area('Bleeding before'),area('Bleeding after'),
 select('Hemostasis observation',['Bleeding controlled','Bleeding reduced; continuing','Bleeding continuing','Uncertain','Not assessed']),
 area('Distal findings',{hint:'Record observed findings; no complication is inferred.'}),textField('Operator'),area('Details')
];

// Row metadata is shared by rendering, form serialization and validation. A row
// never supplies implicit clinical facts; its identity alone is not an attempt.
export function treatmentWorksheetRows(kind){
 const sheet=definition(kind);const rows=[...(sheet.rows||[])];
 if(attemptSections[kind])rows.push({
  key:'Attempts',label:'Attempts',singular:'Attempt',section:attemptSections[kind],fields:attemptFields(kind),
  core:kind==='Needle decompression'?['Time','Side','Site','Device / technique','Result','Air release','Observed response']:kind==='Supraglottic airway'?['Time','Device / technique','Device size','Result']:kind==='Intubation'?['Time','Device / technique','Blade / size','Result']:['Time','Result'],
  detailsLabel:'Operator, device & details',statusKeys:['Result']
 });
 if(['Defibrillation','Synchronized cardioversion'].includes(kind))rows.push({
  key:'Deliveries',label:'Deliveries',singular:'Delivery',section:'deliveries',fields:deliveryFields(kind),
  core:['Delivery status','Time','Energy actually delivered (J)',...(kind==='Synchronized cardioversion'?['Synchronization']:[]),'Pre-delivery rhythm','Post-delivery rhythm','Pulse / response'],
  detailsLabel:'Operator, device & details',statusKeys:['Delivery status']
 });
 if(kind==='Transcutaneous pacing')rows.push({
  key:'Pacing observations',label:'Pacing observations',singular:'Pacing observation',section:'observations',fields:pacingFields(),
  core:['Observation type','Time','Rate (beats/min)','Output (mA)','Electrical capture','Mechanical capture','Mechanical capture / perfusion evidence'],
  detailsLabel:'Response, tolerance & device',statusKeys:['Observation type']
 });
 if(kind==='12-lead ECG')rows.push({
  key:'ECG recordings',label:'ECG recordings',singular:'ECG recording',section:'recordings',fields:ecgFields(),
  core:['Acquisition status','Acquisition time','Lead configuration','Tracing quality','Clinician interpretation','Review status','Transmission status'],
  detailsLabel:'Interpretation, communication & tracing details',statusKeys:['Acquisition status']
 });
 if(kind==='Hemorrhage control')rows.push({
  key:'Hemorrhage applications',label:'Applications',singular:'Application',section:'applications',fields:hemorrhageFields(),
  core:['Time','Method','Side','Site','Device / material','Tourniquet application time','Bleeding after','Hemostasis observation'],
  detailsLabel:'Earlier findings, operator & details',statusKeys:['Method','Hemostasis observation']
 });
 if(reassessmentSections[kind]){
  const fields=reassessmentFields(),core=['Time','Observed response','Findings / measurements'];
  if(kind==='Splinting / stabilization'){
   fields.push(area('Distal pulse / perfusion'),area('Sensation'),area('Motor findings'),area('Alignment / skin findings'),area('Pain / tolerance'));
   core.push('Distal pulse / perfusion','Sensation','Motor findings');
  }
  rows.push({key:'Reassessments',label:'Reassessments',singular:'Reassessment',section:reassessmentSections[kind],fields,core,detailsLabel:'Assessor, support & next step',statusKeys:['Observed response']});
 }
 return rows.map(row=>({...row,fields:treatmentFieldShortcuts(kind,row.fields)}));
}
const rowSupported=(kind,rowKind)=>treatmentWorksheetRows(kind).some(row=>row.key===rowKind);
function rowFields(rowKind,kind){
 if(kind)return treatmentWorksheetRows(kind).find(row=>row.key===rowKind)?.fields||[];
 // Adapters that serialize only a row may omit Worksheet. Use the union of
 // known fields; normalization will still apply the actual worksheet schema.
 const fields=clinicalWorksheetTypes.flatMap(type=>treatmentWorksheetRows(type).filter(row=>row.key===rowKind).flatMap(row=>row.fields));
 return [...new Map(fields.map(field=>[field.label,field])).values()];
}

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
  if(!Number.isFinite(n)||(field.min!==undefined&&n<field.min)||(field.max!==undefined&&n>field.max)||(field.positive&&n<=0)||(field.integer&&canonical.includes('.')))throw Error('Enter a valid '+field.label.toLowerCase()+' or leave it blank.');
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
 for(const schema of treatmentWorksheetRows(kind)){
  const rowKind=schema.key;
  const incoming=has(patch,rowKind)?patch[rowKind]:originalData[rowKind];
  if(incoming===undefined)continue;
  if(!Array.isArray(incoming)){issues[rowKind]='Review the '+rowKind.toLowerCase()+' rows.';continue;}
  const previous=Array.isArray(originalData[rowKind])?originalData[rowKind]:[],seen=new Set();
  data[rowKind]=incoming.map((row,index)=>{
   const id=row?.id,key=rowFieldName(rowKind,id||index,'id');
   if(!row||typeof row!=='object'||Array.isArray(row)||!rowIdValid(id)||seen.has(id)){
    issues[key]='Each '+schema.singular.toLowerCase()+' needs a unique row identifier.';return row;
   }
   seen.add(id);
   const prior=previous.find(old=>old?.id===id)||{},result={...prior,id};
   for(const field of schema.fields){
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
 })||treatmentWorksheetRows(kind).some(schema=>Array.isArray(data[schema.key])&&data[schema.key].some(row=>schema.fields.some(field=>string(row?.[field.label])&&!['Not recorded'].includes(string(row?.[field.label])))))||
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
export function initializeTreatmentWorksheetRows(kind,data={}, {id}={}){
 const primary=treatmentWorksheetRows(kind).find(row=>row.key!=='Reassessments'&&row.quick!==false);
 if(!primary||data[primary.key]?.length)return data;
 return addTreatmentWorksheetRow(kind,data,primary.key,{id});
}
export function removeTreatmentWorksheetRow(kind,data={},rowKind,rowId){
 definition(kind);
 if(!rowSupported(kind,rowKind))throw Error('This worksheet does not support that row type.');
 return {...data,[rowKind]:(Array.isArray(data[rowKind])?data[rowKind]:[]).filter(row=>row?.id!==rowId).map(row=>({...row}))};
}

// Also accepts FormData/entry iterables for deterministic tests and adapters.
export function readTreatmentWorksheetForm(form){
 const entries=Array.isArray(form)?form:typeof form?.entries==='function'?[...form.entries()]:[...new FormData(form).entries()];
 const kind=entries.find(([name])=>name==='Worksheet')?.[1];
 const knownKind=clinicalWorksheetTypes.includes(kind)?kind:undefined;
 const fieldsByRow=new Map(rowKinds.map(key=>[key,new Set(rowFields(key,knownKind).map(field=>field.label))]));
 const data={},rows=Object.fromEntries(rowKinds.map(key=>[key,new Map()])),present=new Set();let linksPresent=false;
 for(const [name,raw] of entries){
  const value=typeof raw==='string'?raw:String(raw??'');
  if(name==='__linked-records'){linksPresent=true;continue;}
  if(name==='linked-record'){linksPresent=true;(data['Linked records']||=[]).push(value);continue;}
  if(name.startsWith('__rows:')&&rowKinds.includes(name.slice(7))){present.add(name.slice(7));continue;}
  const match=/^([^\[\]]+)\[([^\]]+)\]\[([^\]]+)\]$/.exec(name);
  if(match&&rowKinds.includes(match[1])){
   const [,rowKind,id,key]=match;present.add(rowKind);
   if(!rows[rowKind].has(id))rows[rowKind].set(id,{id});
   if(key!=='id'&&fieldsByRow.get(rowKind).has(key))rows[rowKind].get(id)[key]=value;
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
 const categories=treatmentSheetCategories.map(category=>{
  const cards=category.types.map(kind=>{
   const current=active.some(e=>e.data.Worksheet===kind),sheet=definition(kind),option=treatmentQuickOptions.find(option=>option.kind===kind);
   return `<article class="treatment-quick-card" data-tool="treatment" data-category="${category.id}"><button type="button" class="treatment-quick-main" data-action="${current?'new-treatment-sheet':'start-treatment-sheet'}" data-kind="${esc(kind)}" aria-label="Start a new ${esc(kind)} worksheet" ${closed?'disabled':''}><strong>${esc(option?.label||kind)}</strong><span>${esc(option?.aliases?.join(' · ')||sheet.alias||sheet.description)}</span></button></article>`;
  }).join('');
  const actions=treatmentQuickOptions.filter(option=>option.category===category.id&&option.action).map(option=>`<article class="treatment-quick-card" data-tool="meds" data-category="${category.id}"><button type="button" class="treatment-quick-main" data-action="${esc(option.action)}" ${closed?'disabled':''}><strong>${esc(option.label)}</strong><span>Use current patient weight · tap a medication</span></button></article>`).join('');
  return `<section class="treatment-category" id="treatment-category-${category.id}" data-category="${category.id}"><h3>${esc(category.label)}</h3><div class="treatment-quick-grid">${cards}${actions}</div></section>`;
 }).join('');
 const jumps=`<nav class="treatment-category-jumps" aria-label="Procedure categories"><a href="#treatment-in-progress">In progress</a>${treatmentSheetCategories.map(category=>`<a href="#treatment-category-${category.id}">${esc(category.label)}</a>`).join('')}</nav>`;
 return `<section class="treatment-hub" data-tool="treatment"><div class="sheet-heading"><div><h1>Procedures</h1><p>Continue a worksheet or start one for a new intervention.</p></div><button type="button" data-action="worksheet-timeline">Timeline</button></div>${jumps}${closed?'<div class="notice"><p>Encounter closed. Existing worksheets remain available for review.</p><button type="button" data-action="reopen">Reopen encounter</button></div>':''}<section class="treatment-sheet-list treatment-active-list" id="treatment-in-progress"><h2>In progress</h2>${active.length?active.map(e=>worksheetRow(e,clock)).join(''):'<p class="muted">No active worksheets.</p>'}</section><section class="treatment-start"><h2>New worksheet</h2>${categories}</section>${completed.length?`<details class="worksheet-more treatment-sheet-list treatment-completed-list"><summary>Completed documentation <span class="worksheet-populated-count">${completed.length}</span></summary>${completed.map(e=>worksheetRow(e,clock)).join('')}</details>`:''}</section>`;
}

const coreFields={
 Intubation:{
  preparation:['Care status','Procedure time','Indication / goal','Patient position','Preoxygenation method','Preparation / equipment checks'],
  attempt:['Tube size (mm ID)','Tube type'],
  confirmation:['Tube position status','Confirmation methods','Waveform capnography','ETCO2 (mm Hg)','Tube depth (cm)','Depth landmark','Tube securement'],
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
 Note:{note:['Note title','Note category','Care time','Clinical note']},
 'Needle decompression':{setup:['Care status','Procedure time','Indication / goal'],attempts:[],reassessment:['Recurrence of concerning findings','Catheter reassessment']},
 Defibrillation:{setup:['Care status','Procedure time','Indication / goal','Preparation / safety checks'],deliveries:[],reassessment:[]},
 'Synchronized cardioversion':{setup:['Care status','Procedure time','Indication / goal','Preparation / safety checks'],deliveries:[],reassessment:[]},
 'Transcutaneous pacing':{setup:['Care status','Care time','Indication / goal','Device / pads','Preparation / checks'],observations:[],reassessment:[]},
 '12-lead ECG':{setup:['Care status','Procedure time','Indication / goal'],recordings:[],followup:['Communication / action','Ongoing concerns / next step']},
 'Supraglottic airway':{
  setup:['Care status','Procedure time','Indication / goal','Patient position','Preoxygenation method'],attempts:[],
  confirmation:['Position / ventilation status','Confirmation methods','Waveform capnography','ETCO2 (mm Hg)','Seal / leak'],
  reassessment:['Ventilation mode / device','SpO2 (%)','Tolerance']
 },
 'Hemorrhage control':{setup:['Care status','Care time','Injury / bleeding findings'],applications:[],reassessment:['Continued / recurrent bleeding']},
 'Splinting / stabilization':{
  setup:['Care status','Procedure time','Site / side','Splint / stabilization type','Device / material'],
  before:['Pre-application assessment time','Distal pulse / perfusion before','Sensation before','Motor findings before'],
  application:['Application time','Placement / technique'],
  after:['Post-application assessment time','Distal pulse / perfusion after','Sensation after','Motor findings after']
 }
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
function fieldHTML(field,value,id,disabled,{name=field.label,issues={},adaptiveMethods,data}={}){
 const current=value??field.defaultValue??'',label=field.displayLabel||field.label,error=issues[name]||'';
 const common=`id="${esc(id)}" name="${esc(name)}" aria-label="${esc(label)}" aria-invalid="${error?'true':'false'}" aria-describedby="${esc(id)}-error${field.hint?' '+esc(id)+'-hint':''}" ${disabled?'disabled':''}`;
 let control;
 if(field.choices?.length||field.presets?.length)control=treatmentChoiceControlHTML(field,current,{id,name,disabled,error});
 else if(field.type==='select'){
  const options=field.options.includes(String(current))?field.options:[String(current),...field.options];
  const choices=field.options.filter(option=>option&&option!=='Not recorded');
  if(field.quick!==false&&choices.length<=8){
   control=`<input ${common} type="hidden" value="${esc(current)}" data-worksheet-choice><div class="worksheet-choice-group" role="group" aria-label="${esc(label)}">${choices.map(option=>`<button type="button" data-action="worksheet-choice" data-field="${esc(name)}" data-value="${esc(option)}" aria-pressed="${String(current)===option}" ${disabled?'disabled':''}>${esc(option)}</button>`).join('')}</div><button type="button" class="worksheet-choice-clear" data-action="worksheet-choice" data-field="${esc(name)}" data-value="" aria-pressed="${!populated(current)}" ${disabled?'disabled':''}>Not recorded</button>${current&&!field.options.includes(String(current))?`<small class="worksheet-invalid-value">Entered value: ${esc(current)}</small>`:''}`;
  }else control=`<select ${common}>${options.map(option=>`<option value="${esc(option)}" ${String(current)===option?'selected':''}>${esc(option||'Not recorded')}</option>`).join('')}</select>`;
 }else if(field.type==='textarea')control=`<textarea ${common} rows="${field.rows||3}">${esc(current)}</textarea>`;
 else{
  control=`<input ${common} type="${field.type==='number'?'text':field.type}" value="${esc(current)}" ${field.type==='number'?`inputmode="${field.integer?'numeric':'decimal'}"`:field.type==='datetime-local'?'step="0.001"':''}>`;
  if(field.type==='datetime-local')control=`<div class="worksheet-time-control">${control}<div class="worksheet-time-actions" role="group" aria-label="Set ${esc(label.toLowerCase())}">${[['now','Now'],['earlier','Earlier'],['clear','Not recorded']].map(([action,title])=>`<button type="button" data-action="worksheet-time-${action}" data-field="${esc(name)}" ${disabled?'disabled':''}>${title}</button>`).join('')}</div></div>`;
 }
 return `<div class="worksheet-field ${field.wide?'wide':''} ${field.label==='Care status'?'worksheet-status-field':''}" data-field="${esc(name)}"${adaptiveMethods?` data-support-methods="${esc(JSON.stringify(adaptiveMethods))}"`:''}><label for="${esc(id)}">${esc(label)}</label>${control}${field.hint?`<small id="${esc(id)}-hint">${esc(field.hint)}</small>`:''}<p class="worksheet-field-error" id="${esc(id)}-error" data-field-error="${esc(name)}" role="alert">${esc(error)}</p>${field.agencyNotice?`<div role="status" data-agency-concern="${field.agencyNotice}">${agencyNoticeHTML(field.agencyNotice,data)}</div>`:''}</div>`;
}

function moreFieldsHTML(fields,{kind,data,sectionId,completed,issues,label='Additional details',legacy=false,adaptive=false}={}){
 if(!fields.length&&!adaptive)return '';
 const count=fields.filter(field=>populated(data[field.label])).length,errors=fields.some(field=>issues[field.label]);
 return `<details class="worksheet-more${legacy?' worksheet-legacy-details':''}" ${errors?'open':''}${!fields.length?' hidden':''}><summary>${esc(label)} <span class="worksheet-populated-count" data-populated-count>${populatedLabel(count)}</span></summary>${legacy?'<p class="muted">Earlier single-entry fields are retained. Add new attempts or reassessments below.</p>':''}<div class="worksheet-field-grid" ${adaptive?'data-additional-fields':''}>${fields.map(field=>fieldHTML(field,data[field.label],sectionId+'-'+slug(field.label),completed,{issues,data,adaptiveMethods:kind==='Oxygen/ventilation'?oxygenFields[field.label]:undefined})).join('')}</div></details>`;
}
const quickRowFields={
 Intubation:{Attempts:['Device / technique','Result']},
 'Needle decompression':{Attempts:['Side','Site','Result','Observed response']},
 'Supraglottic airway':{Attempts:['Device / technique','Device size','Result']},
 'Defibrillation':{Deliveries:['Delivery status','Time','Energy actually delivered (J)','Pre-delivery rhythm']},
 'Synchronized cardioversion':{Deliveries:['Delivery status','Time','Energy actually delivered (J)','Synchronization','Pre-delivery rhythm']},
 'Transcutaneous pacing':{'Pacing observations':['Observation type','Rate (beats/min)','Output (mA)','Electrical capture','Mechanical capture']},
 '12-lead ECG':{'ECG recordings':['Acquisition status','Acquisition time','Transmission status']},
 'Hemorrhage control':{'Hemorrhage applications':['Method','Side','Site','Tourniquet application time','Hemostasis observation']}
};
function repeatRowsHTML(kind,rowKind,data,event,completed,issues,{quick=false}={}){
 const schema=treatmentWorksheetRows(kind).find(row=>row.key===rowKind);if(!schema)return '';
 const rows=Array.isArray(data[rowKind])?data[rowKind]:[],{label:title,singular}=schema;
 const core=quick?(quickRowFields[kind]?.[rowKind]||schema.core):schema.core,fields=schema.fields.filter(field=>!isECGLeadField(field));
 const rowHTML=rows.map((row,index)=>{
  const id=String(row?.id||'invalid-'+index),prefix='worksheet-'+slug(kind)+'-'+slug(rowKind)+'-'+slug(id);
  const renderField=field=>fieldHTML(field,row?.[field.label],prefix+'-'+slug(field.label),completed,{name:rowFieldName(rowKind,id,field.label),issues});
  const extra=fields.filter(field=>!core.includes(field.label)),count=extra.filter(field=>populated(row?.[field.label])).length;
  const enteredStatus=(schema.statusKeys||[]).map(key=>row?.[key]).filter(populated).join(' · ');
  return `<fieldset class="worksheet-repeat-row worksheet-${slug(singular)}" data-worksheet-row data-row-kind="${esc(rowKind)}" data-row-id="${esc(id)}"><legend>${esc(singular)} ${index+1}</legend><input type="hidden" name="${esc(rowFieldName(rowKind,id,'id'))}" value="${esc(id)}"><div class="worksheet-row-head"><span>${esc(enteredStatus||'Details not recorded')}</span><button type="button" class="worksheet-row-remove" data-action="remove-treatment-row" data-kind="${esc(event.id)}" data-row-kind="${esc(rowKind)}" data-row-id="${esc(id)}" aria-label="Remove ${esc(singular.toLowerCase())} ${index+1}" ${completed?'disabled':''}>Remove row</button></div><div class="worksheet-field-grid">${fields.filter(field=>core.includes(field.label)).map(renderField).join('')}</div>${rowKind==='ECG recordings'?ecgLeadPickerHTML({row,rowId:id,prefix,disabled:completed}):''}${extra.length?`<details class="worksheet-more" ${extra.some(field=>issues[rowFieldName(rowKind,id,field.label)])?'open':''}><summary>${esc(schema.detailsLabel||'Additional details')} <span class="worksheet-populated-count" data-populated-count>${populatedLabel(count)}</span></summary><div class="worksheet-field-grid">${extra.map(renderField).join('')}</div></details>`:''}</fieldset>`;
 }).join('');
 const action=rowKind==='Attempts'?'add-treatment-attempt':rowKind==='Reassessments'?'add-treatment-reassessment':'add-treatment-row';
 return `<div class="worksheet-repeat-list" data-row-list="${esc(rowKind)}"><div class="worksheet-section-heading"><h3>${esc(title)}</h3><button type="button" data-action="${action}" data-kind="${esc(event.id)}" data-row-kind="${esc(rowKind)}" ${completed?'disabled':''}>+ Add ${esc(singular.toLowerCase())}</button></div><input type="hidden" name="__rows:${esc(rowKind)}" value="1"><p class="worksheet-field-error" data-field-error="${esc(rowKind)}" role="alert">${esc(issues[rowKind]||'')}</p>${rowHTML||`<p class="muted">No ${esc(title.toLowerCase())} documented here.</p>`}</div>`;
}
function recordLabel(record){
 const data=record?.data||{};
 if(record?.type==='Medication')return data.Drug==='Other'?(data['Other drug / fluid']||'Other medication / fluid'):(data.Drug||'Medication');
 if(record?.type==='Lab / investigation')return data['Test / investigation']||'Investigation';
 if(['Treatment worksheet','Operations worksheet'].includes(record?.type))return data['Note title']||data.Procedure||data.Worksheet||'Treatment worksheet';
 const tool=assessmentToolForType(record?.type);if(tool)return tool.label+' assessment';
 return record?.type||'Record';
}
function recordDetail(record){
 const data=record?.data||{};
 if(record?.type==='Medication')return !data.Status||data.Status==='Not entered'?'Status not recorded':data.Status;
 if(record?.type==='Vitals')return ['Heart rate (beats/min)','SpO2 (%)','Blood pressure (mm Hg)'].filter(key=>populated(data[key])).map(key=>`${key}: ${data[key]}`).join(' · ')||'Open recorded measurements';
 if(record?.type==='Lab / investigation')return data['Investigation status']||data['Test status']||(populated(data.Result)?'Result recorded':'Result not recorded');
 if(record?.type==='Operations worksheet')return 'Documentation: '+documentationStatus(data);
 if(record?.type==='Treatment worksheet')return 'Care: '+(data['Care status']||'Not recorded')+' · Documentation: '+documentationStatus(data);
 if(assessmentToolForType(record?.type))return data['Assessment completion']||'Open recorded assessment';
 return data.Response||'';
}
const linkableRecord=record=>['Medication','Vitals','Lab / investigation','Clinical reassessment'].includes(record?.type)||Boolean(assessmentToolForType(record?.type))||(['Treatment worksheet','Operations worksheet'].includes(record?.type)&&clinicalWorksheetTypes.includes(record.data?.Worksheet));
function recordLinkRow(record,id,checked,completed,clock,{checkbox=true}={}){
 const name=record?recordLabel(record):'Source no longer available',detail=record?recordDetail(record):'The link is retained; no values were copied.';
 return `<div class="worksheet-linked-row" data-linked-record="${esc(id)}">${checkbox?`<label><input type="checkbox" name="linked-record" value="${esc(id)}" ${checked?'checked':''} ${completed?'disabled':''}><span><strong>${esc(name)}</strong><small>${record?esc(clockText(clock,record.t))+' · ':''}${esc(detail)}</small></span></label>`:`<span><strong>${esc(name)}</strong><small>${record?esc(clockText(clock,record.t))+' · ':''}${esc(detail)}</small></span>`}${record?`<button type="button" data-action="open-linked-record" data-kind="${esc(id)}" aria-label="Open source record: ${esc(name)}">Open source</button>`:''}</div>`;
}
export function treatmentLinkedRecordChoicesHTML({records=[],currentRecord='',selected=[],query='',completed=false,clock,limit=40}={}){
 const sources=records.filter(record=>record&&record.id!==currentRecord&&!record.voided&&record.type!=='Correction'),byId=new Map(sources.map(record=>[record.id,record]));
 const chosen=[...new Set(Array.isArray(selected)?selected:[])],needle=string(query).toLocaleLowerCase();
 const matches=sources.filter(record=>linkableRecord(record)&&!chosen.includes(record.id)&&(!needle||[recordLabel(record),recordDetail(record),record.type,clockText(clock,record.t)].join(' ').toLocaleLowerCase().includes(needle))).sort((a,b)=>Number(b.t)-Number(a.t));
 const maximum=Math.max(1,Math.floor(Number(limit)||40)),recent=matches.slice(0,maximum);
 return chosen.map(id=>recordLinkRow(byId.get(id),id,true,completed,clock)).join('')+recent.map(record=>recordLinkRow(record,record.id,false,completed,clock)).join('')+(!chosen.length&&!recent.length?'<p class="muted">No matching source records.</p>':'')+(matches.length>maximum?`<p class="muted">Showing ${maximum} of ${matches.length} ${needle?'matching':'recent'} records. Search to narrow the list; linked records stay selected.</p>`:'');
}
function linkedRecordsHTML(kind,data,event,records,completed,clock,issues){
 const sources=records.filter(record=>record&&record.id!==event.id&&!record.voided&&record.type!=='Correction'),byId=new Map(sources.map(record=>[record.id,record]));
 const linked=Array.isArray(data['Linked records'])?[...new Set(data['Linked records'])]:[];
 const available=sources.filter(record=>linkableRecord(record)&&!linked.includes(record.id));
 const responses=sources.filter(record=>Array.isArray(record.data?.['Linked records'])&&record.data['Linked records'].includes(event.id)&&!linked.includes(record.id));
 return `<section class="worksheet-section worksheet-links" id="${treatmentWorksheetSectionId(kind,'links')}"><div class="worksheet-section-heading"><h2>Linked records</h2>${interventionKinds.includes(kind)?`<button type="button" data-action="reassess-treatment-sheet" data-kind="${esc(event.id)}">Reassess this intervention</button>`:''}</div><p class="muted">Source records keep their own time and values.</p><input type="hidden" name="__linked-records" value="1"><p class="worksheet-field-error" data-field-error="Linked records" role="alert">${esc(issues['Linked records']||'')}</p>${linked.map(id=>recordLinkRow(byId.get(id),id,true,completed,clock,{checkbox:false})).join('')}${!linked.length?'<p class="muted">No source records linked.</p>':''}<details class="worksheet-more worksheet-record-picker"><summary>Link medication, assessment, ECG or care <span class="worksheet-populated-count">${linked.length} linked · ${available.length} available</span></summary><label class="worksheet-link-search"><span>Find a source record</span><input type="search" placeholder="Medication, assessment, ECG or care" aria-label="Find a source record" data-link-search data-current-record="${esc(event.id)}" data-link-scope="treatment"></label><div data-link-choices data-current-record="${esc(event.id)}" data-link-scope="treatment">${treatmentLinkedRecordChoicesHTML({records:sources,currentRecord:event.id,selected:linked,completed,clock})}</div></details>${responses.length?`<div class="worksheet-linked-responses"><h3>Related observations & records</h3>${responses.map(record=>recordLinkRow(record,record.id,false,completed,clock,{checkbox:false})).join('')}</div>`:''}</section>`;
}

// Update the active form in place: preserve focus, unsaved raw text and every
// hidden value while showing only settings relevant to an explicitly selected device.
export function updateTreatmentWorksheetControls(form,{issues={}}={}){
 if(!form?.querySelectorAll)return;
 updateTreatmentChoiceControls(form);
 updateECGLeadPickers(form);
 const policyReview=form.querySelector?.('[data-policy-review]');
 if(policyReview){
  const data=readTreatmentWorksheetForm(form);
  for(const concern of form.querySelectorAll('[data-agency-concern]')){
   const message=agencyNoticeHTML(concern.dataset.agencyConcern,data);
   if(concern.innerHTML!==message)concern.innerHTML=message;
  }
  policyReview.innerHTML=policyReviewHTML(form.dataset.worksheetKind,data);
 }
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

function worksheetPolicyLink(kind,id){
 return policySheetTypes.includes(kind)?'':`<button type="button" data-action="record-policy-variance" data-kind="${esc(id)}">Policy / medical control</button>`;
}
function worksheetGuidance(kind,data){
 return (definition(kind).sourceHTML||'')+policyGuidanceHTML(kind)+(policySheetTypes.includes(kind)?`<div data-policy-review>${policyReviewHTML(kind,data)}</div>`:'');
}

function quickTreatmentWorksheetHTML({kind,data,event,saveState,clock,records,issues,medicationsHTML}){
 const sheet=definition(kind),schemas=treatmentWorksheetRows(kind),status=documentationStatus(data),completed=status==='Completed',id=event.id||'';
 const primary=schemas.filter(schema=>schema.key!=='Reassessments'&&schema.quick!==false);
 // A serial record already has its own actual time and result. Keep the first
 // screen focused on that record; broader context is still editable below.
 const contextOnly=primary.length?['Care status','Procedure time','Care time','Indication / goal','Rhythm / clinical context','Symptoms / acquisition context','Injury / bleeding findings','Device / pads','Access result','Procedure result']:[];
 const labels=(treatmentQuickFieldLabels[kind]||sheet.quickFields||[]).filter(label=>!contextOnly.includes(label));
 const quickFields=treatmentWorksheetFields(kind).filter(field=>labels.includes(field.label));
 const renderField=field=>fieldHTML(field,data[field.label],'quick-'+slug(kind)+'-'+slug(field.label),completed,{issues,data});
 const extraSections=sheet.sections.map(section=>{
  const fields=section.fields.filter(field=>!labels.includes(field.label)),rows=schemas.filter(schema=>schema.section===section.id&&!primary.includes(schema));
  if(!fields.length&&!rows.length)return '';
  return `<section class="worksheet-section" id="${treatmentWorksheetSectionId(kind,section.id)}"><div class="worksheet-section-heading"><h2>${esc(section.title)}</h2></div><div class="worksheet-field-grid">${fields.map(renderField).join('')}</div>${rows.map(schema=>repeatRowsHTML(kind,schema.key,data,event,completed,issues)).join('')}</section>`;
 }).join('');
 const additionalCount=treatmentWorksheetFields(kind).filter(field=>!labels.includes(field.label)&&populated(data[field.label])).length;
 const saveLabel=typeof saveState==='string'?saveState:saveState?.message||'';
 return `<section class="treatment-worksheet treatment-quick-entry" data-tool="${operationsWorksheetTypes.includes(kind)?'operations':'treatment'}" data-worksheet-id="${esc(id)}" data-status="${statusSlug(status)}" data-view="quick"><header class="worksheet-header worksheet-head"><div class="worksheet-heading"><h1>${esc(kind)}</h1><div class="worksheet-meta"><span>Quick entry</span><span>Started ${esc(clockText(clock,event.t))}</span>${completed?'<span class="worksheet-state" data-status="completed">Documentation completed</span>':''}</div><p class="worksheet-error notice danger" data-worksheet-error role="alert"></p></div><div class="worksheet-header-actions">${medicationsHTML?'<a class="worksheet-quick-med-link" href="#worksheet-medications">Medications</a>':''}<button type="button" data-action="treatment-view" data-kind="full">Full details</button><button type="button" data-action="worksheet-library">${operationsWorksheetTypes.includes(kind)?'Operations':'Procedures'}</button>${worksheetPolicyLink(kind,id)}</div></header>${agencyWorksheetButton(kind)}<form id="treatment-worksheet-form" autocomplete="off" novalidate data-worksheet-id="${esc(id)}" data-worksheet-kind="${esc(kind)}" data-worksheet-view="quick">${policySheetTypes.includes(kind)?`<p class="policy-brief">${kind==='Controlled substance reconciliation'?'Record the in-person transaction. Complete the witness signature and tracking in the approved systems.':'Record the reason, actual direction and action. This entry does not grant an exception.'}</p>`:''}<input type="hidden" name="Worksheet" value="${esc(kind)}"><input type="hidden" name="Worksheet status" value="${status}">${quickFields.length?`<section class="worksheet-quick-core" aria-label="Quick worksheet details"><div class="worksheet-field-grid">${quickFields.map(renderField).join('')}</div></section>`:''}${primary.map(schema=>repeatRowsHTML(kind,schema.key,data,event,completed,issues,{quick:true})).join('')}${medicationsHTML}<details class="worksheet-more worksheet-quick-more" ${Object.keys(issues).length?'open':''}><summary>${operationsWorksheetTypes.includes(kind)?'More details &amp; follow-up':'More details &amp; reassessment'} <span class="worksheet-populated-count">${populatedLabel(additionalCount)}</span></summary>${extraSections}${worksheetGuidance(kind,data)}${linkedRecordsHTML(kind,data,event,records,completed,clock,issues)}<div class="worksheet-quick-options"><button type="button" data-action="${completed?'reopen-treatment-sheet':'finish-treatment-sheet'}" data-kind="${esc(id)}">${completed?'Reopen documentation':'Complete documentation'}</button><button type="button" class="worksheet-remove" data-action="remove-treatment-sheet" data-kind="${esc(id)}">Remove worksheet</button></div></details><footer class="worksheet-actions worksheet-save-footer"><p class="worksheet-save-state" role="status" aria-live="polite">${esc(saveLabel)}</p><div class="worksheet-action-buttons"><button type="button" class="primary" data-action="quick-treatment-done" data-kind="${esc(id)}">Done</button></div></footer></form></section>`;
}

export function treatmentWorksheetHTML({kind,data={},event={},saveState='',clock,records=[],issues={},medicationsHTML='',view='full'}={}){
 if(view==='quick')return quickTreatmentWorksheetHTML({kind,data,event,saveState,clock,records,issues,medicationsHTML});
 const sheet=definition(kind),rowSchemas=treatmentWorksheetRows(kind),status=documentationStatus(data),completed=status==='Completed',id=event.id||'';
 const saveLabel=typeof saveState==='string'?saveState:saveState?.message||'';
 const tabs=sheet.sections.map((s,index)=>`<a href="#${treatmentWorksheetSectionId(kind,s.id)}">${esc(s.title)}</a>`+(index===0&&medicationsHTML?'<a href="#worksheet-medications">Medications</a>':'')).join('')+`<a href="#${treatmentWorksheetSectionId(kind,'links')}">Linked records</a>`;
 const sections=sheet.sections.map((s,index)=>{
  const sectionId=treatmentWorksheetSectionId(kind,s.id),legacy=s.fields.filter(field=>(legacyFields[kind]||[]).includes(field.label));
  const regular=s.fields.filter(field=>!legacy.includes(field)),adaptive=kind==='Oxygen/ventilation'&&['support','settings'].includes(s.id);
  const core=regular.filter(field=>kind==='Oxygen/ventilation'&&oxygenFields[field.label]?oxygenFields[field.label].includes(data['Support method']):(coreFields[kind]?.[s.id]||treatmentQuickFieldLabels[kind]||sheet.quickFields||[]).includes(field.label));
  const additional=regular.filter(field=>!core.includes(field));
  const legacyPresent=legacy.some(field=>populated(data[field.label]));
  return `<section class="worksheet-section" id="${sectionId}"><div class="worksheet-section-heading"><h2>${esc(s.title)}</h2></div>${adaptive&&s.id==='settings'&&!data['Support method']?'<p class="muted" data-support-hint>Choose a support method to show its settings. Other settings remain under Additional details.</p>':''}<div class="worksheet-field-grid" ${adaptive?'data-core-fields':''}>${core.map(field=>fieldHTML(field,data[field.label],sectionId+'-'+slug(field.label),completed,{issues,data,adaptiveMethods:adaptive?oxygenFields[field.label]:undefined})).join('')}</div>${moreFieldsHTML(additional,{kind,data,sectionId,completed,issues,adaptive})}${legacyPresent?moreFieldsHTML(legacy,{kind,data,sectionId:sectionId+'-earlier',completed,issues,label:'Earlier single-entry details',legacy:true}):''}${rowSchemas.filter(schema=>schema.section===s.id).map(schema=>repeatRowsHTML(kind,schema.key,data,event,completed,issues)).join('')}</section>`+(index===0?medicationsHTML:'');
 }).join('');
 return `<section class="treatment-worksheet" data-tool="${operationsWorksheetTypes.includes(kind)?'operations':'treatment'}" data-worksheet-id="${esc(id)}" data-status="${statusSlug(status)}" data-view="full"><header class="worksheet-header worksheet-head"><div class="worksheet-heading"><h1>${esc(kind)}</h1><div class="worksheet-meta"><span>Worksheet started ${esc(clockText(clock,event.t))}</span><span class="worksheet-state" data-status="${statusSlug(status)}">${completed?'Documentation completed':'In progress'}</span></div><p class="worksheet-error notice danger" data-worksheet-error role="alert"></p></div><div class="worksheet-header-actions"><button type="button" data-action="treatment-view" data-kind="quick">Quick entry</button><button type="button" data-action="worksheet-timeline" data-kind="${esc(id)}">Timeline</button><button type="button" data-action="worksheet-library" data-kind="${esc(id)}">${operationsWorksheetTypes.includes(kind)?'Operations':'Procedures'}</button>${worksheetPolicyLink(kind,id)}</div></header>${agencyWorksheetButton(kind)}<nav class="worksheet-tabs" aria-label="${esc(kind)} worksheet sections">${tabs}</nav><form id="treatment-worksheet-form" autocomplete="off" novalidate data-worksheet-id="${esc(id)}" data-worksheet-kind="${esc(kind)}"><input type="hidden" name="Worksheet" value="${esc(kind)}"><input type="hidden" name="Worksheet status" value="${status}">${sections}${worksheetGuidance(kind,data)}${linkedRecordsHTML(kind,data,event,records,completed,clock,issues)}<details class="worksheet-options"><summary>Worksheet details</summary><dl><dt>Worksheet started</dt><dd>${esc(clockText(clock,event.t))}</dd>${data['Worksheet created by']?`<dt>Created by</dt><dd>${esc(data['Worksheet created by'])}</dd>`:''}<dt>Documentation</dt><dd>${status}</dd></dl><p class="muted">${kind==='Note'?'Completing this note closes documentation only.':'Documentation status does not establish that care was performed.'}</p><button type="button" class="worksheet-remove" data-action="remove-treatment-sheet" data-kind="${esc(id)}">Remove worksheet</button></details><footer class="worksheet-actions worksheet-save-footer"><p class="worksheet-save-state" role="status" aria-live="polite">${esc(saveLabel)}</p><div class="worksheet-action-buttons">${completed?`<button type="button" class="worksheet-complete" data-action="reopen-treatment-sheet" data-kind="${esc(id)}">Reopen documentation</button>`:`<button type="button" class="worksheet-complete" data-action="finish-treatment-sheet" data-kind="${esc(id)}">Complete documentation</button>`}</div></footer></form></section>`;
}
