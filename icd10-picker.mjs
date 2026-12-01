import {loadICD10Catalogue,searchICD10} from './icd10-search.mjs';

// Code selection is optional metadata on the clinician's own differential.
export const differentialField='Problem / working differential';
export const differentialCodeFields=['ICD-10-CM code','ICD-10-CM description','ICD-10-CM catalogue'];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalizedCode=value=>String(value??'').trim().replace(/[.\s]/g,'').toUpperCase();
let nextPickerId=0;
const mounts=new WeakMap();

export function icd10PickerHTML(values={}, {idPrefix='differential-icd',required=true,maxLength=500}={}){
 const id=String(idPrefix).replace(/[^a-zA-Z0-9_-]/g,'-')+'-'+(++nextPickerId);
 return `<div class="field wide icd10-picker" data-icd10-picker data-editor-field="${differentialField}">
  <label for="${id}"><span>${differentialField}${required?' <b>*</b>':''}</span></label>
  <input id="${id}" data-icd-query name="${differentialField}" aria-label="${differentialField}" data-field-label="${differentialField}" type="text" value="${esc(values[differentialField])}" ${required?'required':''} maxlength="${Math.max(160,Number(maxLength)||500)}" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-controls="${id}-options" aria-expanded="false" aria-describedby="${id}-help">
  ${differentialCodeFields.map((name,index)=>`<input type="hidden" data-icd-meta="${index}" name="${name}" value="${esc(values[name])}">`).join('')}
  <div class="icd10-help"><small id="${id}-help">Type freely. An ICD-10 code is optional.</small><button type="button" data-icd-find>Find code</button></div>
  <div class="icd10-selection" data-icd-selection hidden></div>
  <div class="icd10-results" data-icd-results hidden>
   <div class="icd10-results-head"><strong>Optional ICD-10 matches</strong><button type="button" data-icd-dismiss>Keep free text</button></div>
   <div id="${id}-options" role="listbox" aria-label="ICD-10 matches" data-icd-options></div>
   <small class="icd10-source" data-icd-source></small>
   <button type="button" data-icd-retry hidden>Retry code lookup</button>
  </div>
  <small class="icd10-status" data-icd-status role="status" aria-live="polite"></small>
  <small class="field-error" data-field-error="${differentialField}" role="alert"></small>
 </div>`;
}

export function differentialSelection(values,match,catalogue=''){
 const text=String(values[differentialField]??'');
 const code=String(match.displayCode||match.code||'');
 return {...values,
  [differentialField]:normalizedCode(text)===normalizedCode(code)?String(match.description||text):text,
  [differentialCodeFields[0]]:code,
  [differentialCodeFields[1]]:String(match.description||''),
  [differentialCodeFields[2]]:String(match.catalogue||catalogue||'')};
}

