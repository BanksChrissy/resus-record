import test from 'node:test';
import assert from 'node:assert/strict';
import {openSessionStore,freshRun,hasEncounterContent,ARCHIVE_LIMIT} from '../storage.mjs';

// A controlled IndexedDB-compatible transaction adapter. Reads and writes are
// asynchronous; aborted write transactions never publish their working copy.
// This tests application atomicity and failure handling, not browser IDB support.
class MemoryFactory{
 constructor(){this.databases=new Map();this.failNextSessionPut=false;}
 seed(name,record){this.databases.set(name,{version:1,stores:new Map([['session',{keyPath:null,values:new Map([['active',structuredClone(record)]])}]])});}
 open(name,version){
  const request={};setImmediate(()=>{
   let data=this.databases.get(name),upgrade=!data||data.version<version;
   if(!data){data={version,stores:new Map()};this.databases.set(name,data);}else data.version=version;
   const factory=this;
   const db={
    objectStoreNames:{contains:key=>data.stores.has(key)},
    createObjectStore(key,options={}){if(data.stores.has(key))throw Error('Store already exists');data.stores.set(key,{keyPath:options.keyPath||null,values:new Map()});},
    transaction(names,mode){return new MemoryTransaction(factory,data,Array.isArray(names)?names:[names],mode);},close(){}
   };
   request.result=db;try{if(upgrade)request.onupgradeneeded?.({target:request});request.onsuccess?.({target:request});}catch(error){request.error=error;request.onerror?.({target:request});}
  });return request;
 }
}
class MemoryTransaction{
 constructor(factory,database,names,mode){
  this.factory=factory;this.database=database;this.mode=mode;this.pending=0;this.closed=false;
  this.stores=new Map(names.map(name=>{const source=database.stores.get(name);if(!source)throw Error('Unknown store '+name);return [name,{keyPath:source.keyPath,values:structuredClone(source.values)}];}));
  setImmediate(()=>this.finish());
 }
 request(operation){
  const request={};this.pending++;setImmediate(()=>{
   if(this.closed)return;
   try{request.result=operation();request.onsuccess?.({target:request});}
   catch(error){request.error=error;this.error=error;request.onerror?.({target:request});this.abort();}
   finally{this.pending--;this.finish();}
  });return request;
 }
 finish(){if(this.closed||this.pending)return;this.closed=true;if(this.mode==='readwrite')for(const [name,store] of this.stores)this.database.stores.set(name,store);queueMicrotask(()=>this.oncomplete?.());}
 abort(){if(this.closed)return;this.closed=true;queueMicrotask(()=>this.onabort?.());}
 objectStore(name){
  const store=this.stores.get(name);if(!store)throw Error('Store is outside this transaction');
  const write=(value,key,addOnly=false)=>this.request(()=>{
   if(this.mode!=='readwrite')throw Error('Read-only transaction');
   if(name==='session'&&this.factory.failNextSessionPut){this.factory.failNextSessionPut=false;throw Error('Synthetic session write failure');}
   const id=key??value[store.keyPath];if(addOnly&&store.values.has(id))throw Error('Duplicate archive identifier');store.values.set(id,structuredClone(value));return id;
  });
  return {
   get:key=>this.request(()=>structuredClone(store.values.get(key))),getAll:()=>this.request(()=>structuredClone([...store.values.values()])),count:()=>this.request(()=>store.values.size),
   put:(value,key)=>write(value,key),add:value=>write(value,undefined,true),
   delete:key=>this.request(()=>store.values.delete(key)),clear:()=>this.request(()=>store.values.clear())
  };
 }
}
function blank(){return {run:{'Run name / number':'',Mode:'Adult','Recorder initials':'AB'},events:[],team:[{id:'ab',name:'AB'}],start:null,end:null,preferences:{theme:'dark',favoriteMedications:['Example']},flowDrafts:{},vitalsDraft:{},eventDrafts:{},worksheetDrafts:{},doseDrafts:{},medEntryDraft:{},narrativeDraft:'',handoffDraft:''};}
function encounter(label,id){const state=blank();state.run['Run name / number']=label;state.start=1000;state.events=[{id,type:'Note',t:1000,entered:1000,data:{'Clinical note':'Explicitly recorded '+label}}];return state;}

test('opening storage upgrades the old single-session database without changing its saved record',async()=>{
 const factory=new MemoryFactory(),state=encounter('Legacy encounter','legacy'),record={version:1,revision:7,savedAt:1000,state};factory.seed('upgrade',record);
 const store=await openSessionStore({factory,databaseName:'upgrade'});
 assert.deepEqual(await store.read(),record);assert.deepEqual(await store.listArchives(),[]);
 assert.equal(factory.databases.get('upgrade').version,2);store.close();
});

