import test from 'node:test';
import assert from 'node:assert/strict';
import {dictationSupported,dictationFallback,createDraftDictation,mountDictation} from '../dictation.mjs';

function fixture(){
 const instances=[],states=[];
 class Speech{
  constructor(){instances.push(this);this.starts=0;this.stops=0;this.aborts=0;}
  start(){this.starts++;}
  stop(){this.stops++;}
  abort(){this.aborts++;}
  result(transcripts,finals=transcripts.map(()=>true),resultIndex=0){this.onresult?.({resultIndex,results:transcripts.map((transcript,index)=>Object.assign([{transcript}],{isFinal:finals[index]}))});}
 }
 const env={SpeechRecognition:Speech,Event,navigator:{language:'en-GB'}};
 const controller=createDraftDictation({env,onStatus:state=>states.push(state)});
 const field=(value='')=>Object.assign(new EventTarget(),{value,maxLength:-1,isConnected:true,disabled:false,readOnly:false});
 return {env,instances,states,controller,field};
}

test('capability detection supports prefixed browsers without simulating missing recognition',()=>{
 assert.equal(dictationSupported({}),false);assert.equal(dictationSupported({SpeechRecognition:true}),false);
 assert.equal(dictationSupported({webkitSpeechRecognition:class {}}),true);
 const states=[],controller=createDraftDictation({env:{Event},onStatus:s=>states.push(s)});
 assert.equal(controller.start({value:'Draft'}),false);assert.equal(states[0].state,'unsupported');assert.equal(states[0].message,dictationFallback);
});

test('only explicit start listens, and only new final results append to current draft with a normal input event',()=>{
 const x=fixture(),field=x.field('Existing note.');let inputs=0;field.addEventListener('input',event=>{inputs++;assert.equal(event.bubbles,true);});
 assert.equal(x.instances.length,0);assert.equal(x.controller.start(field),true);
 const speech=x.instances[0];assert.equal(speech.starts,1);assert.equal(speech.lang,'en-GB');assert.equal(speech.interimResults,false);
 speech.result(['Still changing'],[false]);assert.equal(field.value,'Existing note.');assert.equal(inputs,0);
 speech.result(['Confirmed phrase.']);assert.equal(field.value,'Existing note. Confirmed phrase.');assert.equal(inputs,1);
 speech.result(['Confirmed phrase.']);assert.equal(inputs,1);
 field.value+=' Typed change.';
 speech.result(['Confirmed phrase.','Second phrase.'],[true,true],1);
 assert.equal(field.value,'Existing note. Confirmed phrase. Typed change. Second phrase.');assert.equal(inputs,2);
});

test('explicit stop permits a final phrase then ends without automatically restarting',()=>{
 const x=fixture(),field=x.field();x.controller.start(field);const speech=x.instances[0];speech.onstart();
 x.controller.stop();x.controller.stop();assert.equal(speech.stops,1);assert.equal(x.states.at(-1).state,'stopping');
 speech.result(['Final words']);speech.onend();
 assert.equal(field.value,'Final words');assert.equal(x.controller.listening,false);assert.equal(speech.starts,1);assert.equal(x.states.at(-1).state,'idle');
});

test('navigation abort, switching target, and unmount ignore late transcripts without losing finalized text',()=>{
 const x=fixture(),first=x.field(),second=x.field('Other draft');x.controller.start(first);const old=x.instances[0];old.result(['Kept phrase']);
 x.controller.abort();old.result(['Kept phrase','Late phrase'],[true,true],1);assert.equal(first.value,'Kept phrase');assert.equal(old.aborts,1);
 x.controller.start(first);const next=x.instances[1];x.controller.start(second);assert.equal(next.aborts,1);
 next.result(['Wrong field']);assert.equal(first.value,'Kept phrase');
 const current=x.instances[2];current.result(['New phrase']);assert.equal(second.value,'Other draft New phrase');
 x.controller.destroy();current.result(['New phrase','After unmount'],[true,true],1);assert.equal(second.value,'Other draft New phrase');assert.equal(current.aborts,1);
 assert.equal(x.controller.start(second),false);
});

