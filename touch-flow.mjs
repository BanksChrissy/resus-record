import {vitalSnapshot,workspaceNames} from './workstation.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Clinical workspace routing only; no inferred patient state.
export const railGroups=[
  {
    "id": "Timeline",
    "tab": "Timeline",
    "children": [],
    "label": "Timeline",
    "tool": "timeline"
  },
  {
    "id": "Assess",
    "tab": "Diagnostics",
    "children": [
      [
        "ABCDE",
        "Diagnostics",
        "sheet-primary"
      ],
      [
        "History",
        "Diagnostics",
        "sheet-history"
      ],
      [
        "Focused exam",
        "Diagnostics",
        "sheet-exam"
      ],
      [
        "Body exam",
        "Diagnostics",
        "sheet-body"
      ],
      [
        "Tests / results",
        "Diagnostics",
        "sheet-test"
      ],
      [
        "Problems",
        "Diagnostics",
        "sheet-problem"
      ]
    ],
    "label": "Workup",
    "tool": "workup"
  },
  {
    "id": "Vitals",
    "tab": "Vitals",
    "children": [
      [
        "Record set",
        "Vitals",
        "sheet-vitals"
      ],
      [
        "Trends",
        "Vitals",
        "sheet-vital-trends"
      ],
      [
        "Reassessment",
        "Reassessment",
        "sheet-reassessment"
      ],
      [
        "Vital trends",
        "Reassessment",
        "sheet-recheck-trends"
      ]
    ],
    "label": "Assessment",
    "tool": "assessment"
  },
  {
    "id": "Meds",
    "tab": "Patient weight",
    "children": [
      [
        "Weight / library",
        "Patient weight",
        ""
      ],
      [
        "Dose calculator",
        "Medication calculator",
        ""
      ]
    ],
    "label": "Meds",
    "tool": "meds"
  },
  {
    "id": "Treat",
    "tab": "Management",
    "children": [],
    "label": "Procedures",
    "tool": "treatment"
  },
  {
    "id": "Operations",
    "tab": "Operations",
    "children": [],
    "label": "Operations",
    "tool": "operations"
  },
  {
    "id": "Record",
    "tab": "Encounter record",
    "children": [
      [
        "Overview",
        "Encounter record",
        "sheet-overview"
      ],
      [
        "Encounter details",
        "Encounter record",
        "sheet-details"
      ],
      [
        "Narrative",
        "Encounter record",
        "sheet-narrative"
      ],
      [
        "Disposition",
        "Encounter record",
        "sheet-disposition"
      ],
      [
        "Pending entries",
        "Encounter record",
        "sheet-pending"
      ],
      [
        "Debrief",
        "Encounter record",
        "sheet-debrief"
      ],
      [
        "Export / new",
        "Encounter record",
        "sheet-export"
      ]
    ],
    "label": "Record",
    "tool": "record"
  },
  {
    "id": "Resus",
    "tab": "Interventions",
    "children": [
      [
        "Arrest log",
        "Interventions",
        ""
      ],
      [
        "Arrest causes",
        "H\u2019s & T\u2019s",
        ""
      ],
      [
        "Post-ROSC",
        "Post-ROSC",
        ""
      ],
      [
        "Protocols",
        "Reference",
        ""
      ]
    ],
    "label": "Resus",
    "tool": "resus"
  }
];
const sheetAliases={
  "Procedures": ["Management", ""],
  "Treatment": ["Management", ""],
  "Overview": [
    "Encounter record",
    "sheet-overview"
  ],
  "History": [
    "Diagnostics",
    "sheet-history"
  ],
  "Primary survey": [
    "Diagnostics",
    "sheet-primary"
  ],
  "Physical assessment": [
    "Diagnostics",
    "sheet-body"
  ],
  "Investigations": [
    "Diagnostics",
    "sheet-test"
  ],
  "Clinical problems": [
    "Diagnostics",
    "sheet-problem"
  ],
  "Narrative": [
    "Encounter record",
    "sheet-narrative"
  ],
  "Handoff": [
    "Encounter record",
    "sheet-disposition"
  ],
  "Finish details": [
    "Encounter record",
    "sheet-pending"
  ]
};
export function sheetDestination(tab,section=''){
 const alias=sheetAliases[tab];return alias?{tab:alias[0],section:section||alias[1]}:{tab,section};
}
export function dockGroup(tab){const route=sheetDestination(tab).tab;if(route==='Medication entry')return 'Meds';return railGroups.find(g=>g.tab===route||g.children.some(c=>c[1]===route))?.id||'Timeline';}
const icons={
 Performer:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
 Chevron:'<path d="m6 9 6 6 6-6"/>',
 Timeline:'<path d="M6 3v18M10 5h11M10 12h11M10 19h11"/><circle cx="6" cy="5" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="6" cy="19" r="2"/>',
 Meds:'<path d="M5 19a5 5 0 0 1 0-7l7-7a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7 0zM8.5 8.5l7 7"/>',
 Assess:'<path d="M8 4h8l2 2h2v15H4V6h2z"/><path d="M9 4V2h6v2M8 11h8M8 15h5"/>',
 Vitals:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
 Operations:'<path d="M5 3h14v18H5zM8 7h2m3 0h3M8 12h2m3 0h3M8 17h2m3 0h3"/>',
 Treat:'<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
 Recheck:'<path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/>',
 Record:'<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8"/>',
 Resus:'<path d="M3 9c0-5 6-7 9-2 3-5 9-3 9 2 0 5-9 12-9 12S3 14 3 9z"/><path d="M3 12h5l2-4 3 8 2-4h6"/>',
 More:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
 Moon:'<path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z"/>',
 Sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
};
function icon(name){return '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';}
export function touchDockHTML(tab,expanded='',section='',theme='light'){
 const active=dockGroup(sheetDestination(tab,section).tab),dark=theme==='dark';
 const compact={Assessment:'Assess',Procedures:'Procs',Operations:'Ops'};
 const labelHTML=(label,short)=>'<span class="rail-label">'+esc(label)+'</span>'+(short?'<span class="rail-short" aria-hidden="true">'+esc(short)+'</span>':'');
 // Keep the legacy rail class for scroll/refresh hooks; destinations are direct.
 return '<nav class="flow-dock flow-rail nested-rail direct-rail" aria-label="Clinical tools">'+railGroups.map(g=>{
  const selected=g.id===active;
  return '<button type="button" data-tab="'+esc(g.tab)+'" data-tool="'+g.tool+'" class="rail-tool '+(selected?'flow-active':'')+'" aria-label="'+esc(g.label)+'" '+(selected?'aria-current="page" ':'')+'><span class="rail-icon">'+icon(g.id)+'</span>'+labelHTML(g.label,compact[g.label])+'</button>';
 }).join('')+'<button type="button" class="rail-theme" data-action="toggle-theme" aria-pressed="'+dark+'" aria-label="Switch to '+(dark?'light':'night')+' mode"><span class="rail-icon">'+icon(dark?'Sun':'Moon')+'</span>'+labelHTML(dark?'Light mode':'Night mode',dark?'Light':'Night')+'</button></nav>';
}
export function compactVitalsHTML(events,clock){
 const s=vitalSnapshot(events),find=key=>s.metrics.find(m=>m.label===key)||{value:'',unit:''},bp=[find('SBP').value,find('DBP').value];
 const metrics=[['HR',find('HR')],['BP',{value:bp.some(Boolean)?(bp[0]||'—')+'/'+(bp[1]||'—'):'',unit:'mmHg'}],['SpO₂',find('SpO₂')],['RR',find('RR')],['EtCO₂',find('EtCO₂')],['Glucose',find('Glucose')],['GCS',find('GCS')],['Temp',find('Temp')],['MAP',find('MAP')]];
 const stamp=s.time===null?'No vitals recorded':'Recorded '+clock(s.time)+(s.source?' · '+s.source:'');
 return '<div class="flow-vitals-head"><span>'+esc(stamp)+(s.oxygen?' · '+esc(s.oxygen):'')+'</span><button type="button" data-action="quick-vitals">+ Vitals</button></div><div class="flow-vital-values">'+metrics.map(([label,v])=>'<button type="button" data-action="quick-vitals" class="flow-vital" aria-label="Record '+esc(label)+'"><span>'+esc(label)+'</span><strong>'+esc(v.value||'—')+'</strong><small>'+esc(v.unit)+'</small></button>').join('')+'</div>';
}
export function compactContextHTML(state,{offlineReady=false,saveMessage='',showResus=false}={}){
 const run=state.run||{},actor=(state.team||[]).find(m=>m.id===state.activeActor);
 return '<div class="flow-context"><button type="button" class="flow-encounter" data-action="details"><span>'+esc(run['Run name / number']||'Encounter')+'</span>'+icon('Chevron')+'</button><span class="mode-chip">'+esc(run.Mode||'Adult')+(run['Weight (kg)']?' · '+esc(run['Weight (kg)'])+' kg':'')+(state.end?' · Closed':'')+'</span><button type="button" class="flow-actor" data-action="flow-team" aria-haspopup="dialog">'+icon('Performer')+'<span>'+esc(actor?.name||'Performer')+'</span></button><button type="button" data-action="county-guide" class="cc-open" aria-haspopup="dialog" aria-label="SNHD field guide"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h5q4 0 4 3q0-3 4-3h5v14h-5q-4 0-4 2q0-2-4-2H3ZM12 8v12"/></svg> SNHD<span> guide</span></button><div class="flow-save"><span id="offline-status" data-ready="'+offlineReady+'">'+(offlineReady?'Offline ready':'Preparing offline access…')+'</span><span id="save-status" data-saved="'+(saveMessage==='Saved on this device')+'">'+esc(saveMessage)+'</span></div></div>';
}
export function moreHTML(){
 const sections=[
 ['Encounter',[['Overview','Encounter overview'],['History','History'],['Primary survey','Primary survey'],['Physical assessment','Body examination'],['Investigations','Tests & results'],['Clinical problems','Problem list']]],
 ['Treatment & reference',[['Patient weight','Medication library & weight'],['Medication calculator','Dose calculator'],['Vitals','Full vitals & trends'],['Reference','Protocol references']]],
 ['Documentation',[['Timeline','Timeline'],['Encounter record','Record & export'],['Narrative','Narrative'],['Handoff','Disposition'],['Finish details','Pending entries']]]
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
