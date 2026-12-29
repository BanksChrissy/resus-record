// Clark County EMS System, 1 July 2026. Treatment pages are carried by each
// catalog row. These are the formulary pages and lowest charted levels for
// those specific pathways, checked against the scope tables C1/C2 (180/181).
import {medicationCatalog, medicationReferences} from './med-catalog.mjs';
import {calculateMedication, formatMedicationNumber as number} from './medication-calculator.mjs';
import {medicationWeightValid} from './medication-entry.mjs';

const levels = ['EMT', 'AEMT', 'Paramedic'];
const formulary = new Map([
  ['Acetaminophen',160,r=>r.label.includes('oral')?0:1],['Aspirin',160,0],
  ['Adenosine',160,2],['Albuterol',161,1],['Amiodarone',161,2],
  ['Atropine',162,2],['Bronchodilator',162,0],['Calcium',162,2],
  ['Diazepam',163,2],['Diphenhydramine',163,1],['Droperidol',164,2],
  ['Epinephrine 1 mg/mL',164,r=>r.routes.includes('Nebulized')?2:1],
  ['Epinephrine 0.1 mg/mL',165,(_,mode)=>mode==='Adult'?1:2],
  ['Epinephrine 10 mcg/mL',165,2],['Etomidate',166,2],['Fentanyl',166,2],
  ['Glucagon',167,r=>r.label.includes('poisoning')?2:1],['Oral glucose',167,0],
  ['Dextrose',168,1],['Hydromorphone',168,2],['Hydroxocobalamin',168,2],
  ['Ipratropium',169,1],['DuoNeb',169,1],['Ketamine',169,2],['Levalbuterol',170,1],
  ['Lidocaine 2% lubricant',171,2],['Lidocaine, IO analgesia',170,2],['Lidocaine',170,2],
  ['Magnesium',171,2],['Metoclopramide',172,2],['Midazolam',172,2],
  ['Morphine',173,2],['Naloxone',173,r=>r.label.includes('nasal product')?0:1],
  // EMT assistance with a patient's own prescription is distinct from the
  // paramedic SL nitroglycerin regimens in this catalogue.
  ['Nitroglycerin',174,2],['Ondansetron',174,1],['Oxymetazoline',174,0],
  ['Phenylephrine, nasal',175,0],['Phenylephrine, push-dose',175,2],
  ['Prochlorperazine',175,2],['Sodium bicarbonate',176,2],
  ['Solu-Cortef',176,1],['Tranexamic',176,2]
].map(([name,page,level])=>[name,{page,level}]));
function profile(name) {
  for (const [key,value] of formulary) if (name===key || name?.startsWith(key+' ')) return value;
}
export const countyFormularyPage = name => profile(name)?.page;
export function countyDoseLevel(name, mode, row=null) {
  const {level}=profile(name)||{};
  if (level===undefined || !['Adult','Pediatric'].includes(mode)) return '';
  if (row) {
    if (!row.pages || row.supplemental || (row.manual && /No routine|No regimen|No hydromorphone|advises against|Confirm a pediatric/.test(row.note))) return '';
    if (row.paramedicOnly) return 'Paramedic';
    return levels[typeof level==='function'?level(row,mode):level] || '';
  }
  const rows=medicationCatalog.find(m=>m.name===name)?.[mode]||[];
  const group=new Set(rows.map(r=>countyDoseLevel(name,mode,r)).filter(Boolean));
  return group.size>1?'Varies':[...group][0]||'';
}

const escape = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const mass = ['micrograms','mg','g'];
const unit = value=>value==='micrograms'?'mcg':value;
const decimal = value=>/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(value)) &&
  typeof value!=='boolean' && ['string','number'].includes(typeof value) &&
  String(value).replace(/^0+|\./g,'').length<=12 && String(value).length<=20 &&
  Number(value)>0 && Number.isFinite(Number(value));
const ready = p=>p && !p.weightDraft && decimal(p.weightKg) && medicationWeightValid(p.weightKg,p.weightBasis);
const key = p=>JSON.stringify([p?.mode,p?.weightKg,p?.weightBasis,!!p?.weightDraft,p?.encounterId]);
const display = r=>r.values.length?r.values.map(number).join('–')+' '+unit(r.unit):r.display;
const referenceText = r=>r.formula?.replaceAll('micrograms','mcg')||'';
const ageLimit = r=>r.label.includes('age ≥6')?'Age is at least 6 and under 12 years':r.label.includes('age ≥8')?'Age is at least 8 years':'';
function noLiquid(r,route){
  return r.unit==='sprays' || r.label.includes('nasal product') || route==='Sublingual' ||
    (route==='Oral' && /^(Aspirin|Ondansetron)/.test(r.name));
}