test('archive and replace saves the previous audit and drafts atomically, with readable archive metadata',async()=>{
 const factory=new MemoryFactory(),store=await openSessionStore({factory,databaseName:'archive'}),current=encounter('First encounter','first');
 current.eventDrafts.first={'Clinical note':'Saved amendment draft'};current.handoffDraft='Unreviewed handoff';
 const revision=await store.write(current,0),before=structuredClone(current),next=freshRun(current,blank());
 const result=await store.archiveAndReplace(current,next,revision);
 assert.equal(result.revision,revision+1);assert.ok(result.archiveId);assert.equal((await store.read()).state.events.length,0);
 const archives=await store.listArchives();assert.equal(archives.length,1);assert.equal(archives[0].label,'First encounter');assert.equal(archives[0].eventCount,1);assert.equal(archives[0].unfinishedCount,2);
 assert.deepEqual((await store.readArchive(result.archiveId)).state,before);assert.deepEqual(current,before);
 assert.deepEqual(result.state.preferences,current.preferences);result.state.preferences.theme='light';assert.equal((await store.read()).state.preferences.theme,'dark');
});

test('restore archives the current encounter first and retains the selected archive snapshot',async()=>{
 const factory=new MemoryFactory(),store=await openSessionStore({factory,databaseName:'restore'}),first=encounter('First','first'),second=encounter('Second','second');
 const revision=await store.write(first,0),saved=await store.archiveAndReplace(first,second,revision);
 const restored=await store.restoreArchive(saved.archiveId,second,saved.revision);
 assert.deepEqual(restored.state,first);assert.equal(restored.restoredFrom,saved.archiveId);assert.ok(restored.archiveId);
 assert.deepEqual((await store.readArchive(restored.archiveId)).state,second);
 assert.deepEqual((await store.readArchive(saved.archiveId)).state,first);assert.equal((await store.listArchives()).length,2);
 assert.deepEqual((await store.read()).state,first);
});

test('stale revisions and a failed replacement never leave a partial archive or replace the active record',async()=>{
 const factory=new MemoryFactory(),store=await openSessionStore({factory,databaseName:'failures'}),current=encounter('Current','current');
 const revision=await store.write(current,0),next=encounter('Next','next');
 await assert.rejects(store.archiveAndReplace(current,next,revision-1),error=>error.name==='SessionConflict');
 assert.deepEqual(await store.listArchives(),[]);assert.deepEqual((await store.read()).state,current);
 factory.failNextSessionPut=true;
 await assert.rejects(store.archiveAndReplace(current,next,revision),/Synthetic session write failure/);
 assert.deepEqual(await store.listArchives(),[]);assert.equal((await store.read()).revision,revision);assert.deepEqual((await store.read()).state,current);
});

test('archive capacity refuses a new archive without silently deleting an old encounter',async()=>{
 assert.equal(ARCHIVE_LIMIT,20);
 const factory=new MemoryFactory(),store=await openSessionStore({factory,databaseName:'capacity',archiveLimit:2});
 const first=encounter('First','first'),second=encounter('Second','second'),third=encounter('Third','third');
 const revision=await store.write(first,0),a=await store.archiveAndReplace(first,second,revision),b=await store.archiveAndReplace(second,third,a.revision);
 const before=await store.listArchives();
 await assert.rejects(store.archiveAndReplace(third,blank(),b.revision),error=>error.name==='ArchiveLimitError'&&error.limit===2);
 assert.deepEqual(await store.listArchives(),before);assert.deepEqual((await store.read()).state,third);
 await store.deleteArchive(a.archiveId);const next=await store.archiveAndReplace(third,blank(),b.revision);
 assert.ok(next.archiveId);assert.equal((await store.listArchives()).length,2);assert.ok(await store.readArchive(b.archiveId));
});

test('empty encounters need no archive and explicit clear-all removes archived records',async()=>{
 const factory=new MemoryFactory(),store=await openSessionStore({factory,databaseName:'reset'}),empty=blank();
 const revision=await store.write(empty,0),result=await store.archiveAndReplace(empty,encounter('Real encounter','real'),revision);
 assert.equal(result.archiveId,null);assert.equal((await store.listArchives()).length,0);
 await store.archiveAndReplace(result.state,blank(),result.revision);assert.equal((await store.listArchives()).length,1);
 await store.reset(empty);assert.equal((await store.listArchives()).length,0);assert.deepEqual((await store.read()).state,empty);
});

test('focused clinical drafts and handoff wording are recoverable content, while reference filters are not',()=>{
 const state=blank();assert.equal(hasEncounterContent(state),false);
 state.diagnosticsUi={query:'Reference only',assessment:{query:'Search only',gates:['upper'],findings:{}}};assert.equal(hasEncounterContent(state),false);
 state.diagnosticsUi.assessment.findings.Stridor='uncertain';assert.equal(hasEncounterContent(state),true);
 state.diagnosticsUi.assessment.findings={};state.handoffDraft='Saved unreviewed wording';assert.equal(hasEncounterContent(state),true);
 const next=freshRun(state,blank());next.preferences.favoriteMedications.push('Second');assert.deepEqual(state.preferences.favoriteMedications,['Example']);
});
