// Study links only. A worksheet identifies a topic, not what happened or
// whether a policy applies. Return copies so UI ordering stays local.
const worksheetTopics=new Map([
 ['Communications',['direction','privacy']],
 ['DNR / POLST',['directive','direction']],
 ['Documentation',['chart','signatures','downtime']],
 ['Hostile mass casualty incident',['safety','exposure']],
 ['Inter-facility transfer',['transfer','scope','direction']],
 ['Pediatric destination',['transfer','direction']],
 ['Prehospital death determination',['directive','direction','chart']],
 ['Public intoxication / mental health crisis',['psych','safety']],
 ['Quality improvement review',['safety','chart','privacy']],
 ['Termination of resuscitation',['direction','directive','chart']],
 ['Transport destinations',['transfer','signatures']],
 ['Trauma field triage',['transfer','direction']],
 ['Waiting room criteria',['transfer','signatures']],
 ['Policy variance / medical control',['direction','scope','chart']],
 ['Controlled substance reconciliation',['controlled','waste']],
 ['First response evaluate / release',['chart','signatures']],
 ['Patient restraint',['restraint','safety','direction']],
 ['Intubation',['airway','scope']],
 ['Supraglottic airway',['airway','scope']],
 ['Needle cricothyrotomy',['airway','scope']],
 ['Tracheostomy tube replacement',['airway','scope']],
 ['Oxygen/ventilation',['airway']],
 ['Noninvasive ventilation',['airway']]
]);
export function agencyTopicsForWorksheet(kind){
 return [...(worksheetTopics.get(kind)??[])];
}

// Examples from the medication library and product aliases. These are
// navigation shortcuts, not a controlled-drug list or an inventory check.
const products=new Set([
 'diazepam','valium','diazepam (valium)','lorazepam','ativan','lorazepam (ativan)',
 'midazolam','versed','midazolam (versed)','etomidate','amidate','etomidate (amidate)',
 'ketamine','ketalar','ketamine (ketalar)','rocuronium','zemuron','vecuronium','norcuron',
 'succinylcholine','anectine','quelicin','fentanyl','sublimaze','fentanyl citrate',
 'morphine','morphine sulfate','hydromorphone','dilaudid','hydromorphone (dilaudid)'
]);
export function isAgencyMedication(data){
 const name=data?.Drug==='Other'?data['Other drug / fluid']:data?.Drug;
 return typeof name==='string'&&products.has(name.trim().toLowerCase());
}

export function agencyTopicsForDisposition(data){
 switch(data?.Outcome){
  case 'Transferred for further care':
  case 'Stabilized / transferred':return ['transfer','signatures','chart'];
  case 'Resuscitation ended':return ['direction','chart'];
  case 'Encounter completed':
  case 'Other disposition':return ['chart'];
  default:return [];
 }
}

function eventTopics(event){
 const data=event?.data;
 if(!data||event.voided)return [];
 switch(event.type){
  case 'Operations worksheet':
  case 'Treatment worksheet':{
   const kind=data.Worksheet;
   if(kind==='Inter-facility transfer'&&data['Transfer status']==='Cancelled')return ['transfer','cancel','chart'];
   if(kind==='Policy variance / medical control'&&data.Situation==='Documentation / equipment issue')return ['chart','equipment','direction'];
   if(kind==='First response evaluate / release'){
    if(data.Disposition==='Refusal documented')return ['refusal','signatures','chart'];
    if(['Care transferred','Transported by another unit'].includes(data.Disposition))return ['transfer','signatures','chart'];
   }
   if(kind==='Public intoxication / mental health crisis'&&['Care transferred','Transported'].includes(data['Disposition status']))return ['psych','transfer','safety'];
   return agencyTopicsForWorksheet(kind);
  }
  case 'Medication':
   return ['Prepared','Administered'].includes(data.Status)&&isAgencyMedication(data)?['controlled','waste']:[];
  case 'Airway & breathing':
   return ['Endotracheal tube','Supraglottic airway','Ventilator change'].includes(data.Intervention)?['airway']:[];
  case 'Handoff / closure':
  case 'Run closed':return agencyTopicsForDisposition(data);
  default:return [];
 }
}

// Use the caller's effective events after corrections and removals.
export function agencyTopicsForEncounter(effectiveEvents=[]){
 return [...new Set(effectiveEvents.flatMap(eventTopics))];
}
