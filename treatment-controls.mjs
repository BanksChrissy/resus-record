// Optional documentation shortcuts. Each control still submits one ordinary
// scalar field; tapping a choice never supplies a time or an unselected finding.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const choicesOf=field=>(field.choices||field.presets||[]).map(String);
const numericEqual=(left,right)=>String(left).trim()!==''&&/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(left).trim())&&Number(left)===Number(right);

export function treatmentChoiceState(value,options,{multiple=false,numeric=false}={}){
 const text=String(value??''),choices=options.map(String);
 if(!multiple){const selected=choices.filter(option=>numeric?numericEqual(text,option):text===option);return {selected,custom:selected.length?'':text};}
 // A legacy/custom value is retained in full unless it consists of explicitly
 // selected, semicolon-delimited options. Unknown clauses survive every toggle.
 const parts=text.split(';'),selected=[],custom=[];
 for(const part of parts){const option=choices.find(choice=>choice===part.trim());if(option){if(!selected.includes(option))selected.push(option);}else custom.push(part);}
 return {selected,custom:custom.join(';').trim()};
}

export function toggleTreatmentChoice(value,option,options,{multiple=false,numeric=false}={}){
 const choice=String(option),choices=options.map(String);if(!choices.includes(choice))return String(value??'');
 const state=treatmentChoiceState(value,choices,{multiple,numeric});
 if(!multiple)return choice;
 const selected=new Set(state.selected);if(selected.has(choice))selected.delete(choice);else selected.add(choice);
 return [...choices.filter(item=>selected.has(item)),...(state.custom?[state.custom]:[])].join('; ');
}

export function treatmentChoiceControlHTML(field,value,{id,name=field.label,disabled=false,error=''}={}){
 const options=choicesOf(field);if(!options.length)return '';
 const numeric=field.type==='number',enumerated=field.type==='select',multiple=field.choiceMode==='multiple',label=field.displayLabel||field.label,current=String(value??'');
 const mode=numeric?'numeric':multiple?'multiple':'single',state=treatmentChoiceState(current,options,{multiple,numeric});
 const common=`id="${esc(id)}" name="${esc(name)}" aria-label="${esc(label)}" data-field-label="${esc(label)}" aria-invalid="${error?'true':'false'}" aria-describedby="${esc(id)}-error${field.hint?' '+esc(id)+'-hint':''}" ${field.required?'required':''} ${disabled?'disabled':''}${numeric?` data-number="true"${field.min!==undefined?` data-min="${esc(field.min)}"`:''}${field.max!==undefined?` data-max="${esc(field.max)}"`:''}`:''}`;
 const input=field.type==='textarea'?`<textarea ${common} rows="${field.rows||3}" data-treatment-value>${esc(current)}</textarea>`:`<input ${common} type="${enumerated?'hidden':'text'}" value="${esc(current)}" ${numeric?`inputmode="${field.integer?'numeric':'decimal'}"`:''} data-treatment-value>`;
 const custom=enumerated?input:`<details class="treatment-choice-custom" ${state.custom||error?'open':''}><summary>Custom / edit text</summary>${input}</details>`;
 return `<div class="treatment-choice-control" data-treatment-choice="${mode}"><div class="treatment-choice-tiles" role="group" aria-label="${esc(label)}">${options.map(option=>`<button type="button" class="treatment-choice-button" data-treatment-option="${esc(option)}" aria-pressed="${state.selected.includes(option)}" ${disabled?'disabled':''}>${!numeric?'<span class="treatment-choice-box" aria-hidden="true"></span>':''}<span>${esc(option)}</span></button>`).join('')}</div>${numeric?`<div class="treatment-choice-number">${input}<button type="button" data-treatment-clear ${disabled?'disabled':''}>Clear</button></div>`:`<div class="treatment-choice-tools"><span>${multiple?'Select all that apply':'Choose one'}</span><button type="button" data-treatment-clear ${disabled?'disabled':''}>Not recorded</button></div><p class="treatment-choice-selection" data-treatment-selection aria-live="polite">${esc(current||'Not recorded')}</p>${custom}`}</div>`;
}

function updateControl(control){
 const input=control.querySelector('[data-treatment-value]');if(!input)return;
 const buttons=[...control.querySelectorAll('[data-treatment-option]')],options=buttons.map(button=>button.dataset.treatmentOption);
 const state=treatmentChoiceState(input.value,options,{multiple:control.dataset.treatmentChoice==='multiple',numeric:control.dataset.treatmentChoice==='numeric'});
 for(const button of buttons)button.setAttribute('aria-pressed',String(state.selected.includes(button.dataset.treatmentOption)));
 const selected=control.querySelector('[data-treatment-selection]');if(selected)selected.textContent=String(input.value||'Not recorded');
}

export function updateTreatmentChoiceControls(root){
 if(!root?.querySelectorAll)return;for(const control of root.querySelectorAll('[data-treatment-choice]'))updateControl(control);
}

const mounts=new WeakMap();
export function wireTreatmentChoiceControls(root){
 if(!root?.querySelectorAll)return {destroy(){}};
 const existing=mounts.get(root);if(existing){updateTreatmentChoiceControls(root);return existing;}
 const cleanups=[];
 for(const control of root.querySelectorAll('[data-treatment-choice]')){
  const input=control.querySelector('[data-treatment-value]');if(!input)continue;
  const buttons=[...control.querySelectorAll('[data-treatment-option]')],options=buttons.map(button=>button.dataset.treatmentOption);
  const change=value=>{
   if(input.disabled)return;
   input.value=value;updateControl(control);
   const EventType=input.ownerDocument?.defaultView?.Event||Event;
   // Existing form autosave receives the fully updated scalar before it reads.
   input.dispatchEvent(new EventType('input',{bubbles:true}));
   input.dispatchEvent(new EventType('change',{bubbles:true}));
  };
  for(const button of buttons){
   const choose=()=>{if(!button.disabled)change(toggleTreatmentChoice(input.value,button.dataset.treatmentOption,options,{multiple:control.dataset.treatmentChoice==='multiple',numeric:control.dataset.treatmentChoice==='numeric'}));};
   button.addEventListener('click',choose);cleanups.push(()=>button.removeEventListener('click',choose));
  }
  const clear=control.querySelector('[data-treatment-clear]');if(clear){const reset=()=>{if(!clear.disabled)change('');};clear.addEventListener('click',reset);cleanups.push(()=>clear.removeEventListener('click',reset));}
  const sync=()=>updateControl(control);input.addEventListener('input',sync);input.addEventListener('change',sync);cleanups.push(()=>{input.removeEventListener('input',sync);input.removeEventListener('change',sync);});
  updateControl(control);
 }
 const controller={destroy(){for(const cleanup of cleanups)cleanup();mounts.delete(root);}};mounts.set(root,controller);return controller;
}
