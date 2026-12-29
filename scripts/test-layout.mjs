// Optional browser test. With Playwright and its WebKit browser installed, run
// node scripts/test-layout.mjs (or pass chromium as the last argument).
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';

const engine=process.argv[2] || 'webkit';
const root=new URL('../',import.meta.url);
const mime={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json'};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=new URL(path==='/'?'index.html':'.'+path,root);
  const type=mime[file.pathname.split('.').pop()];
  if(!file.href.startsWith(root.href)||!type)throw Error();
  const body=await readFile(file);
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(body);
 }catch{res.writeHead(404).end();}
});

// Run inside the page. Resolve transparent caption/summary backgrounds against
// their parents, so a light panel under inherited night text is caught too.
function inspectWorkup(){
 const errors=[],dark=document.documentElement.dataset.theme==='dark';
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 function paint(color){ctx.fillStyle=color;ctx.fillRect(0,0,1,1);}
 function luminance(){
  const [r,g,b]=Array.from(ctx.getImageData(0,0,1,1).data,n=>{
   const c=n/255;
   return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
 }
 function checkSurface(selector,count){
  const elements=document.querySelectorAll(selector);
  if(elements.length!==count)errors.push(selector+' count '+elements.length);
  for(const el of elements){
   if(!el.getClientRects().length)errors.push(selector+' hidden');
   const layers=[];
   for(let node=el;node;node=node.parentElement)layers.unshift(getComputedStyle(node).backgroundColor);
   paint('white');layers.forEach(paint);
   const bg=luminance();
   if(dark&&bg>.25)errors.push(selector+' light surface in dark mode');
   const style=getComputedStyle(el);
   paint(el instanceof SVGElement?style.fill:style.color);
   const fg=luminance(),ratio=(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);
   if(ratio<4.5)errors.push(selector+' contrast '+ratio.toFixed(2));
  }
 }
 checkSurface('.body-map p',2);
 checkSurface('.body-map svg text',2);
 checkSurface('.body-view button',2);
 checkSurface('.diag-tabs button',4);
 checkSurface('.ass-other-branches > summary',1);
 checkSurface('.ass-empty',1);
 checkSurface('.ass-save-more > summary',1);
 const empty=document.querySelector('.ass-empty'),bar=document.querySelector('.ass-save-bar');
 if(empty&&bar&&empty.getBoundingClientRect().bottom>bar.getBoundingClientRect().top+1)
  errors.push('Save bar obscures the empty exam');
 // Multiple words may wrap, but individual words like Pathways must stay intact.
 for(const el of document.querySelectorAll('.diag-tabs button,.ass-quick-branches button,.ass-save-actions > button,.ass-save-more > summary')){
  const box=el.getBoundingClientRect();
  if(!box.width)continue;
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),range=document.createRange();
  while(walker.nextNode()){
   const node=walker.currentNode;
   for(const match of node.data.matchAll(/\S+/g)){
    range.setStart(node,match.index);
    range.setEnd(node,match.index+match[0].length);
    const rects=[...range.getClientRects()].filter(r=>r.width>0);
    if(rects.some(r=>Math.abs(r.top-rects[0].top)>3||r.left<box.left-1||r.right>box.right+1))
     errors.push('Split or clipped word '+match[0]);
   }
  }
 }
 return errors;
}

async function checkWorkup(page,id){
 const jump=async selector=>page.locator(selector).evaluate(el=>el.scrollIntoView({block:'start'}));
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('.direct-rail .rail-theme').click();
  await page.locator('html[data-theme="'+theme+'"]').waitFor();
  await jump('#sheet-exam');
  assert.deepEqual(await page.evaluate(inspectWorkup),[],id+' '+theme+' workup');
  await jump('.body-map');
  const switcher=await page.locator('.body-view').boundingBox();
  const picker=await page.locator('.ws-sections').boundingBox();
  assert.ok(switcher&&picker&&switcher.y>=picker.y+picker.height-1,id+' body view controls under section picker');
  const caption=await page.locator('.body-map > p').first().boundingBox();
  assert.ok(caption&&caption.y>=switcher.y+switcher.height,id+' body map caption clear of side controls');
  const beforeFlip=await page.evaluate(()=>scrollY);
  for(const view of ['Posterior','Anterior']){
   const control=page.locator('[data-body-view="'+view+'"]');
   await control.click();
   assert.equal(await control.getAttribute('aria-pressed'),'true',id+' '+view);
   assert.ok(Math.abs(await page.evaluate(()=>scrollY)-beforeFlip)<2,id+' keep map still while flipping');
   const sides=await page.locator('.body-map svg text').allTextContents();
   assert.deepEqual(sides,view==='Anterior'?['R','L']:['L','R'],id+' '+view+' orientation');
  }
 }
 // Exercise an enabled save button without actually recording the finding.
 await jump('#sheet-exam');
 await page.locator('[data-ass-shortcut="chest"]').click();
 await page.locator('[data-ass-value="absent"]').first().click();
 await page.locator('[data-ass-save]').click({trial:true});
 await page.locator('.ass-save-more > summary').click();
 await page.waitForFunction(()=>{
  const box=document.querySelector('[data-ass-document]').getBoundingClientRect();
  return box.height>=44&&box.y>=53&&box.bottom<=innerHeight;
 });
 await page.locator('.ass-save-more > summary').click();
 const references=page.locator('[data-ass-reference-toggle]');
 if(await references.isVisible()){
  await references.click();
  await page.locator('[data-ass-reference-close]').click();
  assert.equal(await references.getAttribute('aria-expanded'),'false',id+' closed reader');
 }
}

