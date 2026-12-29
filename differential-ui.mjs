import {gates} from './assessment-data.mjs';
import {bayesianModels} from './differential-models.mjs';
import {normalizeDifferentialAssessment} from './differential-state.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const array=value=>Array.isArray(value)?value:[];
const states=[['present','Present'],['absent','Absent'],['uncertain','Uncertain']];
const catalogue=new Map();
for(const gate of gates)for(const finding of gate.findings){
 const item=catalogue.get(finding.id)||{id:finding.id,title:finding.title,groups:[],contexts:[]};
 item.groups=[...new Set([...item.groups,gate.group])];item.contexts=[...new Set([...item.contexts,gate.title])];catalogue.set(item.id,item);
}
const findings=[...catalogue.values()].sort((a,b)=>a.title.localeCompare(b.title));
const groups=[...new Set(gates.map(gate=>gate.group))];
const modelById=new Map(bayesianModels.map(model=>[model.id,model]));
const groupLabels=['Breathing / chest','Shock / rhythm','Neuro / behavior','Abdomen / pregnancy','Infection / toxins','Trauma / child','Reassessment'];
const safeURL=value=>{try{const url=new URL(String(value));return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};

export function filterDifferentialFindings({query='',group='all',assessment={}}={}){
 const words=String(query).toLowerCase().trim().split(/\s+/).filter(Boolean),selection=normalizeDifferentialAssessment(assessment).findings;
 const titleMatches=item=>words.filter(word=>item.title.toLowerCase().includes(word)).length;
 return findings.filter(item=>(group==='all'||group==='selected'&&selection[item.id]||item.groups.includes(group))&&words.every(word=>[item.title,...item.contexts,...item.groups].join(' ').toLowerCase().includes(word))).sort((a,b)=>titleMatches(b)-titleMatches(a)||a.title.localeCompare(b.title));
}
export function updateDifferentialFinding(assessment,id,state){
 const next=normalizeDifferentialAssessment(assessment);
 if(!catalogue.has(id))return next;
 if(states.some(([value])=>value===state))next.findings[id]=state;else if(state==='clear')delete next.findings[id];
 return next;
}
const labelFor=item=>typeof item==='string'?item:item?.label||item?.title||item?.id||'';
function sourceHTML(item,clock){
 const source=item?.source||item||{};
 if(source.draft)return '<span class="diff-source draft">Draft</span>';
 if(!source.eventId)return '';
 const time=Number.isFinite(source.eventTime)&&typeof clock==='function'?clock(source.eventTime):'',basis=String(source.timeBasis||''),kind=/assessment|measurement/.test(basis)?'Assessed':/result/.test(basis)?'Result':'Record';
 return `<button type="button" class="diff-source" data-diff-source="${esc(source.eventId)}" aria-label="Open source record for ${esc(labelFor(item)||source.label||'finding')}">${time?esc(kind)+' '+esc(time):'Source'}</button>`;
}
function evidenceListHTML(items,{clock,empty='None documented.'}={}){
 const list=array(items);
 return list.length?`<ul class="diff-evidence-list">${list.map(item=>`<li><span>${esc(labelFor(item))}</span>${sourceHTML(item,clock)}</li>`).join('')}</ul>`:`<p class="diff-muted">${esc(empty)}</p>`;
}
function findingRowHTML(finding,assessment,closed){
 const state=assessment.findings[finding.id]||'';
 return `<div class="diff-finding" data-diff-row="${esc(finding.id)}" data-state="${esc(state)}"><div class="diff-finding-name"><strong>${esc(finding.title)}</strong><span class="diff-finding-status" data-diff-finding-status>${state?esc(states.find(([key])=>key===state)?.[1]):'Not entered'}</span></div><div class="diff-state-options" role="group" aria-label="${esc(finding.title)} finding status">${states.map(([value,label])=>`<button type="button" data-diff-finding="${esc(finding.id)}" data-diff-state="${value}" aria-pressed="${state===value}" ${closed?'disabled':''}>${label}</button>`).join('')}<button type="button" class="diff-clear-finding" data-diff-finding="${esc(finding.id)}" data-diff-state="clear" aria-label="Clear ${esc(finding.title)}" ${closed||!state?'disabled':''}>Clear</button></div></div>`;
}
function findingListHTML({assessment,closed},ui={}){
 const matches=filterDifferentialFindings({...ui,assessment});
 return matches.length?matches.map(finding=>findingRowHTML(finding,assessment,closed)).join(''):'<div class="diff-empty"><strong>No matching findings</strong><p>Try a shorter search or another category. Additional observations can be kept in the notes below.</p></div>';
}
function candidateHTML(candidate,{closed,clock},open){
 const support=array(candidate.supporting),absent=array(candidate.opposing||candidate.conflicting),unknown=array(candidate.uncertain),missing=array(candidate.missing),context=array(candidate.context);
 const previews=support.slice(0,3);
 return `<article class="diff-candidate" data-diff-candidate="${esc(candidate.id)}"><div class="diff-candidate-head"><div><h3>${esc(candidate.title)}</h3><p>${esc(candidate.rankingLabel||`${support.length} related ${support.length===1?'finding':'findings'}`)}</p></div><button type="button" data-diff-add="${esc(candidate.id)}" ${closed?'disabled':''}>Add to differential</button></div>${previews.length?`<div class="diff-finding-tags">${previews.map(item=>`<span>${esc(labelFor(item))}${item.source?.draft?' · draft':''}</span>`).join('')}${support.length>3?`<span>+${support.length-3} more</span>`:''}</div>`:''}<details class="diff-reasoning" data-diff-detail="candidate-${esc(candidate.id)}" ${open?'open':''}><summary>Evidence &amp; gaps${absent.length?' · '+absent.length+' absent':''}${missing.length?' · '+missing.length+' unassessed':''}</summary><div class="diff-reason-grid"><section><h4>Related findings</h4>${evidenceListHTML(support,{clock})}</section>${context.length?`<section><h4>Presentation context</h4>${evidenceListHTML(context,{clock})}</section>`:''}${absent.length?`<section><h4>Not observed · does not exclude</h4>${evidenceListHTML(absent,{clock})}</section>`:''}${unknown.length?`<section><h4>Uncertain findings</h4>${evidenceListHTML(unknown,{clock})}</section>`:''}<section><h4>Information still missing</h4>${missing.length?`<ul class="diff-missing-list">${missing.slice(0,8).map(item=>`<li>${esc(labelFor(item))}</li>`).join('')}</ul>${missing.length>8?`<p class="diff-muted">${missing.length-8} additional related findings have not been assessed.</p>`:''}`:'<p class="diff-muted">No additional finding from this reference association is listed. This does not establish a complete evaluation.</p>'}</section></div></details></article>`;
}
function candidatesHTML(state,{limit=8,open=new Set()}={}){
 const candidates=array(state.result?.candidates),shown=candidates.slice(0,limit);
 if(!candidates.length)return '<div class="diff-empty"><strong>Start with the patient’s findings</strong><p>Enter a finding, record patient information, or select a presentation in Workup. Related possibilities will appear here as the evidence changes.</p></div>';
 return shown.map(candidate=>candidateHTML(candidate,state,open.has('candidate-'+candidate.id))).join('')+(candidates.length>shown.length?`<button type="button" class="diff-show-more" data-diff-more>Show ${Math.min(8,candidates.length-shown.length)} more possibilities <span>(${candidates.length-shown.length} remaining)</span></button>`:'');
}
function dataInUseHTML(state){
 const evidence=state.result?.evidence||{},measurements=array(evidence.measurements),contexts=array(evidence.contexts),notes=array(evidence.notes),limits=array(evidence.limitations);
 const count=measurements.length+contexts.length+notes.length;
 if(!count&&!limits.length)return '';
 return `<details class="diff-data-used" data-diff-detail="patient-data"><summary>Patient data &amp; limits <span>${count} records${limits.length?' · '+limits.length+' data notices':''}</span></summary>${measurements.length?`<ul class="diff-evidence-list">${measurements.map(item=>`<li><span><strong>${esc(item.label||item.title)}:</strong> ${esc(item.value)}${item.unit?' '+esc(item.unit):''}</span>${sourceHTML(item,state.clock)}</li>`).join('')}</ul>`:''}${contexts.length?evidenceListHTML(contexts,{clock:state.clock}):''}${notes.length?`<h4>Notes retained as written</h4><p class="diff-muted">Free text is not automatically treated as a confirmed finding.</p><ul class="diff-evidence-list">${notes.map(item=>`<li><span>${esc(item.text||labelFor(item))}</span>${sourceHTML(item,state.clock)}</li>`).join('')}</ul>`:''}${limits.length?`<h4>Data notices</h4><ul class="diff-missing-list">${limits.map(limit=>`<li>${esc(labelFor(limit))}</li>`).join('')}</ul>`:''}</details>`;
}
function formatPercent(value){
 if(!Number.isFinite(value))return '';
 if(value>0&&value<0.1)return '<0.1%';
 if(value>99.9&&value<100)return '>99.9%';
 return `${new Intl.NumberFormat('en-US',{maximumFractionDigits:1,minimumFractionDigits:1}).format(value)}%`;
}
function modelResultHTML(result){
 if(!result)return '<p class="diff-muted">Enter a pretest estimate and review the study context to calculate an update.</p>';
 if(!result.applicable)return `<p class="diff-model-reason">${esc(result.reason||'No numerical estimate is available.')}</p>${array(result.evidence).length?evidenceListHTML(result.evidence):''}`;
 return `<div class="diff-probability" aria-label="Conditional Bayesian test update"><div><span>Pretest</span><strong>${esc(formatPercent(result.priorPercent))}</strong></div><div><span>Likelihood ratio</span><strong>${Number.isFinite(result.likelihoodRatio)?result.likelihoodRatio.toFixed(2):'—'}</strong></div><div class="diff-posterior"><span>Post-test</span><strong>${esc(formatPercent(result.posteriorPercent))}</strong></div></div><p class="diff-model-reason">${esc(result.direction==='decreases'?'This test lowers the entered estimate.':'This test raises the entered estimate.')} Conditional on the confirmed study context.</p>${evidenceListHTML(result.evidence)}`;
}
function modelHTML(model,state){
 const settings=state.settings||{},result=array(state.result?.models).find(item=>item.id===model.id),url=safeURL(model.source.url);
 return `<details class="diff-model" data-diff-detail="model-${esc(model.id)}"><summary>${esc(model.label)}<span data-diff-model-summary="${esc(model.id)}">${result?.applicable?esc(formatPercent(result.posteriorPercent))+' post-test':'Set pretest & context'}</span></summary><div class="diff-model-body"><p class="diff-muted">Use your estimate before considering this test. Related signs and repeated tests are not multiplied.</p><label class="diff-prior-label"><span>Pretest probability (%)</span><input type="text" inputmode="decimal" autocomplete="off" data-diff-prior="${esc(model.id)}" value="${esc(settings.priors?.[model.id]??'')}" maxlength="32" aria-label="Pretest probability for ${esc(model.label)}" placeholder="Enter your estimate" ${state.closed?'disabled':''}></label><label class="diff-context-check"><input type="checkbox" data-diff-context="${esc(model.id)}" ${settings.contexts?.[model.id]===true?'checked':''} ${state.closed?'disabled':''}><span><strong>The study context applies to this patient</strong><span>${esc(model.expectedContext)}</span></span></label><div data-diff-model-result="${esc(model.id)}" aria-live="polite">${modelResultHTML(result)}</div><details class="diff-model-source"><summary>Source &amp; limitations</summary><p>${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(model.source.title)}</a>`:esc(model.source.title)}</p><p>${esc(model.source.detail)}</p><ul>${model.limitations.map(limit=>`<li>${esc(limit)}</li>`).join('')}</ul></details></div></details>`;
}
function selectedCount(assessment){return Object.keys(assessment.findings).length;}
function statusText(state){return state.locked?'Read only · storage is not ready for changes':state.closed?'Encounter closed · findings remain available for review':state.result?.evidence?.hasDraft?'Draft findings · suggestions include these unrecorded observations':array(state.result?.evidence?.findings).length?'Recorded observations · choose a finding to start an update':'No findings recorded yet';}

export function differentialWorkspaceHTML(input={}){
 const state={...input,closed:!!(input.closed||input.locked),assessment:normalizeDifferentialAssessment(input.assessment)},count=selectedCount(state.assessment);
 return `<section class="differential-workspace" data-diff-workspace><div class="diff-intro"><span data-diff-draft-status>${esc(statusText(state))}</span></div><div class="diff-workspace-grid"><section class="diff-observations" aria-labelledby="diff-findings-title"><div class="diff-panel-head"><h2 id="diff-findings-title">Findings</h2><span data-diff-selected-count>${count} selected</span></div><p class="diff-muted diff-instruction">Tap what you assessed. Unselected findings stay unknown.</p><label class="diff-search"><span class="diff-visually-hidden">Search findings</span><input type="search" data-diff-search autocomplete="off" spellcheck="false" aria-label="Search findings" placeholder="Search findings" aria-controls="diff-finding-list"></label><div class="diff-filters" role="group" aria-label="Filter finding categories"><button type="button" data-diff-filter="all" aria-pressed="true">All</button><button type="button" data-diff-filter="selected" aria-pressed="false">Selected <span data-diff-filter-count>${count}</span></button>${groups.map((group,i)=>`<button type="button" data-diff-filter="${esc(group)}" aria-pressed="false">${esc(groupLabels[i]||group)}</button>`).join('')}</div><p class="diff-results-count" data-diff-match-count>${findings.length} findings</p><div class="diff-finding-list" id="diff-finding-list" data-diff-finding-list>${findingListHTML(state)}</div><label class="diff-notes-label"><span>Additional observations</span><textarea data-diff-notes rows="2" maxlength="10000" placeholder="Context or findings in your own words…" ${state.closed?'disabled':''}>${esc(state.assessment.customNotes)}</textarea><small>Notes stay as written. Use the finding choices to include observations in the suggestions.</small></label><div class="diff-record-bar"><span data-diff-record-status>${state.result?.evidence?.hasDraft?'Ready to record findings':'No new observation draft'}</span><button type="button" class="primary" data-diff-record ${state.closed||!state.result?.evidence?.hasDraft?'disabled':''}>Record findings</button></div><p class="diff-error" data-diff-error role="alert" hidden></p></section><section class="diff-possibilities" aria-labelledby="diff-possibilities-title"><div class="diff-panel-head"><h2 id="diff-possibilities-title">Possible differentials</h2><span data-diff-candidate-count>${array(state.result?.candidates).length}</span></div><p class="diff-muted diff-instruction">Ordered by related findings. These are possibilities to evaluate; more than one may apply.</p><div data-diff-patient-data>${dataInUseHTML(state)}</div><div class="diff-candidates" data-diff-candidates>${candidatesHTML(state)}</div><details class="diff-method" data-diff-detail="method"><summary>How the list updates</summary><p>${esc(state.result?.method||'Related findings and presentation context determine the ordering. Reference associations are not numerical likelihood ratios.')}</p><p>Absent findings do not automatically exclude a condition. Unknown findings remain unknown. Adding a possibility records it as under evaluation.</p>${array(state.result?.limitations).length?`<ul>${state.result.limitations.map(limit=>`<li>${esc(limit)}</li>`).join('')}</ul>`:''}</details><section class="diff-bayesian" aria-labelledby="diff-bayesian-title"><div class="diff-panel-head"><h2 id="diff-bayesian-title">Bayesian test updates</h2><span>Optional</span></div><p class="diff-muted">Enter a prior estimate to apply one supported test result. Numerical probabilities are limited to these models.</p>${bayesianModels.map(model=>modelHTML(model,state)).join('')}</section></section></div></section>`;
}

export function differentialSummaryHTML({result={}}={}){
 const candidates=array(result.candidates),draft=!!result.evidence?.hasDraft;
 return `<section class="diff-summary" data-empty="${!candidates.length&&!draft}" aria-label="Live differential summary"><div><strong>Possible differentials</strong><p>${candidates.length?esc(candidates.slice(0,3).map(item=>item.title).join(' · ')):'Enter assessed findings to build the differential.'}${candidates.length>3?` <span>+${candidates.length-3} more</span>`:''}</p>${draft?'<span class="diff-summary-draft">Includes draft findings</span>':''}</div><button type="button" data-action="assessment-page" data-kind="differential" aria-label="Review findings">Review<span> findings</span> <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4l6 6-6 6"/></svg></button></section>`;
}

