import {effectiveEvents,unfinishedItems,createEncounterBackup,focusedAssessmentDraft} from './encounter-workflow.mjs';
import {differentialDraftPending} from './differential-state.mjs';

const DB_NAME='resus-record-local-v1';
const STORE='session';
const ARCHIVES='archives';
export const ARCHIVE_LIMIT=20;
export function validateSaved(record){
 if(!record)return null;
 const s=record.state;
 if(record.version!==1||!Number.isInteger(record.revision)||!s||!s.run||!Array.isArray(s.events)||!Array.isArray(s.team)||!s.events.every(e=>typeof e.id==='string'&&typeof e.type==='string'&&Number.isFinite(e.t)&&e.data&&typeof e.data==='object'))throw Error('Saved data could not be read. It has not been overwritten.');
 return record;
}
export function freshRun(previous,blank){
 return {...blank,preferences:structuredClone({...blank.preferences,...previous.preferences}),team:structuredClone(previous.team||[]),collapsed:!!previous.collapsed,run:{...blank.run,'Recorder initials':previous.run?.['Recorder initials']||''}};
}
export function hasEncounterContent(state={}){
 if(state.events?.length||state.start||state.end||String(state.narrativeDraft||'').trim()||String(state.handoffDraft||'').trim()||focusedAssessmentDraft(state)||differentialDraftPending(state))return true;
 if(Object.entries(state.run||{}).some(([key,value])=>!['Mode','Clinical scope','Recorder initials','Weight basis','Pediatric stage','Rescuer configuration'].includes(key)&&value!==''&&value!==undefined&&value!==null))return true;
 return ['flowDrafts','modalDrafts','vitalsDraft','medEntryDraft','eventDrafts','worksheetDrafts','doseDrafts'].some(key=>Object.keys(state[key]||{}).length)||!!state.vitalsAmendment;
}
export function archiveMetadata(archive){
 const state=archive.state||{},events=effectiveEvents(state.events||[]);
 return {id:archive.id,label:state.run?.['Run name / number']||'Unnamed encounter',savedAt:archive.savedAt,start:state.start??null,end:state.end??null,eventCount:events.length,auditCount:state.events?.length||0,unfinishedCount:unfinishedItems(state,events).length,reason:archive.reason||''};
}
function conflict(){const error=Error('Another tab changed this run. Export this tab if needed, then reload to use the latest saved run.');error.name='SessionConflict';return error;}
function limitError(limit){const error=Error(`This device already holds ${limit} archived encounters. Export an archive if needed, then remove it to free a place before starting or restoring another encounter. No record was replaced.`);error.name='ArchiveLimitError';error.limit=limit;return error;}
function cleanState(state){return createEncounterBackup(state).state;}

