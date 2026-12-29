import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {convert,drip,distance,expiryDays,calendarFile,match,sourcePages,strokeFilter} from '../county-tools.mjs';
import {sealNote,readNote,checkManual,manualExcerpt} from '../county-storage.mjs';
import {medicationCatalog} from '../med-catalog.mjs';
import {countyFormularyPage} from '../county-dose.mjs';
import {touchDockHTML,compactContextHTML} from '../touch-flow.mjs';
import {openCountyGuide} from '../county-guide.mjs';
import pdf from '../pdf-lib.min.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('app.mjs'),sw=read('sw.js'),book=JSON.parse(read('protocols.json')),dir=JSON.parse(read('facilities.json'));
const find=p=>book.items.find(i=>i.page<=p&&p<=i.end);

test('July SNHD page index has valid ranges and no orphan crosslinks',()=>{
 assert.equal(book.items.length,112);
 assert.equal(book.edition,'2026-07-01');
 const seen=new Set();
 for(const p of book.items){
  assert.equal(p.url,book.url+'#page='+p.page);
  assert.ok(p.title&&p.summary&&p.keywords&&p.page>0&&p.end>=p.page&&p.end<=183);
  for(let n=p.page;n<=p.end;n++){assert.ok(!seen.has(n));seen.add(n);}
  for(const n of p.related)assert.ok(find(n),'page '+n);
 }
 assert.equal(find(102).page,101);
 assert.equal(find(64).page,63);
 assert.ok(find(72).updateUrl);
 assert.match(find(82).summary,/≥6/);
});
test('all published formulary and pathway links resolve, independent of age mode',()=>{
 for(const m of medicationCatalog){
  const fp=countyFormularyPage(m.name);
  if(fp)assert.equal(find(fp).category,'Formulary',m.name);
  for(const row of [...m.Adult,...m.Pediatric]){
   if(row.supplemental)assert.deepEqual(sourcePages(row),[]);
   if(row.source?.startsWith('SNHD'))assert.ok(sourcePages(row).length);
   for(const p of sourcePages(row))assert.ok(find(p),m.name+' p. '+p);
  }
 }
});
test('receiving and alternate destinations are distinct and coordinates are sourced',()=>{
 const rows=dir.facilities;
 assert.deepEqual(rows.filter(x=>x.type==='hospital').length,16);
 assert.equal(rows.filter(x=>x.type==='alternate').length,27);
 assert.equal(new Set(rows.map(f=>f.id)).size,43);
 for(const f of rows){
  assert.ok(f.address&&f.name);
  if(f.phone)assert.match(f.phone,/^\d{3}-\d{3}-\d{4}$/);
  if(distance(f,f)!==null)assert.match(f.coordinateSource,/^https:\/\//);
  if(f.type==='alternate')assert.ok(!f.tags.includes('LVO'));
 }
 assert.deepEqual(rows.filter(f=>f.tags.includes('Peds')).map(f=>f.id).sort(),['H-1','H-4','H-6','H-72']);
 assert.equal(rows.filter(f=>f.tags.includes('LVO')).length,8);
 assert.equal(rows.filter(f=>f.tags.includes('Stroke')).length,12);
});
test('stroke facility shortcut requires a complete nonzero adult score and glucose within p. 63',()=>{
 for(const s of [0,NaN,null,undefined,-1,3.5,10,'5'])assert.equal(strokeFilter(s,100,'Adult'),'');
 for(const g of [59.9,400.1,0,'',' ',null,undefined,'1e2'])assert.equal(strokeFilter(8,g,'Adult'),'');
 assert.equal(strokeFilter(7,105,'Pediatric'),'');
 for(const s of [1,4,5,9])for(const g of [60,400])assert.equal(strokeFilter(s,g,'Adult'),s<5?'Stroke':'LVO');
});
test('distance and search handle missing locations, accents and hyphens',()=>{
 const p={lat:36,lng:-115};
 assert.equal(distance(p,p),0);assert.equal(distance(p,{lat:null,lng:null}),null);
 assert.ok(Math.abs(distance(p,{lat:37,lng:-115})-69.09)<0.02);
 assert.ok(match('H-73 St. Rose San Martín','Martin H73'));
 assert.ok(!match('Nellis','STEMI'));
});
test('weight, metric and temperature conversions preserve dimensions, reject malformed input',()=>{
 assert.equal(convert(100,'lb','kg'),45.359237);
 assert.ok(Math.abs(convert(98.6,'°F','°C')-37)<1e-8);
 assert.equal(convert(-40,'°C','°F'),-40);
 assert.equal(convert(1,'mg','mcg'),1000);
 for(const value of ['',null,'-5','+5','1e3','Infinity','  '])assert.equal(convert(value,'kg','lb'),null);
 assert.equal(convert(1,'mL','mg'),null);
 assert.equal(convert(1,'kg','mg'),null);
});
test('gravity drip leaves fractional rates visible',()=>{
 assert.deepEqual(drip('250','60','15'),{rate:250,drops:62.5});
 for(const val of [0,-1,'','30x'])assert.equal(drip(100,val,60),null);
 assert.equal(drip(500,120,0),null);assert.equal(drip(100,60,99),null);
});
test('certificates use calendar days and escape event lines',()=>{
 const now=new Date(2026,11,31,23,55);
 assert.equal(expiryDays('2027-01-01',now),1);
 assert.equal(expiryDays('2026-12-30',now),-1);
 assert.equal(expiryDays('2026-02-29',now),null);
 const ics=calendarFile({name:'ABC,DEF;C\nATTENDEE:fake',date:'2027-03-01',id:'123'},now);
 assert.ok(ics.includes('TRIGGER:-P30D')&&ics.includes('DTSTART;VALUE=DATE:20270301'));
 assert.ok(!ics.includes('\nATTENDEE:'));
});
test('facility access notes are authenticated to the correct facility and key',async()=>{
 const pass='test passphrase only',record=await sealNote('H-1','Test entrance',pass);
 assert.ok(!JSON.stringify(record).includes('Test entrance'));
 assert.equal(await readNote('H-1',record,pass),'Test entrance');
 await assert.rejects(readNote('H-2',record,pass));
 await assert.rejects(readNote('H-1',record,'different test key'));
 await assert.rejects(sealNote('H-1','Test','short'));
});
test('PDF reader checks edition, extracts the inclusive range and strips annotations',async()=>{
 const sample=await pdf.PDFDocument.create();
 sample.setTitle('Visio-July 2026 Protocol Manual.vsd');sample.addPage();
 await assert.rejects(checkManual(await sample.save(),pdf));
 for(let i=1;i<183;i++)sample.addPage();
 sample.setTitle('Unexpected edition');
 await assert.rejects(checkManual(await sample.save(),pdf));
 sample.setTitle('July 2026 Protocol Manual');
 sample.getPage(62).node.set(pdf.PDFName.of('Annots'),sample.context.obj([]));
 const pages=await manualExcerpt(await sample.save(),63,64,pdf);
 const excerpt=await pdf.PDFDocument.load(await pages.arrayBuffer());
 assert.equal(excerpt.getPageCount(),2);
 assert.equal(excerpt.getPage(0).node.get(pdf.PDFName.of('Annots')),undefined);
});
test('guide entry, route validation and v59 shell include all new local assets',()=>{
 assert.equal(typeof openCountyGuide,'function');
 assert.match(compactContextHTML({}),/data-action="county-guide"/);
 assert.equal(touchDockHTML('Timeline').match(/data-tool=/g).length,8);
 assert.ok(app.includes('d.Route===seed._catalog.countyRoute'));
 for(const file of ['county-tools.mjs','county-guide.mjs','county-storage.mjs','county-map.mjs','county-dose.mjs','county-guide.css','county-dose.css','county-map.css','adaptive.css','workspace-ui.mjs','workspace-ui.css','timeline-polish.css','focused-workup.css','body-workup.css','agency-context.mjs','agency-topics.mjs','agency-guide.mjs','agency-guide.css','protocols.json','facilities.json']){
  assert.ok(sw.includes('./'+file)&&app.includes('./'+file),file);
  assert.ok(read(file).length);
 }
 assert.ok(app.includes('resus-shell-v59')&&sw.includes('resus-shell-v59'));
 assert.ok(!sw.includes('localStorage')&&!sw.includes('position.coords'));
});
function helper(name,context){
 const slice=app.slice(app.indexOf('function '+name+'('));
 return runInNewContext(slice.slice(0,slice.indexOf('\n}')+2)+';'+name,context);
}
test('handoff choice is draft-only, preserves other fields and requires confirmation to replace a destination',()=>{
 const previous={Outcome:'Encounter ongoing',Destination:'Example'};
 const state={flowDrafts:{'Handoff / closure':previous}};
 let saves=0,ok=false;
 const set=helper('draftCountyDestination',{state,canRecord:()=>true,confirm:()=>ok,autosave:()=>saves++});
 assert.equal(set('Other'),false);assert.equal(saves,0);
 ok=true;assert.equal(set('Other'),true);assert.equal(saves,1);
 assert.equal(state.flowDrafts['Handoff / closure'].Outcome,previous.Outcome);
 assert.equal(state.flowDrafts['Handoff / closure'].Destination,'Other');
});
test('active pending mode and weight are not mistaken for applied encounter context',()=>{
 const state={run:{Mode:'Adult','Weight (kg)':'70'},flowDrafts:{'Run details':{Mode:'Pediatric'}}};
 const get=helper('countyPatient',{state,calculatorPatient:()=>({mode:state.run.Mode})});
 assert.equal(get().weightDraft,true);assert.equal(get().mode,'Adult');
 state.flowDrafts={};assert.ok(!get().weightDraft);
});
test('compact labels preserve all clinical destinations, accessible names and the current tool',()=>{
 const rail=touchDockHTML('Management','','','dark');
 for(const [name,short] of [['Assessment','Assess'],['Procedures','Procs'],['Operations','Ops']]){
  const button=rail.split('</button>').find(html=>html.includes('aria-label="'+name+'"'));
  assert.ok(button?.includes('class="rail-short" aria-hidden="true">'+short+'<'));
  assert.equal(button.includes('aria-current="page"'),name==='Procedures');
 }
 assert.equal((rail.match(/aria-current="page"/g)||[]).length,1);
 assert.match(rail,/aria-label="Switch to light mode"/);
 assert.match(read('index.html'),/county-map\.css"><link rel="stylesheet" href="adaptive\.css">/);
});
