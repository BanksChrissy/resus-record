// Explicit, incomplete medication documentation. No assumed administration or amount.
export const medicationStatuses=['Ordered','Prepared','Administered','Withheld'];
export const medicationDeliveries=['Bolus','Infusion start','Infusion rate change','Infusion stop'];
export const medicationUnits=['mg','micrograms','g','mEq','mmol','mL','units','tablets','puffs','sprays','mg/min','micrograms/min','micrograms/kg/min','mg/kg/hour','mL/hour','units/kg/hour'];
export const medicationRoutes=['IV','IO','IM','Intranasal','Oral','Sublingual','Nebulized','Inhaled','Topical','Rectal','Subcutaneous','Other'];
const unknown=new Set(['','Not entered','Unknown','Select status','Select route','Select medication','Select context','Select delivery']);
const str=v=>String(v??'').trim();
export const medicationWeightValid=(weight,basis)=>Number.isFinite(Number(weight))&&Number(weight)>0&&Number(weight)<=500&&['Measured','Estimated'].includes(basis);
export function medicationName(d={}){
 const drug=str(d.Drug);
 return unknown.has(drug)?'':drug==='Other'?(unknown.has(str(d['Other drug / fluid']))?'':str(d['Other drug / fluid'])):drug;
}
const medicationAliases=new Map([
 ['Epinephrine 1 mg/mL','Epinephrine'],
 ['Epinephrine 0.1 mg/mL','Epinephrine'],
 ['Epinephrine 10 mcg/mL (push-dose)','Epinephrine'],
 ['Amiodarone (Cordarone)','Amiodarone'],
 ['Lidocaine, IO analgesia','Lidocaine']
]);
// Comparison only: retain the selected drug/formulation in the clinical record.
// Topical lidocaine and unrecognized names are not treated as injectable aliases.
export function medicationIdentity(d={}){
 const name=medicationName(d);
 return medicationAliases.get(name)??name;
}
function known(value){return !unknown.has(str(value));}
function positive(value){return known(value)&&Number.isFinite(Number(value))&&Number(value)>0;}
export function medicationPending(d={}){
 if(!medicationName(d)||!medicationStatuses.includes(d.Status))return true;
 if(d.Status==='Withheld')return !known(d['Indication / reason withheld']);
 if(!known(d.Context)||!medicationDeliveries.includes(d.Delivery))return true;
 if(d.Status==='Administered'){
  if(!medicationRoutes.includes(d.Route))return true;
  if(d.Delivery==='Infusion stop')return false;
  return !positive(d['Actual dose / rate'])||!medicationUnits.includes(d['Dose units'])||((d.Delivery==='Bolus')===str(d['Dose units']).includes('/'));
 }
 // Orders and preparations are distinct from delivered doses.
 return !known(d['Ordered dose / rate']);
}
export function normalizeMedicationRecord(input={}){
 const d={...input};
 for(const k of ['Drug','Context','Status','Delivery','Dose units','Concentration units','Route']){
  if(!known(d[k]))d[k]='Not entered';
 }
 for(const [key,options] of [['Status',medicationStatuses],['Delivery',medicationDeliveries],['Dose units',medicationUnits],['Route',medicationRoutes]]){
  if(known(d[key])&&!options.includes(d[key]))throw Error('Choose a valid '+key.toLowerCase()+'.');
 }
 for(const key of ['Actual dose / rate','Concentration','Administered volume (mL)']){
  if(!known(d[key])){d[key]='';continue;}
  const raw=String(d[key]).trim(),n=Number(raw);
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)||!Number.isFinite(n)||n<0||(key!=='Administered volume (mL)'&&n===0)){const error=Error('Enter a valid positive '+key.toLowerCase()+' as a plain decimal, or leave it blank.');error.field=key;throw error;}
  d[key]=String(n);
 }
 if(known(d['Dose number'])&&(!/^\d+$/.test(String(d['Dose number']).trim())||!Number.isInteger(Number(d['Dose number']))||Number(d['Dose number'])<1))throw Error('Dose number must be a positive whole number or left blank.');
 if(positive(d['Actual dose / rate'])&&medicationUnits.includes(d['Dose units'])){
  if(d.Delivery==='Bolus'&&d['Dose units'].includes('/'))throw Error('Use dose units for a bolus.');
  if(['Infusion start','Infusion rate change'].includes(d.Delivery)&&!d['Dose units'].includes('/'))throw Error('Use rate units for an infusion.');
 }
 if(!medicationName(d)){d.Drug='Not entered';d['Other drug / fluid']='';}
 d['Details status']=medicationPending(d)?'Pending':'Added';
 return d;
}
export function prepareMedicationRecord(input,weight,basis){
 if(!medicationWeightValid(weight,basis))throw Error('Enter the patient weight and select Measured or Estimated before recording medication.');
 const d=normalizeMedicationRecord(input);
 d['Weight basis (snapshot)']=Number(weight)+' kg; '+basis;
 if(d['Details status']==='Pending')d['Quick entry']='Yes';
 return d;
}
// Amend recorded details without applying the encounter's current weight or
// replacing the original event. The caller appends an audit correction.
export function amendMedicationRecord(originalData={},patch={}){
 const d=normalizeMedicationRecord({...originalData,...patch,'Details reviewed':'Yes'});
 const snapshot='Weight basis (snapshot)';
 if(Object.prototype.hasOwnProperty.call(originalData,snapshot))d[snapshot]=originalData[snapshot];
 else delete d[snapshot];
 const same=(key)=>{
  const before=known(originalData[key])?str(originalData[key]):'';
  const after=known(d[key])?str(d[key]):'';
  if(key==='Concentration'&&before!==''&&after!=='')return Number(before)===Number(after);
  return before===after;
 };
 const identityChanged=['Drug','Other drug / fluid','Context'].some(key=>!same(key));
 const calculationChanged=identityChanged||['Delivery','Ordered dose / rate','Concentration','Concentration units'].some(key=>!same(key));
 if(calculationChanged){
  const preparationFields=new Set(['Preparation drug amount','Preparation final total volume (mL)','Ordered infusion duration (min)','_calculator']);
  for(const key of Object.keys(d))if(key.startsWith('Calculation ')||key.startsWith('Calculated ')||preparationFields.has(key))delete d[key];
 }
 if(identityChanged)for(const key of Object.keys(d))if(key.startsWith('Reference ')||key==='_catalog')delete d[key];
 return d;
}
// Only named, explicitly administered boluses with a documented dose and route
// contribute to numeric administration totals. Missing status never implies given.
export function medicationBolusEligible(d={}){
 return d.Status==='Administered'&&d.Delivery==='Bolus'&&!!medicationName(d)&&positive(d['Actual dose / rate'])&&medicationUnits.includes(d['Dose units'])&&!str(d['Dose units']).includes('/')&&medicationRoutes.includes(d.Route);
}