test('permission or network failures preserve draft and offer native keyboard guidance',()=>{
 const x=fixture(),field=x.field('Keep this');x.controller.start(field);const speech=x.instances[0];
 speech.onerror({error:'not-allowed'});speech.onend();speech.result(['Late']);
 assert.equal(field.value,'Keep this');assert.equal(x.controller.listening,false);assert.equal(x.states.at(-1).state,'error');
 assert.match(x.states.at(-1).message,/permission was not granted/);assert.match(x.states.at(-1).message,/iPad keyboard/);
});

test('disabled, removed, and full fields are not overwritten or silently truncated',()=>{
 const x=fixture(),field=x.field('12345');field.maxLength=8;x.controller.start(field);x.instances[0].result(['long phrase']);
 assert.equal(field.value,'12345');assert.match(x.states.at(-1).message,/last phrase was not added/);
 field.maxLength=-1;x.controller.start(field);field.isConnected=false;x.instances[1].result(['Not connected']);assert.equal(field.value,'12345');assert.equal(x.controller.listening,false);
 const disabled=x.field();disabled.disabled=true;assert.equal(x.controller.start(disabled),false);
});

// Small DOM adapter exercises lifecycle bindings without installing a browser.
class Node{
 constructor(tag,document){this.tagName=tag.toUpperCase();this.ownerDocument=document;this.children=[];this.dataset={};this.attributes={};this.handlers=new Map();this.className='';this.isConnected=true;this.classList={contains:value=>this.className.split(' ').includes(value)};}
 appendChild(node){node.parentNode?.detach(node);this.children.push(node);node.parentNode=this;return node;}
 insertBefore(node,before){node.parentNode?.detach(node);const at=this.children.indexOf(before);this.children.splice(at<0?this.children.length:at,0,node);node.parentNode=this;return node;}
 detach(node){this.children.splice(this.children.indexOf(node),1);node.parentNode=null;}
 remove(){this.parentNode?.detach(this);}
 contains(node){return node===this||this.children.some(child=>child.contains(node));}
 setAttribute(key,value){this.attributes[key]=value;}
 getAttribute(key){return this.attributes[key]||null;}
 matches(selector){if(selector.includes(','))return selector.split(',').some(item=>this.matches(item));if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));if(selector==='[data-dictation="off"]')return this.dataset.dictation==='off';return selector.toUpperCase()===this.tagName;}
 closest(selector){return this.matches(selector)?this:this.parentNode?.closest(selector)||null;}
 querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);}
 addEventListener(type,fn){if(!this.handlers.has(type))this.handlers.set(type,new Set());this.handlers.get(type).add(fn);}
 removeEventListener(type,fn){this.handlers.get(type)?.delete(fn);}
 emit(type,target=this){for(const fn of this.handlers.get(type)||[])fn({type,target,preventDefault(){}});}
 dispatchEvent(event){this.emit(event.type);return true;}
}
function domFixture(speech=true){
 const f=fixture(),doc=new Node('document');doc.ownerDocument=doc;doc.documentElement={lang:'en'};doc.createElement=tag=>new Node(tag,doc);doc.hidden=false;
 const env=Object.assign(new Node('window',doc),f.env,{document:doc});if(!speech)delete env.SpeechRecognition;
 let observer;env.MutationObserver=class{constructor(fn){this.fn=fn;observer=this;}observe(){}disconnect(){this.disconnected=true;}};
 const root=doc.createElement('section');doc.appendChild(root);
 const label=doc.createElement('label');label.className='worksheet-field wide';root.appendChild(label);
 const field=doc.createElement('textarea');Object.assign(field,{name:'Clinical note',value:'Draft',maxLength:-1});label.appendChild(field);
 return {...f,env,doc,root,label,field,get observer(){return observer;}};
}

