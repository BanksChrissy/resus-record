import {vitalSnapshot,workspaceNames} from './workstation.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Clinical workspace routing only; no inferred patient state.
const mainGroups={
 'Overview':'Assess','History':'Assess','Primary survey':'Assess','Diagnostics':'Assess','Physical assessment':'Assess',
 'Vitals':'Vitals','Investigations':'Assess','Clinical problems':'Assess','Management':'Treat','Medication calculator':'Treat','Patient weight':'Treat',
 'Reassessment':'Recheck','Encounter record':'Record','Narrative':'Record','Handoff':'Record','Finish details':'Record',
 'Interventions':'Resus','H’s & T’s':'Resus','Post-ROSC':'Resus','Reference':'Resus'
};
export function dockGroup(tab){return mainGroups[tab]||'Assess';}
const icons={
 Assess:'<path d="M8 4h8l2 2h2v15H4V6h2z"/><path d="M9 4V2h6v2M8 11h8M8 15h5"/>',
 Vitals:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
 Treat:'<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
 Recheck:'<path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/>',
 Record:'<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8"/>',
 Resus:'<path d="M3 9c0-5 6-7 9-2 3-5 9-3 9 2 0 5-9 12-9 12S3 14 3 9z"/><path d="M3 12h5l2-4 3 8 2-4h6"/>',
 More:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
};
function icon(name){return '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';}
export function touchDockHTML(tab){
 const active=dockGroup(tab);
 const items=[['Assess','data-tab="Diagnostics"'],['Vitals','data-action="quick-vitals"'],['Treat','data-action="flow-treat" aria-haspopup="dialog"'],['Recheck','data-tab="Reassessment"'],['Record','data-tab="Encounter record"'],['Resus','data-tab="Interventions"'],['More','data-action="flow-more" aria-haspopup="dialog"']];
 return '<nav class="flow-dock" aria-label="Clinical workspaces">'+items.map(([name,attrs])=>'<button type="button" '+attrs+' class="'+(name===active?'flow-active':'')+'" '+(name===active?'aria-current="page"':'')+'>'+icon(name)+'<span>'+name+'</span></button>').join('')+'</nav>';
}
export function compactVitalsHTML(events,clock){
 const s=vitalSnapshot(events),find=key=>s.metrics.find(m=>m.label===key)||{value:'',unit:''},bp=[find('SBP').value,find('DBP').value];
 const metrics=[['HR',find('HR')],['BP',{value:bp.some(Boolean)?(bp[0]||'—')+'/'+(bp[1]||'—'):'',unit:'mmHg'}],['SpO₂',find('SpO₂')],['RR',find('RR')],['EtCO₂',find('EtCO₂')],['Glucose',find('Glucose')],['GCS',find('GCS')],['Temp',find('Temp')],['MAP',find('MAP')]];
 const stamp=s.time===null?'No vitals recorded':'Recorded '+clock(s.time)+(s.source?' · '+s.source:'');
 return '<div class="flow-vitals-head"><span>'+esc(stamp)+(s.oxygen?' · '+esc(s.oxygen):'')+'</span><button type="button" data-action="quick-vitals">+ Vitals</button></div><div class="flow-vital-values">'+metrics.map(([label,v])=>'<button type="button" data-action="quick-vitals" class="flow-vital" aria-label="Record '+esc(label)+'"><span>'+esc(label)+'</span><strong>'+esc(v.value||'—')+'</strong><small>'+esc(v.unit)+'</small></button>').join('')+'</div>';
}
export function compactContextHTML(state,{offlineReady=false,saveMessage='',showResus=false}={}){
 const run=state.run||{},actor=(state.team||[]).find(m=>m.id===state.activeActor);
 return '<div class="flow-context"><button type="button" class="flow-encounter" data-action="details">'+esc(run['Run name / number']||'Encounter')+' <span aria-hidden="true">⌄</span></button><span class="mode-chip">'+esc(run.Mode||'Adult')+(run['Weight (kg)']?' · '+esc(run['Weight (kg)'])+' kg':'')+(state.end?' · Closed':'')+'</span><button type="button" class="flow-actor" data-action="flow-team" aria-haspopup="dialog">'+esc(actor?.name||'Performer')+'</button><button type="button" class="flow-log-toggle" data-action="timeline" aria-expanded="'+!state.collapsed+'">'+(state.collapsed?'Timeline':'Hide timeline')+'</button><div class="flow-save"><span id="offline-status">'+(offlineReady?'Offline ready':'Preparing offline access…')+'</span><span id="save-status">'+esc(saveMessage)+'</span></div></div>';
}
export function moreHTML(){
 const sections=[
 ['Encounter',[['Overview','Encounter overview'],['History','History'],['Primary survey','Primary survey'],['Physical assessment','Body examination'],['Investigations','Tests & results'],['Clinical problems','Problem list']]],
 ['Treatment & reference',[['Patient weight','Medication library & weight'],['Medication calculator','Dose calculator'],['Vitals','Full vitals & trends'],['Reference','Protocol references']]],
 ['Documentation',[['Narrative','Narrative'],['Handoff','Disposition'],['Finish details','Pending entries']]]
 ];
 for(const [,items] of sections)for(const [id] of items)if(!workspaceNames.includes(id))throw Error('Unknown route '+id);
 return '<div class="flow-tool-grid">'+sections.map(([name,items])=>'<section><h3>'+esc(name)+'</h3>'+items.map(([id,label])=>'<button type="button" data-tab="'+esc(id)+'">'+esc(label)+' <span aria-hidden="true">›</span></button>').join('')+'</section>').join('')+'</div><div class="flow-more-actions"><button data-action="export" type="button">Export PDF</button><button data-action="details" type="button">Encounter details</button><button data-action="clear" type="button">New encounter</button></div><p class="flow-caption">Evaluation build · reference material is not a validated diagnostic or prescribing system. No patient identifiers.</p>';
}
// Four explicit, independent assessment states. Missing findings never mean absent.
export function activeObservationCount(gates,findings,gateList){
 const active=new Set(gateList.filter(g=>gates.includes(g.id)).flatMap(g=>g.findings.map(f=>f.id)));
 return Object.entries(findings||{}).filter(([id,status])=>active.has(id)&&['present','absent','uncertain'].includes(status)).length;
}
export function observationSignature(gates,findings,gateList){
 const active=new Set(gateList.filter(g=>gates.includes(g.id)).flatMap(g=>g.findings.map(f=>f.id)));
 return JSON.stringify([[...new Set(gates)].sort(),Object.entries(findings||{}).filter(([id,status])=>active.has(id)&&['present','absent','uncertain'].includes(status)).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