export function wireDifferentialWorkspace(root,{getState,onAssessmentChange,onSettingsChange,onAdd,onRecord,onOpenSource}={}){
 const panel=root?.querySelector?.('[data-diff-workspace]');
 if(!panel||typeof getState!=='function')return {refresh(){}};
 const ui={query:'',group:'all',limit:8},search=panel.querySelector('[data-diff-search]'),notes=panel.querySelector('[data-diff-notes]'),list=panel.querySelector('[data-diff-finding-list]');
 const read=()=>{const value=getState()||{};return {...value,closed:!!(value.closed||value.locked),assessment:normalizeDifferentialAssessment(value.assessment)};};
 const error=message=>{const mount=panel.querySelector('[data-diff-error]');if(mount){mount.textContent=message||'';mount.hidden=!message;}};
 const run=(callback,...args)=>{try{error('');return callback?.(...args);}catch(err){error(err?.message||'The change could not be saved.');return false;}};
 const setText=(selector,value)=>{const target=panel.querySelector(selector);if(target)target.textContent=String(value);};
 function wireSources(mount){mount?.querySelectorAll('[data-diff-source]').forEach(button=>{button.onclick=()=>run(onOpenSource,button.dataset.diffSource);});}
 function refreshChoices(state){
  list.querySelectorAll('[data-diff-row]').forEach(row=>{
   const status=state.assessment.findings[row.dataset.diffRow]||'';row.dataset.state=status;
   const label=row.querySelector('[data-diff-finding-status]');if(label)label.textContent=states.find(([key])=>key===status)?.[1]||'Not entered';
   row.querySelectorAll('[data-diff-state]').forEach(button=>{const value=button.dataset.diffState;button.setAttribute('aria-pressed',String(value===status));button.disabled=!!state.closed||(value==='clear'&&!status);});
  });
 }
 function wireFindings(){
  list.querySelectorAll('[data-diff-finding]').forEach(button=>{button.onclick=()=>{
   const state=read();if(state.closed)return;
   run(onAssessmentChange,updateDifferentialFinding(state.assessment,button.dataset.diffFinding,button.dataset.diffState));
   refresh();
  };});
 }
 function filter(){
  const state=read(),matches=filterDifferentialFindings({...ui,assessment:state.assessment});
  list.innerHTML=findingListHTML(state,ui);list.scrollTop=0;
  setText('[data-diff-match-count]',matches.length+' '+(matches.length===1?'finding':'findings'));
  panel.querySelectorAll('[data-diff-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.diffFilter===ui.group)));
  wireFindings();
 }
 function refresh(){
  const state=read(),count=selectedCount(state.assessment),draft=!!state.result?.evidence?.hasDraft;
  if(ui.group==='selected'){
   const active=panel.ownerDocument?.activeElement,restore=list.contains?.(active),id=active?.dataset?.diffFinding,choice=active?.dataset?.diffState,scroll=list.scrollTop;
   list.innerHTML=findingListHTML(state,ui);wireFindings();list.scrollTop=scroll;
   setText('[data-diff-match-count]',filterDifferentialFindings({...ui,assessment:state.assessment}).length+' selected findings');
   if(restore){const next=[...list.querySelectorAll('[data-diff-finding]')].find(button=>button.dataset.diffFinding===id&&button.dataset.diffState===choice)||list.querySelector('[data-diff-finding]')||search;next?.focus?.({preventScroll:true});}
  }
  refreshChoices(state);setText('[data-diff-selected-count]',count+' selected');setText('[data-diff-filter-count]',count);setText('[data-diff-draft-status]',statusText(state));setText('[data-diff-record-status]',draft?'Ready to record findings':'No new observation draft');
  const record=panel.querySelector('[data-diff-record]');if(record)record.disabled=!!state.closed||!draft;
  if(notes){notes.disabled=!!state.closed;if(panel.ownerDocument?.activeElement!==notes)notes.value=state.assessment.customNotes;}
  setText('[data-diff-candidate-count]',array(state.result?.candidates).length);
  const open=new Set([...panel.querySelectorAll('[data-diff-detail]')].filter(detail=>detail.open).map(detail=>detail.dataset.diffDetail));
  const candidates=panel.querySelector('[data-diff-candidates]');if(candidates){const scroll=candidates.scrollTop;candidates.innerHTML=candidatesHTML(state,{limit:ui.limit,open});candidates.scrollTop=scroll;candidates.querySelectorAll('[data-diff-add]').forEach(button=>{button.onclick=()=>{if(!read().closed)run(onAdd,button.dataset.diffAdd);};});const more=candidates.querySelector('[data-diff-more]');if(more)more.onclick=()=>{ui.limit+=8;refresh();};wireSources(candidates);}
  const data=panel.querySelector('[data-diff-patient-data]');if(data){data.innerHTML=dataInUseHTML(state);data.querySelectorAll('[data-diff-detail]').forEach(detail=>{detail.open=open.has(detail.dataset.diffDetail);});wireSources(data);}
  panel.querySelectorAll('[data-diff-prior]').forEach(input=>{input.disabled=!!state.closed;if(panel.ownerDocument?.activeElement!==input)input.value=String(state.settings?.priors?.[input.dataset.diffPrior]??'');});
  panel.querySelectorAll('[data-diff-context]').forEach(input=>{input.disabled=!!state.closed;input.checked=state.settings?.contexts?.[input.dataset.diffContext]===true;});
  panel.querySelectorAll('[data-diff-model-result]').forEach(mount=>{const result=array(state.result?.models).find(item=>item.id===mount.dataset.diffModelResult);mount.innerHTML=modelResultHTML(result);wireSources(mount);});
  panel.querySelectorAll('[data-diff-model-summary]').forEach(mount=>{const result=array(state.result?.models).find(item=>item.id===mount.dataset.diffModelSummary);mount.textContent=result?.applicable?formatPercent(result.posteriorPercent)+' post-test':'Set pretest & context';});
 }
 if(search)search.oninput=()=>{ui.query=search.value;filter();};
 panel.querySelectorAll('[data-diff-filter]').forEach(button=>{button.onclick=()=>{ui.group=button.dataset.diffFilter;filter();};});
 if(notes)notes.oninput=()=>{const state=read();if(state.closed)return;run(onAssessmentChange,{...state.assessment,customNotes:notes.value});refresh();};
 panel.querySelectorAll('[data-diff-prior]').forEach(input=>{input.oninput=()=>{const state=read(),id=input.dataset.diffPrior;if(state.closed||!modelById.has(id))return;run(onSettingsChange,{...state.settings,priors:{...state.settings?.priors,[id]:input.value}});refresh();};});
 panel.querySelectorAll('[data-diff-context]').forEach(input=>{input.onchange=()=>{const state=read(),id=input.dataset.diffContext;if(state.closed||!modelById.has(id))return;run(onSettingsChange,{...state.settings,contexts:{...state.settings?.contexts,[id]:input.checked}});refresh();};});
 const record=panel.querySelector('[data-diff-record]');if(record)record.onclick=()=>{if(!read().closed&&read().result?.evidence?.hasDraft){run(onRecord);refresh();}};
 wireFindings();refresh();
 return {refresh};
}