test('mounted controls stop when hidden or removed and clean up without moving the field outside its form',()=>{
 const x=domFixture(),mount=mountDictation(x.root,{env:x.env});
 const wrapper=x.root.children[0];assert.equal(wrapper.className,'dictation-field wide');assert.equal(wrapper.children[0],x.label);
 const button=wrapper.children[1].children[0];assert.equal(button.textContent,'Dictate');assert.equal(x.instances.length,0);
 button.emit('click');assert.equal(x.instances.length,1);x.instances[0].result(['kept']);assert.equal(x.field.value,'Draft kept');
 x.doc.hidden=true;x.doc.emit('visibilitychange');assert.equal(x.instances[0].aborts,1);
 x.doc.hidden=false;button.emit('click');x.field.isConnected=false;x.observer.fn();assert.equal(x.instances[1].aborts,1);
 mount.destroy();assert.equal(x.root.children[0],x.label);assert.equal(x.label.children[0],x.field);assert.equal(x.observer.disconnected,true);
 assert.equal(x.doc.handlers.get('visibilitychange').size,0);
});

test('unsupported mounts present one keyboard guidance and no pretend microphone control',()=>{
 const x=domFixture(false),second=x.doc.createElement('textarea');second.value='Second';x.root.appendChild(second);
 const mount=mountDictation(x.root,{env:x.env});
 assert.equal(x.root.querySelectorAll('button').length,0);
 assert.equal(x.root.querySelectorAll('.dictation-tools').length,1);
 assert.match(x.root.querySelectorAll('.dictation-status')[0].textContent,/iPad keyboard/);
 mount.destroy();assert.equal(x.root.children[0],x.label);assert.equal(x.root.children[1],second);
});

test('submitting or closing a mounted editor stops capture before a late result can alter the draft',()=>{
 const x=domFixture(),mount=mountDictation(x.root,{env:x.env});
 const button=x.root.querySelectorAll('button')[0];button.emit('click');const first=x.instances[0];
 first.result(['Finalized']);x.root.emit('submit');first.result(['Finalized','Late after save'],[true,true],1);
 assert.equal(first.aborts,1);assert.equal(x.field.value,'Draft Finalized');
 button.emit('click');const second=x.instances[1];x.root.emit('close');second.result(['After close']);
 assert.equal(second.aborts,1);assert.equal(x.field.value,'Draft Finalized');mount.destroy();
});

test('supported fields share one hint and show field status only while listening or on error',()=>{
 const x=domFixture(),second=x.doc.createElement('textarea');second.value='';second.name='Follow-up';x.root.appendChild(second);
 const mount=mountDictation(x.root,{env:x.env}),hints=x.root.querySelectorAll('.dictation-hint'),buttons=x.root.querySelectorAll('button'),statuses=x.root.querySelectorAll('.dictation-status');
 assert.equal(hints.length,1);assert.match(hints[0].textContent,/browser’s speech service/);assert.equal(buttons.length,2);
 for(const button of buttons)assert.equal(button.getAttribute('aria-describedby'),hints[0].id);
 assert.ok(statuses.every(status=>status.hidden===true));assert.ok(statuses.every(status=>!status.textContent));
 buttons[0].emit('click');assert.equal(statuses[0].hidden,false);assert.equal(statuses[1].hidden,true);
 x.instances[0].onstart();assert.match(statuses[0].textContent,/Listening/);assert.match(buttons[0].getAttribute('aria-label'),/^Stop dictation/);
 x.instances[0].onend();assert.equal(statuses[0].hidden,true);assert.equal(buttons[0].getAttribute('aria-pressed'),'false');
 buttons[1].emit('click');x.instances[1].onerror({error:'not-allowed'});assert.equal(statuses[1].hidden,false);assert.match(statuses[1].textContent,/permission/);assert.equal(statuses[0].hidden,true);
 mount.destroy();assert.equal(x.root.querySelectorAll('.dictation-hint').length,0);assert.equal(x.root.querySelectorAll('.dictation-tools').length,0);assert.equal(x.root.children[0],x.label);assert.equal(x.root.children[1],second);
});