export function countyRegimens({name,patient={},provider='',page}={}) {
  const rows=medicationReferences(name,patient.mode,ready(patient)?patient.weightKg:'',patient.weightBasis);
  return rows.map(r=>{
    const level=countyDoseLevel(name,patient.mode,r);
    const pages=(r.pages||[]).filter(p=>p>=120 || (patient.mode==='Adult'?p<72:p>=72));
    const restricted=levels.includes(provider) && levels.indexOf(provider)<levels.indexOf(level);
    const unavailable = r.supplemental?'Supplemental reference only • outside county calculator':
      r.manual?'Manual review only':!level || !pages.length?'Check the source pathway':
      restricted?'Outside selected level • '+provider:
      patient.weightDraft?'Apply your pending weight change first':
      r.disabled?r.display:
      !r.values.length || !r.values.every(x=>x>0 && Number.isFinite(x))?'Check patient weight and precision':'';
    return {...r,pages,level,unavailable,matched:pages.includes(Number(page))};
  }).sort((a,b)=>Number(b.matched)-Number(a.matched));
}

// Re-resolve from the selected catalog index each time. Caller-supplied doses
// are permitted only for an explicit range. Calculations never record events.
export function countyDoseResult(context={},input={},current=context.patient) {
  const stop=message=>({ok:false,message});
  if (key(context.patient)!==key(current)) return stop('Encounter changed. Reopen this medication.');
  const row=countyRegimens(context).find(x=>x.index===input.index);
  if (!row || row.unavailable) return stop(row?.unavailable||'Choose a county regimen.');
  if (!row.routes.includes(input.route)) return stop('Choose the route specified for this regimen.');
  if (ageLimit(row) && input.age!==true) return stop('Confirm the age restriction.');
  if (row.order && input.order!==true) return stop('Check the physician order requirement.');
  if (context.provider==='AEMT' && row.mode==='Pediatric' && input.route==='IO' && input.io!==true)
    return stop('Check the pediatric IO restriction on p. 158.');
  const [lo,hi=lo]=row.values;
  const dose=hi===lo?lo:Number(input.dose);
  if (hi!==lo && (!decimal(input.dose) || dose<lo || dose>hi)) return stop('Enter a dose within '+display(row)+'.');
  const base={ok:true,row,dose,route:input.route};
  if (noLiquid(row,input.route)) return {...base,nonLiquid:true};
  const {amount,amountUnit,volume}=input;
  if (row.unit!=='mL' && (!decimal(amount)||!decimal(volume))) return stop('Enter the label amount and corresponding volume in mL.');
  const result=calculateMedication({delivery:'Bolus',dose,doseUnit:row.unit,perKg:false,
    concentrationAmount:amount,concentrationUnit:amountUnit,concentrationVolume:volume});
  if (!result.ok) return stop(result.errors.join(' '));
  if (row.concentration || row.name==='Lidocaine, IO analgesia') {
    // Verify labeled formulations in the catalog unit, allowing equivalent mass units.
    const strengths=row.concentration?[row.concentration]:[10,20];
    const matches=strengths.some(strength=>calculateMedication({delivery:'Bolus',dose:strength,doseUnit:row.unit,
      perKg:false,concentrationAmount:amount,concentrationUnit:amountUnit,concentrationVolume:volume}).volumeMl===1);
    if (!matches) return stop('Strength mismatch. This formulation requires '+strengths.join(' or ')+' '+unit(row.unit)+'/mL.');
  }
  return {...base,result,moreThanOne:row.unit!=='mL' && result.volumeMl>Number(volume)};
}

export function countyDoseSeed(context,input,current=context.patient) {
  const check=countyDoseResult(context,input,current);
  if (!check.ok || !ready(current)) return null;
  const r=check.row;
  // A viewed reference is neither an order nor an administration. The existing
  // medication editor attaches the source only while the chart context matches.
  return {Context:'Cause-specific / fluids',Drug:r.name,Route:check.route,
    'Indication / reason withheld':r.label,Status:'Select status',
    'Ordered dose / rate':'','Actual dose / rate':'','Administered volume (mL)':'',
    _catalog:{...r,countyRoute:check.route,display:display(r),formula:referenceText(r)}};
}

