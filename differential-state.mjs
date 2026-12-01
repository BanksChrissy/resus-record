import {gates,byGate} from './assessment-data.mjs';

const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const findingIds=new Set(gates.flatMap(gate=>gate.findings.map(finding=>finding.id)));
export function normalizeDifferentialAssessment(value={}){
 const input=plain(value)?value:{};
 return {selection:'global',gates:Array.isArray(input.gates)?[...new Set(input.gates.filter(id=>byGate.has(id)))]:[],findings:Object.fromEntries(Object.entries(plain(input.findings)?input.findings:{}).filter(([id,state])=>findingIds.has(id)&&['present','absent','uncertain'].includes(state))),customNotes:typeof input.customNotes==='string'?input.customNotes.slice(0,10000):''};
}
export function normalizeDifferentialSession(value={}){
 const input=plain(value)?value:{},validKey=key=>/^[a-z0-9-]{1,80}$/.test(key);
 const priors=Object.fromEntries(Object.entries(plain(input.priors)?input.priors:{}).filter(([key,value])=>validKey(key)&&(typeof value==='string'||(typeof value==='number'&&Number.isFinite(value)))).map(([key,value])=>[key,String(value).slice(0,32)]));
 const contexts=Object.fromEntries(Object.entries(plain(input.contexts)?input.contexts:{}).filter(([key,value])=>validKey(key)&&typeof value==='boolean'));
 return {assessment:plain(input.assessment)?normalizeDifferentialAssessment(input.assessment):null,priors,contexts};
}
export function differentialFindingSeed(value){
 const assessment=normalizeDifferentialAssessment(value),format=state=>Object.entries(assessment.findings).filter(([,value])=>value===state).map(([id])=>id).join('; ');
 return {'Pathway reviewed':assessment.gates.map(id=>byGate.get(id).title).join(' / ')||'Findings & differential','Assessment status':'Not assessed','Supporting findings':format('present'),'Conflicting findings / important alternatives':format('absent')?'Observed absent (not an exclusion): '+format('absent'):'','Not assessed / examination limits':format('uncertain')?'Uncertain: '+format('uncertain'):'','Additional observations':assessment.customNotes,'Finding-state snapshot':{schema:'resus-record.findings.v1',...assessment},'Entry method':'Explicit finding-state snapshot; diagnosis not assigned','Reference version':'Findings & differential v1; reference associations are not likelihood ratios'};
}
export function differentialDraftPending(state={}){
 return plain(state.differentialUi?.assessment)?normalizeDifferentialAssessment(state.differentialUi.assessment):null;
}

// Editing prose is not an update to the structured clinical observations. Keep
// the original snapshot scope as a tombstone so an older positive cannot return.
export function reconcileDifferentialSnapshot(previous={},next={}){
 const snapshot=previous?.['Finding-state snapshot'];
 if(!plain(snapshot)||snapshot.schema!=='resus-record.findings.v1')return next;
 const keys=['Supporting findings','Conflicting findings / important alternatives','Not assessed / examination limits'];
 const changed=keys.some(key=>String(previous[key]??'').trim()!==String(next[key]??'').trim());
 if(changed)return {...next,'Finding-state snapshot':{...snapshot,findings:{},customNotes:'',invalidated:true},'Structured findings status':'Cleared after text amendment; review Findings & differential.'};
 if(String(previous['Additional observations']??'')!==String(next['Additional observations']??''))return {...next,'Finding-state snapshot':{...snapshot,customNotes:String(next['Additional observations']??'').slice(0,10000)}};
 return next;
}
