import {gates,titles,byGate,normalizeAssessment,relatedReferences,assessmentSeed,validateReferencePack,referenceSearch} from './assessment-data.mjs';
import {loadBundledReference} from './reference-bundle.mjs';
import {activeObservationCount,observationSignature} from './touch-flow.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses=[['','Not assessed'],['present','Present'],['absent','Absent'],['uncertain','Uncertain']];
const groups=[...new Set(gates.map(g=>g.group))];
const dbName='resus-record-reference-v1';
let pack=null, loading=null, memoryOnly=false, packError='', packOrigin='';
async function referenceDB(){
 if(typeof indexedDB==='undefined')throw Error('Reference storage unavailable');
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(dbName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('reference');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||Error('Reference storage unavailable'));
  request.onblocked=()=>reject(Error('Close other tabs to access reference storage.'));
 });
}
async function dbAction(mode,fn){
 const db=await referenceDB();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('reference',mode),r=fn(tx.objectStore('reference'));let result;
  r.onsuccess=()=>{result=r.result;};
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error||Error('Reference storage failed'));tx.onabort=()=>reject(tx.error||Error('Reference storage interrupted'));
 });}finally{db.close();}
}
async function loadPack(){
 if(pack)return pack;
 if(!loading)loading=(async()=>{
  // Imported overrides are optional. The entire default reference ships with the app.
  try{const stored=await dbAction('readonly',s=>s.get('book'));if(stored){pack=validateReferencePack(stored);packOrigin='local override';return pack;}}
  catch(e){/* Local override storage is not needed for the bundled reference. */}
  try{pack=validateReferencePack(await loadBundledReference());packOrigin='bundled';packError='';return pack;}
  catch(e){packError='Built-in reference could not load. Reconnect and retry; the chapter index and original pathways remain available.';return null;}
 })().finally(()=>{loading=null;});
 return loading;
}
export async function removeReferencePack(){
 if(!memoryOnly)await dbAction('readwrite',s=>s.delete('book'));
 pack=null;memoryOnly=false;packError='';packOrigin='';
 return loadPack();
}
async function importPack(file){
 if(!file||file.size>3000000)throw Error('Choose the reference-pack JSON (maximum 3 MB).');
 const next=validateReferencePack(JSON.parse(await file.text()));
 if(loading)await loading;
 pack=next;memoryOnly=false;packError='';packOrigin='local override';
 try{await dbAction('readwrite',s=>s.put(next,'book'));}
 catch(e){memoryOnly=true;packError='Override loaded for this session only. Local storage failed.';}
}
const contextualGroups=pathway=>{
 const map={'Breathing difficulty':'Breathing / chest pain','Chest pain':'Breathing / chest pain','Collapse / syncope':'Neurological / behavioral','Shock / poor perfusion':'Shock / rhythm','Altered mental status':'Neurological / behavioral','Focal deficit / seizure':'Neurological / behavioral','Trauma / bleeding':'Trauma / environment / child','Abdominal / pelvic pain':'Abdominal / GU / pregnancy','Pregnancy / postpartum':'Abdominal / GU / pregnancy','Pediatric':'Trauma / environment / child'};
 return [...new Set((pathway?.presentations||[]).map(t=>map[t]).filter(Boolean))];
};
function pageText(p,first=false){return '<details class="ass-page" '+(first?'open':'')+'><summary>Source PDF page '+p.page+'</summary><pre>'+esc(p.text)+'</pre></details>';}
function chapterHTML(id){
 const c=pack?.chapters.find(c=>c.id===id);
 if(!c)return '<div class="ass-chapter"><h4>'+esc(id+' '+titles[id])+'</h4><p>Loading the built-in clinical reference. If unavailable, reconnect and retry under Reference sources. The original diagnostic pathways remain available.</p></div>';
 return '<div class="ass-chapter"><h4>'+esc(c.id+' — '+c.title)+'</h4><p class="diag-small">'+esc(c.category)+' · Source PDF pages '+c.pages.map(p=>p.page).join(', ')+' · Text extraction; consult the original PDF for diagrams and table layout.</p>'+c.pages.map((p,i)=>pageText(p,i===0)).join('')+'</div>';
}
function refButton(id,reasons=[],current=''){
 const title=pack?.chapters.find(c=>c.id===id)?.title||titles[id];
 return '<article class="ass-ref"><button type="button" data-ass-chapter="'+esc(id)+'" aria-pressed="'+(current===id)+'"><span>'+esc(title)+'</span><small>'+esc(id)+' ›</small></button>'+(reasons.length?'<p class="diag-small">'+esc(reasons.filter(r=>r.startsWith('Draft finding: ')).map(r=>r.slice(15)).join(' · ')||reasons.join(' · '))+'</p>':'')+'</article>';
}
function readerHTML(state){
 return state.chapter?'<div class="ass-reader-head"><strong>Clinical reference</strong><button type="button" data-ass-reader-close>Close chapter</button></div>'+chapterHTML(state.chapter):'';
}
function libraryResults(state){
 const rows=referenceSearch(pack,state.query,state.fullText),shown=rows.slice(0,state.limit);
 return '<p class="diag-small" role="status">'+rows.length+' references</p>'+shown.map(c=>refButton(c.id,[],state.chapter)).join('')+(shown.length<rows.length?'<button type="button" data-ass-more>Show more ('+(rows.length-shown.length)+')</button>':'');
}
function relatedHTML(state){
 const refs=relatedReferences(state),linked=refs.filter(r=>r.reasons.some(reason=>reason.startsWith('Draft finding: '))),others=refs.filter(r=>!linked.some(x=>x.id===r.id));
 return '<div class="ass-related"><p class="diag-small">Reference connections only. No probability or exclusion rule.</p>'+(refs.length?(linked.length?'<h4>Linked to observed findings ('+linked.length+')</h4>'+linked.map(r=>refButton(r.id,r.reasons,state.chapter)).join(''):'')+(others.length?'<details class="ass-alternatives" '+(!linked.length?'open':'')+'><summary>All other branch references ('+others.length+')</summary>'+others.map(r=>refButton(r.id,r.reasons,state.chapter)).join('')+'</details>':''):'<p>Select a presentation to see related clinical topics.</p>')+'</div>';
}
function sourceList(state){
 if(!pack)return '';
 const pages=[...pack.assessment,...pack.supplements].sort((a,b)=>a.page-b.page),selected=pages.find(p=>p.page===state.sourcePage);
 return '<details class="ass-source ass-support"><summary>Assessment book and shared references ('+pages.length+' pages)</summary><label>Source PDF page <select data-ass-source><option value="0">Choose a page…</option>'+pages.map(p=>'<option value="'+p.page+'" '+(state.sourcePage===p.page?'selected':'')+'>Page '+p.page+' — '+esc(p.text.split('\n').slice(0,3).join(' / ').slice(0,90))+'</option>').join('')+'</select></label>'+(selected?'<pre>'+esc(selected.text)+'</pre>':'')+'</details>';
}
const quickBranches=[['lower','Dyspnea'],['chest','Chest pain'],['low-flow','Poor perfusion'],['global','Altered / seizure'],['local','Abdominal pain'],['injury','Trauma']];
function quickBranchesHTML(state){
 return '<div class="ass-quick-branches">'+quickBranches.map(([id,label])=>'<button type="button" data-ass-gate="'+id+'" data-ass-shortcut="'+id+'" aria-pressed="'+state.gates.includes(id)+'">'+esc(label)+'</button>').join('')+'</div>';
}
function findingsHTML(g,state,seen){
 const fs=g.findings.filter(f=>{if(seen.has(f.id))return false;seen.add(f.id);return true;});
 return '<section class="ass-findings" data-ass-gate-findings="'+g.id+'"><div class="ass-card-heading"><h4>'+esc(g.title)+'</h4><button type="button" data-ass-gate="'+g.id+'" aria-pressed="true" aria-label="Remove '+esc(g.title)+'">Remove</button></div><p class="ass-guidance">'+esc(g.prompt)+'</p>'+fs.map(f=>'<div class="ass-finding"><span class="ass-finding-name">'+esc(f.title)+'</span><div class="ass-state-buttons" role="group" aria-label="'+esc(f.title)+'">'+statuses.map(([v,t])=>'<button type="button" data-ass-observation="'+esc(f.id)+'" data-ass-value="'+v+'" data-ass-pick="'+esc(f.id+':'+v)+'" aria-label="'+esc(t+': '+f.title)+'" aria-pressed="'+((state.findings[f.id]||'')===v)+'">'+esc(v===''?'—':v==='present'?'Present':v==='absent'?'Absent':'Unsure')+'</button>').join('')+'</div><select class="ass-compact-status" data-ass-finding="'+esc(f.id)+'" aria-label="'+esc(f.title)+'">'+statuses.map(([v,t])=>'<option value="'+v+'" '+((state.findings[f.id]||'')===v?'selected':'')+'>'+t+'</option>').join('')+'</select></div>').join('')+'</section>';
}
function activeFindingsHTML(state){
 const seen=new Set();
 return state.gates.length?state.gates.map(id=>findingsHTML(byGate.get(id),state,seen)).join(''):'<div class="ass-empty">Select a presenting problem above to see the findings you can record.</div>';
}
function branchGroupsHTML(state,pathway){
 const context=contextualGroups(pathway);
 return '<details class="ass-other-branches" '+(context.length?'open':'')+'><summary>All presentations and systems</summary><div class="ass-group-grid">'+groups.map(group=>{
  const items=gates.filter(g=>g.group===group);
  return '<details class="ass-group" data-ass-group="'+esc(group)+'" '+(items.some(g=>state.gates.includes(g.id))||context.includes(group)?'open':'')+'><summary>'+esc(group)+'</summary><div class="ass-gates">'+items.map(g=>'<button type="button" data-ass-gate="'+g.id+'" aria-pressed="'+state.gates.includes(g.id)+'">'+esc(g.title)+'</button>').join('')+'</div></details>';
 }).join('')+'</div></details>';
}
function saveBarHTML(state){
 const n=activeObservationCount(state.gates,state.findings,gates),sig=observationSignature(state.gates,state.findings,gates),saved=!!state.recordedAt&&state.recordedSignature===sig;
 const count=relatedReferences(state).length;
 const stamp=saved?'Findings recorded · '+new Date(state.recordedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):n?n+' selected · draft':'No findings selected';
 return `<div class="ass-save-bar" data-progress="${saved?'recorded':n?'draft':'empty'}">
  <strong data-ass-save-status role="status">${esc(stamp)}</strong>
  <div class="ass-save-actions">
   <button type="button" data-ass-reference-toggle aria-label="References (${count})" aria-expanded="${state.referenceOpen}"><span class="ref-full">References</span><span class="ref-short">Refs</span> (${count})</button>
   <button type="button" class="primary" data-ass-save ${!n||saved?'disabled':''}>${saved?'Recorded ✓':'Record findings'}</button>
   ${saved?'<button type="button" data-ass-repeat>Record repeat</button>':''}
   <details class="ass-save-more"><summary>More</summary><div class="ass-extra-actions"><button type="button" data-ass-document ${!state.gates.length?'disabled':''}>Review / document assessment</button><button type="button" data-ass-reset>Clear assessment draft</button></div></details>
  </div>
 </div>`;
}
function packPanelHTML(){
 return '<details class="ass-source ass-pack"><summary>Reference sources · '+esc(pack?('219 chapters · '+packOrigin+' · '+pack.version):packError?'Reference unavailable':'Loading library…')+'</summary><p class="diag-small">Bundled offline educational material. The July 2026 SNHD baseline is not independently audited against subsequent changes. Verify current authorized protocols. Original PDF diagrams and table formatting are not preserved.</p>'+(!pack?'<button type="button" data-ass-retry>Retry built-in reference</button>':'')+'<label>Optional reference override JSON <input type="file" accept=".json,application/json" data-ass-pack></label>'+(packOrigin==='local override'?'<button type="button" data-ass-remove>Restore built-in reference</button>':'')+'<p role="status" data-ass-status>'+esc(packError||(pack?(memoryOnly?'Override in memory only.':'Reference loaded.'):'Loading bundled reference.'))+'</p></details>';
}
function renderInner(state,{pathway}){
 return '<div class="ass-layout ass-touch-layout"><section class="ass-clinical-pane"><div class="ass-entry-head"><h3>Presenting problem</h3><small>Select one or more</small></div><div data-ass-quick>'+quickBranchesHTML(state)+'</div><div data-ass-branches>'+branchGroupsHTML(state,pathway)+'</div><div class="ass-findings-title"><h3>Exam findings</h3><small>— = not assessed. Only explicit findings are recorded.</small></div><div data-ass-active-findings>'+activeFindingsHTML(state)+'</div><div data-ass-save-bar>'+saveBarHTML(state)+'</div></section><aside class="ass-reference-pane" data-ass-reference-panel data-reference-open="'+state.referenceOpen+'" aria-label="Clinical reference"><div class="ass-reference-head"><h3>Clinical reference</h3><button type="button" data-ass-reference-close aria-label="Close clinical reference">Close</button></div><p class="ass-warning">Educational reference only. Findings do not establish or exclude disease. Do not delay indicated care; verify current protocols.</p><details class="ass-library" '+(state.query?'open':'')+'><summary>Search 219 topics</summary><label><span class="diag-visually-hidden">Search clinical reference</span><input data-ass-query type="search" value="'+esc(state.query)+'" placeholder="Condition, mechanism, term…" autocomplete="off"></label><label><input type="checkbox" data-ass-full '+(state.fullText?'checked':'')+'> Include full chapter text</label><div data-ass-library-results>'+libraryResults(state)+'</div></details><section class="ass-reader" data-ass-reader '+(state.chapter?'':'hidden')+'>'+readerHTML(state)+'</section><div data-ass-related>'+relatedHTML(state)+'</div><div data-ass-sources>'+sourceList(state)+packPanelHTML()+'</div></aside></div>';
}
export function assessmentHTML(state={},context={}){
 return '<section class="integrated-assessment" data-ass-root>'+renderInner(normalizeAssessment(state),context)+'</section>';
}
export function wireAssessment(root,{state={},mode,pathway,vitals,onChange=()=>{},onDocument=()=>{},onQuickRecord=()=>null}={}){
 const panel=root?.querySelector?.('[data-ass-root]');if(!panel)return;
 let current=normalizeAssessment(state);
 const set=patch=>{current=normalizeAssessment({...current,...patch});onChange(current);};
 const focus=(attr,value)=>[...panel.querySelectorAll('['+attr+']')].find(el=>el.getAttribute(attr)===value)?.focus?.({preventScroll:true});
 const part=(selector,markup)=>{const target=panel.querySelector(selector);if(target)target.innerHTML=markup;};
 function syncBranches(){
  for(const el of panel.querySelectorAll('[data-ass-gate]'))el.setAttribute('aria-pressed',String(current.gates.includes(el.getAttribute('data-ass-gate'))));
 }
 function syncObservations(){
  for(const el of panel.querySelectorAll('[data-ass-observation]'))el.setAttribute('aria-pressed',String((current.findings[el.getAttribute('data-ass-observation')]||'')===el.getAttribute('data-ass-value')));
  for(const el of panel.querySelectorAll('[data-ass-finding]'))el.value=current.findings[el.getAttribute('data-ass-finding')]||'';
 }
 function syncReader(scroll=false){
  const reader=panel.querySelector('[data-ass-reader]');if(!reader)return;
  reader.hidden=!current.chapter;reader.innerHTML=readerHTML(current);
  for(const el of panel.querySelectorAll('[data-ass-chapter]'))el.setAttribute('aria-pressed',String(current.chapter===el.getAttribute('data-ass-chapter')));
  if(scroll&&current.chapter){const side=panel.querySelector('[data-ass-reference-panel]');if(side&&typeof reader.offsetTop==='number')side.scrollTop=Math.max(0,reader.offsetTop-8);}
 }
 function syncReferenceOpen(){
  const side=panel.querySelector('[data-ass-reference-panel]');if(side)side.setAttribute('data-reference-open',String(current.referenceOpen));
  for(const el of panel.querySelectorAll('[data-ass-reference-toggle]'))el.setAttribute('aria-expanded',String(current.referenceOpen));
 }
 function refreshRelated(){
  const opened=panel.querySelector('.ass-alternatives')?.open;
  part('[data-ass-related]',relatedHTML(current));
  if(opened){const el=panel.querySelector('.ass-alternatives');if(el)el.open=true;}
 }
 function refreshLibrary(){part('[data-ass-library-results]',libraryResults(current));}
 function refreshSave(){part('[data-ass-save-bar]',saveBarHTML(current));}
 function refreshReference(){if(!panel.isConnected)return;refreshLibrary();refreshRelated();syncReader();part('[data-ass-sources]',sourceList(current)+packPanelHTML());}
 function setObservation(id,status){
  if(!current.gates.some(g=>byGate.get(g).findings.some(f=>f.id===id))||!statuses.some(([v])=>v===status))return;
  const findings={...current.findings};if(status)findings[id]=status;else delete findings[id];
  set({findings});syncObservations();refreshRelated();refreshSave();
 }
 function toggleGate(id,shortcut=false){
  if(!byGate.has(id))return;
  const selected=current.gates.includes(id),next=selected?current.gates.filter(x=>x!==id):[...current.gates,id];
  // Retain observations if shared with another active branch, but never revive
  // hidden observations from a deselected branch in a later assessment.
  const remaining=new Set(next.flatMap(g=>byGate.get(g).findings.map(f=>f.id)));
  const findings=Object.fromEntries(Object.entries(current.findings).filter(([key])=>remaining.has(key)));
  if(selected&&Object.keys(findings).length<Object.keys(current.findings).length&&current.recordedSignature!==observationSignature(current.gates,current.findings,gates)&&typeof window!=='undefined'&&!window.confirm('Remove this branch and its unrecorded observations? Previously recorded events stay unchanged.'))return;
  set({gates:next,findings});syncBranches();part('[data-ass-active-findings]',activeFindingsHTML(current));refreshRelated();refreshSave();
  if(!selected&&shortcut){const target=panel.querySelector('[data-ass-gate-findings="'+id+'"]');if(target&&typeof target.scrollIntoView==='function')target.scrollIntoView({block:'nearest',behavior:'auto'});}
 }
 function record(repeat=false){
  if(!activeObservationCount(current.gates,current.findings,gates))return;
  const sig=observationSignature(current.gates,current.findings,gates),same=current.recordedAt&&current.recordedSignature===sig;
  if(same&&!repeat)return;
  if(same&&repeat&&typeof window!=='undefined'&&!window.confirm('Record these same observations again at the current time?'))return;
  const t=onQuickRecord(assessmentSeed(current,pack?.version));
  if(Number.isFinite(t)&&t>0){set({recordedSignature:sig,recordedAt:t});refreshSave();}
 }
 // A short or empty exam has an inline action bar. Keep newly opened
 // actions visible even when More was the last control on screen.
 panel.addEventListener?.('toggle',e=>{
  if(e.target.open&&e.target.matches?.('.ass-save-more'))e.target.scrollIntoView?.({block:'nearest'});
 },true);
 panel.onkeydown=e=>{
  if(e.key!=='Escape')return;
  const menu=panel.querySelector('.ass-save-more[open]');
  if(current.referenceOpen&&panel.querySelector('[data-ass-reference-close]')?.getClientRects?.().length){
   set({referenceOpen:false});syncReferenceOpen();focus('data-ass-reference-toggle','');
  }else if(menu){menu.open=false;menu.querySelector('summary')?.focus();}
 };
 panel.oninput=e=>{
  if(!e.target.matches('[data-ass-query]'))return;
  set({query:e.target.value,limit:24});refreshLibrary();
 };
 panel.onchange=async e=>{
  const el=e.target;
  if(el.matches('[data-ass-finding]'))setObservation(el.getAttribute('data-ass-finding'),el.value);
  else if(el.matches('[data-ass-full]')){set({fullText:el.checked,limit:24});refreshLibrary();}
  else if(el.matches('[data-ass-source]')){set({sourcePage:Number(el.value)});part('[data-ass-sources]',sourceList(current)+packPanelHTML());const d=panel.querySelector('.ass-support');if(d)d.open=true;}
  else if(el.matches('[data-ass-pack]')){const status=panel.querySelector('[data-ass-status]');if(status)status.textContent='Validating reference pack…';try{await importPack(el.files?.[0]);refreshReference();}catch(err){if(status)status.textContent='Import failed: '+err.message;}}
 };
 panel.onclick=async e=>{
  const b=e.target.closest?.('button');if(!b||!panel.contains(b))return;
  if(b.hasAttribute('data-ass-observation'))setObservation(b.getAttribute('data-ass-observation'),b.getAttribute('data-ass-value'));
  else if(b.hasAttribute('data-ass-gate'))toggleGate(b.getAttribute('data-ass-gate'),b.hasAttribute('data-ass-shortcut'));
  else if(b.hasAttribute('data-ass-chapter')){const id=b.getAttribute('data-ass-chapter');set({chapter:current.chapter===id?'':id,referenceOpen:true});syncReferenceOpen();syncReader(true);}
  else if(b.hasAttribute('data-ass-reader-close')){set({chapter:''});syncReader();}
  else if(b.hasAttribute('data-ass-reference-toggle')){
   set({referenceOpen:!current.referenceOpen});syncReferenceOpen();
   if(current.referenceOpen)focus('data-ass-reference-close','');
  }
  else if(b.hasAttribute('data-ass-reference-close')){set({referenceOpen:false});syncReferenceOpen();focus('data-ass-reference-toggle','');}
  else if(b.hasAttribute('data-ass-more')){set({limit:current.limit+24});refreshLibrary();}
  else if(b.hasAttribute('data-ass-save'))record();
  else if(b.hasAttribute('data-ass-repeat'))record(true);
  else if(b.hasAttribute('data-ass-reset')){
   if(typeof window==='undefined'||window.confirm('Clear the unrecorded assessment draft? Previously logged events stay unchanged.')){
    set({gates:[],findings:{},recordedSignature:'',recordedAt:0});syncBranches();part('[data-ass-active-findings]',activeFindingsHTML(current));refreshRelated();refreshSave();
   }
  }
  else if(b.hasAttribute('data-ass-document')&&current.gates.length)onDocument(assessmentSeed(current,pack?.version));
  else if(b.hasAttribute('data-ass-retry')){await loadPack();refreshReference();}
  else if(b.hasAttribute('data-ass-remove')){if(typeof window!=='undefined'&&!window.confirm('Restore bundled reference? Patient records will not change.'))return;try{await removeReferencePack();refreshReference();}catch(err){const status=panel.querySelector('[data-ass-status]');if(status)status.textContent=err.message;}}
 };
 if(!pack)loadPack().then(()=>refreshReference());
}
