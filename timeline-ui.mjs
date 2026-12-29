import {medicationName,medicationPending} from './medication-entry.mjs';
import {policyDocumentationGaps} from './policy-variance.mjs';
import {RASS_CHOICES} from './clinical.mjs';
import {assessmentToolForType,assessmentToolFields,assessmentToolSummary} from './assessment-tools.mjs';

// Presentation only: callers retain the effective audit projection and edit actions.
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=value=>typeof value==='string'||typeof value==='number'?String(value).trim():'';
const absent=new Set(['','Not entered','Not recorded','Select status','Select route','Select medication','Select delivery']);
const known=value=>!absent.has(text(value));
const short=(value,max=150)=>{const s=text(value).replace(/\s+/g,' ');return s.length>max?s.slice(0,max-1).trimEnd()+'…':s;};
const displayValue=value=>Array.isArray(value)?value.map(displayValue).join('; '):value&&typeof value==='object'?Object.entries(value).filter(([k])=>k!=='id'&&!bookkeeping(k)).map(([k,v])=>`${k}: ${displayValue(v)}`).join(' · '):String(value??'');
const finiteTime=value=>{if(value===null||value===undefined||value==='')return null;const n=typeof value==='number'?value:new Date(value).getTime();return Number.isFinite(n)?n:null;};
const defaultClock=value=>{const t=finiteTime(value);return t===null?'Time not recorded':new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});};

export const timelineFilters=Object.freeze([
 {id:'all',label:'All'},{id:'meds',label:'Meds'},{id:'assessments',label:'Assessments'},
 {id:'treatments',label:'Procedures'},{id:'operations',label:'Operations'},{id:'notes',label:'Notes'},{id:'unfinished',label:'Unfinished'}
]);
const filterID=value=>timelineFilters.some(f=>f.id===value)?value:'all';
const internalKeys=new Set(['Finding-state snapshot','Team member ID','Team color','Assessment tool ID','Quick entry','Details status','Details reviewed','Entry method','Entry timing','Recorder initials','Worksheet','Worksheet status','Worksheet created by','Worksheet started','Worksheet completed at','Worksheet reopened at']);
const bookkeeping=key=>internalKeys.has(key)||/^(?:internal |audit |record id$|event id$|source id$|target id$)/i.test(key);
const rows=value=>Array.isArray(value)?value.filter(row=>row&&typeof row==='object'&&!Array.isArray(row)):[];
const populatedRows=value=>rows(value).filter(row=>Object.entries(row).some(([key,value])=>key!=='id'&&known(value)));
const clinicalEntries=data=>Object.entries(data||{}).filter(([key,value])=>value!==''&&value!==null&&value!==undefined&&!bookkeeping(key)&&key!=='Linked records');
const rowSummary=(row,fields)=>fields.filter(([key])=>known(row?.[key])).map(([key,label=key,unit=''])=>label+': '+short(row[key],70)+unit).join(' · ');
const deliverySummary=row=>[known(row?.['Delivery status'])?row['Delivery status']:'Delivery status not recorded',rowSummary(row,[['Energy actually delivered (J)','Actual energy',' J'],['Synchronization'],['Post-delivery rhythm','Post-rhythm'],['Pulse / response']])].filter(Boolean).join(' · ');
const assessmentScores={
 nihss:{field:'NIHSS total',label:'NIHSS',min:0,max:42},
 race:{field:'RACE total',label:'RACE',min:0,max:9},
 gcs:{field:'GCS total',label:'GCS',min:3,max:15},
 rass:{field:'RASS score',label:'RASS',min:-5,max:4},
 apgar:{field:'Apgar total',label:'Apgar',min:0,max:10}
};
function recordedAssessmentScore(toolId,data,legacy=false){
 const definition=assessmentScores[toolId];if(!definition)return {raw:'',value:null};
 let raw=text(data?.[definition.field]),numericRaw=raw;
 if(legacy&&toolId==='rass'&&!raw){
  const choice=text(data?.RASS);
  raw=choice;numericRaw=RASS_CHOICES.includes(choice)&&!choice.startsWith('NT')?choice.split(' · ')[0]:choice;
 }
 const value=/^[+-]?\d+$/.test(numericRaw)?Number(numericRaw):NaN;
 return {raw,value:Number.isInteger(value)&&value>=definition.min&&value<=definition.max?value:null};
}

export function timelineCategory(event={}){
 const type=text(event.type),kind=text(event.data?.Worksheet);
 if(assessmentToolForType(type))return 'assessments';
 if(type==='Treatment worksheet'&&kind==='12-lead ECG')return 'assessments';
 if(type==='Medication')return 'meds';
 if(type==='Operations worksheet')return 'operations';
 if(type==='Narrative'||type==='Note'||kind==='Note'||/Handoff|Debrief|Communication|Run details|Encounter/.test(type))return 'notes';
 if(type==='Treatment worksheet'||/Airway|Vascular|Procedure|Management|Electrical|CPR|Compressor|ROSC|Rearrest/.test(type))return 'treatments';
 if(/Vitals|assessment|survey|history|investigation|Clinical problem|Reversible|Rhythm|Pulse/i.test(type))return 'assessments';
 return 'notes';
}

