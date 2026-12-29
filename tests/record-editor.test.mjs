import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {recordEditorHTML,recordFieldHTML,linkedRecordChoicesHTML,localDateTime,validateEnteredTimes,validateRecordNumbers,draftSaveLabel} from '../record-editor.mjs';
import {formatRecordValue} from '../encounter-workflow.mjs';
import {timelineEventLabel} from '../timeline-ui.mjs';

test('opening an editor shows empty actual-care time, a source link, and explicit save controls',()=>{
 const event={id:'med-1',type:'Medication',t:100,entered:101,weight:'80',weightBasis:'Measured',mode:'Adult',data:{Drug:'Epinephrine',Status:'Not entered'}};
 const html=recordEditorHTML({entry:event,values:{...event.data,'Linked records':['v-1']},definitions:[{label:'Administration time',type:'datetime-local'},{label:'Status',type:'select',options:['Not entered','Administered','Withheld']}],records:[event,{id:'v-1',type:'Vitals',t:50,data:{'SpO2 (%)':'95'}}],clock:String});
 assert.match(html,/name="Administration time"[^>]*value=""/);
 assert.match(html,/data-action="worksheet-time-now"/);assert.match(html,/data-action="worksheet-time-earlier"/);assert.match(html,/data-action="worksheet-time-clear"/);
 assert.match(html,/data-action="open-linked-record" data-kind="v-1"/);assert.match(html,/Record history/);assert.match(html,/Save &amp; return/);
 assert.equal(event.t,100);assert.equal(event.data.Status,'Not entered');
});
test('missing short selections remain unrecorded and stored unfamiliar values are retained',()=>{
 const html=recordFieldHTML({label:'Care status',type:'select',options:['Performed','Not performed']},'');
 assert.match(html,/name="Care status"[^>]*value=""/);assert.match(html,/data-value="" aria-pressed="true"/);
 assert.match(html,/data-value="Performed" aria-pressed="false"/);
 assert.doesNotMatch(html,/<label>/,'Choice buttons must not inherit the first enclosing label as their accessible name');
 const stored=recordFieldHTML({label:'Support',type:'select',options:['A','B']},'Older value');assert.match(stored,/value="Older value"/);
});
test('empty sheets do not claim that an unentered draft has been saved',()=>{
 assert.equal(draftSaveLabel({hasDraft:false,pending:true}),'New entry');
 assert.equal(draftSaveLabel({hasDraft:false,fallback:'New set'}),'New set');
 assert.equal(draftSaveLabel({hasDraft:true,pending:true}),'Saving…');
 assert.equal(draftSaveLabel({hasDraft:true}),'Draft saved');
 assert.match(draftSaveLabel({hasDraft:true,conflict:true}),/local save failed/);
});
test('handoff wording formats source names and observations without exposing row or record IDs',()=>{
 const source=readFileSync(new URL('../app.mjs',import.meta.url),'utf8'),start=source.indexOf('function handoffFieldText('),end=source.indexOf('function handoffSummaryHTML(',start),context={formatRecordValue,timelineEventLabel,effective:()=>[{id:'secret-med-id',type:'Medication',t:50,data:{Drug:'Epinephrine'}}],clock:String,api:null};
 runInNewContext(source.slice(start,end)+'\napi={field:handoffFieldText,text:handoffText};',context);
 assert.equal(context.api.field({label:'Linked records',value:['secret-med-id']}),'Epinephrine · recorded 50');
 const value=context.api.field({label:'Attempts',value:[{id:'private-row-id',Result:'Observed response'},{id:'empty-row'}]});
 assert.match(value,/Observed response/);assert.doesNotMatch(value,/private-row-id|empty-row|id:/);
});
function mountSectionHighlighting(context){
 const source=readFileSync(new URL('../app.mjs',import.meta.url),'utf8'),start=source.indexOf('function wireSectionHighlighting('),end=source.indexOf('function updateReadyHTML(',start);
 runInNewContext(source.slice(start,end)+'\nwireSectionHighlighting();',context);
}
test('section highlighting accounts for the sticky navigation and section scroll margin',()=>{
 const sections=[{id:'sheet-vitals',top:-2000},{id:'sheet-vital-trends',top:95}],links=sections.map(section=>({dataset:{sheetSection:section.id},attrs:{},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},addEventListener(){}}));
 let observe;
 const context={document:{querySelectorAll:()=>links,getElementById:id=>{const section=sections.find(item=>item.id===id);return {...section,getBoundingClientRect:()=>({top:section.top,bottom:section.top+400})};}},$:()=>({getBoundingClientRect:()=>({bottom:63})}),IntersectionObserver:class{constructor(callback){observe=callback;}observe(){}},sectionObserver:null,railSection:'',setTimeout};
 mountSectionHighlighting(context);
 assert.equal(links[1].attrs['aria-current'],'location');assert.equal(links[0].attrs['aria-current'],undefined);
 sections[0].top=90;sections[1].top=700;observe();assert.equal(links[0].attrs['aria-current'],'location');
});
test('Record follows the nearest visible section even when Handoff precedes Disposition in the menu',()=>{
 const tops={'sheet-overview':-1400,'sheet-disposition':-300,'sheet-handoff-summary':95,'sheet-pending':610};
 const links=['sheet-overview','sheet-handoff-summary','sheet-disposition','sheet-pending'].map(id=>({
  id,dataset:{},attrs:{href:'#'+id},getAttribute(k){return this.attrs[k];},hasAttribute(k){return k in this.attrs;},
  setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},addEventListener(){},
  focus(){assert.fail('Scrolling the record must leave focus on the current field');}
 }));
 const strip={getBoundingClientRect:()=>({bottom:70}),syncSection(id){this.current=id;}};
 const listeners=new Map(),frames=new Map();
 let nextFrame=0;
 const context={
  document:{querySelectorAll:()=>links,getElementById:id=>({id,getBoundingClientRect:()=>({top:tops[id]})})},
  $:()=>strip,IntersectionObserver:class{observe(){}disconnect(){}},sectionObserver:null,railSection:'',
  window:{addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:(name,fn)=>{if(listeners.get(name)===fn)listeners.delete(name);}},
  requestAnimationFrame(fn){frames.set(++nextFrame,fn);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id)
 };
 function assertCurrent(id){
  assert.deepEqual(links.filter(link=>link.attrs['aria-current']==='location').map(link=>link.id),[id]);
  assert.equal(context.railSection,id);
  assert.equal(strip.current,id);
 }
 mountSectionHighlighting(context);
 assertCurrent('sheet-handoff-summary');
 // Scroll back into Disposition without waiting for an intersection threshold to change.
 tops['sheet-disposition']=85;
 tops['sheet-handoff-summary']=480;
 listeners.get('scroll')();
 listeners.get('resize')();
 assert.equal(frames.size,1);
 const [frame,update]=frames.entries().next().value;
 frames.delete(frame);
 update();
 assertCurrent('sheet-disposition');
 listeners.get('scroll')();
 context.sectionObserver.disconnect();
 assert.equal(frames.size,0);
 assert.equal(listeners.size,0);
});
test('link choices stay bounded while retaining selected and older searchable records',()=>{
 const records=Array.from({length:150},(_,i)=>({id:'m'+i,type:'Medication',t:i,data:{Drug:i===2?'Rare source':'Drug '+i,Status:'Ordered'}}));
 const html=linkedRecordChoicesHTML({records,currentRecord:'m149',selected:['m0','missing'],clock:String});
 assert.equal((html.match(/type="checkbox"/g)||[]).length,42);assert.match(html,/value="m0" checked/);assert.match(html,/value="missing" checked hidden/);assert.doesNotMatch(html,/value="m149"/);
 const search=linkedRecordChoicesHTML({records,selected:['m0'],query:'rare source',clock:String});assert.match(search,/value="m2"/);assert.match(search,/value="m0" checked/);assert.doesNotMatch(search,/value="m148"/);
});
test('numeric and time errors point to the actual field and leave raw drafts intact',()=>{
 for(const raw of ['1e','1e2','0x10','Infinity','-1']){const data={Dose:raw};assert.throws(()=>validateRecordNumbers([{label:'Dose',type:'number',min:0}],data),error=>error.field==='Dose');assert.equal(data.Dose,raw);}
 for(const raw of ['.5','1.','12.2'])assert.equal(validateRecordNumbers([{label:'Dose',type:'number'}],{Dose:raw}).Dose,raw);
 const now=new Date('2026-11-30T12:00:00Z').getTime(),value=localDateTime(now+60000),draft={'Administration time':value};
 assert.throws(()=>validateEnteredTimes(draft,now),error=>error.field==='Administration time');assert.equal(draft['Administration time'],value);
 assert.deepEqual(validateEnteredTimes({'Administration time':''},now),{'Administration time':''});
});
test('managed service-worker updates wait for the explicit save-and-update message',async()=>{
 const handlers={},cache={addAll:async()=>{},match:async()=>({activated:true})},names=['resus-shell-v41'];let skipped=0;
 runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{URL,Request:class{constructor(url,options){this.url=url;this.options=options;}},self:{registration:{active:{}},location:{origin:'https://example.test',href:'https://example.test/resus/sw.js'},addEventListener:(name,handler)=>handlers[name]=handler,skipWaiting:()=>{skipped++;},clients:{claim:async()=>{}}},caches:{keys:async()=>names,open:async()=>cache,delete:async()=>true}});
 let work;handlers.install({waitUntil:promise=>{work=promise;}});await work;assert.equal(skipped,0);
 handlers.message({data:{type:'UNRELATED'}});assert.equal(skipped,0);handlers.message({data:{type:'SKIP_WAITING'}});assert.equal(skipped,1);
});
