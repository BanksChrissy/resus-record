import {gates,titles,byGate,normalizeAssessment,relatedReferences,assessmentSeed,validateReferencePack,referenceSearch} from './assessment-data.mjs';
import {loadBundledReference} from './reference-bundle.mjs';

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
 return '<article class="ass-ref"><button type="button" data-ass-chapter="'+esc(id)+'" aria-expanded="'+(current===id)+'"><span>'+esc(id+' · '+(pack?.chapters.find(c=>c.id===id)?.title||titles[id]))+'</span><span aria-hidden="true">'+(current===id?'−':'+')+'</span></button>'+(reasons.length?'<p class="diag-small">'+esc(reasons.join(' · '))+'</p>':'')+(current===id?chapterHTML(id):'')+'</article>';
}
function libraryResults(state){
 const rows=referenceSearch(pack,state.query,state.fullText),shown=rows.slice(0,state.limit);
 return '<p class="diag-small" role="status">'+rows.length+' references · chapter order</p>'+shown.map(c=>refButton(c.id,[],state.chapter)).join('')+(shown.length<rows.length?'<button type="button" data-ass-more>Show more ('+(rows.length-shown.length)+')</button>':'');
}
function relatedHTML(state){
 const refs=relatedReferences(state);
 const linked=refs.filter(r=>r.reasons.some(reason=>reason.startsWith('Draft finding: ')));
 const others=refs.filter(r=>!linked.some(x=>x.id===r.id));
 return '<div class="ass-related"><p class="diag-small">Reference connections, not a ranking or rule-out. All branch alternatives remain available; an absent or uncertain finding does not exclude disease.</p>'+(refs.length?(linked.length?'<h4>Connected to selected observations ('+linked.length+')</h4>'+linked.map(r=>refButton(r.id,r.reasons,state.chapter)).join(''):'')+(others.length?'<h4>Additional branch references ('+others.length+')</h4>'+others.map(r=>refButton(r.id,r.reasons,state.chapter)).join(''):''):'<p>Select one or more branches to see relevant chapters.</p>')+'</div>';
}
function sourceList(state){
 if(!pack)return '';
 const pages=[...pack.assessment,...pack.supplements].sort((a,b)=>a.page-b.page),selected=pages.find(p=>p.page===state.sourcePage);
 return '<details class="ass-source ass-support"><summary>Assessment book and shared references ('+pages.length+' pages)</summary><label>Source PDF page <select data-ass-source><option value="0">Choose a page…</option>'+pages.map(p=>'<option value="'+p.page+'" '+(state.sourcePage===p.page?'selected':'')+'>Page '+p.page+' — '+esc(p.text.split('\n').slice(0,3).join(' / ').slice(0,90))+'</option>').join('')+'</select></label>'+(selected?'<pre>'+esc(selected.text)+'</pre>':'')+'</details>';
}
function latestVitals(vitals){
 if(!vitals||!vitals.data||typeof vitals.data!=='object')return '<p class="diag-small">No logged vital-sign set yet. Use Vitals to record measurements.</p>';
 const pairs=Object.entries(vitals.data).filter(([,v])=>v!==null&&v!==undefined&&v!==''&&['string','number'].includes(typeof v));
 return '<p class="diag-small">Latest documented vital set'+(vitals.time?' · '+esc(vitals.time):'')+' (not inferred current status)</p><dl class="ass-vitals">'+pairs.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
}
function renderInner(state,{mode,pathway,vitals}){
 const context=contextualGroups(pathway),active=state.gates.map(id=>byGate.get(id)),seen=new Set();
 const branchMarkup=groups.map(group=>{
  const items=gates.filter(g=>g.group===group);
  return '<details class="ass-group" data-ass-group="'+esc(group)+'" '+(items.some(g=>state.gates.includes(g.id))||context.includes(group)?'open':'')+'><summary>'+esc(group)+'</summary><div class="ass-gates">'+items.map(g=>'<button type="button" data-ass-gate="'+g.id+'" aria-pressed="'+state.gates.includes(g.id)+'">'+esc(g.title)+'</button>').join('')+'</div></details>';
 }).join('');
 const findings=active.map(g=>'<section class="ass-findings"><h4>'+esc(g.title)+'</h4><p>'+esc(g.prompt)+'</p>'+g.findings.filter(f=>{if(seen.has(f.id))return false;seen.add(f.id);return true;}).map(f=>'<div class="ass-finding"><span class="ass-finding-name">'+esc(f.title)+'</span><div class="ass-state-buttons" role="group" aria-label="'+esc(f.title)+'">'+statuses.map(([v,t])=>'<button type="button" data-ass-observation="'+esc(f.id)+'" data-ass-value="'+v+'" data-ass-pick="'+esc(f.id+':'+v)+'" aria-pressed="'+((state.findings[f.id]||'')===v)+'">'+esc(t)+'</button>').join('')+'</div><select class="ass-compact-status" data-ass-finding="'+esc(f.id)+'" aria-label="'+esc(f.title)+'">'+statuses.map(([v,t])=>'<option value="'+v+'" '+((state.findings[f.id]||'')===v?'selected':'')+'>'+t+'</option>').join('')+'</select></div>').join('')+'</section>').join('');
 const packPanel='<details class="ass-source ass-pack"><summary>Reference sources · '+esc(pack?('219 chapters · '+packOrigin+' · '+pack.version):packError?'Reference unavailable':'Loading built-in library…')+'</summary><p class="diag-small">The complete 219-topic clinical library ships with this app. It is cached offline and contains educational material only. Text extraction omits original PDF diagrams and table layout. Current authorized protocols take precedence. Optional local overrides are separate from patient records.</p>'+(!pack?'<button type="button" data-ass-retry>Retry built-in reference</button>':'')+'<label>Optional reference override JSON <input type="file" accept=".json,application/json" data-ass-pack></label>'+(packOrigin==='local override'?'<button type="button" data-ass-remove>Restore built-in reference</button>':'')+'<p role="status" data-ass-status>'+esc(packError||(pack?(memoryOnly?'Override in memory only.':'Reference loaded.'):'Loading bundled reference.'))+'</p></details>';
 return '<div class="ass-head"><h3>Focused assessment</h3><p>Select the presenting problems, mark actual observations and open the relevant physiology, differential and care rationale directly beside them.</p><p class="ass-warning">Educational reference only. Do not delay indicated care or use reference matches to establish/exclude disease or prescribe treatment. Verify current protocols and scope.</p><div class="ass-actions"><button type="button" data-diag-view="first-pass">Primary assessment reference</button><button type="button" data-diag-navigate="Vitals">Record vitals</button><button type="button" data-diag-navigate="Physical assessment">Physical examination</button><button type="button" data-diag-navigate="Interventions">Management</button></div><p class="diag-small" role="status">'+esc(pack?'219 clinical chapters ready · '+packOrigin:packError||'Loading 219 clinical chapters…')+'</p></div><div class="ass-layout"><section><h3>1 · Presenting problems</h3><p class="diag-small">Select multiple branches as needed. This does not assert a finding.</p>'+branchMarkup+'<h3>2 · Findings <small>· draft</small></h3>'+(findings||'<p>No branch selected. All findings remain not assessed.</p>')+'<div class="ass-actions"><button type="button" data-ass-reset>Clear assessment draft</button><button class="primary" type="button" data-ass-document '+(!active.length?'disabled':'')+'>Review / document assessment</button></div><p class="diag-small">Review and submit the existing record form to log findings. Deselected branches do not enter the record.</p></section><section><h3>3 · Clinical reasoning &amp; reference</h3><details class="ass-library" '+(!active.length?'open':'')+'><summary>Search all 219 chapters</summary><label>Find a condition, mechanism or term <input data-ass-query type="search" value="'+esc(state.query)+'" placeholder="SCAPE, potassium, 026…" autocomplete="off"></label><label><input type="checkbox" data-ass-full '+(state.fullText?'checked':'')+'> Include full chapter text</label><div data-ass-library-results>'+libraryResults(state)+'</div></details>'+relatedHTML(state)+sourceList(state)+packPanel+'</section></div>';
}
export function assessmentHTML(state={},context={}){
 return '<section class="integrated-assessment" data-ass-root>'+renderInner(normalizeAssessment(state),context)+'</section>';
}
export function wireAssessment(root,{state={},mode,pathway,vitals,onChange=()=>{},onDocument=()=>{}}={}){
 const panel=root?.querySelector?.('[data-ass-root]');if(!panel)return;
 let current=normalizeAssessment(state);
 const context={mode,pathway,vitals};
 function repaint(focusAttr='',focusValue='',keepLibrary=false,keepSource=false){
  if(!panel.isConnected)return;
  const opened=[...panel.querySelectorAll('[data-ass-group]')].filter(e=>e.open).map(e=>e.getAttribute('data-ass-group'));
  const library=keepLibrary||panel.querySelector('.ass-library')?.open,source=keepSource||panel.querySelector('.ass-support')?.open,override=panel.querySelector('.ass-pack')?.open;
  panel.innerHTML=renderInner(current,context);
  for(const el of panel.querySelectorAll('[data-ass-group]'))if(opened.includes(el.getAttribute('data-ass-group')))el.open=true;
  if(library){const el=panel.querySelector('.ass-library');if(el)el.open=true;}
  if(source){const el=panel.querySelector('.ass-support');if(el)el.open=true;}
  if(override){const el=panel.querySelector('.ass-pack');if(el)el.open=true;}
  if(focusAttr){const targets=[...panel.querySelectorAll('['+focusAttr+']')].filter(e=>e.getAttribute(focusAttr)===focusValue);const target=keepLibrary?targets.find(e=>e.closest('.ass-library'))||targets[0]:targets[0];target?.focus?.({preventScroll:true});}
 }
 function update(patch,focusAttr='',focusValue='',library=false,source=false){
  current=normalizeAssessment({...current,...patch});onChange(current);repaint(focusAttr,focusValue,library,source);
 }
 panel.oninput=e=>{
  if(!e.target.matches('[data-ass-query]'))return;
  current=normalizeAssessment({...current,query:e.target.value,limit:24});onChange(current);
  const target=panel.querySelector('[data-ass-library-results]');if(target)target.innerHTML=libraryResults(current);
 };
 panel.onchange=async e=>{
  const el=e.target;
  if(el.matches('[data-ass-finding]')){
   const findings={...current.findings},id=el.getAttribute('data-ass-finding');if(el.value)findings[id]=el.value;else delete findings[id];update({findings},'data-ass-finding',id);
  }else if(el.matches('[data-ass-full]'))update({fullText:el.checked,limit:24},'','',true);
  else if(el.matches('[data-ass-source]'))update({sourcePage:Number(el.value)},'','',false,true);
  else if(el.matches('[data-ass-pack]')){
   const status=panel.querySelector('[data-ass-status]');if(status)status.textContent='Validating reference pack…';
   try{await importPack(el.files?.[0]);repaint();}catch(err){if(status)status.textContent='Import failed: '+err.message;}
  }
 };
 panel.onclick=async e=>{
  const b=e.target.closest?.('button');if(!b||!panel.contains(b))return;
  if(b.hasAttribute('data-ass-observation')){
   const id=b.getAttribute('data-ass-observation'),status=b.getAttribute('data-ass-value'),findings={...current.findings};
   if(!current.gates.some(g=>byGate.get(g).findings.some(f=>f.id===id))||!statuses.some(([v])=>v===status))return;
   if(status)findings[id]=status;else delete findings[id];
   update({findings},'data-ass-pick',b.getAttribute('data-ass-pick'));
  }else if(b.hasAttribute('data-ass-retry')){
   const status=panel.querySelector('[data-ass-status]');if(status)status.textContent='Loading built-in reference…';
   await loadPack();repaint();
  }else if(b.hasAttribute('data-ass-gate')){
   const id=b.getAttribute('data-ass-gate');if(!byGate.has(id))return;
   update({gates:current.gates.includes(id)?current.gates.filter(x=>x!==id):[...current.gates,id]},'data-ass-gate',id);
  }else if(b.hasAttribute('data-ass-chapter')){
   const id=b.getAttribute('data-ass-chapter');update({chapter:current.chapter===id?'':id},'data-ass-chapter',id,!!b.closest('.ass-library'));
  }else if(b.hasAttribute('data-ass-more'))update({limit:current.limit+24},'','',true);
  else if(b.hasAttribute('data-ass-reset')){
   if(typeof window==='undefined'||window.confirm('Clear this assessment draft? Logged events remain unchanged.'))update({gates:[],findings:{},chapter:'',query:'',limit:24,sourcePage:0});
  }else if(b.hasAttribute('data-ass-document')&&current.gates.length)onDocument(assessmentSeed(current,pack?.version));
  else if(b.hasAttribute('data-ass-remove')){
   if(typeof window!=='undefined'&&!window.confirm('Restore the bundled reference and remove the local override? Patient records will not change.'))return;
   try{await removeReferencePack();repaint();}catch(err){const status=panel.querySelector('[data-ass-status]');if(status)status.textContent=err.message;}
  }
 };
 if(!pack)loadPack().then(()=>{if(panel.isConnected)repaint();});
}
