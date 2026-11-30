import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {recordEditorHTML,recordFieldHTML,linkedRecordChoicesHTML,localDateTime,validateEnteredTimes,validateRecordNumbers} from '../record-editor.mjs';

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
 const stored=recordFieldHTML({label:'Support',type:'select',options:['A','B']},'Older value');assert.match(stored,/value="Older value"/);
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
