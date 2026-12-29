// Separate device-only data from the encounter store, PDF, archives and exports.
const prefix='clinical-workstation.snhd.';
export function getSetting(name,fallback){
 try{return JSON.parse(localStorage.getItem(prefix+name))??fallback;}catch{return fallback;}
}
export function putSetting(name,value){
 try{if(value==null)localStorage.removeItem(prefix+name);else localStorage.setItem(prefix+name,JSON.stringify(value));}
 catch{throw Error('Device storage unavailable. This change could not be saved.');}
}
export async function clearGuideData(){
 for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k);
 await manualStore('remove');
}
const enc=new TextEncoder();
async function localKey(pass,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function sealNote(id,value,pass){
 if(!value.trim()||value.length>160||pass.trim().length<12)throw Error('Use a note up to 160 characters and a passphrase of at least 12 characters.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const content=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},await localKey(pass,salt),enc.encode(value));
 return {v:1,salt:[...salt],iv:[...iv],data:[...new Uint8Array(content)]};
}
export async function readNote(id,record,pass){
 try{
  if(record.v!==1)throw Error();
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(record.iv),additionalData:enc.encode(id)},await localKey(pass,new Uint8Array(record.salt)),new Uint8Array(record.data));
  return new TextDecoder().decode(raw);
 }catch{throw Error('Could not unlock. Check the passphrase or replace the note.');}
}
const manualKey='manual-2026-07';
export async function manualStore(action,data){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('clinical-workstation-snhd',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('downloads');
  req.onerror=()=>reject(Error('Manual storage unavailable.'));
  req.onsuccess=()=>{
   const db=req.result;
   const tx=db.transaction('downloads',action==='get'||action==='has'?'readonly':'readwrite');
   const store=tx.objectStore('downloads');
   const r=action==='remove'?store.delete(manualKey):action==='put'?store.put(data,manualKey):action==='has'?store.count(manualKey):store.get(manualKey);
   tx.oncomplete=()=>{db.close();resolve(r.result);};
   tx.onabort=()=>{db.close();reject(Error('Manual storage failed. Check free space.'));};
  };
 });
}
// Guard against wrong pagination or edition. This is not source authentication.
export async function checkManual(buffer,lib=window.PDFLib){
 if(!buffer?.byteLength||buffer.byteLength>40*1024*1024)throw Error('Select the SNHD manual PDF under 40 MB.');
 const doc=await lib.PDFDocument.load(buffer,{updateMetadata:false});
 if(doc.getPageCount()!==183||!/July 2026 Protocol Manual/i.test(doc.getTitle()||''))throw Error('Expected the original 183-page July 2026 SNHD manual. Check your edition at SNHD.');
 return doc;
}
export async function manualExcerpt(buffer,first,last,lib=window.PDFLib){
 const src=await checkManual(buffer,lib);
 if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>183||last<first)throw Error('Invalid page selection.');
 const out=await lib.PDFDocument.create();
 const pages=await out.copyPages(src,Array.from({length:last-first+1},(_,i)=>first-1+i));
 for(const p of pages){for(const k of ['Annots','AA'])p.node.delete(lib.PDFName.of(k));out.addPage(p);}
 return new Blob([await out.save()],{type:'application/pdf'});
}
