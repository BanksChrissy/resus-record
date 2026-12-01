import test from 'node:test';
import assert from 'node:assert/strict';
import {icd10PickerHTML,wireICD10Pickers,differentialField,differentialCodeFields} from '../icd10-picker.mjs';
import {createICD10Index,searchICD10} from '../icd10-search.mjs';

// A small event/DOM adapter checks the real picker bindings and autosave ordering.
class Node {
 constructor(document,attributes={}){this.ownerDocument=document;this.attributes={...attributes};this.handlers=new Map();this.hidden=false;this.value='';this.disabled=false;this.isConnected=true;this.options=[];this._html='';}
 addEventListener(type,fn){const list=this.handlers.get(type)||[];list.push(fn);this.handlers.set(type,list);}
 removeEventListener(type,fn){this.handlers.set(type,(this.handlers.get(type)||[]).filter(item=>item!==fn));}
 fire(type,props={}){const event={type,target:this,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...props};for(const fn of this.handlers.get(type)||[])fn(event);if(event.bubbles&&!event.stopped)this.parent?.fire(type,event);return event;}
 dispatchEvent(event){this.fire(event.type,{bubbles:event.bubbles});return true;}
 setAttribute(key,value){this.attributes[key]=String(value);}
 getAttribute(key){return this.attributes[key]??null;}
 hasAttribute(key){return Object.hasOwn(this.attributes,key);}
 removeAttribute(key){delete this.attributes[key];}
 matches(selector){return selector===':disabled'?this.disabled:selector==='[data-icd10-picker]'?this.hasAttribute('data-icd10-picker'):false;}
 closest(selector){return selector==='button'&&this.button?this:null;}
 contains(other){return other===this||other?.parent&&this.contains(other.parent);}
 focus(){if(this.ownerDocument.activeElement!==this){this.ownerDocument.activeElement=this;this.fire('focus');}}
 scrollIntoView(){}
 querySelector(selector){return this.nodes?.[selector]||null;}
 querySelectorAll(selector){return selector==='[data-icd-result]'?this.options:[];}
 set innerHTML(value){this._html=value;this.options=[...value.matchAll(/<button[^>]*id="([^"]+)"[^>]*data-icd-result="(\d+)"/g)].map(match=>{const node=new Node(this.ownerDocument,{'data-icd-result':match[2]});node.id=match[1];node.button=true;node.parent=this;return node;});}
 get innerHTML(){return this._html;}
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
const catalogue={catalogue:'test-fy2027',shortLabel:'Supplied test list',index:createICD10Index({id:'test-fy2027',records:[['R0602','Shortness of breath','Shortness of breath'],['R0600','Dyspnea, unspecified','Dyspnea, unspecified'],['I219','Acute myocardial infarction, unspecified','AMI NOS']]})};
function fixture(values={},loader=async()=>catalogue){
 const document={defaultView:{Event}},container=new Node(document,{'data-icd10-picker':''}),nodes={};
 for(const selector of ['[data-icd-query]','[data-icd-selection]','[data-icd-results]','[data-icd-options]','[data-icd-status]','[data-icd-source]','[data-icd-retry]',...differentialCodeFields.map((_,i)=>`[data-icd-meta="${i}"]`)]){nodes[selector]=new Node(document);nodes[selector].parent=container;}
 container.nodes=nodes;const input=nodes['[data-icd-query]'],meta=differentialCodeFields.map((_,i)=>nodes[`[data-icd-meta="${i}"]`]);input.value=values[differentialField]||'';meta.forEach((node,i)=>node.value=values[differentialCodeFields[i]]||'');nodes['[data-icd-results]'].hidden=true;nodes['[data-icd-options]'].id='test-options';
 const root={querySelectorAll:()=>[container]},reads=[],controller=wireICD10Pickers(root,{loadCatalogue:loader,searchCatalogue:searchICD10,delay:0});
 container.addEventListener('input',()=>reads.push([input.value,...meta.map(item=>item.value)]));
 const type=async value=>{input.value=value;input.fire('input',{bubbles:true});await pause();};
 const click=attribute=>{const button=new Node(document,{[attribute]:''});button.button=true;button.parent=container;container.fire('click',{target:button});};
 const choose=index=>container.fire('click',{target:nodes['[data-icd-options]'].options[index]});
 return {document,container,input,meta,nodes,reads,controller,root,type,click,choose};
}

test('markup keeps a required free-text name and optional hidden code fields with safe unique ARIA ids',()=>{
 const first=icd10PickerHTML({[differentialField]:'<script> & "care"',[differentialCodeFields[1]]:'<b>not markup</b>'}),second=icd10PickerHTML();
 assert.match(first,/&lt;script&gt; &amp; &quot;care&quot;/);assert.doesNotMatch(first,/<script>/);assert.match(first,/role="combobox"/);assert.match(first,/role="listbox"/);assert.match(first,/An ICD-10 code is optional/);
 for(const name of differentialCodeFields)assert.ok(first.includes('name="'+name+'"'));
 assert.notEqual(/id="([^"]+)" data-icd-query/.exec(first)[1],/id="([^"]+)" data-icd-query/.exec(second)[1]);
 assert.equal((first.match(/required/g)||[]).length,1);
});

test('lookup stays lazy, does not select on Enter or blur, and preserves uncoded free text',async()=>{
 let loads=0;const x=fixture({},async()=>{loads++;return catalogue;});assert.equal(loads,0);
 await x.type('d');assert.equal(loads,0);
 await x.type('dyspnea');assert.equal(loads,1);assert.equal(x.nodes['[data-icd-options]'].options.length,1);
 const enter=x.input.fire('keydown',{key:'Enter'});assert.equal(enter.defaultPrevented,undefined);assert.deepEqual(x.meta.map(item=>item.value),['','','']);
 x.container.fire('focusout',{relatedTarget:new Node(x.document)});assert.equal(x.nodes['[data-icd-results]'].hidden,true);assert.equal(x.input.value,'dyspnea');assert.deepEqual(x.meta.map(item=>item.value),['','','']);x.controller.destroy();
});

test('explicit touch selection stores code separately, keeps free wording, and autosave sees final metadata',async()=>{
 const x=fixture();await x.type('dyspnea');x.choose(0);
 assert.equal(x.input.value,'dyspnea');assert.deepEqual(x.meta.map(item=>item.value),['R06.00','Dyspnea, unspecified','test-fy2027']);
 assert.deepEqual(x.reads.at(-1),['dyspnea','R06.00','Dyspnea, unspecified','test-fy2027']);assert.equal(x.nodes['[data-icd-selection]'].hidden,false);
 await x.type('dyspnea plus another concern');assert.deepEqual(x.meta.map(item=>item.value),['','','']);assert.deepEqual(x.reads.at(-1),['dyspnea plus another concern','','','']);x.controller.destroy();
});

test('keyboard selection requires an explicit arrow highlight and exact code query becomes its description',async()=>{
 const x=fixture();await x.type('r0602');assert.equal(x.input.getAttribute('aria-activedescendant'),null);
 x.input.fire('keydown',{key:'ArrowDown'});assert.equal(x.input.getAttribute('aria-activedescendant'),'test-options-0');
 const enter=x.input.fire('keydown',{key:'Enter'});assert.equal(enter.defaultPrevented,true);assert.equal(x.input.value,'Shortness of breath');assert.equal(x.meta[0].value,'R06.02');x.controller.destroy();
});

test('restored hidden metadata renders at mount, and removing a code preserves differential wording',()=>{
 const x=fixture({[differentialField]:'My working hypothesis',[differentialCodeFields[0]]:'R06.02',[differentialCodeFields[1]]:'Shortness of breath',[differentialCodeFields[2]]:'earlier-list'});
 assert.match(x.nodes['[data-icd-selection]'].innerHTML,/R06.02/);x.click('data-icd-remove');assert.equal(x.input.value,'My working hypothesis');assert.deepEqual(x.meta.map(item=>item.value),['','','']);assert.deepEqual(x.reads.at(-1),['My working hypothesis','','','']);x.controller.destroy();
});

test('lookup errors offer retry without blocking the free-text field',async()=>{
 let calls=0;const x=fixture({},async()=>{if(++calls===1)throw Error('Offline');return catalogue;});await x.type('dyspnea');
 assert.equal(x.nodes['[data-icd-retry]'].hidden,false);assert.match(x.nodes['[data-icd-status]'].textContent,/free-text differential can still be saved/);assert.equal(x.input.value,'dyspnea');assert.equal(x.input.disabled,false);
 x.click('data-icd-retry');await pause();assert.equal(x.nodes['[data-icd-options]'].options.length,1);assert.deepEqual(x.meta.map(item=>item.value),['','','']);x.controller.destroy();
});

test('stale loading and stale highlighted suggestions cannot attach to edited or disconnected fields',async()=>{
 let resolve;const pending=new Promise(done=>resolve=done),x=fixture({},()=>pending);await x.type('dyspnea');await x.type('unmatched concern');resolve(catalogue);await pause();
 assert.equal(x.nodes['[data-icd-options]'].options.length,0);assert.match(x.nodes['[data-icd-status]'].textContent,/No match/);
 x.controller.destroy();const y=fixture();await y.type('dyspnea');y.input.fire('keydown',{key:'ArrowDown'});
 y.input.value='other';y.input.fire('input',{bubbles:true});const enter=y.input.fire('keydown',{key:'Enter'});assert.equal(enter.defaultPrevented,undefined);assert.equal(y.meta[0].value,'');y.container.isConnected=false;await pause();assert.equal(y.meta[0].value,'');y.controller.destroy();
});

test('Escape and Keep free text dismiss without selection and repeated wiring does not duplicate handlers',async()=>{
 let calls=0;const x=fixture({},async()=>{calls++;return catalogue;});const again=wireICD10Pickers(x.root,{loadCatalogue:async()=>{throw Error('Duplicate mount');},delay:0});
 await x.type('dyspnea');assert.equal(calls,1);const escape=x.input.fire('keydown',{key:'Escape'});assert.equal(escape.defaultPrevented,true);assert.equal(x.nodes['[data-icd-results]'].hidden,true);assert.equal(x.meta[0].value,'');
 x.click('data-icd-find');await pause();x.click('data-icd-dismiss');assert.equal(x.input.value,'dyspnea');assert.equal(x.meta[0].value,'');again.destroy();x.controller.destroy();
});
