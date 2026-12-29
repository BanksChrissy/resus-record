import {agencySources,agencyTopics,findAgencyTopics} from './agency-topics.mjs';
import {agencyTopicsForDisposition,agencyTopicsForEncounter,agencyTopicsForWorksheet,isAgencyMedication} from './agency-context.mjs';

const byId=new Map(agencyTopics.map(topic=>[topic.id,topic]));
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 2 3.5 5.5v5.3c0 5.1 3.5 8.8 8.5 11.2 5-2.4 8.5-6.1 8.5-11.2V5.5Z"/><path d="M8 12h8M12 8v8"/></svg>';
const external=(href,label)=>`<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(label)} ↗</a>`;
const distinct=ids=>[...new Set(ids)].filter(id=>byId.has(id));
const caution='GMR requires approved systems for work. Approval here is unverified. Use fictional cases only.';
const groups=[
 ['Medication & safety',['controlled','waste','medication','safety','exposure','equipment']],
 ['Records & handoff',['chart','signatures','transfer','cancel','refusal','downtime','privacy']],
 ['Clinical situations',['scope','direction','directive','restraint','psych','airway']]
];

export function agencyButton(mode,ids=[]){
 const topics=distinct(ids);
 const labels={
  library:['AMR / MedicWest policies','Clark County · Review by situation'],
  practice:['Practice only · AMR / MedicWest',caution],
  export:['Before sharing or exporting','Keep patient and company data in approved systems. Review privacy.'],
  encounter:['Agency review',topics.length?topics.slice(0,2).map(id=>byId.get(id).title).join(' · '):'ePCR, signatures, handoff & exceptions'],
  meds:['Medication policy','Orders, errors, controlled drugs & waste'],
  drug:['Agency handling & waste','Verify local role and product rules before handling'],
  sheet:['Agency review',byId.get(topics[0])?.title]
 };
 if(!labels[mode]||mode==='sheet'&&!topics.length)return '';
 const [title,line]=labels[mode];
 return `<button type="button" class="agency-open" data-agency-open="${mode}" data-topics="${topics.join(' ')}" aria-haspopup="dialog">${icon}<span><strong>${esc(title)}</strong><small>${esc(line)}</small></span><span class="ag-arrow" aria-hidden="true">›</span></button>`;
}

export function agencyWorksheetButton(kind){
 const ids=agencyTopicsForWorksheet(kind);
 if(kind==='First response evaluate / release')ids.unshift('refusal','cancel');
 if(kind==='Controlled substance reconciliation')ids.unshift('waste');
 return agencyButton('sheet',ids);
}

export function agencyMedicationButton(data){
 return isAgencyMedication(data)?agencyButton('drug',['controlled','waste','medication']):agencyButton('meds',['medication','controlled','waste']);
}

export function agencyRecordButton(events){
 return agencyButton('encounter',agencyTopicsForEncounter(events));
}

function sourceBlock({source,pages,page,lines}){
 const s=agencySources[source];
 const url=s.url&&s.url+'#page='+(page||pages.match(/\d+/)?.[0]||1);
 return `<section class="ag-source" data-source="${source}">
  <h3>${esc(s.label)} <span>· ${esc(pages)}</span></h3>
  <small>${esc(s.date)}${s.review?' · PDF pages':''}</small>
  ${s.review?'<p class="ag-verify">Review questions only. Confirm the current local policy.</p>':''}
  <ul>${lines.map(line=>'<li>'+esc(line)+'</li>').join('')}</ul>
  ${url?external(url,'Open '+s.label+' source'):''}</section>`;
}

export function topicHTML(id,related=[]){
 const topic=byId.get(id);
 if(!topic)return '';
 return `<h2 tabindex="-1">${esc(topic.title)}</h2>
 ${topic.blocks.map(sourceBlock).join('')}
 <p class="ag-fine">Use current agency policy and SNHD guidance. This review cannot authorize care, verify a witness, send a report or certify compliance.</p>
 ${groupHTML('Also review',distinct(related).filter(key=>key!==id))}`;
}