export function eventUnfinished(event={}){
 if(event.type==='Medication')return medicationPending(event.data||{});
 if(event.type==='Operations worksheet')return event.data?.['Worksheet status']!=='Completed'||policyDocumentationGaps(event.data?.Worksheet,event.data||{}).length>0;
 if(event.type==='Treatment worksheet')return event.data?.['Worksheet status']!=='Completed';
 const tool=assessmentToolForType(event.type);if(tool)return !assessmentToolSummary(tool.id,event.data||{}).complete;
 return !!event.data?.['Quick entry']&&event.data?.['Details status']!=='Added';
}

export function timelineEventLabel(event={}){
 const d=event.data||{},kind=d.Worksheet;
 const tool=assessmentToolForType(event.type);if(tool)return tool.title;
 if(event.type==='Medication')return medicationName(d)||'Medication · name pending';
 if(kind==='Note'||event.type==='Note')return short(d['Note title']||d.Title||'Clinical note',100);
 if(kind==='Procedure'||event.type==='Vascular access / procedure')return short(d.Procedure||d['Procedure name']||kind||event.type,100);
 if(kind==='Vascular access')return known(d['Access type'])?d['Access type']:'Vascular access';
 if(['Treatment worksheet','Operations worksheet'].includes(event.type))return kind||event.type;
 if(event.type==='Electrical therapy')return known(d.Therapy)?d.Therapy:'Electrical therapy';
 return text(event.type)||'Recorded event';
}

