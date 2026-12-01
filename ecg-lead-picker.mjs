// Clinician-entered observations only. This picker does not interpret a tracing,
// infer a diagnosis, or treat an untouched lead as normal.
import {treatmentChoiceState,toggleTreatmentChoice} from './treatment-controls.mjs';

export const ECG_LEADS=Object.freeze(['I','II','III','aVR','aVL','aVF','V1','V2','V3','V4','V5','V6']);
export const ECG_LEAD_LAYOUT=Object.freeze(['I','aVR','V1','V4','II','aVL','V2','V5','III','aVF','V3','V6']);
export const ECG_FINDING_GROUPS=Object.freeze([
 {label:'ST segment',options:Object.freeze(['ST elevation','ST depression'])},
 {label:'T wave',options:Object.freeze(['T-wave inversion','Peaked T wave','Flat T wave','Biphasic T wave'])},
 {label:'QRS',options:Object.freeze(['Q wave','QS complex','Prominent R wave','Small R wave','Wide QRS','Fragmented QRS'])},
 {label:'Other observations',options:Object.freeze(['U wave','P-wave inversion','Artifact','Lead unreadable','No abnormality noted'])}
]);
export const ECG_FINDINGS=Object.freeze(ECG_FINDING_GROUPS.flatMap(group=>group.options));
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ecgLeadFieldName=lead=>'Lead '+lead+' findings';
export const isECGLeadField=field=>ECG_LEADS.some(lead=>ecgLeadFieldName(lead)===(typeof field==='string'?field:field?.label));
export const ecgLeadFields=()=>ECG_LEADS.map(lead=>({label:ecgLeadFieldName(lead),type:'textarea',wide:true}));

export function ecgLeadFindingState(value=''){
 const state=treatmentChoiceState(String(value??''),ECG_FINDINGS,{multiple:true});
 return {...state,count:state.selected.length+(state.custom?1:0)};
}
export function toggleECGLeadFinding(value,option){return toggleTreatmentChoice(String(value??''),option,ECG_FINDINGS,{multiple:true});}
export function setECGLeadCustomFindings(value,custom){
 const {selected}=ecgLeadFindingState(value);
 return [...selected,String(custom??'').trim()].filter(Boolean).join('; ');
}

export function ecgLeadPickerHTML({row={},rowId=row.id,prefix='ecg-'+rowId,disabled=false}={}){
 const panelId=prefix+'-lead-options';
 const inputs=ECG_LEADS.map(lead=>`<input type="hidden" name="ECG recordings[${esc(rowId)}][${esc(ecgLeadFieldName(lead))}]" value="${esc(row[ecgLeadFieldName(lead)]||'')}" data-ecg-lead-value="${esc(lead)}" ${disabled?'disabled':''}>`).join('');
 const leads=ECG_LEAD_LAYOUT.map(lead=>{
  const value=String(row[ecgLeadFieldName(lead)]||''),state=ecgLeadFindingState(value);
  return `<button type="button" class="ecg-lead-button" data-ecg-lead="${esc(lead)}" data-has-findings="${Boolean(value.trim())}" aria-expanded="false" aria-controls="${esc(panelId)}" aria-label="Lead ${esc(lead)}: ${esc(value||'Not recorded')}"><span class="ecg-lead-name">${esc(lead)}<span class="ecg-lead-count" data-ecg-lead-count ${state.count?'':'hidden'}>${state.count}</span></span><span class="ecg-lead-summary" data-ecg-lead-summary>${esc(value||'Not recorded')}</span></button>`;
 }).join('');
 const choices=ECG_FINDING_GROUPS.map(group=>`<div class="ecg-finding-group"><h5>${esc(group.label)}</h5><div class="ecg-finding-options" role="group" aria-label="${esc(group.label)}">${group.options.map(option=>`<button type="button" data-ecg-finding="${esc(option)}" aria-pressed="false" ${disabled?'disabled':''}><span class="ecg-finding-check" aria-hidden="true"></span>${esc(option)}</button>`).join('')}</div></div>`).join('');
 return `<div class="ecg-lead-picker" data-ecg-lead-picker data-recording-id="${esc(rowId)}"><div class="ecg-lead-heading"><h4>Lead findings</h4><span>Tap a lead · select all that apply</span></div>${inputs}<div class="ecg-lead-grid" role="group" aria-label="12-lead findings">${leads}</div><section class="ecg-lead-options" id="${esc(panelId)}" data-ecg-options hidden tabindex="-1" aria-label="Lead findings options"><div class="ecg-options-heading"><h4 data-ecg-active-title>Lead findings</h4><button type="button" data-ecg-close aria-label="Close lead findings">Done</button></div>${choices}<details class="ecg-custom-findings" data-ecg-custom-details><summary>Other findings / notes</summary><label><span data-ecg-custom-label>Custom findings</span><textarea rows="2" data-ecg-custom aria-label="Custom lead findings" ${disabled?'disabled':''}></textarea></label></details><div class="ecg-options-footer"><span data-ecg-selection aria-live="polite">Not recorded</span><button type="button" data-ecg-clear ${disabled?'disabled':''}>Clear this lead</button></div></section></div>`;
}

