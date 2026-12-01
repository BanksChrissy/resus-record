import {medicationCatalog} from './med-catalog.mjs';
import {medicationName,medicationPending,medicationWeightValid} from './medication-entry.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names=new Set(medicationCatalog.map(item=>item.name));
const sedation=['Etomidate (Amidate)','Ketamine (Ketalar)','Midazolam (Versed)','Diazepam (Valium)'];
const analgesia=['Fentanyl'];
const paralysis=['Rocuronium','Succinylcholine','Vecuronium'];
const supported=new Set(['Intubation','Supraglottic airway','Defibrillation','Synchronized cardioversion','Transcutaneous pacing','Needle decompression','Procedure','Oxygen/ventilation','Vascular access','Hemorrhage control','Splinting / stabilization','Cervical stabilization','First response evaluate / release','Needle cricothyrotomy','Noninvasive ventilation','Patient restraint','Tracheostomy tube replacement','Traction splint','Vagal maneuvers']);

export function procedureMedicationGroups(kind){
 if(!supported.has(kind))return [];
 const groups=kind==='Intubation'?[['Sedation',sedation],['Analgesia',analgesia],['Paralysis',paralysis]]:
  kind==='Synchronized cardioversion'||kind==='Transcutaneous pacing'?[['Sedation',['Etomidate (Amidate)','Midazolam (Versed)','Ketamine (Ketalar)']],['Analgesia',analgesia]]:
  kind==='Supraglottic airway'?[['Sedation',sedation],['Analgesia',analgesia]]:kind==='Defibrillation'?[['Medication records',['Epinephrine 0.1 mg/mL','Amiodarone (Cordarone)','Lidocaine']]]:[];
 return groups.map(([label,drugs])=>({label,drugs:drugs.filter(name=>names.has(name))}));
}

export function procedureMedicationRecordSeed(name,worksheetId){
 if(name&&!names.has(name))throw Error('Choose a medication from the library.');
 if(typeof worksheetId!=='string'||!worksheetId.trim())throw Error('Open the treatment worksheet first.');
 return {Drug:name||'Not entered','Linked records':[worksheetId],'Entry method':'Treatment medication tile','Time certainty':'Not entered','Administration time':'','Administration time status':'Not recorded'};
}

export function toggleProcedureMedicationLink(links,id){
 const current=[...new Set((Array.isArray(links)?links:[]).filter(value=>typeof value==='string'&&value))];
 return current.includes(id)?current.filter(value=>value!==id):[...current,id];
}

function medicationDetail(event,clock){
 const data=event.data||{},status=data.Status&&!['Not entered','Select status'].includes(data.Status)?data.Status:'Status not recorded';
 const dose=data['Actual dose / rate']?String(data['Actual dose / rate'])+(data['Dose units']&&data['Dose units']!=='Not entered'?' '+data['Dose units']:' · units not recorded'):'Dose not recorded';
 const route=data.Route&&data.Route!=='Not entered'?data.Route:'Route not recorded';
 const recorded=typeof clock==='function'?clock(event.t):String(event.t??'');
 const administered=data['Administration time']?'Administration time '+String(data['Administration time']).replace('T',' '):'Administration time not recorded';
 return [status,dose,route,'Recorded '+recorded,administered].map(esc).join(' · ');
}

