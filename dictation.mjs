// Browser speech recognition is an optional draft-input aid, never a record action.
// Some browser speech services process audio remotely; do not describe this as offline.
const fallback='Use the microphone on your iPad keyboard to dictate into this field. Review the text before recording.';
let nextMountId=0;
const recognizer=env=>env?.SpeechRecognition||env?.webkitSpeechRecognition;
export const dictationSupported=(env=globalThis)=>typeof recognizer(env)==='function';
export const dictationFallback=fallback;

function appendTranscript(target,transcript,env){
 const words=String(transcript??'').trim();if(!words||target.disabled||target.readOnly||target.isConnected===false)return false;
 const current=String(target.value??''),separator=current&&!/\s$/.test(current)?' ':'';
 const next=current+separator+words;
 // Do not silently truncate a transcript at maxlength. Keep the original draft.
 if(target.maxLength>0&&next.length>target.maxLength)return 'full';
 target.value=next;
 const EventClass=env.Event||globalThis.Event;
 target.dispatchEvent(new EventClass('input',{bubbles:true}));
 return true;
}

/** A single explicit listening session. Only finalized results enter the draft. */
export function createDraftDictation({env=globalThis,onStatus=()=>{},lang}={}){
 let active=null,destroyed=false,sequence=0;
 const status=(state,message,target)=>onStatus({state,message,target});
 const abort=(message='Dictation stopped. Draft text kept.',state='idle')=>{
  const session=active;if(!session)return;
  active=null;session.accepting=false;
  try{session.recognition.abort();}catch{/* A service may already have ended. */}
  status(state,message,session.target);
 };
 const stop=({discardPending=false,message}={})=>{
  if(discardPending){abort(message);return;}
  const session=active;if(!session)return;
  if(session.stopping)return;
  session.stopping=true;status('stopping','Finishing dictation…',session.target);
  try{session.recognition.stop();}catch{abort(message);}
 };
 const start=target=>{
  if(destroyed)return false;
  if(!dictationSupported(env)){status('unsupported',fallback,target);return false;}
  if(!target||typeof target.value!=='string'||target.disabled||target.readOnly||target.isConnected===false)return false;
  abort();
  let recognition;try{recognition=new (recognizer(env))();}catch{status('error','Voice input is unavailable. '+fallback,target);return false;}
  const session={id:++sequence,recognition,target,seen:new Set(),accepting:true,stopping:false,failed:false};active=session;
  recognition.lang=lang||target.lang||env.document?.documentElement?.lang||env.navigator?.language||'en-US';
  recognition.continuous=true;recognition.interimResults=false;recognition.maxAlternatives=1;
  const current=()=>active===session&&session.accepting&&!destroyed;
  recognition.onstart=()=>{if(current())status(session.stopping?'stopping':'listening',session.stopping?'Finishing dictation…':'Listening · text stays in this draft',target);};
  recognition.onresult=event=>{
   if(!current())return;
   if(target.disabled||target.readOnly||target.isConnected===false){abort();return;}
   const results=event.results||[];
   for(let index=Number.isInteger(event.resultIndex)?event.resultIndex:0;index<results.length;index++){
    const result=results[index];if(!result?.isFinal||session.seen.has(index))continue;
    session.seen.add(index);
    const appended=appendTranscript(target,result[0]?.transcript,env);
    if(appended==='full'){abort('The field is full. Existing draft text was kept; the last phrase was not added.','error');return;}
   }
  };
  recognition.onerror=event=>{
   if(!current())return;
   session.failed=true;session.accepting=false;active=null;
   try{recognition.abort();}catch{/* The error may have already stopped capture. */}
   const messages={
    'not-allowed':'Microphone or speech permission was not granted.',
    'service-not-allowed':'This browser has not allowed its speech service.',
    'audio-capture':'No microphone is available to this browser.',
    network:'The browser speech service could not connect.',
    'no-speech':'No speech was detected.',
    'language-not-supported':'This speech service does not support the selected language.',
    aborted:'Dictation stopped.'
   };
   status('error',(messages[event.error]||'The browser speech service stopped.')+' Draft text kept. '+fallback,target);
  };
  recognition.onend=()=>{
   if(!current())return;
   active=null;session.accepting=false;
   status('idle','Dictation stopped. Review the draft before recording.',target);
  };
  status('starting','Starting dictation…',target);
  try{recognition.start();return true;}catch{
   if(active===session){active=null;session.accepting=false;status('error','Voice input could not start. Draft text kept. '+fallback,target);}
   return false;
  }
 };
 return {start,stop,abort,get activeTarget(){return active?.target||null;},get listening(){return !!active;},destroy(){abort();destroyed=true;}};
}