function groupHTML(label,ids){
 if(!ids.length)return '';
 return `<section class="ag-group"><h3>${esc(label)}</h3><div class="ag-grid">${ids.map(id=>`<button type="button" data-ag-topic="${id}">${esc(byId.get(id).title)}<span aria-hidden="true">›</span></button>`).join('')}</div></section>`;
}
export function agencyIndexHTML(ids=[],query=''){
 if(query.trim()){
  const found=findAgencyTopics(query);
  return groupHTML('Results · '+found.length,found)||'<p class="ag-fine">No matching topic. Try a shorter term or check the current policy portal.</p>';
 }
 const priority=distinct(ids);
 return groupHTML('Related to this screen',priority)+groups.map(([label,keys])=>groupHTML(label,keys.filter(id=>!priority.includes(id)))).join('')+
 `<details class="ag-sources"><summary>Sources &amp; versions</summary>
 <p>Check current employer policies in Okta → GMR People Services (GPS) and confirm the Las Vegas division version. Local PDF references use file page numbers. Historical and undated copies are unverified.</p>
 ${Object.values(agencySources).map(s=>`<p>${s.url?external(s.url,s.name):esc(s.name)}<br>${esc(s.date)}</p>`).join('')}
 ${external('https://www.southernnevadahealthdistrict.org/programs/emergency-medical-services-trauma-system/regulations-manuals-protocols/','SNHD current index')}</details>`;
}

// No form controls in the encounter, persistence, telemetry or background lookups.
// The guide uses fixed topic IDs only. Search text lives for this dialog session.
export function installAgencyGuide(getEvents,stopDictation){
 const dialog=document.getElementById('agency-guide');
 if(!dialog)return;
 const body=dialog.querySelector('.ag-body'),back=dialog.querySelector('[data-ag-back]');
 let ids=[],origin,previousId='',previousTop=0,query='';
 function showIndex(){
  back.hidden=true;
  body.innerHTML=`<div class="ag-notice">${esc(caution)} <span>Verify local revisions in Okta → GMR People Services.</span></div>
  <div class="ag-search"><input type="search" aria-label="Search policy topics" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search topics, e.g. waste"></div>
  <div class="ag-results"></div>`;
  const input=body.querySelector('input'),results=body.querySelector('.ag-results');
  input.value=query;
  const refresh=()=>{query=input.value;results.innerHTML=agencyIndexHTML(ids,query);};
  input.oninput=refresh;refresh();
  if(previousId)body.querySelector('[data-ag-topic="'+previousId+'"]')?.focus({preventScroll:true});
  else dialog.querySelector('[data-ag-close]').focus({preventScroll:true});
  body.scrollTop=previousTop;
 }
 function detail(id){
  back.hidden=false;
  body.innerHTML=topicHTML(id,ids);
  body.scrollTop=0;
  body.querySelector('h2').focus({preventScroll:true});
 }
 dialog.onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-ag-close'))dialog.close();
  else if(button===back)showIndex();
  else if(byId.has(button.dataset.agTopic)){
   if(back.hidden){previousTop=body.scrollTop;previousId=button.dataset.agTopic;}
   detail(button.dataset.agTopic);
  }
 };
 dialog.onclose=()=>{
  body.replaceChildren();query='';ids=[];
  if(origin?.isConnected)origin.focus({preventScroll:true});
  origin=null;
 };
 function open(mode,topics=[],button=null){
  if(dialog.open)return;
  origin=button;previousTop=0;previousId='';query='';
  ids=distinct(topics);
  if(mode==='encounter'||mode==='library'){
   const outcome=document.querySelector('[data-flow-form="Handoff / closure"] [name="Outcome"]')?.value;
   ids=distinct([...agencyTopicsForDisposition({Outcome:outcome}),...agencyTopicsForEncounter(getEvents()),...(mode==='encounter'?['chart','signatures','transfer','cancel','refusal']:[])]);
  }
  stopDictation();
  dialog.showModal();
  if(mode==='practice'||mode==='export')detail('privacy');
  else if((mode==='sheet'||mode==='drug')&&ids.length)detail(ids[0]);
  else showIndex();
 }
 document.addEventListener('click',e=>{
  const button=e.target.closest?.('[data-agency-open]');
  if(!button||dialog.open)return;
  e.preventDefault();
  open(button.dataset.agencyOpen,button.dataset.topics.split(' '),button);
 });
 return ()=>open('library');
}

