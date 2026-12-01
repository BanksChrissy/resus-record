// Shared continuous editors. Opening a sheet never asserts that care was delivered.
import {icd10PickerHTML} from './icd10-picker.mjs';
import {treatmentChoiceControlHTML} from './treatment-controls.mjs';
let choiceFieldSequence=0;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const investigationStatuses=['Not recorded','Requested','Collected / performed','Result available','Reviewed','Not obtained','Cancelled'];
export function readRecordForm(form){
 const data=Object.fromEntries(new FormData(form).entries());
 if(form.querySelector('[data-record-links]'))data['Linked records']=[...form.querySelectorAll('[name="Linked records"]:checked')].map(input=>input.value);
 return data;
}
export function localDateTime(time=Date.now()){
 const d=new Date(time);if(!Number.isFinite(d.getTime()))return '';
 return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);
}
export function timeControlsHTML(field){return `<div class="time-actions" role="group" aria-label="${esc(field)} shortcuts"><button type="button" data-action="worksheet-time-now" data-field="${esc(field)}">Now</button><button type="button" data-action="worksheet-time-earlier" data-field="${esc(field)}">Earlier</button><button type="button" data-action="worksheet-time-clear" data-field="${esc(field)}">Not recorded</button></div>`;}
const linkLabel=e=>e.type==='Medication'?[e.data?.Drug==='Other'?e.data?.['Other drug / fluid']:e.data?.Drug,e.data?.Status].filter(Boolean).join(' · '):['Treatment worksheet','Operations worksheet'].includes(e.type)?e.data?.Worksheet:e.type==='Lab / investigation'?e.data?.['Test / investigation']:e.type;
export function linkedRecordChoicesHTML({records=[],currentRecord='',selected=[],query='',clock=time=>new Date(time).toLocaleTimeString(),limit=40}={}){
 const ids=new Set(selected),all=records.filter(e=>e.id!==currentRecord&&!['Correction','Run started','Run details','Run details updated','Run closed','Run reopened'].includes(e.type)),q=String(query).trim().toLowerCase();
 const matches=all.filter(e=>!q||[linkLabel(e),e.type,JSON.stringify(e.data)].join(' ').toLowerCase().includes(q)).slice().reverse(),visible=[...all.filter(e=>ids.has(e.id)),...matches.filter(e=>!ids.has(e.id)).slice(0,limit)];
 const missing=[...ids].filter(id=>!all.some(e=>e.id===id));
 return visible.map(e=>`<label class="linked-record-choice"><input type="checkbox" name="Linked records" value="${esc(e.id)}" ${ids.has(e.id)?'checked':''}><span><time>${esc(clock(e.t))}</time> ${esc(linkLabel(e))}</span></label>`).join('')+missing.map(id=>`<input type="checkbox" name="Linked records" value="${esc(id)}" checked hidden>`).join('')+`<p class="muted">${q?'Matching':'Recent'} records: ${Math.min(matches.length,limit)} shown of ${matches.length}. Already linked records stay selected.</p>`;
}
export function linkedRecordsHTML({records=[],links=[],currentId='',clock=time=>new Date(time).toLocaleTimeString()}={}){
 const ids=new Set(Array.isArray(links)?links:[]),clinical=records.filter(e=>e.id!==currentId&&!['Correction','Run started','Run details','Run details updated','Run closed','Run reopened'].includes(e.type));
 const label=e=>e.type==='Medication'?[e.data?.Drug==='Other'?e.data?.['Other drug / fluid']:e.data?.Drug,e.data?.Status].filter(Boolean).join(' · '):['Treatment worksheet','Operations worksheet'].includes(e.type)?e.data?.Worksheet:e.type==='Lab / investigation'?e.data?.['Test / investigation']:e.type;
 const selected=clinical.filter(e=>ids.has(e.id)),missing=[...ids].filter(id=>!clinical.some(e=>e.id===id));
 return `<section class="record-links" data-record-links><h3>Linked records</h3>${selected.length?'<div class="linked-record-list">'+selected.map(e=>`<button type="button" data-action="open-linked-record" data-kind="${esc(e.id)}"><time>${esc(clock(e.t))}</time> ${esc(label(e))}</button>`).join('')+'</div>':''}${missing.length?`<p class="muted">${missing.length} linked record${missing.length===1?' is':'s are'} removed from the clinical timeline; retained in the audit.</p>`:''}<details class="linked-record-picker"><summary>Choose recorded medications, assessments or care (${selected.length} linked)</summary><p class="muted">Links retain the source record and its time.</p><label>Find a source record<input type="search" data-link-search data-current-record="${esc(currentId)}" placeholder="Search all recorded events"></label><div data-link-choices>${linkedRecordChoicesHTML({records,currentRecord:currentId,selected:links,clock})}</div></details></section>`;
}
export function recordFieldHTML(def,value='',values={}){
 if(def.label==='Problem / working differential')return icd10PickerHTML({...values,[def.label]:value},{required:!!def.required,maxLength:def.maxLength||500});
 const {label,type='text',required=false}=def,actual=value??def.value??'';
 if(def.choices?.length||def.presets?.length){
  const id='record-choice-'+(++choiceFieldSequence),control=treatmentChoiceControlHTML(def,actual,{id});
  return `<div class="field ${type==='textarea'||def.choices?.length>6?'wide':''}" data-editor-field="${esc(label)}"><span class="field-label">${esc(label)}${required?' <b>*</b>':''}</span>${control}${def.hint?`<small id="${id}-hint">${esc(def.hint)}</small>`:''}<small id="${id}-error" class="field-error" data-field-error="${esc(label)}" role="alert"></small></div>`;
 }
 const options=[...(def.options||[])];if(type==='select'&&!options.includes(actual))options.unshift(actual);
 const attrs=`name="${esc(label)}" aria-label="${esc(label)}" ${required?'required':''} data-field-label="${esc(label)}"`;
 let control;
 if(type==='select'&&options.length<=4)control=`<input type="hidden" ${attrs} value="${esc(actual)}"><div class="field-choices" role="group" aria-label="${esc(label)}">${options.map(option=>`<button type="button" data-action="record-choice" data-field="${esc(label)}" data-value="${esc(option)}" aria-pressed="${actual===option}">${esc(option||'Not recorded')}</button>`).join('')}</div>`;
 else if(type==='select')control=`<select ${attrs}>${options.map(option=>`<option value="${esc(option)}" ${option===actual?'selected':''}>${esc(option||'Not recorded')}</option>`).join('')}</select>`;
 else if(type==='textarea')control=`<textarea ${attrs} rows="3" maxlength="5000">${esc(actual)}</textarea>`;
 else control=`<input ${attrs} type="${type==='number'?'text':type}" ${type==='number'?`inputmode="decimal" data-number="true" ${def.min!==undefined?`data-min="${def.min}"`:''} ${def.max!==undefined?`data-max="${def.max}"`:''}`:''} ${type==='datetime-local'?'step="1"':''} value="${esc(actual)}">`;
 const content=type==='select'&&options.length<=4?`<span class="field-label">${esc(label)}${required?' <b>*</b>':''}</span>${control}`:`<label><span>${esc(label)}${required?' <b>*</b>':''}</span>${control}</label>`;
 return `<div class="field ${type==='textarea'?'wide':''}" data-editor-field="${esc(label)}">${content}${type==='datetime-local'?timeControlsHTML(label):''}<small class="field-error" data-field-error="${esc(label)}" role="alert"></small></div>`;
}
export function draftSaveLabel({hasDraft=false,fallback='New entry',available=true,conflict=false,pending=false}={}){return !hasDraft?fallback:!available?'Needs attention · local saving unavailable':conflict?'Needs attention · local save failed':pending?'Saving…':'Draft saved';}
export function populatedCount(defs,values){return defs.filter(d=>{const value=values[d.label];return value!==undefined&&value!==null&&String(value).trim()!==''&&!['Not entered','Not recorded','Unknown','Not assessed','Select outcome'].includes(String(value));}).length;}
export function recordEditorHTML({entry,values={},definitions=[],records=[],clock,saveState='Recorded',attribution='',reference='',closed=false,returnLabel='Back to timeline'}={}){
 const medication=entry.type==='Medication',label=medication?(values.Drug==='Other'?values['Other drug / fluid']:values.Drug)||'Medication':entry.type;
 const coreCount=medication?10:definitions.length>9?6:definitions.length,core=definitions.slice(0,coreCount),details=definitions.slice(coreCount);
 const snapshot=entry.type==='Medication'?[entry.mode,entry.data['Weight basis (snapshot)']||[entry.weight?entry.weight+' kg':'Weight not recorded',entry.weightBasis].filter(Boolean).join(' · ')].filter(Boolean).join(' · '):'';
 return `<section class="sheet-card continuous-record-editor" aria-label="${esc(entry.type)} sheet"><form id="record-editor-form" data-record-id="${esc(entry.id)}" autocomplete="off" novalidate><div class="sheet-heading"><div><h1>${esc(label)}</h1><p>Recorded ${esc(clock(entry.t))}${snapshot?' · '+esc(snapshot):''}</p></div><button type="button" data-action="close-record-editor">${esc(returnLabel)}</button></div>${closed?'<p class="notice">Encounter closed. Amendments preserve the original record and time.</p>':''}<p class="record-editor-error" data-record-error role="alert"></p>${attribution}<div class="form-grid record-core">${core.map(d=>recordFieldHTML(d,values[d.label],values)).join('')}</div>${details.length?`<details class="record-additional" data-counted-details><summary>Additional details <span data-populated-count>${populatedCount(details,values)}</span></summary><div class="form-grid">${details.map(d=>recordFieldHTML(d,values[d.label],values)).join('')}</div></details>`:''}${linkedRecordsHTML({records,links:values['Linked records'],currentId:entry.id,clock})}${reference}<details class="record-history"><summary>Record history &amp; corrections</summary><p>Original entry ${esc(clock(entry.entered||entry.t))}${entry.correction?' · amended':''}. Earlier values remain in the full audit.</p><button type="button" data-action="record-correction" data-kind="${esc(entry.id)}">Correct event time / remove from timeline</button></details><div class="sheet-save record-editor-footer"><span class="record-save-state" role="status">${esc(saveState)}</span><div class="secondary-actions"><button type="button" data-action="reassess-record" data-kind="${esc(entry.id)}">Reassess this event</button><button type="submit" class="primary">Save &amp; return</button></div></div></form></section>`;
}
export function fieldIssues(error,form){
 if(error?.issues&&Object.keys(error.issues).length)return error.issues;
 const controls=[...form.querySelectorAll('[name]')],message=error?.message||String(error||'Review this field.');
 if(error?.field)return {[error.field]:message};
 const invalid=controls.find(c=>c.dataset.number==='true'&&c.value.trim()!==''&&(!Number.isFinite(Number(c.value))||(c.dataset.min!==undefined&&Number(c.value)<Number(c.dataset.min))||(c.dataset.max!==undefined&&Number(c.value)>Number(c.dataset.max))));
 if(invalid)return {[invalid.name]:message};
 const normalized=message.toLowerCase();const matching=controls.filter(c=>c.name&&normalized.includes(c.name.toLowerCase())).sort((a,b)=>b.name.length-a.name.length)[0];
 if(matching)return {[matching.name]:message};
 const required=controls.find(c=>c.required&&!String(c.value||'').trim());if(required)return {[required.name]:message};
 const hints=[[/dose units|rate units|bolus units/,'Dose units'],[/dose number/,'Dose number'],[/dose|rate/,'Actual dose / rate'],[/weight basis|measured or estimated/,'Weight basis'],[/weight/,'Weight (kg)'],[/decision-maker/,'Decision-maker initials'],[/rationale/,'Clinical rationale / applicable protocol'],[/disposition|outcome/,'Outcome'],[/measurement time/,'Measured at (optional)'],[/time/,'Care time']];
 for(const [pattern,name] of hints)if(pattern.test(normalized)&&controls.some(c=>c.name===name))return {[name]:message};
 return {};
}
export function displayFieldIssues(form,error,{focus=false}={}){
 const issues=error?fieldIssues(error,form):{};
 for(const control of form.querySelectorAll('[name]')){control.removeAttribute('aria-invalid');control.removeAttribute('aria-describedby');}
 for(const target of form.querySelectorAll('[data-field-error]'))target.textContent='';
 for(const [name,message] of Object.entries(issues)){
  const control=[...form.querySelectorAll('[name]')].find(c=>c.name===name);if(!control)continue;
  control.setAttribute('aria-invalid','true');
  let target=[...form.querySelectorAll('[data-field-error]')].find(el=>el.dataset.fieldError===name);
  if(!target){target=document.createElement('small');target.className='field-error';target.dataset.fieldError=name;control.closest('.field')?.append(target);}
  if(target){target.id='field-error-'+[...form.querySelectorAll('[name]')].indexOf(control);target.textContent=message;control.setAttribute('aria-describedby',target.id);}
 }
 const first=Object.keys(issues)[0],banner=form.querySelector('[data-record-error],[data-flow-error],#vitals-error,#form-error');
 if(banner){banner.textContent=error?error.message||String(error):'';if(first){const button=document.createElement('button');button.type='button';button.textContent='Go to field';button.onclick=()=>focusField(form,first);banner.append(' ',button);}}
 if(focus&&first)focusField(form,first);return issues;
}
export function focusField(form,name){
 const control=[...form.querySelectorAll('[name]')].find(c=>c.name===name);if(!control)return;
 const target=control.type==='hidden'?control.closest?.('.field,.worksheet-field')?.querySelector('button:not(:disabled)')||control:control;
 for(let parent=target.parentElement;parent&&parent!==form;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
 target.scrollIntoView({block:'center',behavior:'auto'});target.focus({preventScroll:true});
}
export function validateEnteredTimes(values,now=Date.now()){
 for(const [key,value] of Object.entries(values)){
  if(!value||!['Care time','Administration time','Measured at (optional)','Specimen time','Requested time','Result time','Reviewed time','Handoff time','Assessment time'].includes(key))continue;
  const t=new Date(value).getTime();if(!Number.isFinite(t)||t>now+1000){const error=Error('Choose a valid '+key.toLowerCase()+' no later than now.');error.field=key;throw error;}
 }
 return values;
}
export function validateRecordNumbers(definitions,values){
 for(const field of definitions.filter(def=>def.type==='number')){
  const raw=String(values[field.label]??'').trim();if(!raw)continue;
  const value=Number(raw),min=field.min??0;
  if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)||!Number.isFinite(value)||value<min||(field.max!==undefined&&value>field.max)){
   const error=Error('Check '+field.label+': enter a plain decimal'+(field.max!==undefined?' from '+min+' to '+field.max:'')+'.');error.field=field.label;throw error;
  }
 }
 return values;
}
