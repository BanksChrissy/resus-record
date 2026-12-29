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

async function check(browser,width,height,inset){
 const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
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
 await tool('meds');
 await inside('#patient-weight-basis',1);
 await page.locator('.cc-open').click();
 const close='#county-guide .cc-head [data-cc=close]';
 await page.locator(close).waitFor();
 await inside('#county-guide',1);
 await inside(close,1);
 await page.locator(close).click();
 await tool('workup');
 const draft=page.locator('#sheet-history [name="Presenting concern"]');
 await draft.fill('Layout test');
 await page.setViewportSize(width<700?{width:951,height:669}:{width:466,height:678});
 await page.waitForFunction(w=>innerWidth===w,width<700?951:466);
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