export function timelineEventSummary(event={}){
 const d=event.data||{},parts=[];
 const add=(key,label='')=>{if(known(d[key]))parts.push((label?label+': ':'')+short(d[key]));};
 const tool=assessmentToolForType(event.type);
 if(tool){
  const definition=assessmentScores[tool.id],score=recordedAssessmentScore(tool.id,d);
  if(definition){
   if(score.value!==null)parts.push(definition.label+' '+score.raw+(tool.id==='rass'?'':'/'+definition.max));
   else if(tool.id==='rass'&&known(d.RASS))parts.push('RASS '+short(d.RASS));
   else parts.push('Total not recorded');
  }
  if(tool.id==='apgar')add('Apgar interval after birth','Interval');
  const omit=new Set(['Apgar interval after birth','Assessment tool','Assessment completion','Assessment time','Assessment time status','Time certainty','Performed by','Team role','Missing values','MSE documentation status',...Object.values(assessmentScores).map(s=>s.field)]);
  const observations=clinicalEntries(d).filter(([key])=>!omit.has(key)&&!(tool.id==='rass'&&key==='RASS'));
  if(tool.id==='mse'){
   const domains=new Set(assessmentToolFields('mse').filter(field=>field.domain).map(field=>field.label));
   observations.sort((a,b)=>Number(domains.has(b[0]))-Number(domains.has(a[0])));
  }
  parts.push(...observations.slice(0,tool.id==='mse'?3:1).map(([key,value])=>key+': '+short(displayValue(value),80)));
  if(eventUnfinished(event))parts.push('Documentation incomplete');
  return parts.join(' · ');
 }
 if(event.type==='Operations worksheet'){
  const preferred=['Situation','Action status','Medical control status','Waste status','Medication / product','Volume comparison result','Communication status','Review status','Care decision','Decision status','Transfer status','Disposition','Review / referral status','Destination','Brief factual account / rationale','Brief factual account / concern'];
  for(const key of preferred)if(parts.length<3)add(key);
  if(!parts.length)parts.push(...clinicalEntries(d).filter(([key])=>!['Worksheet created by','Performed by','Recorder initials'].includes(key)).slice(0,2).map(([key,value])=>key+': '+short(displayValue(value),80)));
  parts.push(d['Worksheet status']==='Completed'?'Documentation complete':'Documentation in progress');const gaps=policyDocumentationGaps(d.Worksheet,d);if(gaps.length)parts.push(gaps.length+' follow-up item'+(gaps.length===1?'':'s'));return parts.join(' · ');
 }
 if(event.type==='Medication'){
  parts.push(known(d.Status)?d.Status:'Status pending');
  if(known(d['Actual dose / rate']))parts.push('Actual '+d['Actual dose / rate']+(known(d['Dose units'])?' '+d['Dose units']:''));
  else if(d.Status==='Ordered'||d.Status==='Prepared'){if(known(d['Ordered dose / rate']))parts.push('Ordered '+short(d['Ordered dose / rate']));}
  else if(d.Status!=='Withheld')parts.push('Dose pending');
  add('Route');add('Delivery');if(d.Status==='Withheld')add('Indication / reason withheld');
  return parts.join(' · ');
 }
 if(event.type==='Clinical problem'){
  add('Problem / working differential');add('Status');
  if(known(d['ICD-10-CM code'])){
   parts.push('ICD-10-CM '+short(d['ICD-10-CM code'],20));
   add('ICD-10-CM description');
  }
  if(parts.length<3)add('Supporting findings');
  return parts.join(' · ');
 }
 if(event.type==='Treatment worksheet'){
  const kind=d.Worksheet;
  if(kind==='Intubation'){
   if(known(d['Tube size (mm ID)']))parts.push('Tube '+d['Tube size (mm ID)']+' mm');
   if(known(d['Tube depth (cm)']))parts.push(d['Tube depth (cm)']+' cm'+(known(d['Depth landmark'])?' at '+d['Depth landmark']:''));
   add('Tube position status');add('Waveform capnography','Capnography');
  }else if(kind==='Oxygen/ventilation'){
   add('Support method');if(known(d['Flow (L/min)']))parts.push(d['Flow (L/min)']+' L/min');
   if(known(d['FiO2 (%)']))parts.push('FiO₂ '+d['FiO2 (%)']+'%');add('Observed response');
  }else if(kind==='Vascular access'){
   add('Site / side');add('Device / size');add('Access result');
  }else if(kind==='Procedure'){
   add('Site / side');add('Procedure result');add('Findings');
  }else if(kind==='Needle decompression'){
   const latest=populatedRows(d.Attempts).at(-1),detail=rowSummary(latest,[['Side'],['Site'],['Device / technique','Device'],['Catheter size / length'],['Air release'],['Observed response']]);if(detail)parts.push(detail);
   add('Recurrence of concerning findings');
  }else if(kind==='Supraglottic airway'){
   const latest=populatedRows(d.Attempts).at(-1),detail=rowSummary(latest,[['Device / technique','Device'],['Device size','Size']]);if(detail)parts.push(detail);
   add('Position / ventilation status');add('Waveform capnography','Capnography');if(known(d['ETCO2 (mm Hg)']))parts.push('ETCO₂ '+d['ETCO2 (mm Hg)']+' mm Hg');add('Seal / leak');
  }else if(kind==='Hemorrhage control'){
   const applications=populatedRows(d['Hemorrhage applications']);
   if(applications.length)parts.push(`${applications.length} application entr${applications.length===1?'y':'ies'}`,rowSummary(applications.at(-1),[['Method'],['Side'],['Site'],['Hemostasis observation','Hemostasis'],['Bleeding after']]));
   add('Continued / recurrent bleeding');
  }else if(kind==='Splinting / stabilization'){
   add('Site / side');add('Splint / stabilization type');add('Distal pulse / perfusion after','Distal perfusion after');add('Sensation after','Sensation after');add('Motor findings after','Motor findings after');
  }else if(kind==='Defibrillation'||kind==='Synchronized cardioversion'){
   const deliveries=populatedRows(d.Deliveries),delivered=deliveries.filter(row=>row['Delivery status']==='Delivered');
   if(delivered.length)parts.push(`${delivered.length} shock${delivered.length===1?'':'s'} recorded as delivered`);
   if(deliveries.length)parts.push(`${deliveries.length} delivery entr${deliveries.length===1?'y':'ies'}`,'Latest: '+deliverySummary(deliveries.at(-1)));
  }else if(kind==='Transcutaneous pacing'){
   const observations=populatedRows(d['Pacing observations']);
   if(observations.length)parts.push(`${observations.length} pacing observation${observations.length===1?'':'s'}`,rowSummary(observations.at(-1),[['Observation type','Latest entry'],['Rate (beats/min)','Rate',' beats/min'],['Output (mA)','Output',' mA'],['Electrical capture'],['Mechanical capture']]));
  }else if(kind==='12-lead ECG'){
   const recordings=populatedRows(d['ECG recordings']);
   if(recordings.length){
    const latest=recordings.at(-1);parts.push(`${recordings.length} recording entr${recordings.length===1?'y':'ies'}`,'Acquisition: '+(known(latest['Acquisition status'])?latest['Acquisition status']:'Not recorded'));
    const detail=rowSummary(latest,[['Lead configuration'],['Tracing quality','Quality'],['Machine interpretation'],['Clinician interpretation'],['Transmission status','Transmission']]);if(detail)parts.push(detail);
   }
  }else if(kind==='Note'){
   add('Note category');add('Clinical note');
  }else{
   add('Clinical problem / goal');add('Plan status');add('Planned care / investigations');
  }
  const attempts=populatedRows(d.Attempts),reassessments=populatedRows(d.Reassessments);
  if(attempts.length)parts.push(`${attempts.length} attempt entr${attempts.length===1?'y':'ies'}`+(known(attempts.at(-1).Result)?' · Last result: '+short(attempts.at(-1).Result,70):''));
  if(reassessments.length){const last=reassessments.at(-1);if(known(last['Observed response']))parts.push('Reassessment: '+short(last['Observed response'],70));}
  if(kind!=='12-lead ECG'&&known(d['Care status']))parts.push('Care: '+d['Care status']);
  parts.push(d['Worksheet status']==='Completed'?'Documentation complete':'Documentation in progress');
  return parts.filter(Boolean).join(' · ');
 }
 if(event.type==='Vitals'){
  for(const [key,label,unit] of [['Heart rate (beats/min)','HR',''],['Systolic BP (mm Hg)','SBP',''],['Diastolic BP (mm Hg)','DBP',''],['SpO2 (%)','SpO₂','%'],['Respiratory rate (breaths/min)','RR',''],['EtCO2 (mm Hg)','ETCO₂',' mm Hg'],['Temperature (°C)','Temp',' °C'],['Blood glucose','Glucose',known(d['Glucose units'])?' '+d['Glucose units']:'']]){
   if(known(d[key]))parts.push(label+' '+d[key]+unit);
  }
  return parts.length?parts.join(' · '):clinicalEntries(d).filter(([k])=>k!=='Time certainty').slice(0,3).map(([k,v])=>k+': '+short(displayValue(v),70)).join(' · ');
 }
 if(event.type==='Note'||event.type==='Narrative')return short(d['Clinical note']||d.Narrative||d.Note||d.Details||'');
 if(event.type==='Electrical therapy'){
  if(known(d['Energy actually delivered (J)']))parts.push(d['Energy actually delivered (J)']+' J delivered');add('Rhythm');add('Response / reassessment');return parts.join(' · ');
 }
 return clinicalEntries(d).filter(([k])=>!['Performed by','Team role','Time certainty','Missing values'].includes(k)).slice(0,3).map(([k,v])=>k+': '+short(displayValue(v),100)).join(' · ');
}