export function procedureMedicationsHTML({kind,worksheetId,records=[],linkedIds=[],completed=false,closed=false,clock,weight,basis,pendingName='',compact=false}={}){
 if(!supported.has(kind))return '';
 const locked=completed||closed,disabled=locked?' disabled':'',linked=new Set(Array.isArray(linkedIds)?linkedIds:[]);
 const groups=procedureMedicationGroups(kind),ready=medicationWeightValid(weight,basis);
 const medications=records.filter(record=>record.type==='Medication').slice().reverse();
 const selected=medications.filter(record=>linked.has(record.id)),available=medications.filter(record=>!linked.has(record.id));
 const add=(name,extra='')=>{const count=selected.filter(record=>medicationName(record.data)===name).length;return `<button type="button" class="procedure-med-add" data-action="add-procedure-medication" data-kind="${esc(name)}" data-worksheet-id="${esc(worksheetId)}"${extra}${disabled}><strong>${esc(name||'Other medication / fluid')}</strong><span>${count?count+' added · add another':compact?'Tap to add':'Add medication record'}</span></button>`;};
 const row=record=>`<article class="procedure-med-record"><button type="button" class="procedure-med-link" data-action="link-procedure-medication" data-kind="${esc(record.id)}" data-worksheet-id="${esc(worksheetId)}" aria-pressed="${linked.has(record.id)}"${disabled}><span class="procedure-med-check" aria-hidden="true">${linked.has(record.id)?'✓':'+'}</span><span><strong>${esc(medicationName(record.data)||'Unnamed medication')}</strong><small>${medicationDetail(record,clock)}</small><em>${linked.has(record.id)?'Linked to this worksheet':'Link this medication record'}</em></span></button><button type="button" class="procedure-med-open" data-action="edit-procedure-medication" data-kind="${esc(record.id)}" data-worksheet-id="${esc(worksheetId)}" aria-label="Open ${esc(medicationName(record.data)||'unnamed medication')} recorded ${esc(typeof clock==='function'?clock(record.t):record.t)}">Open</button></article>`;
 const quickRow=record=>`<article class="procedure-med-quick-record"><div><strong>${esc(medicationName(record.data)||'Unnamed medication')}</strong><small>${medicationPending(record.data)?'Details pending':'Details saved'} · recorded ${esc(typeof clock==='function'?clock(record.t):record.t)}</small></div><button type="button" class="procedure-med-open" data-action="edit-procedure-medication" data-kind="${esc(record.id)}" data-worksheet-id="${esc(worksheetId)}" aria-label="Open ${esc(medicationName(record.data)||'unnamed medication')} recorded ${esc(typeof clock==='function'?clock(record.t):record.t)}">Details</button></article>`;
 const existing=compact?`${selected.length?`<div class="procedure-med-receipts" aria-live="polite">${selected.map(quickRow).join('')}</div>`:''}${medications.length?`<details class="procedure-med-available procedure-med-existing"><summary>Link / unlink recorded medications (${medications.length})</summary>${medications.map(row).join('')}</details>`:''}`:`<div class="procedure-med-existing"><h3>Linked medication records</h3><p class="procedure-med-help">Select a box to link or unlink an existing record.</p>${selected.length?selected.map(row).join(''):'<p class="procedure-med-empty">No medication records linked yet.</p>'}${available.length?`<details class="procedure-med-available"${selected.length?'':' open'}><summary>Other recorded medications (${available.length})</summary>${available.map(row).join('')}</details>`:''}</div>`;
 return `<section class="worksheet-section procedure-medications${compact?' procedure-medications-compact':''}" id="worksheet-medications" aria-label="Procedure medications"><div class="worksheet-section-heading"><h2>Medications</h2>${ready?`<span class="procedure-med-weight">${esc(weight)} kg · ${esc(basis)}</span>`:''}</div><p class="procedure-med-help">${compact?'Tap to add. Dose, route and status can be entered from the timeline.':'Tap a medication to open its record. Choose the dose, route and status there.'}</p>${locked?'<p class="procedure-med-note">'+(closed?'Reopen the encounter to add medication records.':'Reopen documentation to add or link medication records.')+'</p>':!ready?'<p class="procedure-med-note">Choose a medication, then enter weight and its basis in Meds to continue.</p>':''}${pendingName?`<p class="procedure-med-note">Ready to continue ${esc(pendingName)} after weight is entered.</p>`:''}${groups.map(group=>`<fieldset class="procedure-med-group"><legend>${esc(group.label)}</legend><div class="procedure-med-grid">${group.drugs.map(name=>add(name)).join('')}</div></fieldset>`).join('')}<details class="procedure-med-all"><summary>Find another medication</summary><label>Find medication<input type="search" data-procedure-med-search aria-label="Find a procedure medication" autocomplete="off" placeholder="Medication name"></label><div class="procedure-med-search-results" data-procedure-med-results aria-live="polite"><p>Type a medication name to see matching options.</p></div>${add('')}</details>${existing}</section>`;
}

export function wireProcedureMedicationSearch(root){
 const input=root?.querySelector?.('[data-procedure-med-search]'),results=root?.querySelector?.('[data-procedure-med-results]');
 if(!input||!results)return;
 const section=input.closest('.procedure-medications'),sample=section?.querySelector('[data-action="add-procedure-medication"]'),worksheetId=sample?.dataset.worksheetId||'',disabled=!!sample?.disabled;
 input.addEventListener('input',()=>{
  const query=input.value.trim().toLowerCase();
  if(!query){results.innerHTML='<p>Type a medication name to see matching options.</p>';return;}
  const matches=medicationCatalog.filter(item=>query.split(/\s+/).every(part=>item.name.toLowerCase().includes(part))).slice(0,12);
  results.innerHTML=matches.length?matches.map(item=>`<button type="button" class="procedure-med-add" data-action="add-procedure-medication" data-kind="${esc(item.name)}" data-worksheet-id="${esc(worksheetId)}"${disabled?' disabled':''}><strong>${esc(item.name)}</strong><span>Add medication record</span></button>`).join(''):'<p>No matching medication. Use Other medication / fluid.</p>';
 });
}