async function check(browser,width,height,inset){
 const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await context.newPage();
 const id=width+'×'+height+' inset '+inset;
 page.setDefaultTimeout(8000);
 // Emulate the system strip in the stylesheets, including fallback declarations.
 await page.route('**/*.css',async route=>{
  const response=await route.fetch();
  const body=(await response.text()).replace(/env\(safe-area-inset-right(?:,\s*[^)]*)?\)/g,inset+'px');
  await route.fulfill({response,body});
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const tool=name=>page.locator('.direct-rail [data-tool="'+name+'"]').click();
 async function inside(selector,count){
  const boxes=await page.locator(selector).evaluateAll(nodes=>nodes.map(el=>{
   const {left,right,top,bottom}=el.getBoundingClientRect();
   return {left,right,top,bottom,title:el.innerText.slice(0,36)};
  }));
  assert.equal(boxes.length,count,id+' '+selector);
  for(const b of boxes)assert.ok(b.left>=-1 && b.right<=width-inset+1 && b.top>=-1 && b.bottom<=height+1 &&
   b.right-b.left>=43.9 && b.bottom-b.top>=43.9,id+' '+selector+' '+JSON.stringify(b));
  return boxes;
 }
 for(const [name,n] of [['workup',6],['record',8]]){
  await tool(name);
  await inside('.direct-rail [data-tool]',8);
  await inside('.direct-rail .rail-theme',1);
  const badLabels=await page.locator('.direct-rail button').evaluateAll(nodes=>nodes.flatMap(b=>{
   const range=document.createRange();
   const text=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);
   while(text.nextNode()){
    range.selectNodeContents(text.currentNode);
    const rects=[...range.getClientRects()].filter(r=>r.width>0);
    const box=b.getBoundingClientRect();
    if(rects.length>1||rects.some(r=>r.left<box.left-1||r.right>box.right+1))return [b.innerText];
   }
   return [];
  }));
  assert.deepEqual(badLabels,[],id+' clipped or split labels');
  const jumps=await inside('.sheet-jumps > a',n);
  assert.equal(new Set(jumps.map(b=>Math.round(b.top))).size,width<700?2:1,id+' '+name+' rows');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' '+name+' overflow');
 }
 await inside('.cc-open',1);
 const verifySection=async section=>{
  await page.waitForFunction(name=>{
   const bar=document.querySelector('.ws-sections');
   return bar&&!bar.hidden&&bar.querySelector('select').value===name;
  },section);
 };
 await page.locator('.sheet-jumps a[href="#sheet-handoff-summary"]').click();
 await verifySection('sheet-handoff-summary');
 await page.locator('.ws-sections select').selectOption('sheet-export');
 await verifySection('sheet-export');
 await tool('treatment');
 await inside('.treatment-category-jumps a',6);
 await page.locator('a[href="#treatment-category-trauma"]').click();
 await verifySection('treatment-category-trauma');
 await tool('assessment');
 const scores=page.locator('.ws-scores select');
 if(await scores.isVisible())await scores.selectOption('gcs');
 else await page.locator('.assessment-page-tabs [data-kind=gcs]').click();
 const footer=await page.locator('.assessment-tool-footer').boundingBox();
 assert.ok(footer&&footer.height<height/4,id+' save bar height');
 await tool('meds');
 await inside('#patient-weight-basis',1);
 const search=page.locator('[data-med-search]');
 await search.fill('fentanyl');
 await page.locator('[data-med-card]:not([hidden]) summary').first().click();
 await page.locator('#patient-weight-kg').fill('70');
 await page.locator('#patient-weight-basis').selectOption({label:'Measured'});
 await page.locator('#med-weight-summary').filter({hasText:'70 kg'}).waitFor();
 assert.equal(await search.inputValue(),'fentanyl',id+' retained medication search');
 assert.ok(await page.locator('[data-med-card]:not([hidden]) details[open]').count(),id+' reference stays open');
 await page.locator('.cc-open').click();
 const close='#county-guide .cc-head [data-cc=close]';
 await page.locator(close).waitFor();
 await inside('#county-guide',1);
 await inside(close,1);
 await page.locator(close).click();
 await tool('workup');
 await checkWorkup(page,id);
 await page.locator('[data-flow-choice="Airway"][data-flow-value="Obstructed"]').click();
 assert.equal(await page.locator('.ws-progress').innerText(),'1 of 5 entered',id+' survey meter');
 const draft=page.locator('#sheet-history [name="Presenting concern"]');
 await draft.fill('Layout test');
 await draft.blur();
 await page.locator('#sheet-test').evaluate(el=>el.scrollIntoView({block:'start'}));
 await verifySection('sheet-test');
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await page.setViewportSize(width<700?{width:951,height:669}:{width:466,height:678});
 await page.waitForFunction(w=>innerWidth===w,width<700?951:466);
 await verifySection('sheet-test');
 const test=await page.locator('#sheet-test').boundingBox();
 assert.ok(test&&test.y>=45&&test.y<145,id+' keep the same section visible after resizing');
 assert.equal(await draft.inputValue(),'Layout test',id+' draft after resize');
 await context.close();
 console.log('Passed',engine,id);
}

// Keep the default Node test suite independent of optional browser binaries.
if(process.env.NODE_TEST_CONTEXT){
 const {test}=await import('node:test');
 test.skip('Optional browser checks, run node scripts/test-layout.mjs',()=>{});
}else{
 const browser=await (await import('playwright'))[engine].launch();
 try{
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  for(const size of [[466,678,84],[951,669,84],[390,844,0],[1024,768,0]])await check(browser,...size);
 }finally{
  await browser.close();
  server.close();
 }
}
