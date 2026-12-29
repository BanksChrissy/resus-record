import {medicationCatalog} from './med-catalog.mjs';
import {assessmentTools,assessmentToolSummary} from './assessment-tools.mjs';
import {mountCountyDose,countyDoseLevel,countyFormularyPage} from './county-dose.mjs';
import {mountCountyMap} from './county-map.mjs';
import {loadBundledReference} from './reference-bundle.mjs';
import {convert,drip,display,groups,strokeFilter,distance,match,sourcePages,expiryDays,calendarFile} from './county-tools.mjs';
import {getSetting,putSetting,manualStore,checkManual,manualExcerpt,sealNote,readNote} from './county-storage.mjs';

const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 guide:'M3 5h5q4 0 4 3q0-3 4-3h5v14h-5q-4 0-4 2q0-2-4-2H3ZM12 8v12',
 protocol:'M6 3h9l4 4v14H5V3ZM14 3v5h5M9 12h6m-6 4h6',
 drug:'M4 13L13 4A5 5 0 0 1 20 11L11 20A5 5 0 0 1 4 13ZM8 9l7 7',
 facility:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM9 10h6m-3-3v6',
 tools:'M4 3h16v18H4ZM8 8h8M8 13h1m6 0h1m-8 4h1m6 0h1',
 star:'M12 2l3.1 6.4 7 1-5 5 1.1 7L12 18l-6.2 3.4L7 14.4l-5-5 7-1Z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
 close:'M6 6l12 12M6 18 18 6',back:'m14 5-7 7 7 7',next:'m10 5 7 7-7 7',
 target:'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM11 12h2',
 pulse:'M2 12h5l3-8 4 16 3-8h5',external:'M14 4h6v6m0-6-10 10M9 5H4v15h15v-5',
 settings:'M3 6h5m4 0h9M3 12h12m4 0h2M3 18h3m4 0h11M8 4h4v4H8ZM15 10h4v4h-4ZM6 16h4v4H6Z'
};
const icon=name=>`<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const button=(action,label,value='',cls='',extra='')=>`<button type="button" class="${cls}" data-cc="${action}" data-v="${e(value)}" ${extra}>${label}</button>`;
const link=(url,label,cls='cc-link')=>`<a class="${cls}" href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ${icon('external')}</a>`;
const options=(list,selected)=>list.map(v=>`<option value="${e(v)}"${v===selected?' selected':''}>${e(v)}</option>`).join('');
const tabs={guide:'Guide',protocol:'Protocols',drug:'Drugs',facility:'Facilities',tools:'Tools'};
const tools=[
 ...assessmentTools.map(t=>[t.id,t.label,t.title,'pulse']),
 ['stroke','Stroke destinations','RACE and glucose · p. 63','facility'],
 ['convert','Unit conversion','Weight, temperature, length, mass & volume','tools'],
 ['drip','Gravity drip','Volume, time & tubing · gtt/min','tools'],
 ['order','Order calculator','Bolus, infusion & timed infusion','drug'],
 ['resus','CPR tracker','Cycle, pauses, shocks & epinephrine','pulse'],
 ['cert','Certifications','Expiration dates & calendar reminders','star'],
 ['setup','Sources & settings','Provider level, offline manual & updates','settings']
];
const specials={63:'Stroke',29:'STEMI/PCI',25:'Burn',87:'Burn',129:'Peds',135:'Trauma',131:'Public intoxication',39:'L&D',41:'L&D',43:'L&D',97:'Peds'};
const providers=['','EMT','AEMT','Paramedic'];
const allTags=['Stroke','LVO','STEMI/PCI','Peds','Trauma','L&D','Burn','Helipad','Remote ED','Mental health','Public intoxication'];
const tagName=s=>s==='LVO'?'LVO / NIR':s;
const selectField=(id,label,choices)=>`<label>${label}<select id="${id}">${options(choices)}</select></label>`;
const input=(id,label,hint='')=>`<label>${label}<input type="text" inputmode="decimal" id="${id}" placeholder="${hint}" autocomplete="off" maxlength="16"></label>`;
const get=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error('Could not load '+path);return r.json();};
let guideData;
async function loadGuide(){
 if(!guideData)guideData=Promise.all([get('./protocols.json'),get('./facilities.json')]).catch(err=>{guideData=null;throw err;});
 return guideData;
}
export async function openCountyGuide(ctx,start='guide',arg=''){
 if(document.getElementById('county-guide'))return;
 const dlg=document.createElement('dialog');
 dlg.id='county-guide';dlg.setAttribute('aria-label','Clark County field guide');
 dlg.innerHTML='<div class="cc-loading">Opening Clark County guide… '+button('close','Close')+'</div>';
 document.body.append(dlg);
 let dead=false,cleanup,objectURL,lockTimer,gpsTicket=0,position=null,gpsLabel='',pdfAvailable=false,chapters=[];
 const q=s=>dlg.querySelector(s);
 const dispose=()=>{cleanup?.();cleanup=null;clearTimeout(lockTimer);if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;};
 const onHide=()=>{if(document.hidden){
  const hasLocation=!!position;
  position=null;gpsTicket++;gpsLabel='';lock();
  if(view.name==='facility'||(hasLocation&&['guide','campus'].includes(view.name))){
   view.scroll=q('.cc-body')?.scrollTop||0;view.returnTo=null;render(true);
  }
 }};
 const finish=()=>{if(dead)return;dead=true;dispose();position=null;document.removeEventListener('visibilitychange',onHide);dlg.remove();};
 const close=()=>{dlg.close();finish();};
 dlg.addEventListener('close',finish);
 q('button').onclick=close;
 dlg.showModal();
 let book,dir;
 try{[book,dir]=await loadGuide();}catch{q('.cc-loading').prepend('Could not load the SNHD index. Reconnect and update the app. ');return;}
 if(dead)return;
 const {items}=book,facilities=dir.facilities;
 if(!['guide','facility','dose','tool'].includes(start))start='guide';
 const byPage=p=>items.find(x=>x.page===+p)||items.find(x=>x.page<=+p&&x.end>=+p);
 const byHospital=id=>facilities.find(x=>x.id===id);
 const byDrug=name=>medicationCatalog.find(x=>x.name===name);
 const loadedPins=getSetting('stars',[]),savedCerts=getSetting('certs',[]);
 const pins=new Set(Array.isArray(loadedPins)?loadedPins.filter(x=>typeof x==='string'):[]);
 let certs=Array.isArray(savedCerts)?savedCerts.filter(c=>c&&typeof c.name==='string'&&typeof c.id==='string'&&expiryDays(c.date)!==null):[];
 let provider=getSetting('provider','');
 if(!providers.includes(provider))provider='';
 const history=[];
 let view={name:start,arg,query:'',tag:'',type:'',map:false};
 const cohort=()=>ctx.patient().mode;
 const inScope=p=>!['Adult','Pediatric'].includes(p.category)||p.category===cohort();
 const pages=p=>p.end>p.page?'pp. '+p.page+'–'+p.end:'p. '+p.page;
 const info=str=>`<p class="cc-note">${e(str)}</p>`;
 const head=(title,sub)=>`<h2 tabindex="-1">${e(title)}</h2>${sub?info(sub):''}`;
 const warning=str=>`<p class="cc-warning">${e(str)}</p>`;
 const star=(key,name=key.slice(2))=>button('star',icon('star'),key,'cc-star',`aria-label="Favorite ${e(name)}" aria-pressed="${pins.has(key)}"`);
 const card=(action,value,title,sub,symbol,key='',extra='')=>`<div class="cc-row">${button(action,`<span class="cc-symbol cc-${symbol}">${icon(symbol)}</span><span class="cc-row-text"><b>${e(title)}</b><small>${e(sub)}</small>${extra}</span>`,value,'cc-item')}${key?star(key,title):icon('next')}</div>`;
 const pRow=p=>card('page',p.page,p.title,p.category+' · '+pages(p),'protocol','p:'+p.page);
 const mRow=m=>{const scope=countyDoseLevel(m.name,cohort()),n=countyFormularyPage(m.name);
  return card('dose',m.name,m.name,[cohort(),scope?scope==='Varies'?'Level varies':scope:'Check scope',n?'Formulary p. '+n:m[cohort()]?.some(r=>r.source?.startsWith('SNHD'))?'Protocol reference':'Supplement / manual'].join(' · '),'drug','m:'+m.name);};
 const fRow=(f,i)=>{const miles=distance(position,f);
  return card('campus',f.id,(view.map?String(i+1)+'. ':'')+f.name,[f.code,...f.tags.map(tagName)].filter(Boolean).join(' · ')||'Receiving hospital','facility','f:'+f.id,
    `<small>${e(f.address)}</small>${position?`<strong>${miles===null?'Distance unavailable':miles.toFixed(1)+' mi · straight line'}</strong>`:''}`);};
 const tRow=([id,label,title,symbol])=>card('tool',id,label,title,symbol);
 const grid=html=>'<div class="cc-grid">'+html+'</div>';
 const filter=(action,v,label,selected)=>button(action,e(label),v,'cc-chip',`aria-pressed="${v===selected}"`);
 const search=hint=>`<div class="cc-search" role="search">${icon('search')}
  <input id="cc-search" type="search" placeholder="${hint}" aria-label="${view.name==='guide'?'Search protocols, drugs, facilities, tools and chapters':hint}" value="${e(view.query)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-controls="cc-results">
  ${button('clear-search',icon('close'),'','cc-clear','aria-label="Clear search"'+(view.query?'':' hidden'))}
  <span id="cc-count" role="status" class="sr-only"></span>
 </div>`;
 const title=(label,n)=>`<div class="cc-section"><h3>${e(label)}</h3>${n!=null?'<span>'+n+'</span>':''}</div>`;
 const group=(label,list,fn)=>list.length?title(label,list.length)+grid(list.map(fn).join('')):'';
 const src=(p,label)=>button('page',e(label||byPage(p)?.title||'Page '+p),p,'cc-chip');
 // Keep only the action identity in view history, never a DOM node or field value.
 const identify=el=>el?.dataset?.cc?{action:el.dataset.cc,value:el.dataset.v,kind:el.className}:null;
 const locateControl=key=>key&&[...dlg.querySelectorAll('[data-cc]')].find(el=>el.dataset.cc===key.action&&el.dataset.v===key.value&&el.className===key.kind);
 const saveStar=key=>{
  const next=new Set(pins);if(next.has(key))next.delete(key);else next.add(key);
  putSetting('stars',[...next]);pins.clear();for(const k of next)pins.add(k);
  for(const el of dlg.querySelectorAll('[data-cc="star"]'))if(el.dataset.v===key)el.setAttribute('aria-pressed',String(pins.has(key)));
  if(view.name==='guide'&&!view.query.trim())results();
 };
 const jump=(name,arg='',extra={},origin=document.activeElement)=>{
  view.returnTo=identify(origin);
  view.scroll=q('.cc-body')?.scrollTop||0;
  if(history.length>=40)history.shift();history.push(view);view={name,arg,query:'',tag:'',type:'',map:false,...extra};render();
 };
 const back=()=>{if(!history.length)return close();view=history.pop();render(true);};
 const say=msg=>{if(dead)return;const a=q('.cc-alert');if(a){a.hidden=!msg;a.textContent=msg;}};
 function listHTML(){
  const {name,tag,type,query}=view;
  const all=name==='guide',html=[];
  if(all&&!query.trim()){
   const favorites=[...pins].map(k=>{const v=k.slice(2);
    if(k.startsWith('p:')&&byPage(v))return pRow(byPage(v));
    if(k.startsWith('m:')&&byDrug(v))return mRow(byDrug(v));
    if(k.startsWith('f:')&&byHospital(v))return fRow(byHospital(v));
    return '';
   }).join('');
   const active=cohort()==='Pediatric'?[89,107,78,109,129,115]:[27,29,63,51,17,135];
   const soon=certs.filter(c=>expiryDays(c.date)<=30);
   return `<div class="cc-launch">${[['protocol','Protocols',items.length+' entries'],['drug','Dose & volume',medicationCatalog.length+' medications'],['facility','Destinations',facilities.length+' facilities'],['tools','Field tools','Scores & calculators']].map(([id,label,sub])=>button('tab','<span class="cc-symbol cc-'+id+'">'+icon(id)+'</span><b>'+label+'</b><small>'+sub+'</small>',id,'cc-tile')).join('')}</div>`+
    (soon.length?button('tool',soon.length+' credential(s) expired or due within 30 days','cert','cc-chip'):'')+
    (favorites?title('Favorites',pins.size)+grid(favorites):'')+
    group(cohort()+' quick access',active.map(byPage).filter(Boolean),pRow)+
    title('Common tools')+'<div class="cc-wrap">'+['gcs','race','apgar','rass','nihss','drip','resus','cert'].map(k=>button('tool',tools.find(x=>x[0]===k)[1],k,'cc-chip')).join('')+'</div>'+
    info('Star a protocol, drug or facility to pin it here. Your selections stay on this device.');
  }
  if(all||name==='protocol'){
   const list=items.filter(p=>(!tag||p.category===tag)&&(/^[0-9]+$/.test(query.trim()) ? +query>=p.page&&+query<=p.end : match([p.title,p.page,p.category,p.keywords,p.summary].join(' '),query)));
   html.push(group('Protocols',list,pRow));
  }
  if(all||name==='drug'){
   const list=medicationCatalog.filter(m=>{
    const rows=m[cohort()]||[],local=rows.some(r=>r.source?.startsWith('SNHD'));
    return (!tag||(tag==='SNHD'?local:!local))&&match([m.name,...rows.map(r=>[r.label,...r.routes].join(' '))].join(' '),query);
   });
   html.push(group('Medications',list,mRow));
  }
  if(all||name==='facility'){
   const list=facilities.filter(f=>(!type||f.type===type)&&(!tag||f.tags.includes(tag))&&match([f.name,f.aliases,f.code,f.address,f.trauma,...f.tags.map(tagName)].join(' '),query));
   if(position)list.sort((a,b)=>(distance(position,a)??Infinity)-(distance(position,b)??Infinity));
   if(name==='facility'){
    const unknown=list.filter(f=>distance(f,f)===null).length;
    const geo=position||view.map;
    html.push(`<div class="cc-wrap cc-location">${button('gps',icon('target')+(position?' Refresh GPS':' Use my location'),'','cc-chip')}${position?button('forget','Clear location','','cc-chip'):''}${button('map',icon('facility')+(view.map?'Hide map':'Show map'),'','cc-chip',`aria-pressed="${view.map}"`)}</div>`);
    if(gpsLabel)html.push(info(gpsLabel));
    if(geo)html.push(info('Approximate campus locations.'+(position?' Sorted by straight-line distance. Open Maps for drive times.':'')+(unknown?' '+unknown+' without coordinates remain in the list.':''))+(view.map?'<div id="cc-map"></div>':'')+link(dir.sources.attribution,'© OpenStreetMap contributors · GeoNames via Mapcarta'));
    if(tag==='Trauma'||tag==='Peds'||tag==='LVO'||tag==='Stroke'||type==='alternate'||['Remote ED','Mental health','Public intoxication'].includes(tag))html.push('<div class="cc-wrap">'+src(tag==='Trauma'?135:tag==='Peds'?129:['Stroke','LVO'].includes(tag)?63:['Mental health','Public intoxication'].includes(tag)?131:134,'Check destination criteria')+'</div>');
   }
   html.push(group('Facilities',list,fRow));view.filtered=list;
   if(!list.length&&!all)html.push(emptyResults());
  }
  if(all||name==='tools')html.push(group('Tools',tools.filter(t=>match(t.join(' '),query)),tRow));
  if(all&&query.trim()&&chapters.length)html.push(group('Clinical chapters',chapters.filter(c=>match(c.title+' '+c.category,query)),c=>card('chapter',c.id,c.title,c.category,'guide')));
  return html.join('')||emptyResults();
 }
 function emptyResults(){
  const filtered=view.tag||view.type;
  return `<div class="cc-empty">${icon('search')}<b>No matches${filtered?' with these filters':''}</b>${info(view.name==='protocol'?'Try a protocol title, indication or SNHD page number.':view.name==='facility'?'Try a facility code, street or hospital name.':'Try a shorter name or a different term.')}
   <div class="cc-wrap">${view.query?button('clear-search','Clear search','','cc-chip'):''}${filtered?button('clear-filter','Reset filters','','cc-chip'):''}</div></div>`;
 }
 function results(){
  cleanup?.();cleanup=null;
  const host=q('#cc-results');if(!host)return;
  const previous=host.contains(document.activeElement)?identify(document.activeElement):null;
  host.innerHTML=listHTML();
  q('.cc-clear').hidden=!view.query;
  const count=host.querySelectorAll('.cc-item').length;
  q('#cc-count').textContent=view.query.trim()||view.type||view.tag?count+' result'+(count===1?'':'s'):'';
  if(previous)(locateControl(previous)||q('[data-cc="gps"]')||q('.cc-tabs [aria-current]'))?.focus({preventScroll:true});
  const map=q('#cc-map');if(map)cleanup=mountCountyMap(map,{facilities:view.filtered,position,onSelect:id=>jump('campus',id)});
 }
 function collection(){
  const {name,tag,type}=view;
  let filterBar='',intro='';
  if(name==='protocol')filterBar='<div class="cc-wrap cc-filters">'+['',...new Set(items.map(p=>p.category))].map(t=>filter('tag',t,t||'All',tag)).join('')+'</div>';
  if(name==='drug')filterBar='<div class="cc-wrap cc-filters">'+['','SNHD','Other'].map(t=>filter('tag',t,t||'All',tag)).join('')+button('tool','Order calculator','order','cc-chip')+'</div>';
  if(name==='facility'){
   filterBar='<div class="cc-wrap cc-filters cc-types">'+['','hospital','alternate'].map(t=>filter('type',t,t==='hospital'?'Hospitals':t?'Alternates':'All',type)).join('')+
   '<select aria-label="Specialty" id="cc-specialty"><option value="">All specialties</option>'+allTags.map(t=>`<option value="${e(t)}" ${tag===t?'selected':''}>${tagName(t)}</option>`).join('')+'</select></div>';
   intro=info('Check destination criteria and diversion. GPS is optional and stays in this view. No live status.');
  }
  if(name==='protocol')intro=info('July 2026 page index · verify the complete SNHD pathway and any later directives.');
  if(name==='drug')intro=info('Reference for the encounter’s '+cohort().toLowerCase()+' mode. Check provider scope, indication, route and orders.');
  return head(({guide:'Field guide',protocol:'SNHD protocols',drug:'Dose & volume',facility:'Destinations',tools:'Field tools'})[name])+intro+search(({guide:'Search all references',protocol:'Title, indication or page',drug:'Drug, indication or route',facility:'Name, code or specialty',tools:'Search tools & scores'})[name])+filterBar+'<div id="cc-results"></div>';
 }

 function protocol(p){
  const meds=medicationCatalog.filter(m=>countyFormularyPage(m.name)===p.page||inScope(p)&&m[cohort()]?.some(r=>sourcePages(r).some(n=>n>=p.page&&n<=p.end)));
  const related=p.related.map(byPage).filter(Boolean);
  const dest=specials[p.page];
  return `<div class="cc-heading"><div><small>${e(p.category)} · ${pages(p)}</small>${head(p.title)}</div>${star('p:'+p.page,p.title)}</div>`+
   (!inScope(p)?warning('Reference only. This pathway does not match the encounter mode. Review mode in encounter details before calculating.'):'')+
   `<article class="cc-box"><p>${e(p.summary)}</p>${p.scope?'<p><b>Scope</b> · '+e(p.scope)+'</p>':''}
   <div class="cc-wrap">${link(p.url,'SNHD PDF · '+pages(p),'cc-btn cc-main')}${pdfAvailable?button('excerpt','View saved pages','','cc-btn'):button('tool','Set up offline PDF','setup','cc-btn')}${p.updateUrl?link(p.updateUrl,'MAB update'):''}</div>
   <div id="cc-excerpt"></div></article>`+
   info('Index summary only. Check the complete protocol and current directives before use.')+
   (p.page===63?grid(tRow(tools.find(t=>t[0]==='stroke'))+tRow(tools.find(t=>t[0]==='race'))):dest?button('directory','Browse '+e(tagName(dest))+' facilities',dest,'cc-btn'):p.page===134?button('tab','Browse facilities','facility','cc-btn'):'')+
   group('Linked medications · '+cohort(),meds,mRow)+group('Related pages',related,pRow);
 }
 function campus(f){
  const miles=distance(position,f),dest=encodeURIComponent(f.address);
  const page=f.type==='alternate'?(f.tags.includes('Remote ED')?134:131):134;
  const hasNote=!!getSetting('note.'+f.id,null);
  return `<div class="cc-heading"><div><small>${e([f.code,f.suffix,f.type==='hospital'?'Receiving hospital':'Alternate destination'].filter(Boolean).join(' · '))}</small>${head(f.name)}</div>${star('f:'+f.id,f.name)}</div>
   <article class="cc-box"><b>${e(f.address)}</b>
   ${f.note?warning(f.note):''}
   <p>${e(f.tags.map(tagName).join(' · '))}</p>${f.trauma?'<p>'+e(f.trauma)+'</p>':''}
   ${miles===null?'':info(miles.toFixed(1)+' mi straight line · open Maps for driving time')}
   <div class="cc-wrap">${f.phone?'<a class="cc-btn cc-main" href="tel:+1'+f.phone.replace(/\D/g,'')+'">'+e(f.phone)+'</a>':''}
    ${link('https://maps.apple.com/?daddr='+dest+'&dirflg=d','Apple Maps','cc-btn')}${link('https://www.google.com/maps/dir/?api=1&destination='+dest+'&travelmode=driving','Google Maps','cc-btn')}</div></article>
   ${ctx.writable()&&ctx.destination?button('destination','Use in handoff draft',f.id,'cc-btn'):''}
   ${info(dir.notice)}${title('Destination protocols')}<div class="cc-wrap">${src(page)}${f.tags.includes('Peds')?src(129):''}${f.tags.includes('Trauma')?src(135):''}${f.tags.includes('Stroke')?src(63):''}</div>
   ${title('Facility access')}<details class="cc-box" id="cc-private"><summary>${hasNote?'Unlock saved access note':'Save an access note'}</summary>
    ${info('Only store information your agency permits on this device. No patient information. Notes are encrypted separately with a passphrase you supply. No recovery or sync.')}
    <form id="cc-note" autocomplete="off">
     ${hasNote?'':'<label>Access code or entrance note<input type="password" maxlength="160" autocomplete="new-password" required id="cc-value"></label>'}
     <label>Passphrase<input type="password" autocomplete="new-password" minlength="12" required placeholder="12+ characters" id="cc-pass"></label>
     <button class="cc-btn" type="submit">${hasNote?'Reveal for 30 seconds':'Encrypt & save'}</button>
     ${hasNote?button('delete-note','Delete note',f.id,'cc-chip'):''}<output id="cc-secret" hidden></output>
    </form></details>
    <div class="cc-wrap">${link(dir.sources[f.type],'SNHD directory · '+dir.dates[f.type])}${f.coordinateSource?link(f.coordinateSource,'Location source'):''}</div>`;
 }
 function lock(){
  clearTimeout(lockTimer);
  for(const node of dlg.querySelectorAll('#cc-secret,#cc-value,#cc-pass')){
   node.value='';if(node.id==='cc-secret'){node.textContent='';node.hidden=true;}
  }
 }
 async function accessNote(form){
  const id=view.arg,pass=q('#cc-pass').value,field=q('#cc-value'),content=field?.value,secret=q('#cc-secret');
  lock();
  const submit=form.querySelector('[type="submit"]');submit.disabled=true;
  try{
   if(field){
    const saved=await sealNote(id,content,pass);
    if(!form.isConnected||document.hidden||!q('#cc-private').open)return;
    putSetting('note.'+id,saved);render();say('Access note saved on this device.');
   }else{
    const text=await readNote(id,getSetting('note.'+id,null),pass);
    if(!form.isConnected||document.hidden||!q('#cc-private').open)return;
    secret.textContent=text;secret.hidden=false;lockTimer=setTimeout(lock,30000);
   }
  }finally{submit.disabled=false;}
 }
 function setup(){
  return head('Sources & settings','Clark County, Nevada · Southern Nevada Health District')+
   `<section class="cc-box"><label>Provider level<select id="cc-provider"><option value="">Unset · show all levels</option>${options(providers.slice(1),provider)}</select></label>`+
    info('Filters calculation access where a minimum level is indexed. Check agency authorization and all restrictions in the full manual.')+
    '<div class="cc-wrap">'+src(6)+src(180)+src(181)+'</div></section>'+
   title('Offline manual')+`<section class="cc-box">${info('The index is bundled with the app. For full pages, download the SNHD manual, then select the original July 2026 PDF here. The file stays in this browser.')}
    <div class="cc-wrap">${link(book.url,'Download SNHD PDF')}${pdfAvailable?button('forget-pdf','Remove saved PDF','','cc-btn'):''}</div>
    <label>${pdfAvailable?'Replace July 2026 PDF':'Select July 2026 PDF'}<input id="cc-file" type="file" accept="application/pdf,.pdf"></label>
    ${info('Title and page count are checked. Verify the source and date yourself. New editions can change page numbers.')}</section>`+
   title('Source editions')+'<div class="cc-box cc-sources">'+
   [link(book.listing,'EMS protocols · July 1, 2026'),link(book.changes,'July change list'),link(book.mab,'Medical Advisory Board'),link(dir.sources.directory,'SNHD receiving facilities'),link(dir.sources.hospital,'Hospitals · '+dir.dates.hospital),link(dir.sources.alternate,'Alternates · '+dir.dates.alternate),link(dir.sources.trauma,'Southern Nevada trauma system'),link(dir.sources.attribution,'OpenStreetMap attribution')].join('')+
   info(dir.attribution)+info('Independent evaluation build. Confirm later amendments, effective dates, scope and medical direction. No automatic updates from SNHD.')+'</div>';
 }
 function certifications(){
  const cards=certs.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(c=>{
   const n=expiryDays(c.date);
   return `<div class="cc-box"><b>${e(c.name)}</b><p>${e(c.date)} · ${n===0?'Due today':n<0?'Expired '+(-n)+' days ago':n+' days remaining'}</p>
   <div class="cc-wrap">${button('calendar','Save calendar file',c.id,'cc-chip')}${button('renew','Edit',c.id,'cc-chip')}${button('remove-cert','Remove',c.id,'cc-chip')}</div></div>`;
  });
  return head('Certifications','Saved only in this browser, separate from encounters. Export a calendar event for a 30-day reminder. Check that your calendar imported the alert.')+
   `<form class="cc-box" id="cc-cert"><label>Credential<input maxlength="40" id="cc-name" required placeholder="e.g. PALS"></label><label>Expiration<input type="date" required id="cc-date" min="1900-01-01" max="2200-12-31"></label><button class="cc-btn cc-main" type="submit">Save credential</button></form>`+
   title('Saved credentials',cards.length)+grid(cards.join(''));
 }
 function saveCerts(next){
  putSetting('certs',next);certs=next;render();
 }
 function stroke(){
  const race=ctx.race(),s=race&&assessmentToolSummary('race',race.data);
  const eligible=!ctx.patient().detailsPending&&cohort()==='Adult'&&race?.mode==='Adult'&&s?.complete&&s.score>0;
  view.score=eligible?s.score:null;
  return head('Stroke destinations','Adult stroke pathway · SNHD p. 63')+
   (race?'<div class="cc-box"><b>'+e(s.label)+'</b>'+info(race.label)+'</div>':info('No RACE assessment available.'))+
   (eligible?`<div class="cc-box">${input('cc-glucose','Confirm current glucose (mg/dL)','Enter value')}<div id="cc-stroke-result" role="status"></div></div>`:
   warning(s?.complete&&s.score===0?'RACE 0 follows a separate pathway. Review other indicated protocols. A zero score cannot exclude stroke.':'A complete adult RACE assessment is required for this shortcut.'))+
   info('Confirm exam timing and validity, last known normal, witness contact, transport criteria and radio contact. The filter does not select a destination or save glucose.')+
   '<div class="cc-wrap">'+button('tool','Open RACE','race','cc-btn')+src(63)+src(134)+'</div>';
 }
 function tool(id){
  if(id==='setup')return setup();
  if(id==='weight')return weight();
  if(id==='cert')return certifications();
  if(id==='stroke')return stroke();
  if(id==='convert')return head('Unit conversion','Independent scratch calculation. The encounter weight stays unchanged.')+
   '<div class="cc-box">'+input('cc-num','Value','Enter value')+selectField('cc-unit','From',groups.flat())+'<output id="cc-math"></output></div>';
  if(id==='drip')return head('Gravity drip','Use the ordered volume and time. Check the drop factor printed on your tubing.')+
   '<div class="cc-box">'+input('cc-ml','Volume (mL)')+input('cc-min','Duration (minutes)')+selectField('cc-factor','Tubing (gtt/mL)',['','10','15','20','60'])+'<output id="cc-math"></output></div>'+
   info('Drops/min = volume × drop factor ÷ minutes. Verify delivery constraints and actual flow. The display retains fractional drops for review.')+link('https://www.ncbi.nlm.nih.gov/books/NBK430836/','Calculation reference');
  return '';
 }
 function math(){
  const out=q('#cc-math'),val=id=>q('#cc-'+id)?.value;
  if(view.arg==='stroke'&&q('#cc-glucose')){
   const tag=strokeFilter(view.score,val('glucose'),cohort());
   q('#cc-stroke-result').innerHTML=tag?button('directory','View '+tagName(tag)+' facilities',tag,'cc-btn cc-main'):info('Check the p. 63 glucose criterion of 60–400 mg/dL before filtering.');
  }
  if(!out)return;
  if(view.arg==='convert'){
   const from=val('unit'),list=groups.find(g=>g.includes(from))||[];
   out.textContent=list.filter(t=>t!==from).map(t=>display(convert(val('num'),from,t))+' '+t).join(' · ');
  }else{
   const r=drip(val('ml'),val('min'),val('factor'));
   out.textContent=r?display(r.rate)+' mL/h · '+display(r.drops)+' gtt/min':'Enter positive values and select the drop factor.';
  }
 }
 function body(){
  const {name,arg}=view;
  if(name in tabs)return collection();
  if(name==='page')return protocol(byPage(arg));
  if(name==='dose')return '<div class="cc-heading">'+button('tool','Level · '+e(provider||'Set provider'),'setup','cc-chip')+star('m:'+arg)+'</div><div id="cc-dose"></div>';
  if(name==='campus')return campus(byHospital(arg));
  if(name==='tool')return tool(arg);
  if(name==='chapter'){
   const c=chapters.find(x=>x.id===arg);
   return head(c.title,'Educational reference · verify against current policy. Extracted text may omit diagrams or lose table layout.')+
    c.pages.map(p=>'<article class="cc-box cc-chapter">'+e(p.text)+'</article>').join('');
  }
 }


 function render(restore=false){
  if(dead)return;
  dispose();
  const selected=({dose:'drug',page:'protocol',campus:'facility',tool:'tools',chapter:'guide'})[view.name]||view.name;
  const patient=ctx.patient();
  dlg.innerHTML=`<div class="cc-head">
    ${history.length?button('back',icon('back'),'','cc-round','aria-label="Back"'):''}
    <div class="cc-brand"><strong>Clark County</strong><small>SNHD · July 2026</small></div>
    ${button('weight',e(patient.mode)+(patient.weightDraft?' · Pending':patient.weightKg?' · '+e(patient.weightKg)+' kg':' · Set kg'),'','cc-weight')}
    ${button('tool',icon('settings'),'setup','cc-round','aria-label="Guide settings"')}
    ${button('close',icon('close'),'','cc-round','aria-label="Close field guide"')}
   </div>
   <nav class="cc-tabs" aria-label="Field guide sections">${Object.entries(tabs).map(([id,label])=>button('tab',icon(id)+e(label),id,'',selected===id?'aria-current="page"':'')).join('')}</nav>
   ${ctx.cpr?.()?button('tool','<span id="cc-cpr-time">CPR in progress</span> · Open resuscitation','resus','cc-cpr'):''}
   <div class="cc-alert" hidden role="status"></div>
   <div class="cc-body"><div class="cc-content">${body()}<p class="cc-foot">Evaluation build · Verify current SNHD protocols, provider scope and orders.</p></div></div>`;
  if(q('#cc-results'))results();
  if(q('#cc-private'))q('#cc-private').ontoggle=()=>{if(!q('#cc-private')?.open)lock();};
  if(view.name==='dose'){
   mountCountyDose(q('#cc-dose'),{name:view.arg,patient,page:view.fromPage,provider,getPatient:ctx.patient,
    onProtocol:p=>jump('page',p),onWeight:()=>jump('tool','weight'),
    onDocument:ctx.writable()?seed=>{close();ctx.document(seed);}:undefined});
  }
  math();
  if(restore)q('.cc-body').scrollTop=view.scroll||0;
  const target=restore?locateControl(view.returnTo):null;
  (target||q('.cc-content h2[tabindex]')||q('[data-cc="back"]')||q('[data-cc="close"]')).focus({preventScroll:true});
  if(target?.classList.contains('cc-item'))target.scrollIntoView({block:'nearest'});
 }
 function weight(){
  const p=ctx.patient();
  const current=p.detailsPending?'Save your pending mode or weight in Encounter details before calculating.':p.weightDraft?'Pending edit · review it in Meds before applying another weight.':p.weightKg?p.weightKg+' kg · '+p.weightBasis:'No weight set';
  return head('Encounter weight',p.mode+' · '+current)+
   warning('Weight changes apply across the active encounter. Treatment mode is separate. Change it in Encounter details.')+
   (!ctx.writable()||p.weightDraft?'':`<form class="cc-box" id="cc-weight">${input('cc-weight-input','Weight')}${selectField('cc-weight-unit','Units',['kg','lb'])}${selectField('cc-basis','Basis',['','Measured','Estimated'])}<output id="cc-kg"></output><button type="submit" class="cc-btn cc-main">Apply to encounter</button></form>`)+
   '<div class="cc-wrap">'+button('meds','Open Meds','','cc-chip')+button('details','Encounter details','','cc-chip')+'</div>';
 }
 function kg(){
  const n=convert(q('#cc-weight-input').value,q('#cc-weight-unit').value,'kg');
  return n>0&&n<=500?Number(n.toFixed(6)):null;
 }
 function clearSearch(){
  const field=q('#cc-search');
  if(!field)return;
  field.value=view.query='';
  results();
  q('.cc-body').scrollTop=0;
  field.focus({preventScroll:true});
 }
 function change(ev){
  const el=ev.target;
  if(el.id==='cc-search'){view.query=el.value;results();q('.cc-body').scrollTop=0;}
  if(el.id==='cc-specialty'){view.tag=el.value;results();}
  if(el.id==='cc-weight-unit'){q('#cc-weight-input').value='';}
  if(el.id==='cc-provider'){try{putSetting('provider',el.value);}catch(err){el.value=provider;throw err;}provider=el.value;say(provider?'Level saved · '+provider:'Level cleared.');}
  if(el.id==='cc-file'&&el.files?.[0])importFile(el.files[0]).catch(err=>say(err.message));
  if(q('#cc-kg'))q('#cc-kg').textContent=kg()?kg()+' kg':'Enter a valid weight up to 500 kg.';
  math();
 }
 async function importFile(file){
  if(file.size>40*1024*1024)throw Error('Choose a file under 40 MB.');
  const origin=view;
  say('Checking manual edition…');
  const bytes=await file.arrayBuffer();
  await checkManual(bytes);
  if(dead||origin!==view)return;
  await manualStore('put',bytes);pdfAvailable=true;
  if(!dead&&origin===view){render();say('July manual stored on this device. Open a protocol to read its pages.');}
 }
 async function showPDF(){
  const node=q('#cc-excerpt'),p=byPage(view.arg);
  node.textContent='Preparing local pages…';
  const buf=await manualStore('get');
  if(!buf){pdfAvailable=false;render();throw Error('Saved file not found. Import the manual again.');}
  const file=await manualExcerpt(buf,p.page,p.end);
  if(!node.isConnected)return;
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=URL.createObjectURL(file);
  node.innerHTML=link(objectURL,'Open extracted pages')+`<iframe title="Saved SNHD pages" src="${objectURL}"></iframe>`;
 }
 function locate(){
  const current=++gpsTicket;position=null;
  const update=(p,label)=>{
   if(dead||current!==gpsTicket||document.hidden)return;
   position=p;gpsLabel=label;if(view.name==='facility')results();
  };
  if(!navigator.geolocation){update(null,'Location is unavailable. Browse by name or address.');return;}
  update(null,'Requesting a single location fix…');
  navigator.geolocation.getCurrentPosition(({coords:c})=>{
   const p={lat:c.latitude,lng:c.longitude};
   if(distance(p,p)===null)return update(null,'Location unavailable.');
   update(p,'GPS at '+new Date().toLocaleTimeString()+' · accuracy ±'+Math.ceil(c.accuracy)+' m. Refresh after moving.');
  },()=>update(null,'Location unavailable or denied. Browse by name or address.'),{enableHighAccuracy:true,timeout:10000,maximumAge:0});
 }
 async function action(b){
  const a=b.dataset.cc,v=b.dataset.v;
  say('');
  if(a==='close')return close();
  if(a==='back')return back();
  if(a==='star')return saveStar(v);
  if(a==='clear-search')return clearSearch();
  if(a==='tab'){
   if(v===view.name){q('.cc-body').scrollTop=0;return;}
   return jump(v,'',{},b);
  }
  if(a==='page'||a==='chapter'||a==='campus')return jump(a,v,{},b);
  if(a==='dose')return jump('dose',v,{fromPage:view.name==='page'?byPage(view.arg)?.page:undefined},b);
  if(a==='directory')return jump('facility','',{tag:v},b);
  if(a==='destination'){
   const f=byHospital(v);
   if(f&&ctx.destination(f.name+(f.code?' ('+f.code+')':''))){close();ctx.navigate('Encounter record','sheet-disposition');}
   return;
  }
  if(a==='weight')return jump('tool','weight',{},b);
  if(a==='meds'){close();return ctx.navigate('Patient weight');}
  if(a==='details'){close();return ctx.details();}
  if(a==='tool'){
   if(assessmentTools.some(t=>t.id===v)){close();return ctx.assess(v);}
   if(['resus','order'].includes(v)){close();return ctx.navigate(v==='resus'?'Interventions':'Medication calculator');}
   return jump('tool',v,{},b);
  }
  if(a==='tag'||a==='type'){
   view[a]=v;
   for(const el of dlg.querySelectorAll('[data-cc="'+a+'"]'))el.setAttribute('aria-pressed',String(el.dataset.v===v));
   results();return;
  }
  if(a==='clear-filter'){Object.assign(view,{tag:'',type:''});render();return;}
  if(a==='gps')return locate();
  if(a==='forget'){gpsTicket++;gpsLabel='';position=null;return results();}
  if(a==='map'){view.map=!view.map;return results();}
  if(a==='delete-note'&&confirm('Permanently remove this encrypted access note?')){putSetting('note.'+v,null);return render();}
  if(a==='forget-pdf'&&confirm('Remove the saved PDF? The topic index will remain available.')){
   await manualStore('remove');pdfAvailable=false;return render();
  }
  if(a==='excerpt')return showPDF();
  const c=certs.find(c=>c.id===v);
  if(a==='calendar'&&c){
   const url=URL.createObjectURL(new Blob([calendarFile(c)],{type:'text/calendar'}));
   const anchor=document.createElement('a');anchor.href=url;anchor.download='credential.ics';dlg.append(anchor);anchor.click();anchor.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  if(a==='renew'&&c){q('#cc-cert').dataset.edit=c.id;q('#cc-name').value=c.name;q('#cc-date').value=c.date;q('#cc-name').focus();}
  if(a==='remove-cert'&&c&&confirm('Remove '+c.name+'?'))saveCerts(certs.filter(x=>x.id!==v));
 }
 function submit(form){
  if(form.id==='cc-cert'){
   const name=q('#cc-name').value.trim(),date=q('#cc-date').value;
   if(!name||expiryDays(date)===null)throw Error('Enter a name and valid expiration date.');
   const id=form.dataset.edit||crypto.randomUUID();
   saveCerts([...certs.filter(c=>c.id!==id),{name,date,id}]);
  }else if(form.id==='cc-note')accessNote(form).catch(err=>say(err.message));
  else if(form.id==='cc-weight'){
   const n=kg(),basis=q('#cc-basis').value;
   if(!n||!['Measured','Estimated'].includes(basis))throw Error('Enter a valid weight and select its basis.');
   if(!ctx.writable()||ctx.patient().weightDraft)throw Error('Check the current weight in Meds.');
   ctx.weight(n,basis);back();
  }
 }
 dlg.onkeydown=ev=>{
  if(ev.target.id!=='cc-search'||ev.isComposing)return;
  if(ev.key==='Escape'&&view.query){ev.preventDefault();clearSearch();}
  if(ev.key==='Enter'){
   ev.preventDefault();
   const first=q('#cc-results .cc-item');
   if(first){first.focus({preventScroll:true});first.scrollIntoView({block:'nearest'});}
  }
 };
 dlg.onclick=ev=>{const b=ev.target.closest?.('[data-cc]');if(b&&!b.disabled)action(b).catch(err=>say(err.message));};
 dlg.oninput=ev=>{if(ev.target.tagName==='INPUT'&&ev.target.type!=='file')change(ev);};
 dlg.onchange=ev=>{try{if(ev.target.tagName==='SELECT'||ev.target.type==='file')change(ev);}catch(err){say(err.message);}};
 dlg.onsubmit=ev=>{ev.preventDefault();try{submit(ev.target);}catch(err){say(err.message);}};
 document.addEventListener('visibilitychange',onHide);
 pdfAvailable=await manualStore('has').catch(()=>false);
 render();
 loadBundledReference().then(pack=>{chapters=pack.chapters;if(!dead&&view.name==='guide'&&view.query)results();}).catch(()=>{});
}