export async function openSessionStore({factory=globalThis.indexedDB,databaseName=DB_NAME,archiveLimit=ARCHIVE_LIMIT}={}){
 if(!factory)throw Error('Local saving is unavailable in this browser.');
 if(!Number.isInteger(archiveLimit)||archiveLimit<1)throw Error('Archive capacity must be a positive whole number.');
 const db=await new Promise((resolve,reject)=>{
  const request=factory.open(databaseName,2);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);if(!db.objectStoreNames.contains(ARCHIVES))db.createObjectStore(ARCHIVES,{keyPath:'id'});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Close other Resus Record tabs to enable local saving.'));
 });
 db.onversionchange=()=>db.close();
 function replaceWithArchive(current,next,revision,restoreId=null){
  let currentCopy,nextCopy;
  try{currentCopy=cleanState(current);if(!restoreId)nextCopy=cleanState(next);}catch(error){return Promise.reject(error);}
  return new Promise((resolve,reject)=>{
   const tx=db.transaction([STORE,ARCHIVES],'readwrite'),sessions=tx.objectStore(STORE),archives=tx.objectStore(ARCHIVES);
   const activeRequest=sessions.get('active'),countRequest=archives.count(),restoreRequest=restoreId?archives.get(restoreId):null;
   let active,count,restored,remaining=restoreRequest?3:2,failure,result;
   const fail=error=>{failure=error;tx.abort();};
   const ready=()=>{
    if(--remaining)return;
    try{
     if((active?.revision||0)!==revision)throw conflict();
     if(restoreId){if(!restored)throw Error('This archived encounter is no longer available.');nextCopy=cleanState(restored.state);}
     const archiveCurrent=hasEncounterContent(currentCopy);
     if(archiveCurrent&&count>=archiveLimit)throw limitError(archiveLimit);
     const savedAt=Date.now(),archiveId=archiveCurrent?crypto.randomUUID():null;
     if(archiveCurrent)archives.add({version:1,id:archiveId,savedAt,reason:restoreId?'Before restoring an archive':'Before starting another encounter',state:currentCopy});
     const nextRevision=revision+1;sessions.put({version:1,revision:nextRevision,savedAt,state:nextCopy},'active');
     result={revision:nextRevision,archiveId,state:structuredClone(nextCopy),restoredFrom:restoreId};
    }catch(error){fail(error);}
   };
   activeRequest.onsuccess=()=>{active=activeRequest.result;ready();};
   countRequest.onsuccess=()=>{count=countRequest.result;ready();};
   if(restoreRequest)restoreRequest.onsuccess=()=>{restored=restoreRequest.result;ready();};
   tx.oncomplete=()=>resolve(result);
   tx.onerror=()=>reject(failure||tx.error||Error('Encounter archive failed. No record was replaced.'));
   tx.onabort=()=>reject(failure||tx.error||Error('Encounter archive was interrupted. No record was replaced.'));
  });
 }
 return {
  reset(state){return new Promise((resolve,reject)=>{const tx=db.transaction([STORE,ARCHIVES],'readwrite'),store=tx.objectStore(STORE),req=store.get('active');let revision;req.onsuccess=()=>{revision=(Number.isInteger(req.result?.revision)?req.result.revision:0)+1;store.put({version:1,revision,savedAt:Date.now(),state},'active');tx.objectStore(ARCHIVES).clear();};tx.oncomplete=()=>resolve(revision);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Clear failed.'));});},
  read(){return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get('active');req.onsuccess=()=>{try{resolve(validateSaved(req.result));}catch(e){reject(e);}};req.onerror=()=>reject(req.error);});},
  write(state,revision){return new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.get('active');let failure;
   req.onsuccess=()=>{if((req.result?.revision||0)!==revision){failure=conflict();tx.abort();return;}store.put({version:1,revision:revision+1,savedAt:Date.now(),state},'active');};
   tx.oncomplete=()=>resolve(revision+1);tx.onerror=()=>reject(failure||tx.error||Error('Local save failed.'));tx.onabort=()=>reject(failure||tx.error||Error('Local save interrupted.'));
  });},
  archiveAndReplace(current,next,revision){return replaceWithArchive(current,next,revision);},
  restoreArchive(id,current,revision){return replaceWithArchive(current,null,revision,id);},
  listArchives(){return new Promise((resolve,reject)=>{const tx=db.transaction(ARCHIVES,'readonly'),request=tx.objectStore(ARCHIVES).getAll();request.onsuccess=()=>resolve(request.result.map(archiveMetadata).sort((a,b)=>b.savedAt-a.savedAt));request.onerror=()=>reject(request.error);});},
  readArchive(id){return new Promise((resolve,reject)=>{const tx=db.transaction(ARCHIVES,'readonly'),request=tx.objectStore(ARCHIVES).get(id);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);});},
  deleteArchive(id){return new Promise((resolve,reject)=>{const tx=db.transaction(ARCHIVES,'readwrite');tx.objectStore(ARCHIVES).delete(id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Archive could not be removed.'));});},
  close(){db.close();}
 };
}