function formula(r) {
  if (!r.weight || r.factor===undefined) return escape(referenceText(r));
  const factors=[r.factor].flat(),raw=factors.map(f=>+(f*r.weight).toFixed(6));
  const limit=raw.some(x=>r.cap && x>r.cap)?' • maximum applied':
    raw.some(x=>r.min && x<r.min)?' • minimum applied':'';
  return escape(r.weight+' kg × '+factors.join('–')+' '+unit(r.unit)+'/kg'+
    (r.min?' • min '+r.min+' '+unit(r.unit):'')+(r.cap?' • max '+r.cap+' '+unit(r.unit):'')+limit);
}
function regimenHTML(r,selected,source) {
  const ref=r.supplemental?'Supplemental • Drug Cards':r.manual?'Manual review':r.level;
  const note=r.note?'<p class="'+(/physician order|medical control|withheld/i.test(r.note)?'cd-warn':'cd-sub')+'">'+escape(r.note)+'</p>':'';
  return '<section class="cd-card'+(selected?' cd-chosen':'')+'">'+
    '<div class="cd-split"><strong>'+escape(r.label)+'</strong><span class="cd-level">'+escape(ref)+'</span></div>'+
    (r.matched?'<small class="cd-mark">Linked pathway</small>':'')+
    (!r.supplemental && !r.disabled && !r.manual && r.values[0]>0?'<div class="cd-split"><b class="cd-dose">'+
      escape(display(r))+'</b><span class="cd-sub">'+escape(r.routes.join(' / '))+'</span></div>'+
      '<small class="cd-sub">'+formula(r)+'</small>':'')+note+
    (r.unavailable?'<p class="cd-warn">'+escape(r.unavailable)+'</p>':'')+
    '<div class="cd-row">'+r.pages.map(p=>source(p,'p. '+p)).join('')+
    (!r.unavailable?'<button type="button" class="cd-use" data-cd-select="'+r.index+'">'+
      (selected?'Change regimen':'Use regimen')+'</button>':'')+'</div></section>';
}
function checksHTML(r,provider,route){
  const check=(id,text)=>'<label class="cd-check"><input type="checkbox" data-cd-field="'+id+'">'+escape(text)+'</label>';
  return (ageLimit(r)?check('age',ageLimit(r)):'')+
    (r.order?check('order','I verified the required physician order'):'')+
    (provider==='AEMT' && r.mode==='Pediatric' && route==='IO'?
      check('io','AEMT pediatric IO • unconscious or unresponsive only (p. 158)'):'');
}
function editorHTML(r,provider,route) {
  if (!r || !route) return '';
  const field=(id,label,placeholder='')=>'<label>'+escape(label)+'<input type="text" inputmode="decimal" autocomplete="off" maxlength="20" data-cd-field="'+id+'" placeholder="'+escape(placeholder)+'"></label>';
  const liquid=r.unit!=='mL' && !noLiquid(r,route);
  const choices=mass.includes(r.unit)?mass:[r.unit];
  return checksHTML(r,provider,route)+
    (r.values.length>1?field('dose','Selected dose ('+unit(r.unit)+')',display(r)):'')+
    (liquid?'<div class="cd-line"><strong>Volume on hand</strong>'+
      (r.concentration?'<span class="cd-warn">Verify '+r.concentration+' '+unit(r.unit)+'/mL</span>':'')+'</div>'+
      '<div class="cd-fields">'+field('amount','Label amount')+
      '<label>Unit<select data-cd-field="amountUnit">'+choices.map(u=>'<option value="'+u+'" '+(u===r.unit?'selected':'')+'>'+unit(u)+'</option>').join('')+
      '</select></label>'+field('volume','In (mL)')+'</div>':'')+
    '<div class="cd-result" role="status" aria-live="polite" data-cd-result></div>';
}
function resultHTML(check,canDocument) {
  if (!check.ok) return '<span class="cd-sub">'+escape(check.message)+'</span>';
  const {row,route,dose,result,moreThanOne}=check;
  const volume=result?.volumeMl;
  return '<div class="cd-output"><span>'+escape(row.name)+' • '+escape(route)+'</span>'+
    '<strong>'+number(dose)+' '+unit(row.unit)+(row.unit==='mL' || !volume?'':' → '+(result.steps.at(-1).includes('≈')?'≈ ':'')+number(volume)+' mL')+'</strong>'+
    (check.nonLiquid?'<p>Verify the product. No liquid conversion for this presentation.</p>':
      '<p>'+escape(result.steps.at(-1))+'</p>'+
      (moreThanOne?'<p class="cd-warn">Exceeds the entered label volume. Recheck strength, quantity and units.</p>':'')+
      '<details><summary>Calculation steps</summary>'+[...result.steps,...result.warnings].map(s=>'<p>'+escape(s)+'</p>').join('')+
      '<p>This is the volume at the entered strength. Verify dilution, delivery and measuring precision separately.</p></details>')+
    '</div>'+(canDocument?'<button type="button" class="cd-use" data-cd-document>Open medication entry</button>'+
    '<small class="cd-sub">Transfers drug, route and indication for review. Order, status and administration stay blank.</small>':'');
}

