// Documentation-only procedure catalogue. Opening a sheet supplies no actual
// care, finding, device setting, time or disposition. Quick fields are optional.
const text=(label,extra={})=>({label,type:'text',...extra});
const area=(label,extra={})=>({label,type:'textarea',wide:true,...extra});
const number=(label,extra={})=>({label,type:'number',min:0,...extra});
const select=(label,options,extra={})=>({label,type:'select',options:['',...options],...extra});
const time=label=>({label,type:'datetime-local'});
const one=choices=>({choices,choiceMode:'single'});
const many=choices=>({choices,choiceMode:'multiple'});
const section=(id,title,fields)=>({id,title,fields});
const care=(timeLabel='Procedure time')=>[
 {label:'Care status',type:'select',options:['Not recorded','Planned','In progress','Attempted','Performed','Not performed','Stopped'],defaultValue:'Not recorded'},
 time(timeLabel),text('Performed by'),area('Indication / goal')
];
const response=()=>[
 time('Reassessment time'),select('Observed response',['Improved','Unchanged','Worsened','Mixed / uncertain','Not assessed']),
 select('Complication status',['None observed','Complication observed','Uncertain','Not assessed']),
 area('Complications / action'),area('Ongoing concerns / next step')
];
const observedPulse=['Palpable','Absent','Uncertain','Not assessed'];
const observedSensation=['Intact','Reduced','Absent','Uncertain','Not assessed'];
const observedMovement=['Present','Reduced','Absent','Uncertain','Not assessed'];