const navigationSelector='[data-tab],a[href],[data-action="worksheet-timeline"],[data-action="worksheet-library"],[data-action="open-treatment-sheet"],[data-action="start-treatment-sheet"],[data-action="new-treatment-sheet"],[data-action="open-pending"],[data-action="open-linked-record"],[data-action="finish-treatment-sheet"],[data-action="close-record-editor"],[data-action="record-correction"],[data-action="reassess-record"],[data-action="reassess-treatment-sheet"]';

/** Add an explicit voice button to each editable textarea. Destroy before rerender. */
export function mountDictation(root,{env=globalThis,onStatus=()=>{},lang}={}){
 if(!root?.querySelectorAll)return {stop(){},destroy(){}};
 const document=root.ownerDocument||env.document,entries=[],listeners=[],supported=dictationSupported(env),hintId='dictation-hint-'+(++nextMountId);
 let destroyed=false,fallbackShown=false;
 const listen=(node,type,handler,options)=>{node?.addEventListener?.(type,handler,options);listeners.push(()=>node?.removeEventListener?.(type,handler,options));};
 const controller=createDraftDictation({env,lang,onStatus:state=>{
  const entry=entries.find(item=>item.target===state.target);
  if(entry){
   const listening=['starting','listening','stopping'].includes(state.state);
   entry.tools.dataset.state=state.state;entry.status.textContent=state.message;entry.status.hidden=!!entry.button&&!listening&&state.state!=='error';
   if(entry.button){entry.button.textContent=listening?'Stop dictation':'Dictate';entry.button.setAttribute('aria-label',(listening?'Stop dictation for ':'Dictate into ')+(entry.target.getAttribute('aria-label')||entry.target.name||'this draft'));entry.button.setAttribute('aria-pressed',String(listening));entry.button.disabled=state.state==='stopping';}
  }
  onStatus(state);
 }});
 for(const target of root.querySelectorAll('textarea')){
  if(!supported&&fallbackShown)continue;
  if(target.disabled||target.readOnly||target.matches?.('[data-dictation="off"]')||target.closest?.('.dictation-field'))continue;
  // Keep controls outside the textarea's label so the microphone has its own name.
  const anchor=target.closest?.('label')||target;
  if(!anchor.parentNode||!document?.createElement)continue;
  const wrapper=document.createElement('div');wrapper.className='dictation-field'+(anchor.classList?.contains('wide')?' wide':'');
  anchor.parentNode.insertBefore(wrapper,anchor);wrapper.appendChild(anchor);
  const tools=document.createElement('div');tools.className='dictation-tools';tools.dataset.state=supported?'idle':'unsupported';
  const status=document.createElement('p');status.className='dictation-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  let button=null;
  if(supported){
   button=document.createElement('button');button.type='button';button.className='dictation-toggle';button.textContent='Dictate';
   button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Dictate into '+(target.getAttribute('aria-label')||target.name||'this draft'));
   button.setAttribute('aria-describedby',hintId);
   if(target.id)button.setAttribute('aria-controls',target.id);
   listen(button,'click',event=>{event.preventDefault();if(controller.activeTarget===target)controller.stop();else controller.start(target);});
   tools.appendChild(button);
   status.hidden=true;
  }else{status.textContent=fallback;fallbackShown=true;}
  tools.appendChild(status);wrapper.appendChild(tools);
  if(supported&&!entries.length){const hint=document.createElement('p');hint.className='dictation-hint';hint.id=hintId;hint.textContent="Voice input uses your browser’s speech service. Review the draft.";wrapper.appendChild(hint);}
  entries.push({target,anchor,wrapper,tools,status,button});
 }
 const stop=()=>controller.abort();
 listen(document,'visibilitychange',()=>{if(document.hidden)stop();});
 listen(env,'pagehide',stop);
 listen(root,'submit',stop,true);
 listen(root,'close',stop,true);listen(root,'cancel',stop,true);
 listen(document,'click',event=>{if(event.target.closest?.(navigationSelector))stop();},true);
 listen(document,'focusin',event=>{if(controller.activeTarget&&event.target.matches?.('textarea,input,select')&&event.target!==controller.activeTarget)stop();});
 let observer=null;
 if(typeof env.MutationObserver==='function'){
  observer=new env.MutationObserver(()=>{const target=controller.activeTarget;if(target&&(target.isConnected===false||!root.contains(target)||target.disabled||target.readOnly||target.closest?.('[hidden],[aria-hidden="true"],dialog:not([open])')))stop();});
  observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','readonly','hidden','open','aria-hidden']});
  if(root.parentNode)observer.observe(root.parentNode,{childList:true});
 }
 return {stop,destroy(){
  if(destroyed)return;destroyed=true;controller.destroy();observer?.disconnect();listeners.forEach(remove=>remove());
  for(const {wrapper,anchor} of entries){if(wrapper.parentNode){wrapper.parentNode.insertBefore(anchor,wrapper);wrapper.remove();}}
 }};
}