export function filterTimelineEvents(events=[],{filter='all',query='',isUnfinished=eventUnfinished}={}){
 const selected=filterID(filter),terms=text(query).toLocaleLowerCase().split(/\s+/).filter(Boolean);
 return events.filter(event=>{
  if(event.type==='Correction'||event.voided)return false;
  if(selected==='unfinished'?!isUnfinished(event):selected!=='all'&&timelineCategory(event)!==selected)return false;
  if(!terms.length)return true;
  const haystack=[event.type,timelineEventLabel(event),timelineEventSummary(event),...clinicalEntries(event.data).flatMap(([k,v])=>[k,displayValue(v)])].join(' ').toLocaleLowerCase();
  const code=text(event.data?.['ICD-10-CM code']).replace(/\./g,'').toLocaleLowerCase();
  return terms.every(term=>haystack.includes(term)||(code&&/^[a-z][a-z\d]{1,6}$/i.test(term.replace(/\./g,''))&&code.startsWith(term.replace(/\./g,''))));
 });
}

const timelineGlyph=path=>`<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${path}"/></svg>`;

// These are links into the existing worksheets. Opening one never creates an event.
function timelineStartHTML(closed){
 const tasks=closed?[
  ['Overview','Review encounter','record','M6 3h9l4 4v14H6Z M14 3v5h5 M9 12h7 M9 16h5']
 ]:[
  ['Primary survey','Primary survey','workup','M8 5H5v16h14V5h-3 M9 3h6v4H9Z M9 12h6 M9 16h4'],
  ['Vitals','Vital signs','assessment','M2 12h5l3-8 4 16 3-8h5','sheet-vitals'],
  ['History','History','workup','M4 3h16v14H9l-5 4Z M8 8h8 M8 12h5'],
  ['Patient weight','Medications','meds','M5 19a5 5 0 0 1 0-7l7-7a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7 0z M8.5 8.5l7 7'],
  ['Management','Procedures','treatment','M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z'],
  ['Encounter record','Encounter details','record','M6 3h9l4 4v14H6Z M14 3v5h5 M9 12h7 M9 16h5','sheet-details']
 ];
 return `<section class="timeline-start" aria-labelledby="timeline-start-title"><h2 id="timeline-start-title">${closed?'Encounter closed':'Start charting'}</h2><p>${closed?'No events to display.':'Recorded events will appear here.'}</p>
  <div class="timeline-start-grid">${tasks.map(([tab,label,accent,path,section])=>`<button type="button" data-tab="${tab}"${section?' data-sheet-section="'+section+'"':''} style="--timeline-ink:var(--tool-${accent})"><span>${timelineGlyph(path)}</span>${label}</button>`).join('')}</div></section>`;
}

export function timelineControlsHTML({events=[],filter='all',query='',isUnfinished=eventUnfinished,closed=false}={}){
 const selected=filterID(filter),visible=filterTimelineEvents(events,{filter:selected,query,isUnfinished}).length;
 const categories=timelineFilters.map(f=>({...f,count:filterTimelineEvents(events,{filter:f.id,isUnfinished}).length}));
 const total=categories[0].count;
 if(!total && selected==='all' && !query)return timelineStartHTML(closed);
 return `<section class="timeline-controls" aria-label="Timeline controls">
  <div class="timeline-filters" role="group" aria-label="Filter recorded events">${categories.map(({id,label,count})=>
   `<button type="button" data-timeline-filter="${id}" aria-pressed="${id===selected}">${label}<span class="timeline-filter-count">${count}</span></button>`
  ).join('')}</div>
  <div class="timeline-search-row">
   <select data-timeline-select aria-label="Filter recorded events">${categories.map(({id,label,count})=>
    `<option value="${id}"${id===selected?' selected':''}>${id==='all'?'All events':label} (${count})</option>`
   ).join('')}</select>
   <label class="timeline-search">${timelineGlyph('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6')}<input type="search" data-timeline-search aria-label="Search timeline" value="${esc(query)}" placeholder="Search timeline" autocomplete="off"></label>
   <p class="timeline-result-count" data-timeline-count role="status" aria-live="polite">${visible} of ${total} events</p>
   <button type="button" data-timeline-clear aria-label="Reset search and filter" ${query||selected!=='all'?'':'hidden'}>Reset</button>
  </div></section>`;
}

