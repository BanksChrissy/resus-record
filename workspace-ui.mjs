// Navigation enhancements do not own clinical data. Always use the existing
// page buttons, forms and field handlers, including after an in-place resize.
const glyphs={
 up:'M12 20V5m-7 7 7-7 7 7',
 down:'M6 9l6 6 6-6',
 close:'M6 6l12 12M18 6 6 18',
 search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
 book:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
 next:'m9 6 6 6-6 6', back:'m15 6-6 6 6 6'
};
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({'aria-hidden':'true',viewBox:'0 0 24 24',width:'18',height:'18',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',glyphs[name]);svg.append(path);return svg;
}
function button(label,glyph,action){
 const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);
 b.append(icon(glyph));b.addEventListener('click',action);return b;
}
function focusAt(node){
 if(!node)return;
 node.tabIndex=-1;
 node.focus({preventScroll:true});node.scrollIntoView({block:'start',behavior:'auto'});
}
// An ordinary select keeps the picker reachable with touch, keyboard and VoiceOver.
// Its visible caption scales separately so long labels fit the narrow worksheet.
function picker(label,options,choose){
 const el=document.createElement('label');el.className='ws-chooser';
 const text=document.createElement('span'),select=document.createElement('select');
 text.setAttribute('aria-hidden','true');select.setAttribute('aria-label',label);
 options.forEach(([id,title])=>select.add(new Option(title,id)));
 el.append(text,icon('down'),select);
 select.onchange=()=>choose(select.value);
 return {el,select,show(id,caption){select.value=id;text.textContent=caption;}};
}
function scoreNavigation(nav){
 const tabs=[...nav.querySelectorAll('button[data-kind]')];
 const current=nav.querySelector('button[aria-current]');
 if(!current||tabs.length<3)return;
 const name=tab=>tab.textContent.trim();
 const home=tabs.find(b=>b.dataset.kind==='differential');
 if(home){
  const long=document.createElement('span'),brief=document.createElement('span');
  long.textContent=name(home);brief.textContent='Findings';brief.className='ws-short';
  home.setAttribute('aria-label',name(home));home.replaceChildren(long,brief);
 }
 const tools=tabs.filter(tab=>!['differential','vitals'].includes(tab.dataset.kind));
 const options=[['','All tools'],...tools.map(tab=>[tab.dataset.kind,name(tab)])];
 const control=picker('Assessment tools',options,id=>{
  const target=tools.find(b=>b.dataset.kind===id);
  if(!target){sync();return;}
  target.click();
 });
 function sync(){
  const chosen=tools.includes(current);
  control.show(chosen?current.dataset.kind:'',chosen?name(current):'All tools');
  control.el.classList.toggle('ws-active',chosen);
 }
 control.select.options[0].disabled=true;
 sync();control.el.classList.add('ws-scores');
 nav.append(control.el);nav.classList.add('ws-nav');
}
function findingFilters(el){
 const choices=[...el.querySelectorAll('button[data-diff-filter]')];
 const groups=choices.slice(2);
 if(!groups.length)return;
 const group=picker('Finding category',[['all','All categories'],...groups.map(b=>[b.dataset.diffFilter,b.textContent.trim()])],
  value=>choices.find(b=>b.dataset.diffFilter===value)?.click());
 function sync(){
  const chosen=groups.find(b=>b.getAttribute('aria-pressed')==='true');
  group.show(chosen?.dataset.diffFilter||'all',chosen?chosen.textContent.split(' / ')[0]:'Category');
  group.el.classList.toggle('ws-active',!!chosen);
 }
 el.addEventListener('click',e=>{if(e.target.closest('[data-diff-filter]'))sync();});
 sync();el.append(group.el);el.classList.add('ws-filters');
 const panel=el.closest('.differential-workspace');
 const jump=button('Review possible differentials','next',()=>focusAt(panel.querySelector('#diff-possibilities-title')));
 jump.prepend('Results');jump.className='ws-results';
 const back=button('Back to assessed findings','back',()=>focusAt(panel.querySelector('#diff-findings-title')));
 back.append('Findings');back.className='ws-results';
 const intro=panel.querySelector('.diff-intro');
 intro.append(jump);panel.querySelector('.diff-possibilities .diff-panel-head').after(back);
}
function enhanceSearch(input){
 const wrapper=input.parentElement;
 wrapper.classList.add('ws-search');
 const clear=button('Clear '+(input.hasAttribute('data-med-search')?'medication search':'finding search'),'close',()=>{
  input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));input.focus({preventScroll:true});
 });
 clear.className='ws-clear';clear.hidden=!input.value;
 // Sibling, rather than a button inside a label, for predictable mobile focus.
 const box=document.createElement('div');box.className='ws-search-box';wrapper.before(box);
 box.append(icon('search'),wrapper,clear);
 input.addEventListener('input',()=>{clear.hidden=!input.value;});
 input.addEventListener('keydown',e=>{if(e.key==='Escape'&&input.value){e.preventDefault();clear.click();}});
}
function sectionPicker(jumps){
 const links=[...jumps.querySelectorAll('a')];if(!links.length)return;
 const title=jumps.closest('#tab-content').querySelector('h1');
 const bar=document.createElement('div');bar.className='ws-sections';bar.hidden=true;
 const options=links.map(a=>[a.hash.slice(1),a.querySelector('.jump-full')?.textContent||a.textContent.trim()]);
 const select=picker('Jump to section',options,id=>focusAt(document.getElementById(id)));
 const up=button('Back to top','up',()=>{
  title.tabIndex=-1;title.focus({preventScroll:true});window.scrollTo(0,0);
 });
 const guide=button('Open SNHD guide','book',()=>document.querySelector('#flow-context .cc-open').click());
 guide.append('SNHD');bar.append(up,select.el,guide);
 document.getElementById('app').append(bar);
 jumps.syncSection=(id,bottom)=>{
  bar.hidden=bottom>0;
  if(bar.dataset.section===id)return;
  bar.dataset.section=id;
  const entry=options.find(item=>item[0]===id);
  if(entry)select.show(id,entry[1]);
 };
}
function surveyProgress(form){
 const parent=form.closest('.continuous-entry');
 const status=parent?.querySelector('.continuous-entry-head small');
 if(!status)return;
 const meter=document.createElement('span');meter.className='ws-progress';
 status.before(meter);
 function update(){
  const choices=[...form.querySelectorAll('.flow-primary-options')];
  const touched=choices.filter(e=>e.querySelector('button:not(:first-child)[aria-pressed=true]')).length;
  meter.textContent=touched+' of '+choices.length+' entered';
  meter.hidden=touched===0;meter.dataset.full=String(touched===choices.length);
 }
 parent.addEventListener('click',e=>{if(e.target.closest('[data-flow-choice]'))update();});
 update();
}
// Keep the same control under the reader when folding changes line and column
// counts. Ignore height-only resizes from the keyboard and browser toolbar.
let stopTracking;
function trackReadingPosition(body){
 let width=window.innerWidth,mark=null,frame=0;
 function remember(){
  frame=0;
  if(width!==window.innerWidth||document.querySelector('dialog[open]'))return;
  if(window.scrollY<80){mark=null;return;}
  const box=body.getBoundingClientRect();
  const field=document.activeElement;
  const usable=body.contains(field)&&field.matches('input,textarea,select')&&!field.closest('.ws-chooser');
  const target=usable?field:document.elementFromPoint(box.left+Math.min(box.width/3,120),122);
  if(!target||!body.contains(target)||target.closest('.assessment-page-tabs,.sheet-save,.worksheet-save-footer'))return;
  const block=target.closest('input,textarea,select,label,fieldset legend,h1,h2,h3,.field,.flow-primary-row,.med-reference-card,.compact-event,[id^=sheet-]')||target;
  const y=block.getBoundingClientRect().top;
  mark={block,y};
 }
 function scroll(){
  if(!frame)frame=requestAnimationFrame(remember);
 }
 function resize(){
  if(width===window.innerWidth)return;
  width=window.innerWidth;
  if(mark?.block.isConnected&&mark.block.getClientRects().length){
   const delta=mark.block.getBoundingClientRect().top-mark.y;
   if(Math.abs(delta)>1)window.scrollBy(0,delta);
  }
  scroll();
 }
 scroll();
 window.addEventListener('scroll',scroll,{passive:true});
 window.addEventListener('resize',resize);
 return ()=>{
  window.removeEventListener('scroll',scroll);
  window.removeEventListener('resize',resize);
  if(frame)cancelAnimationFrame(frame);
 };
}
export function mountWorkspaceUI(){
 const app=document.getElementById('app'),body=document.getElementById('tab-content');
 if(!body||!app||!window.getComputedStyle||typeof Option==='undefined')return;
 stopTracking?.();
 stopTracking=trackReadingPosition(body);
 const active=app.querySelector('.direct-rail .flow-active');
 app.dataset.workspace=active?.dataset.tool||'';
 const jumps=body.querySelector('.sheet-jumps,.treatment-category-jumps,.operations-category-jumps'),nav=body.querySelector('.assessment-page-tabs');
 if(jumps)sectionPicker(jumps);
 if(nav){
  scoreNavigation(nav);
  nav.addEventListener('click',e=>{
   if(!e.target.closest('button[data-kind]'))return;
   requestAnimationFrame(()=>{
    const selected=document.querySelector('.assessment-page-tabs button[aria-current]');
    if(selected?.offsetWidth)selected.focus({preventScroll:true});
    else document.querySelector('.assessment-page-tabs select')?.focus({preventScroll:true});
   });
  });
 }
 const filters=body.querySelector('.diff-filters');if(filters)findingFilters(filters);
 const survey=body.querySelector('[data-flow-form="Primary survey"]');if(survey)surveyProgress(survey);
 for(const input of body.querySelectorAll('[data-med-search],[data-diff-search]'))enhanceSearch(input);
}