function controls(picker){
 return {inputs:[...picker.querySelectorAll('[data-ecg-lead-value]')],leads:[...picker.querySelectorAll('[data-ecg-lead]')],options:[...picker.querySelectorAll('[data-ecg-finding]')],panel:picker.querySelector('[data-ecg-options]'),custom:picker.querySelector('[data-ecg-custom]')};
}
function refreshPicker(picker){
 const {inputs,leads,options,panel,custom}=controls(picker),active=picker.dataset.ecgActiveLead||'';
 const inputFor=lead=>inputs.find(input=>input.dataset.ecgLeadValue===lead);
 for(const button of leads){
  const lead=button.dataset.ecgLead,value=String(inputFor(lead)?.value||''),state=ecgLeadFindingState(value);
  button.setAttribute('aria-expanded',String(lead===active));
  button.setAttribute('aria-label','Lead '+lead+': '+(value||'Not recorded'));
  button.dataset.hasFindings=String(Boolean(value.trim()));
  const summary=button.querySelector('[data-ecg-lead-summary]');if(summary)summary.textContent=value||'Not recorded';
  const count=button.querySelector('[data-ecg-lead-count]');if(count){count.textContent=String(state.count);count.hidden=!state.count;}
 }
 if(panel)panel.hidden=!active;
 if(!active)return;
 const input=inputFor(active),value=String(input?.value||''),state=ecgLeadFindingState(value);
 if(panel)panel.setAttribute('aria-label','Lead '+active+' findings');
 const title=picker.querySelector('[data-ecg-active-title]');if(title)title.textContent='Lead '+active;
 const label=picker.querySelector('[data-ecg-custom-label]');if(label)label.textContent='Custom findings for '+active;
 if(custom){if(custom.value!==state.custom)custom.value=state.custom;custom.setAttribute('aria-label','Custom findings for '+active);}
 for(const button of options)button.setAttribute('aria-pressed',String(state.selected.includes(button.dataset.ecgFinding)));
 const selection=picker.querySelector('[data-ecg-selection]');if(selection)selection.textContent=value||'Not recorded';
}
export function updateECGLeadPickers(root){
 if(!root?.querySelectorAll)return;
 for(const picker of root.querySelectorAll('[data-ecg-lead-picker]'))refreshPicker(picker);
}
const mounts=new WeakMap();
export function wireECGLeadPickers(root){
 if(!root?.querySelectorAll)return {destroy(){}};
 const existing=mounts.get(root);if(existing){updateECGLeadPickers(root);return existing;}
 const cleanups=[];
 const listen=(node,type,handler)=>{if(!node)return;node.addEventListener(type,handler);cleanups.push(()=>node.removeEventListener(type,handler));};
 for(const picker of root.querySelectorAll('[data-ecg-lead-picker]')){
  const {inputs,leads,options,panel,custom}=controls(picker);
  const activeInput=()=>inputs.find(input=>input.dataset.ecgLeadValue===picker.dataset.ecgActiveLead);
  const close=()=>{const active=picker.dataset.ecgActiveLead;picker.dataset.ecgActiveLead='';refreshPicker(picker);leads.find(button=>button.dataset.ecgLead===active)?.focus?.();};
  const change=value=>{
   const input=activeInput();if(!input||input.disabled)return;
   input.value=value;refreshPicker(picker);
   const EventType=input.ownerDocument?.defaultView?.Event||Event;
   input.dispatchEvent(new EventType('input',{bubbles:true}));
   input.dispatchEvent(new EventType('change',{bubbles:true}));
  };
  for(const button of leads)listen(button,'click',()=>{
   picker.dataset.ecgActiveLead=button.dataset.ecgLead;refreshPicker(picker);
   const details=picker.querySelector('[data-ecg-custom-details]');if(details)details.open=Boolean(ecgLeadFindingState(activeInput()?.value).custom);
   panel?.focus?.({preventScroll:true});
   panel?.scrollIntoView?.({block:'start'});
  });
  for(const button of options)listen(button,'click',()=>{if(!button.disabled)change(toggleECGLeadFinding(activeInput()?.value,button.dataset.ecgFinding));});
  const clear=picker.querySelector('[data-ecg-clear]');listen(clear,'click',()=>{if(!clear.disabled)change('');});
  listen(custom,'input',event=>{event.stopPropagation?.();if(!custom.disabled)change(setECGLeadCustomFindings(activeInput()?.value,custom.value));});
  listen(picker.querySelector('[data-ecg-close]'),'click',close);
  listen(panel,'keydown',event=>{if(event.key==='Escape'){event.preventDefault?.();event.stopPropagation?.();close();}});
  for(const input of inputs){listen(input,'input',()=>refreshPicker(picker));listen(input,'change',()=>refreshPicker(picker));}
  refreshPicker(picker);
 }
 const controller={destroy(){for(const cleanup of cleanups)cleanup();mounts.delete(root);}};mounts.set(root,controller);return controller;
}