export function mountCountyDose(root,options={}) {
  const {name='',patient={},page,provider='',onWeight,onProtocol,onDocument,getPatient}=options;
  const context={name,patient:{...patient},page,provider};
  const current=()=>getPatient?getPatient():patient;
  const rows=countyRegimens(context);
  const source=(p,label)=>onProtocol?'<button type="button" class="cd-link" data-cd-page="'+p+'">'+escape(label)+'</button>':
    '<a class="cd-link" target="_blank" rel="noopener noreferrer" href="https://media.southernnevadahealthdistrict.org/download/ems/ems-protocol-manual.pdf#page='+p+'">'+escape(label)+'</a>';
  const fp=countyFormularyPage(name);
  let selected=null, route='';
  const values=()=>{
    const input={index:selected?.index,route};
    for(const el of root.querySelectorAll('[data-cd-field]'))
      input[el.dataset.cdField]=el.type==='checkbox'?el.checked:el.value;
    return input;
  };
  const update=()=>{
    const out=root.querySelector('[data-cd-result]');
    if (out) out.innerHTML=resultHTML(countyDoseResult(context,values(),current()),!!onDocument && ready(context.patient));
  };
  const draw=()=>{
    const w=patient.weightDraft?'Pending weight':ready(patient)?number(Number(patient.weightKg))+' kg • '+patient.weightBasis:'Weight needed';
    const stale=key(context.patient)!==key(current());
    root.innerHTML='<div class="cd-panel"><div class="cd-info">'+
      '<div class="cd-split"><h2>'+escape(name)+'</h2>'+(onWeight?'<button type="button" data-cd-weight>'+escape(w)+'</button>':'<strong>'+escape(w)+'</strong>')+'</div>'+
      '<span class="cd-sub">'+escape(patient.mode)+' • '+escape(provider || 'Level unset')+' • Clark County • July 2026</span>'+
      (fp?'<div class="cd-row">'+source(fp,'Formulary · '+fp)+source(180,'Scope · C1')+'</div>':'')+
      '<p class="cd-sub">Verify the current pathway, scope, orders and prior doses. Single-dose math only. Cumulative totals and contraindications are not checked.</p></div>'+
      (stale?'<p class="cd-warn">Encounter changed. Reopen this medication.</p>':
        !rows.length?'<p class="cd-warn">Choose an adult or pediatric encounter and a listed medication.</p>':
        !selected?rows.map(r=>regimenHTML(r,false,source)).join(''):
        regimenHTML(selected,true,source)+
        '<div class="cd-entry"><div class="cd-row" role="group" aria-label="Select route"><strong>Route</strong>'+
        selected.routes.map(r=>'<button type="button" aria-pressed="'+(route===r)+'" data-cd-route="'+escape(r)+'">'+escape(r)+'</button>').join('')+
        '</div>'+editorHTML(selected,provider,route)+'</div>')+'</div>';
    update();
  };
  root.onclick=e=>{
    const button=e.target.closest('button');
    if (!button || !root.contains(button)) return;
    const d=button.dataset;
    if ('cdPage' in d) {onProtocol?.(Number(d.cdPage));return;}
    if ('cdWeight' in d) {onWeight?.();return;}
    if (key(context.patient)!==key(current())) {draw();return;}
    if ('cdSelect' in d) {
      selected=selected?null:rows.find(r=>r.index===Number(d.cdSelect)&&!r.unavailable);
      route='';draw();
      const target=root.querySelector(selected?'[data-cd-route]':'[data-cd-select]');
      target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});return;
    }
    if ('cdRoute' in d && selected?.routes.includes(d.cdRoute)) {
      if (d.cdRoute===route) return;
      route=d.cdRoute;draw();
      root.querySelector('[data-cd-route][aria-pressed="true"]')?.focus({preventScroll:true});
      root.querySelector('.cd-entry')?.scrollIntoView({block:'nearest'});return;
    }
    if ('cdDocument' in d) {
      const seed=countyDoseSeed(context,values(),current());
      if (seed) onDocument?.(seed);else draw();
    }
  };
  root.oninput=root.onchange=e=>{
    if(!e.target.matches('[data-cd-field]')) return;
    if (e.target.dataset.cdField==='amountUnit') {
      // A switch of units cannot silently reinterpret a previous label amount.
      root.querySelector('[data-cd-field="amount"]').value='';
      root.querySelector('[data-cd-field="volume"]').value='';
    }
    update();
  };
  draw();
}