export function wireTimelineControls(element,{onChange=()=>{}}={}){
 if(!element?.addEventListener)return ()=>{};
 const input=element.querySelector('[data-timeline-search]');
 const picker=element.querySelector('[data-timeline-select]');
 const clear=element.querySelector('[data-timeline-clear]');
 const filters=element.querySelectorAll('[data-timeline-filter]');
 let selected=filterID(element.querySelector('[data-timeline-filter][aria-pressed="true"]')?.dataset.timelineFilter);
 const update=filter=>{
  selected=filterID(filter);
  const query=input?.value||'';
  if(picker)picker.value=selected;
  for(const candidate of filters)candidate.setAttribute('aria-pressed',String(candidate.dataset.timelineFilter===selected));
  if(clear)clear.hidden=!query&&selected==='all';
  onChange({filter:selected,query});
 };
 const click=event=>{
  const button=event.target.closest?.('[data-timeline-filter],[data-timeline-clear]');if(!button||!element.contains(button))return;
  if(button.hasAttribute('data-timeline-filter'))return update(button.dataset.timelineFilter);
  if(input)input.value='';
  update('all');
  (picker?.offsetWidth?picker:filters[0])?.focus?.({preventScroll:true});
 };
 const change=event=>{
  if(event.target===picker){if(event.type==='change')update(picker.value);return;}
  if(event.type!=='change'&&event.target.matches?.('[data-timeline-search]'))update(selected);
 };
 const handlers={click,input:change,search:change,change};
 for(const [type,fn] of Object.entries(handlers))element.addEventListener(type,fn);
 return ()=>{for(const [type,fn] of Object.entries(handlers))element.removeEventListener(type,fn);};
}