function mountPicker(container,{loadCatalogue,searchCatalogue,delay}){
 const input=container.querySelector('[data-icd-query]'),meta=differentialCodeFields.map((_,index)=>container.querySelector(`[data-icd-meta="${index}"]`));
 const selection=container.querySelector('[data-icd-selection]'),panel=container.querySelector('[data-icd-results]'),options=container.querySelector('[data-icd-options]'),status=container.querySelector('[data-icd-status]'),source=container.querySelector('[data-icd-source]'),retry=container.querySelector('[data-icd-retry]');
 if(!input||meta.some(item=>!item))return {destroy(){}};
 let destroyed=false,timer=null,request=0,active=-1,matches=[],bundle=null,internal=false,dismissedQuery=null,composing=false;
 const handlers=[];
 const listen=(target,type,handler)=>{target.addEventListener(type,handler);handlers.push([target,type,handler]);};
 const connected=()=>!destroyed&&container.isConnected!==false;
 const interactive=()=>!input.disabled&&!input.readOnly&&!input.matches?.(':disabled');
 const query=()=>String(input.value||'').trim();
 const usableQuery=()=>query().replace(/[^a-zA-Z0-9]/g,'').length>=2;
 const setStatus=message=>{status.textContent=message;};
 const renderSelection=()=>{
  const [code,description]=meta.map(item=>item.value);
  selection.hidden=!code;
  selection.innerHTML=code?`<div><strong>ICD-10 ${esc(code)}</strong><span>${esc(description)}</span></div><button type="button" data-icd-remove aria-label="Remove ICD-10 code">Remove code</button>`:'';
 };
 const close=()=>{
  if(timer!==null)clearTimeout(timer);timer=null;request++;active=-1;matches=[];
  panel.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
 };
 const dismiss=()=>{dismissedQuery=query();close();setStatus(meta[0].value?'Code selected.':'Free text kept.');};
 const emit=()=>{
  const EventType=input.ownerDocument?.defaultView?.Event||Event;
  internal=true;
  try{input.dispatchEvent(new EventType('input',{bubbles:true}));input.dispatchEvent(new EventType('change',{bubbles:true}));}finally{internal=false;}
 };
 const clearSelection=()=>{for(const field of meta)field.value='';renderSelection();};
 const highlight=index=>{
  active=index;
  for(const [i,option] of [...options.querySelectorAll('[data-icd-result]')].entries()){
   option.setAttribute('aria-selected',String(i===active));
   if(i===active){input.setAttribute('aria-activedescendant',option.id);option.scrollIntoView?.({block:'nearest'});}
  }
  if(active<0)input.removeAttribute('aria-activedescendant');
 };
 const select=index=>{
  if(!interactive())return;
  const match=matches[index];if(!match)return;
  const patch=differentialSelection({[differentialField]:input.value},match,bundle?.catalogue);
  input.value=patch[differentialField];meta.forEach((field,i)=>field.value=patch[differentialCodeFields[i]]);
  renderSelection();dismissedQuery=query();close();setStatus('Code selected.');emit();input.focus({preventScroll:true});
 };
 const runSearch=async()=>{
  if(timer!==null)clearTimeout(timer);timer=null;
  if(!connected()||!interactive()||composing)return;
  if(!usableQuery()){close();setStatus(query()?'Type at least two letters or a code to look up matches.':'');return;}
  const currentQuery=query(),token=++request;
  panel.hidden=false;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');active=-1;matches=[];options.innerHTML='';retry.hidden=true;
  setStatus('Loading code matches. You can keep typing or save free text.');
  try{
   const loaded=await loadCatalogue();
   if(!connected()||token!==request||currentQuery!==query())return;
   bundle=loaded;
   const result=searchCatalogue(loaded.index,currentQuery,{limit:8});
   matches=Array.isArray(result.matches)?result.matches.slice(0,8):[];
   options.innerHTML=matches.map((match,index)=>`<button type="button" role="option" tabindex="-1" aria-selected="false" id="${esc(options.id)}-${index}" data-icd-result="${index}"><strong>${esc(match.displayCode||match.code)}</strong><span>${esc(match.description)}</span></button>`).join('');
   source.textContent=loaded.shortLabel||loaded.metadata?.shortLabel||'Supplied code list';
   const total=Number(result.total)||matches.length;
   setStatus(matches.length?`${matches.length} of ${total.toLocaleString()} matches. ${total>matches.length?'Add words to narrow the list.':'Select a code or keep free text.'}`:'No match in this list. Your free-text differential can still be saved.');
  }catch{
   if(!connected()||token!==request)return;
   options.innerHTML='';matches=[];retry.hidden=false;source.textContent='';setStatus('Code lookup is unavailable. Your free-text differential can still be saved.');
  }
 };
 const schedule=()=>{close();timer=setTimeout(()=>{timer=null;runSearch();},delay);};
 listen(input,'input',()=>{
  if(internal)return;
  const hadCode=!!meta[0].value;clearSelection();dismissedQuery=null;
  if(hadCode)setStatus('Code removed after the differential changed. Choose a new match if useful.');
  if(composing)return;
  // The hidden metadata is cleared before this input event reaches form autosave.
  if(!usableQuery()){close();if(!hadCode)setStatus('');return;}
  schedule();
 });
 listen(input,'compositionstart',()=>{composing=true;close();});
 listen(input,'compositionend',()=>{composing=false;if(!meta[0].value)schedule();});
 listen(input,'focus',()=>{if(!meta[0].value&&query()!==dismissedQuery&&usableQuery())schedule();});
 listen(input,'keydown',event=>{
  if(event.isComposing||composing)return;
  if(event.key==='Escape'&&!panel.hidden){event.preventDefault();event.stopPropagation();dismiss();return;}
  if(event.key==='Tab'){close();return;}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   if(panel.hidden||!matches.length){if(usableQuery()){event.preventDefault();runSearch();}return;}
   event.preventDefault();highlight(active<0?(event.key==='ArrowDown'?0:matches.length-1):(active+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length);return;
  }
  if(event.key==='Enter'&&!panel.hidden&&active>=0){event.preventDefault();event.stopPropagation();select(active);}
 });
 listen(container,'focusout',event=>{if(event.relatedTarget&&!container.contains(event.relatedTarget))close();});
 listen(container,'click',event=>{
  const target=event.target.closest?.('button');if(!target||!container.contains(target))return;
  if(target.hasAttribute('data-icd-result')){select(Number(target.getAttribute('data-icd-result')));return;}
  if(target.hasAttribute('data-icd-remove')){if(!interactive())return;clearSelection();dismissedQuery=query();close();setStatus('Code removed. Your differential is kept.');emit();input.focus({preventScroll:true});return;}
  if(target.hasAttribute('data-icd-dismiss')){dismiss();input.focus({preventScroll:true});return;}
  if(target.hasAttribute('data-icd-find')||target.hasAttribute('data-icd-retry')){dismissedQuery=null;input.focus({preventScroll:true});runSearch();}
 });
 renderSelection();
 const controller={destroy(){if(destroyed)return;close();destroyed=true;for(const [target,type,handler] of handlers)target.removeEventListener(type,handler);mounts.delete(container);}};
 return controller;
}

export function wireICD10Pickers(root=globalThis.document,{loadCatalogue=loadICD10Catalogue,searchCatalogue=searchICD10,delay=140}={}){
 const containers=[...(root?.matches?.('[data-icd10-picker]')?[root]:[]),...(root?.querySelectorAll?.('[data-icd10-picker]')||[])];
 const controllers=[];
 for(const container of containers){
  let controller=mounts.get(container);
  if(!controller){controller=mountPicker(container,{loadCatalogue,searchCatalogue,delay});mounts.set(container,controller);}
  controllers.push(controller);
 }
 return {destroy(){for(const controller of controllers)controller.destroy();}};
}