export const extraTreatmentSheetDefinitions={
 'Cervical stabilization':{
  description:'Method, device and findings before / after.',
  sections:[
   section('setup','Stabilization',[
    ...care(),text('Stabilization method',many(['Manual stabilization','Cervical collar','Head supports','Other motion restriction'])),
    text('Device / size'),select('Application result',['Applied','Attempted; not applied','Not applied','Removed','Uncertain']),
    area('Injury / examination findings')
   ]),
   section('assessment','Findings & reassessment',[
    area('Neurologic findings before'),area('Neurologic findings after'),
    select('Tolerance',['Tolerated','Poorly tolerated','Uncertain','Not assessed']),
    area('Fit / skin / airway findings'),time('Removal time'),area('Removal reason'),...response()
   ])
  ]
 },
 'First response evaluate / release':{
  description:'Evaluation, care transfer and documented disposition.',
  sections:[
   section('evaluation','Evaluation',[
    ...care('Care time'),select('Evaluation status',['Evaluated','Evaluation incomplete','Unable to evaluate','Uncertain']),
    select('Disposition',['Care transferred','Remained at scene','Transported by another unit','Release documented','Refusal documented','Other','Not determined']),
    text('Receiving clinician / unit'),area('Assessment summary')
   ]),
   section('disposition','Disposition details',[
    time('Disposition time'),area('Disposition basis / authorization'),area('Capacity / consent documentation'),
    area('Instructions / follow-up'),area('Care transfer details'),area('Ongoing concerns / next step')
   ])
  ]
 },
 'Needle cricothyrotomy':{
  description:'Device, result and observed ventilation.',
  sections:[
   section('procedure','Needle cricothyrotomy',[
    ...care(),text('Device / catheter'),text('Catheter size / length'),
    select('Placement result',['Catheter placed; assessment pending','Unsuccessful','Aborted','Uncertain']),
    text('Ventilation device'),number('Attempt count',{integer:true}),area('Procedure details')
   ]),
   section('confirmation','Ventilation & reassessment',[
    select('Chest rise',['Bilateral','Asymmetric','Absent','Uncertain','Not assessed']),
    select('Waveform capnography',['Present','Absent','Uncertain','Not available']),number('ETCO2 (mm Hg)'),
    number('SpO2 (%)',{max:100}),area('Confirmation findings / limitations'),text('Securement'),...response()
   ])
  ]
 },
 'Noninvasive ventilation':{
  alias:'NIPPV',
  description:'Mode, actual settings and patient response.',
  sections:[
   section('support','Noninvasive support',[
    ...care('Care time'),select('NIV mode',['CPAP','Bilevel','Other']),
    text('Interface / device',one(['Oronasal mask','Full-face mask','Nasal mask','Helmet'])),
    number('PEEP / EPAP (cm H2O)'),number('Inspiratory pressure / IPAP (cm H2O)'),number('FiO2 (%)',{max:100}),
    number('Flow (L/min)'),number('Backup rate (breaths/min)'),area('Other settings / changes')
   ]),
   section('response','Response & reassessment',[
    select('Tolerance',['Tolerated','Poorly tolerated','Uncertain','Not assessed']),text('Mask seal / leak'),
    number('SpO2 (%)',{max:100}),number('Observed respiratory rate (breaths/min)'),text('Work of breathing'),...response()
   ])
  ]
 },
 'Patient restraint':{
  description:'Type, application, monitoring and reassessment.',
  sections:[
   section('application','Restraint application',[
    ...care('Application time'),select('Restraint type',['Soft restraints','Other mechanical restraint','Other']),
    text('Sites restrained',many(['Left wrist','Right wrist','Left ankle','Right ankle'])),
    text('Restraint position',one(['Supine','Semi-recumbent','Seated'])),
    select('Application result',['Applied','Attempted; not applied','Not applied','Removed','Uncertain']),
    area('Indication / observed behavior'),area('Alternatives / measures attempted'),text('Authorizing clinician / protocol')
   ]),
   section('monitoring','Monitoring & release',[
    area('Airway / breathing findings'),area('Circulation / skin findings'),area('Mental status / behavior'),
    area('Monitoring details'),time('Release time'),area('Release findings'),...response()
   ])
  ]
 },
 'Tracheostomy tube replacement':{
  description:'Replacement device, result and ventilation findings.',
  sections:[
   section('replacement','Tube replacement',[
    ...care(),text('Replacement tube type',one(['Cuffed','Uncuffed'])),text('Replacement tube size'),
    select('Replacement result',['Tube placed; confirmation pending','Unsuccessful','Aborted','Uncertain']),
    number('Attempt count',{integer:true}),text('Previous tube / size'),area('Stoma / airway findings'),area('Procedure details')
   ]),
   section('confirmation','Confirmation & reassessment',[
    text('Confirmation methods'),select('Waveform capnography',['Present','Absent','Uncertain','Not available']),
    number('ETCO2 (mm Hg)'),number('SpO2 (%)',{max:100}),
    select('Chest rise',['Bilateral','Asymmetric','Absent','Uncertain','Not assessed']),
    text('Seal / leak'),text('Securement'),area('Confirmation findings / limitations'),...response()
   ])
  ]
 },
 'Traction splint':{
  description:'Side, device and neurovascular findings before / after.',
  sections:[
   section('application','Traction splint',[
    ...care(),select('Side',['Left','Right','Other']),text('Device / size'),
    select('Application result',['Applied','Attempted; not applied','Not applied','Removed','Uncertain']),
    text('Amount of traction',{hint:'Document the actual amount and units, if known.'}),
    area('Injury / alignment / skin findings'),area('Application details')
   ]),
   section('neurovascular','Neurovascular findings',[
    select('Distal pulse before',observedPulse),select('Sensation before',observedSensation),select('Motor findings before',observedMovement),
    select('Distal pulse after',observedPulse),select('Sensation after',observedSensation),select('Motor findings after',observedMovement),
    area('Pain / tolerance'),area('Alignment / skin findings after'),time('Removal time'),area('Removal reason'),...response()
   ])
  ]
 },
 'Vagal maneuvers':{
  description:'Maneuver, rhythm and observed response.',
  sections:[
   section('maneuver','Vagal maneuver',[
    ...care(),text('Maneuver',one(['Valsalva','Modified Valsalva','Other'])),
    select('Attempt result',['Performed','Attempted; incomplete','Not performed','Uncertain']),
    number('Attempt count',{integer:true}),text('Rhythm before',one(['SVT','Sinus tachycardia','Sinus rhythm','Uncertain'])),number('Heart rate before (beats/min)'),
    area('Maneuver details')
   ]),
   section('response','Response & reassessment',[
    text('Rhythm after',one(['Sinus rhythm','Sinus tachycardia','SVT','Bradycardia','Uncertain'])),number('Heart rate after (beats/min)'),area('Symptoms after'),...response()
   ])
  ]
 }
};