function dataList(entries){return '<dl>'+entries.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(displayValue(v))}</dd>`).join('')+'</dl>';}
export function eventDetailHTML(event={}, {events=[],clock=defaultClock}={}){
 const d=event.data||{},clinical=clinicalEntries(d).filter(([,v])=>!Array.isArray(v)),collections=clinicalEntries(d).filter(([,v])=>Array.isArray(v));
 const metadata=Object.entries(d).filter(([key,value])=>bookkeeping(key)&&value!==''&&value!==undefined);
 const links=Array.isArray(d['Linked records'])?d['Linked records']:[];
 const linked=links.length?`<section class="event-linked-records"><h4>Linked records</h4>${links.map(link=>{
  const id=typeof link==='string'?link:link?.id,found=events.find(e=>e.id===id&&e.type!=='Correction'&&!e.voided);
  return found?`<button type="button" class="worksheet-linked-row" data-action="open-linked-record" data-kind="${esc(id)}"><strong>${esc(timelineEventLabel(found))}</strong><small>${esc(clock(found.t))} · ${esc(timelineEventSummary(found))}</small></button>`:'<p class="muted">Linked record unavailable in this encounter.</p>';
 }).join('')}</section>`:'';
 const rowLabels={Attempts:'Attempt',Reassessments:'Reassessment',Deliveries:'Delivery entry','Pacing observations':'Pacing observation','ECG recordings':'ECG recording entry','Hemorrhage applications':'Application entry'};
 const repeated=collections.map(([name,value])=>`<section class="event-collection"><h4>${esc(name)}</h4>${value.map((row,index)=>row&&typeof row==='object'?`<div class="event-collection-row"><strong>${esc(rowLabels[name]||'Entry')} ${index+1}</strong>${dataList(Object.entries(row).filter(([key,v])=>key!=='id'&&!bookkeeping(key)&&v!==''))}</div>`:`<p>${esc(row)}</p>`).join('')}</section>`).join('');
 const corrections=events.filter(e=>e.type==='Correction'&&e.target===event.id);
 const history=[event.entered!==undefined?`<p>Entered ${esc(clock(event.entered))}</p>`:'',event.mode?`<p>Encounter mode: ${esc(event.mode)}</p>`:'',event.weight?`<p>Weight at entry: ${esc(event.weight)} kg</p>`:'',metadata.length?dataList(metadata):'',corrections.length?`<ol>${corrections.map(c=>`<li>${esc(clock(c.entered??c.t))} · ${esc(c.voided?'Voided':c.data?.Reason||'Amended')}${c.data?.['Recorder initials']?' · '+esc(c.data['Recorder initials']):''}</li>`).join('')}</ol>`:event.correction?'<p>Amended. Original retained in the audit record.</p>':''].filter(Boolean).join('');
 return `<div class="event-clinical-details">${clinical.length?dataList(clinical):'<p class="muted">No additional clinical details recorded.</p>'}${repeated}${linked}</div>${history?`<details class="record-history"><summary>Record history${corrections.length?' · '+corrections.length+' amendment'+(corrections.length===1?'':'s'):''}</summary>${history}</details>`:''}`;
}

export const trendVariables=Object.freeze([
 {id:'heart-rate',field:'Heart rate (beats/min)',label:'Heart rate',units:['beats/min']},
 {id:'systolic-bp',field:'Systolic BP (mm Hg)',label:'Systolic BP',units:['mm Hg']},
 {id:'diastolic-bp',field:'Diastolic BP (mm Hg)',label:'Diastolic BP',units:['mm Hg']},
 {id:'spo2',field:'SpO2 (%)',label:'SpO₂',units:['%']},
 {id:'respiratory-rate',field:'Respiratory rate (breaths/min)',label:'Respiratory rate',units:['breaths/min']},
 {id:'etco2',field:'EtCO2 (mm Hg)',label:'ETCO₂',units:['mm Hg']},
 {id:'map',field:'MAP (mm Hg)',label:'MAP',units:['mm Hg']},
 {id:'temperature',field:'Temperature (°C)',label:'Temperature',units:['°C']},
 {id:'glucose',field:'Blood glucose',label:'Blood glucose',units:['mg/dL','mmol/L'],unitField:'Glucose units'},
 {id:'pain',field:'Pain (0–10)',label:'Pain score',units:['0–10']},
 {id:'gcs',field:'GCS total',label:'GCS total',units:['points'],assessmentId:'gcs',legacyFields:['GCS total','GCS eye','GCS verbal','GCS motor']},
 {id:'rass',field:'RASS score',label:'RASS score',units:['points'],assessmentId:'rass',legacyFields:['RASS','RASS score']},
 {id:'nihss',field:'NIHSS total',label:'NIHSS total',units:['points'],assessmentId:'nihss',legacyFields:['NIHSS total']},
 {id:'race',field:'RACE total',label:'RACE total',units:['points'],assessmentId:'race',legacyFields:['RACE total']},
 {id:'oxygen-flow',field:'Oxygen flow (L/min)',label:'Oxygen flow',units:['L/min']},
 {id:'capillary-refill',field:'Capillary refill (seconds)',label:'Capillary refill',units:['seconds']}
]);

function intervention(event){
 const d=event.data||{},base={id:event.id,label:timelineEventLabel(event),summary:timelineEventSummary(event),certainty:text(d['Time certainty'])};
 if(event.type==='Medication'&&d.Status==='Administered'){
  const raw=d['Administration time'];
  if(raw)return {...base,t:finiteTime(raw),timeBasis:'Recorded administration time'};
  if('Administration time status' in d)return {...base,t:null,timeBasis:'Administration time not recorded'};
  return {...base,t:finiteTime(event.t),timeBasis:'Medication event time (legacy record)'};
 }
 if(event.type==='Treatment worksheet'){
  if(d.Worksheet==='12-lead ECG')return [];
  if(['Defibrillation','Synchronized cardioversion'].includes(d.Worksheet))return rows(d.Deliveries).flatMap((row,index)=>{
   if(row['Delivery status']!=='Delivered')return [];
   const t=finiteTime(row.Time);return [{...base,rowId:text(row.id),rowKind:'Deliveries',label:base.label+' · delivery '+(index+1),summary:deliverySummary(row),t,timeBasis:t===null?'Delivery time not recorded':'Recorded delivery time'}];
  });
  if(d.Worksheet==='Transcutaneous pacing'){
   const actions=rows(d['Pacing observations']).filter(row=>['Pacing started','Settings adjusted','Pacing stopped'].includes(row['Observation type']));
   if(actions.length)return actions.map(row=>{
    const t=finiteTime(row.Time);return {...base,rowId:text(row.id),rowKind:'Pacing observations',label:base.label+' · '+row['Observation type'],summary:rowSummary(row,[['Rate (beats/min)','Rate',' beats/min'],['Output (mA)','Output',' mA'],['Electrical capture'],['Mechanical capture'],['Observed response']]),t,timeBasis:t===null?'Pacing action time not recorded':'Recorded pacing action time'};
   });
  }
 }
 if(event.type==='Treatment worksheet'&&d['Care status']==='Performed'&&d.Worksheet!=='Note'&&d.Worksheet!=='Management plan'){
  const raw=d['Procedure time']||d['Care time'];return {...base,t:raw?finiteTime(raw):null,timeBasis:raw?'Recorded care time':'Care time not recorded'};
 }
 if(event.type==='Electrical therapy'&&Number(d['Energy actually delivered (J)'])>0)return {...base,t:finiteTime(event.t),timeBasis:'Event time'};
 if(['CPR started','CPR stopped','CPR start','CPR stop','ROSC','Rearrest'].includes(event.type))return {...base,t:finiteTime(event.t),timeBasis:'Event time'};
 return null;
}

export function vitalTrendModel(events=[],{variable='heart-rate',unit}={}){
 const definition=trendVariables.find(v=>v.id===variable||v.field===variable)||trendVariables[0];
 const records=events.filter(event=>{
  if(event.voided||finiteTime(event.t)===null)return false;
  if(event.type==='Vitals')return !definition.assessmentId||definition.legacyFields.some(key=>known(event.data?.[key]));
  return !!definition.assessmentId&&assessmentToolForType(event.type)?.id===definition.assessmentId;
 }).slice().sort((a,b)=>a.t-b.t);
 const latestUnit=definition.unitField?[...records].reverse().find(e=>known(e.data?.[definition.field])&&definition.units.includes(e.data?.[definition.unitField]))?.data[definition.unitField]:null;
 const selectedUnit=definition.units.includes(unit)?unit:latestUnit||definition.units[0];
 const measurements=records.map(event=>{
  const d=event.data||{},standalone=event.type!=='Vitals',score=definition.assessmentId?recordedAssessmentScore(definition.assessmentId,d,!standalone):null;
  const raw=score?score.raw:text(d[definition.field]),recordedUnit=definition.unitField?text(d[definition.unitField]):definition.units[0];
  const value=score?score.value:raw!==''&&/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)&&Number.isFinite(Number(raw))?Number(raw):null,numeric=value!==null;
  const t=standalone?finiteTime(d['Assessment time']):finiteTime(event.t);
  const timeRecorded=standalone?d['Assessment time status']!=='Not recorded'&&t!==null:d['Measurement time status']!=='Not recorded';
  const measured=numeric&&recordedUnit===selectedUnit&&timeRecorded;
  const timeLabel=standalone?'Assessment time':'Measurement time',reason=!timeRecorded?timeLabel+' not recorded':!known(raw)?'Not recorded':recordedUnit!==selectedUnit?'Recorded in '+(recordedUnit||'unspecified units'):!numeric?'Recorded as '+raw:'';
  return {id:event.id,t:timeRecorded?t:null,recordedAt:finiteTime(event.entered??event.t),value:measured?value:null,raw,unit:recordedUnit,measured,timeRecorded,timeLabel,sourceLabel:event.type==='Vitals'?'Vital set':timelineEventLabel(event),reason,certainty:text(d['Time certainty'])};
 }).sort((a,b)=>(a.t??a.recordedAt)-(b.t??b.recordedAt));
 const points=measurements.filter(m=>m.measured),gaps=measurements.filter(m=>m.timeRecorded&&!m.measured),untimedMeasurements=measurements.filter(m=>!m.timeRecorded);
 const times=measurements.filter(m=>m.timeRecorded).map(m=>m.t),domain=times.length?[Math.min(...times),Math.max(...times)]:null;
 const interventions=events.filter(e=>!e.voided).flatMap(intervention).filter(Boolean);
 return {variable:definition.id,label:definition.label,field:definition.field,assessment:!!definition.assessmentId,unit:selectedUnit,units:[...definition.units],measurements,points,gaps,untimedMeasurements,domain,
  interventions:domain?interventions.filter(e=>e.t!==null&&e.t>=domain[0]&&e.t<=domain[1]).sort((a,b)=>a.t-b.t):[],
  unplacedInterventions:interventions.filter(e=>e.t===null)};
}

export function vitalTrendsHTML({events=[],variable='heart-rate',unit,clock=defaultClock}={}){
 const model=vitalTrendModel(events,{variable,unit}),id='vital-trend-'+model.variable;
 const controls=`<div class="trend-controls"><label><span>Measurement</span><select data-trend-variable>${trendVariables.map(v=>`<option value="${v.id}" ${v.id===model.variable?'selected':''}>${esc(v.label)}</option>`).join('')}</select></label><label><span>Units</span><select data-trend-unit ${model.units.length===1?'disabled':''}>${model.units.map(u=>`<option ${u===model.unit?'selected':''}>${esc(u)}</option>`).join('')}</select></label></div>`;
 let chart='';
 if(model.points.length){
  let [start,end]=model.domain;if(start===end){start-=30000;end+=30000;}
  const values=model.points.map(p=>p.value);let low=Math.min(...values),high=Math.max(...values),pad=(high-low)*.12||Math.max(Math.abs(high)*.05,1);low-=pad;high+=pad;
  const x=t=>64+(t-start)/(end-start)*650,y=value=>210-(value-low)/(high-low)*176,n=value=>Number(value.toFixed(2));
  const ticks=[low,(low+high)/2,high].map(value=>`<g class="trend-grid"><line x1="64" x2="714" y1="${n(y(value))}" y2="${n(y(value))}"/><text x="54" y="${n(y(value)+4)}" text-anchor="end">${esc(Number(value.toPrecision(4)))}</text></g>`).join('');
  const marks=model.interventions.map((event,index)=>`<g class="trend-intervention"><title>${esc(clock(event.t)+' · '+event.label+' · '+event.summary+' · '+event.timeBasis+(event.certainty?' · '+event.certainty:''))}</title><line x1="${n(x(event.t))}" x2="${n(x(event.t))}" y1="24" y2="222"/><text x="${n(x(event.t))}" y="15" text-anchor="middle">${index+1}</text></g>`).join('');
  const dots=model.points.map(point=>`<circle class="trend-point" cx="${n(x(point.t))}" cy="${n(y(point.value))}" r="5" data-measured-value="${esc(point.raw)}" data-event-id="${esc(point.id)}"><title>${esc(clock(point.t)+' · '+point.raw+' '+model.unit+(point.certainty?' · '+point.certainty:''))}</title></circle>`).join('');
  const gaps=model.gaps.map(gap=>`<g class="trend-gap"><title>${esc(clock(gap.t)+' · '+gap.reason)}</title><line x1="${n(x(gap.t)-4)}" x2="${n(x(gap.t)+4)}" y1="230" y2="238"/><line x1="${n(x(gap.t)-4)}" x2="${n(x(gap.t)+4)}" y1="238" y2="230"/></g>`).join('');
  chart=`<div class="trend-chart"><svg viewBox="0 0 760 280" role="img" aria-labelledby="${id}-title ${id}-description"><title id="${id}-title">${esc(model.label)} (${esc(model.unit)})</title><desc id="${id}-description">${model.points.length} recorded measurements. Each dot is one measured value. No connecting line or interpolation. Crosses mark records without a numeric measurement in the selected unit. Numbered vertical lines mark explicitly documented interventions.</desc>${ticks}${marks}${dots}${gaps}<text class="trend-time" x="64" y="262">${esc(clock(model.domain[0]))}</text><text class="trend-time" x="714" y="262" text-anchor="end">${esc(clock(model.domain[1]))}</text></svg></div>`;
 }else chart=`<div class="trend-empty"><p>No timed numeric ${esc(model.label.toLowerCase())} measurements recorded in ${esc(model.unit)}.</p>${model.gaps.length?'<p>Other records are listed below; missing values are not plotted.</p>':''}</div>`;
 const markers=model.interventions.length?`<ol class="trend-intervention-list">${model.interventions.map(event=>`<li><button type="button" data-action="open-linked-record" data-kind="${esc(event.id)}"><strong>${esc(clock(event.t))} · ${esc(event.label)}</strong><small>${esc(event.summary)} · ${esc(event.timeBasis)}${event.certainty?' · '+esc(event.certainty):''}</small></button></li>`).join('')}</ol>`:'';
 const unplaced=model.unplacedInterventions.length?`<details class="trend-unplaced"><summary>${model.unplacedInterventions.length} intervention record${model.unplacedInterventions.length===1?'':'s'} without an actual time</summary><p class="muted">These records have no plotted marker because an actual care or administration time has not been entered.</p>${model.unplacedInterventions.map(event=>`<button type="button" data-action="open-linked-record" data-kind="${esc(event.id)}">${esc(event.label)} · ${esc(event.timeBasis)}</button>`).join('')}</details>`:'';
 const untimed=model.untimedMeasurements.length?`<p class="trend-untimed">${model.untimedMeasurements.length} record${model.untimedMeasurements.length===1?' has':'s have'} no recorded ${model.assessment?'assessment or measurement':'measurement'} time. The values remain in the table; they are not placed at the time the record was created.</p>`:'';
 const table=model.measurements.length?`<details class="trend-values"><summary>Recorded values · ${model.measurements.length} record${model.measurements.length===1?'':'s'}</summary><div class="trend-table-scroll"><table><caption>${esc(model.label)} · original recorded values</caption><thead><tr><th scope="col">${model.assessment?'Observation':'Measurement'} time</th><th scope="col">Recorded value</th><th scope="col">Plot status</th><th scope="col">Record</th></tr></thead><tbody>${model.measurements.map(point=>`<tr><td>${point.timeRecorded?esc(clock(point.t)):'Not recorded<small>Record created '+esc(clock(point.recordedAt))+'</small>'}${model.assessment?'<small>'+esc(point.timeLabel)+'</small>':''}${point.timeRecorded&&known(point.certainty)?'<small>'+esc(point.certainty)+'</small>':''}</td><td>${known(point.raw)?esc(point.raw+(point.unit?' '+point.unit:'')):'Not recorded'}</td><td>${point.measured?'Plotted':esc(point.reason)}</td><td><small>${esc(point.sourceLabel)}</small><button type="button" data-action="open-linked-record" data-kind="${esc(point.id)}" aria-label="Open ${esc(point.sourceLabel)} recorded at ${esc(clock(point.recordedAt))}">Open</button></td></tr>`).join('')}</tbody></table></div></details>`:'';
 return `<section class="vital-trends" data-trends-view><div class="sheet-heading"><div><h2>Recorded trends</h2><p>Measured values and documented interventions over time.</p></div></div>${controls}${chart}<p class="trend-legend"><span><i class="trend-dot-key" aria-hidden="true"></i>Recorded measurement</span><span>× Not recorded in selected units</span><span>┆ Documented intervention</span></p><p class="trend-note">Points are not connected. Units are kept as recorded; no values are carried forward or converted. Intervention timing does not establish a treatment effect.</p>${untimed}${markers}${unplaced}${table}</section>`;
}

export function wireVitalTrends(element,{onChange=()=>{}}={}){
 if(!element?.addEventListener)return ()=>{};
 const change=event=>{
  if(!event.target.matches?.('[data-trend-variable],[data-trend-unit]'))return;
  onChange({variable:element.querySelector('[data-trend-variable]')?.value||'heart-rate',unit:event.target.matches('[data-trend-variable]')?undefined:element.querySelector('[data-trend-unit]')?.value});
 };
 element.addEventListener('change',change);return ()=>element.removeEventListener('change',change);
}