// Canonical kinds remain stable for old records; labels expose familiar names.
// Medication administration opens the existing medication library, not a second
// procedure record. The application owns event creation and closed-run guards.
export const treatmentQuickOptions=Object.freeze([
 {category:'cardiac',kind:'12-lead ECG',label:'12-lead ECG'},
 {category:'cardiac',kind:'Defibrillation',label:'Defibrillation',aliases:['Electrical therapy']},
 {category:'cardiac',kind:'Synchronized cardioversion',label:'Synchronized cardioversion',aliases:['Electrical therapy']},
 {category:'cardiac',kind:'Transcutaneous pacing',label:'Transcutaneous pacing',aliases:['Electrical therapy','TCP']},
 {category:'cardiac',kind:'Vagal maneuvers',label:'Vagal maneuvers'},
 {category:'airway',kind:'Intubation',label:'Endotracheal intubation',aliases:['Intubation','ETI']},
 {category:'airway',kind:'Supraglottic airway',label:'Extraglottic device',aliases:['Supraglottic airway','SGA']},
 {category:'airway',kind:'Oxygen/ventilation',label:'Oxygen / ventilation'},
 {category:'airway',kind:'Noninvasive ventilation',label:'Non-invasive ventilation (NIPPV)',aliases:['CPAP','Bilevel']},
 {category:'airway',kind:'Needle cricothyrotomy',label:'Needle cricothyrotomy'},
 {category:'airway',kind:'Tracheostomy tube replacement',label:'Tracheostomy tube replacement'},
 {category:'trauma',kind:'Needle decompression',label:'Needle thoracostomy',aliases:['Needle decompression','Chest dart']},
 {category:'trauma',kind:'Hemorrhage control',label:'Hemorrhage control'},
 {category:'trauma',kind:'Cervical stabilization',label:'Cervical stabilization'},
 {category:'trauma',kind:'Traction splint',label:'Traction splint'},
 {category:'trauma',kind:'Splinting / stabilization',label:'Splinting / stabilization'},
 {category:'access',kind:'Vascular access',label:'Vascular access'},
 {category:'access',kind:'',label:'Medication administration',action:'general-med',aliases:['Medication / fluid']},
 {category:'other',kind:'First response evaluate / release',label:'First response evaluate / release'},
 {category:'other',kind:'Patient restraint',label:'Patient restraint'},
 {category:'other',kind:'Procedure',label:'Other procedure'},
 {category:'other',kind:'Management plan',label:'Management plan'},
 {category:'other',kind:'Note',label:'Clinical note'}
]);

// Context stays short for repeated interventions; their attempt/delivery/
// recording rows provide the actual care details. Everything omitted here is
// still editable in the full timeline worksheet.
export const treatmentQuickFieldLabels=Object.freeze({
 Intubation:['Care status','Procedure time','Tube size (mm ID)','Tube depth (cm)','Waveform capnography','ETCO2 (mm Hg)'],
 'Oxygen/ventilation':['Care status','Care time','Support method','Flow (L/min)','FiO2 (%)','SpO2 (%)'],
 'Vascular access':['Care status','Procedure time','Access type','Site / side','Device / size','Access result'],
 Procedure:['Procedure','Care status','Procedure time','Site / side','Procedure result','Findings'],
 'Management plan':['Clinical problem / goal','Plan status','Planned care / investigations','Timing / priorities','Next review'],
 Note:['Note title','Note category','Care time','Clinical note'],
 'Needle decompression':['Care status','Procedure time','Indication / goal'],
 Defibrillation:['Care status','Procedure time','Rhythm / clinical context'],
 'Synchronized cardioversion':['Care status','Procedure time','Rhythm / clinical context'],
 'Transcutaneous pacing':['Care status','Care time','Device / pads'],
 '12-lead ECG':['Care status','Procedure time','Symptoms / acquisition context'],
 'Supraglottic airway':['Care status','Procedure time','Waveform capnography','ETCO2 (mm Hg)'],
 'Hemorrhage control':['Care status','Care time','Injury / bleeding findings'],
 'Splinting / stabilization':['Care status','Procedure time','Site / side','Splint / stabilization type','Device / material'],
 'Cervical stabilization':['Care status','Procedure time','Stabilization method','Device / size','Application result'],
 'First response evaluate / release':['Care status','Care time','Evaluation status','Disposition','Receiving clinician / unit'],
 'Needle cricothyrotomy':['Care status','Procedure time','Device / catheter','Catheter size / length','Placement result','Chest rise'],
 'Noninvasive ventilation':['NIV mode','PEEP / EPAP (cm H2O)','Inspiratory pressure / IPAP (cm H2O)','FiO2 (%)','Tolerance','SpO2 (%)'],
 'Patient restraint':['Care status','Application time','Restraint type','Sites restrained','Restraint position','Application result'],
 'Tracheostomy tube replacement':['Care status','Procedure time','Replacement tube type','Replacement tube size','Replacement result','Waveform capnography'],
 'Traction splint':['Care status','Procedure time','Side','Device / size','Application result','Distal pulse after'],
 'Vagal maneuvers':['Care status','Procedure time','Maneuver','Attempt result','Rhythm after','Observed response']
});

for(const [kind,definition] of Object.entries(extraTreatmentSheetDefinitions))definition.quickFields=treatmentQuickFieldLabels[kind];
