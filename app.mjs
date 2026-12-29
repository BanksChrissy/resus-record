import {agencyButton,agencyMedicationButton,agencyRecordButton,installAgencyGuide} from './agency-guide.mjs';
import {isAgencyMedication} from './agency-context.mjs';
import {mountWorkspaceUI} from './workspace-ui.mjs';
import {openSessionStore,freshRun,hasEncounterContent} from './storage.mjs';
import {arrestPresets,arrestPresetData} from './med-presets.mjs';
import {medicationCatalog,medicationOptions,medicationReferences} from './med-catalog.mjs';
import {runTiming} from './timing.mjs';
import {VERSION,sources,causes,drugs,fmt,validWeight,doseReference,volumeFor,shockReference,rhythmPrompt,LIFEPAK15,lifepakSteps,GCS_CHOICES,RASS_CHOICES,VITAL_NUMBERS,gcsTotal,normalizeVitals,duration,clock} from './clinical.mjs';
import {exportPDF} from './export.mjs';
import {diagnosticsHTML,wireDiagnostics} from './diagnostics-ui.mjs';
import {diagnosticAssessmentFields,diagnosticAssessmentSeed} from './diagnostics-record.mjs';
import {medicationCalculatorHTML,wireMedicationCalculator} from './medication-calculator-ui.mjs';
import {medicationCalculatorSeed,matchingCalculatorSnapshot} from './medication-calculator-record.mjs';
import {formatMedicationNumber} from './medication-calculator.mjs';
import {workspaceNames,generalWorkspaces,normalizeWorkspace,isResuscitationWorkspace,workstationHTML,encounterOverviewHTML,serialVitalsHTML,validateWorkstationEvent,clinicalProblemListHTML} from './workstation.mjs';
import {touchDockHTML,compactContextHTML,railGroups,sheetDestination,dockGroup} from './touch-flow.mjs';
import {medicationWeightValid,medicationName,medicationIdentity,medicationPending,normalizeMedicationRecord,prepareMedicationRecord,amendMedicationRecord,medicationBolusEligible,medicationUnits,medicationRoutes} from './medication-entry.mjs';
import {procedureMedicationsHTML,procedureMedicationRecordSeed,toggleProcedureMedicationLink,wireProcedureMedicationSearch} from './procedure-medications.mjs';
import {wireTreatmentChoiceControls} from './treatment-controls.mjs';
import {procedureEntryFields} from './procedure-entry-options.mjs';
import {operationsHubHTML} from './operations-catalogue.mjs';
import {POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyQuickOptions,policyContextSeed} from './policy-variance.mjs';
import {treatmentSheetTypes,clinicalWorksheetTypes,operationsWorksheetTypes,treatmentHubHTML,treatmentWorksheetHTML,normalizeTreatmentWorksheet,readTreatmentWorksheetForm,addTreatmentWorksheetRow,initializeTreatmentWorksheetRows,removeTreatmentWorksheetRow,updateTreatmentWorksheetControls,treatmentLinkedRecordChoicesHTML} from './treatment-sheet.mjs';
import {wireECGLeadPickers} from './ecg-lead-picker.mjs';
import {effectiveEvents,unfinishedItems,unfinishedSummary,acknowledgeUnfinished,createEncounterBackup,validateEncounterBackup,buildHandoffSummary,formatRecordValue} from './encounter-workflow.mjs';
import {timelineEventLabel,timelineEventSummary,filterTimelineEvents,timelineControlsHTML,wireTimelineControls,eventDetailHTML,vitalTrendsHTML,wireVitalTrends} from './timeline-ui.mjs';
import {mountDictation} from './dictation.mjs';
import {icd10PickerHTML,wireICD10Pickers} from './icd10-picker.mjs';
import {assessmentTools,assessmentToolForType,assessmentToolFields,assessmentToolHTML,normalizeAssessmentTool,assessmentToolSummary,updateAssessmentToolControls} from './assessment-tools.mjs';
import {deriveDifferentials,differentialProblemSeed} from './differential-engine.mjs';
import {differentialWorkspaceHTML,differentialSummaryHTML,wireDifferentialWorkspace} from './differential-ui.mjs';
import {normalizeDifferentialAssessment,normalizeDifferentialSession,differentialFindingSeed,reconcileDifferentialSnapshot} from './differential-state.mjs';
import {investigationStatuses,readRecordForm,localDateTime,timeControlsHTML,linkedRecordsHTML,linkedRecordChoicesHTML,recordFieldHTML,recordEditorHTML,displayFieldIssues,focusField,validateEnteredTimes,validateRecordNumbers,draftSaveLabel} from './record-editor.mjs';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initial=()=>({workstationVersion:6,preferences:{theme:'system',pinnedMeds:[]},eventDrafts:{},modalDrafts:{},vitalsAmendment:null,unfinishedAcknowledgements:{},timelineUi:{filter:'all',query:'',selectedId:''},trendsUi:{variable:'Heart rate (beats/min)',unit:''},assessmentPage:'differential',differentialUi:{assessment:null,priors:{},contexts:{}},activeRecordId:'',handoffDraft:'',handoffReviewedAt:null,worksheetDrafts:{},activeTreatmentSheet:'',treatmentSheetView:'quick',pendingProcedureMedication:null,procedureMedicationReturn:null,flowDrafts:{},medEntryDraft:{},medEntryStartedAt:0,run:{'Run name / number':'','Mode':'Adult','Weight (kg)':'','Weight basis':'Unknown','Recorder initials':'','Clinical scope':'General medical'},doseDrafts:{},medLibraryQuery:'',weightDraft:null,vitalsDraft:{},narrativeDraft:'',medicationCalculator:{},diagnosticsUi:{query:'',presentation:'All',selectedId:'',view:'assessment',openSections:{}},team:[],activeActor:'',quickEvent:null,events:[],start:null,end:null,tab:'Timeline',collapsed:true});
let flowOpen=new Set(),viewPositions=new Map(),renderedTab=null,flowSheetTrigger=null,railExpanded='',railSection='',railScroll=0;
let state=initial(),offlineReady=false,clockAlert=false,wall=Date.now(),mono=performance.now(),wake=null,lastPDF=null,modalContext=null;
let sessionStore=null,storageReady=false,storageConflict=false,saveRevision=0,savePending=0,saveChain=Promise.resolve(),lastSnapshot='',saveMessage='Opening local save…';
let pendingSaveSnapshot=null,saveWriterRunning=false;
let worksheetSaveTimer=null,recordSaveTimer=null,dictationMount=null,modalDictationMount=null,sectionObserver=null,waitingWorker=null,applyingUpdate=false,encounterBusy=false;
const recordErrors=new Map();
let effectiveCache={source:null,length:-1,value:[]};
let differentialController=null;
const worksheetErrors=new Map(),worksheetPositions=new Map();
function resetTreatmentState(){if(worksheetSaveTimer!==null)clearTimeout(worksheetSaveTimer);worksheetSaveTimer=null;worksheetErrors.clear();worksheetPositions.clear();}
function currentTheme(){const preference=state.preferences?.theme;return ['light','dark'].includes(preference)?preference:window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light';}
function applyTheme(){const theme=currentTheme();document.documentElement.dataset.theme=theme;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#0b1720':'#f6f8fb';return theme;}
function toggleTheme(){state.preferences={...state.preferences,theme:currentTheme()==='dark'?'light':'dark'};applyTheme();refreshRail();autosave();}
function openClearEverything(){
 showDialog('Clear everything?',`<div class="erase-warning"><strong>THIS ERASES ALL SAVED APP DATA ON THIS DEVICE</strong><p>The current encounter, all locally archived encounters, clinical timelines, drafts, weight, timers, team names and colors, field guide favorites, certifications, encrypted access notes, imported SNHD PDF and saved preferences will be removed.</p><p>Export your PDF first. Downloaded PDFs will remain on your device. The bundled educational reference remains available. A locally imported reference override can be removed from Focused assessment. This cannot be undone.</p></div><label class="check"><input id="confirm-erase" type="checkbox" required> I understand that all saved app data will be permanently erased.</label>`,'Yes, erase everything');
 $('#entry-form .performer-control')?.remove();$('#dialog').classList.add('erase-dialog');$('#entry-form .primary').disabled=true;
 $('#confirm-erase').onchange=()=>{modalContext.dirty=false;$('#entry-form .primary').disabled=!$('#confirm-erase').checked;};
 $('#entry-form').onsubmit=async e=>{e.preventDefault();if(!$('#confirm-erase').checked)return;const button=$('#entry-form .primary');button.disabled=true;button.textContent='Erasing…';try{await saveChain;const clean=initial();const store=sessionStore||await openSessionStore();const {clearGuideData}=await import('./county-storage.mjs');await clearGuideData();saveRevision=await store.reset(clean);sessionStore=store;resetTreatmentState();state=clean;vitalsEdit=null;railExpanded='';railSection='';railScroll=0;viewPositions.clear();flowOpen.clear();renderedTab=null;lastSnapshot=JSON.stringify(state);savePending=0;storageConflict=false;storageReady=true;saveMessage='Saved data cleared';quickTaps.clear();if(lastPDF)URL.revokeObjectURL(lastPDF);lastPDF=null;$('#dialog').close();modalContext=null;render();toast('All saved app data cleared.');}catch(err){fail(Error('Could not erase saved data. '+err.message));button.disabled=false;button.textContent='Yes, erase everything';}};
}
function storageStatus(){const el=$('#save-status');if(el){el.textContent=saveMessage;el.setAttribute?.('data-saved',String(saveMessage==='Saved on this device'));}updateWorksheetSaveState();updateRecordSaveState();updateDraftSaveStates();}
function autosave(){
 if(!storageReady||!sessionStore||storageConflict)return;
 const snapshot=JSON.stringify(state);if(snapshot===lastSnapshot)return;lastSnapshot=snapshot;pendingSaveSnapshot=snapshot;savePending=1;saveMessage='Saving on this device…';storageStatus();
 if(saveWriterRunning)return;saveWriterRunning=true;
 saveChain=saveChain.then(async()=>{try{while(pendingSaveSnapshot&&!storageConflict){const next=pendingSaveSnapshot;pendingSaveSnapshot=null;saveRevision=await sessionStore.write(JSON.parse(next),saveRevision);}}catch(error){lastSnapshot='';storageConflict=true;saveMessage=error.name==='SessionConflict'?error.message:'Local save failed · download a backup or PDF before leaving';}finally{saveWriterRunning=false;savePending=0;if(!storageConflict)saveMessage='Saved on this device';storageStatus();}});
}
async function initializeSession(){
 try{sessionStore=await openSessionStore();const saved=await sessionStore.read();if(saved){saveRevision=saved.revision;state={...initial(),...saved.state};state.preferences={...initial().preferences,...state.preferences};state.differentialUi=normalizeDifferentialSession(state.differentialUi);state.eventDrafts=state.eventDrafts||{};state.worksheetDrafts=state.worksheetDrafts||{};state.timelineUi={...initial().timelineUi,...state.timelineUi};state.tab=normalizeWorkspace({...state,events:effective()},!saved.state.workstationVersion);if((saved.state.workstationVersion||0)<4&&!isResuscitationWorkspace(state.tab,activeCPR()))state.tab='Timeline';const dest=sheetDestination(state.tab);state.tab=dest.tab==='Medication entry'?'Patient weight':dest.tab;railSection=dest.section;state.workstationVersion=6;lastSnapshot=JSON.stringify(saved.state);}saveMessage='Saved on this device';
 storageReady=true;if(state.vitalsAmendment){const e=effective().find(e=>e.id===state.vitalsAmendment.eventId&&e.type==='Vitals');if(e)vitalsEdit={event:e,draft:state.vitalsAmendment.draft};}flushTreatmentDrafts();flushRecordDrafts();render();if(railSection)scrollToSheetSection(railSection);if(saved&&state.start&&!state.end)requestWake();
 }catch(e){sessionStore=null;saveMessage='Local saving unavailable · export PDF before leaving';storageReady=true;render();toast(e.message);}
}
const statuses=['Unknown','Not measured','Not applicable'];
const f=(label,type='text',options=null,required=false,extra={})=>({label,type,options,required,...extra});
const sel=(label,options,required=false)=>f(label,'select',options,required);
const num=(label,extra={})=>f(label,'number',null,false,extra);
const area=label=>f(label,'textarea');
const pulse=()=>sel('Pulse',['Unknown','Present','Absent','Uncertain']);
const rhythm=()=>sel('Rhythm',['Unknown','VF','Pulseless VT','PEA','Asystole','Sinus rhythm','Sinus tachycardia','Bradycardia','SVT','Atrial fibrillation','Atrial fibrillation with RVR','Atrial flutter','Regular narrow-complex tachycardia','Monomorphic VT with pulse','Polymorphic VT','Other']);
const vitals=()=>[num('Heart rate (beats/min)'),f('Blood pressure (mm Hg)'),num('MAP (mm Hg)'),num('SpO2 (%)',{min:0,max:100}),num('ETCO2 (mm Hg)'),num('Respiratory rate (breaths/min)'),num('Temperature (°C)'),sel('Measurement source',['Unknown','Device captured / read','Clinical estimate','Mixed sources']),area('Measurement exceptions / source detail')];
const fields={
 'Diagnostic assessment':diagnosticAssessmentFields,
 'Patient history':[f('Presenting concern'),area('History of present illness'),area('Onset / progression / provoking or relieving factors'),area('Quality / location / radiation / severity'),area('Associated symptoms and pertinent negatives'),area('Relevant medical / surgical history'),area('Medications'),area('Allergies / reactions'),f('Last oral intake'),area('Events preceding complaint'),area('Baseline function / context'),area('History limitations'),sel('Information source',['Unknown','Patient','Collateral history','Existing clinical record','Mixed sources'])],
 'Primary survey':[sel('Airway',['Not assessed','Patent on examination','Threatened / compromised','Obstructed','Uncertain']),sel('Breathing',['Not assessed','Adequate on examination','Increased effort','Inadequate ventilation','Apnea / gasping','Uncertain']),sel('Circulation',['Not assessed','Perfusion adequate on examination','Poor perfusion / suspected shock','Major bleeding','Pulseless','Uncertain']),sel('Disability',['Not assessed','At reported baseline','Altered mental status','Focal deficit','Unresponsive','Uncertain']),sel('Exposure / environment',['Not assessed','No immediate threat identified on examination','Injury or exposure identified','Temperature concern','Uncertain']),area('Immediate threats / observations'),area('Immediate care already performed (summary)'),area('Examination limitations')],
 'Clinical problem':[f('Problem / working differential','text',null,true,{maxLength:500}),sel('Status',['Under evaluation','Suspected','Supported by findings','Confirmed by appropriate assessment / testing','Less likely','Unresolved','Resolved']),area('Supporting findings'),area('Conflicting findings / alternatives'),area('Missing information / discriminating assessment'),area('Clinician interpretation / rationale'),area('Management or follow-up plan')],
 'Management plan':[f('Clinical goal / problem'),area('Planned care / investigations'),area('Constraints / contraindications / uncertainty'),area('Escalation / destination plan')],
 'Clinical reassessment':[f('Problem / intervention reviewed'),f('Assessment time','datetime-local'),sel('Response',['Not assessed','Improved by observed findings','Unchanged by observed findings','Deteriorated by observed findings','Mixed / uncertain']),area('Current findings / measurements'),area('Clinical change since last assessment'),area('Ongoing concerns / next step')],
 'Run details':[f('Run name / number','text',null,true,{maxLength:80}),sel('Mode',['Adult','Pediatric']),num('Weight (kg)',{min:.1,max:500}),sel('Weight basis',['Unknown','Measured','Estimated']),f('Estimation method'),sel('Pediatric stage',['Unknown','Not applicable','Infant','Prepubertal child','Postpubertal adolescent']),sel('Rescuer configuration',['Unknown','Single rescuer','Two or more rescuers']),sel('Clinical scope',['Unknown','General medical','Trauma','Critical care','Obstetric / perinatal','Neonatal','Cardiac arrest','Respiratory failure','Shock','Unstable arrhythmia','Post-ROSC','Other']),sel('Witnessed',['Unknown','Yes','No']),sel('Monitored',['Unknown','Yes','No']),f('Recorder initials'),f('Leader initials'),area('Team roles / initials'),area('Preceding symptoms / suspected precipitant'),area('Relevant history / medications / allergies'),area('Baseline neurologic / functional status'),area('Treatment limitations and source'),f('Clock source / discrepancy','text',null,false,{value:'Device local clock'})],
 'Initial assessment':[sel('Responsiveness',['Unknown','Alert','Responds to voice','Responds to pain','Unresponsive']),area('Mental status / last known baseline'),sel('Breathing',['Unknown','Normal','Labored','Apnea','Gasping']),pulse(),f('Pulse site'),rhythm(),...vitals(),f('Perfusion / skin / capillary refill'),f('Current oxygen / ventilation support'),sel('Working interpretation',['Uncertain','No immediate life threat identified','Other clinical presentation','Primary respiratory failure','Primary arrhythmia','Shock','Cardiac arrest']),area('What is preventing oxygen delivery?')],
 'Rhythm & pulse':[rhythm(),pulse(),f('Pulse site'),...vitals(),sel('Hemodynamic condition',['Unknown','Stable','Compromise attributable to arrhythmia','Compromise from another cause','Uncertain cause']),area('Findings / indication'),f('Rhythm strip reference (non-identifying)')],
 'CPR details':[sel('Compression method',['Unknown','Manual','Mechanical']),num('Compression rate (per min)'),num('Depth (cm)'),sel('Recoil',['Unknown','Complete','Incomplete']),sel('Quality measurement source',['Not measured','Device captured / read','Clinical estimate']),num('ETCO2 (mm Hg)'),f('Invasive pressures (mm Hg)'),f('Compressor initials'),area('Quality / corrective action')],
 'CPR stopped':[sel('Reason',['ROSC','Resuscitation ended','Treating clinician decision','Other']),area('Details')],
 'CPR pause':[sel('Interruption reason',['Rhythm / pulse check','Electrical therapy','Airway procedure','Transfer / movement','Other']),area('Details')],
 'Airway & breathing':[sel('Intervention',['Oxygen support','Bag-mask ventilation','Airway adjunct','Endotracheal tube','Supraglottic airway','Ventilator change','Airway reassessment','Suction','Other']),f('Oxygen device'),num('Flow (L/min)'),num('FiO2 (%)',{min:21,max:100}),num('Ventilation rate (breaths/min)'),sel('Chest rise',['Unknown','Adequate','Inadequate','Not applicable']),sel('Bag-mask effectiveness',['Unknown','Effective','Ineffective','Not applicable']),f('Device / adjunct'),f('Size'),f('Depth / location'),num('Attempts',{min:1}),sel('Placement confirmation',['Unknown','Continuous waveform capnography','Capnometry','Other','Not applicable']),num('ETCO2 (mm Hg)'),area('Confirmation / subsequent reassessment'),area('Ventilator settings / change')],
 'Electrical therapy':[f('Defibrillator model','text',null,false,{value:'LIFEPAK 15'}),sel('Therapy',['Defibrillation','Synchronized cardioversion','Pacing']),rhythm(),pulse(),num('Shock number',{min:1,value:1}),num('Device adult maximum (J)',{min:1,max:360,value:360}),num('Energy actually delivered (J)',{min:1}),sel('Synchronization',['Not applicable','Confirmed','Not confirmed']),num('Pacing rate (per min)'),num('Pacing current (mA)'),sel('Electrical capture',['Unknown','Yes','No','Not applicable']),sel('Mechanical capture',['Unknown','Yes','No','Not applicable']),f('Sedation / analgesia'),area('Indication / device details')],
 'Vascular access / procedure':[sel('Procedure',['IV access','IO access','Central access','Arterial access','Needle / finger decompression','Chest tube','Pericardial drainage','Ultrasound','ECG','Imaging','Other']),f('Site / side'),f('Device / size'),num('Attempts',{min:1}),area('Indication / findings'),area('Procedure details'),f('Result / device record reference (non-identifying)')],
 'ROSC':[f('Evidence of circulation','text',null,true),rhythm(),...vitals(),area('Neurologic assessment'),area('Immediate plan')],
 'Rearrest':[rhythm(),pulse(),area('Evidence / circumstances')],
 'Post-ROSC assessment':[rhythm(),pulse(),...vitals(),area('Neurologic examination / sedation confounders'),f('Team SpO2 target (%)'),f('Team PaCO2 target (mm Hg)'),f('Team BP / MAP target (mm Hg)'),f('Team temperature target (°C)'),area('ECG / imaging findings'),area('Seizure assessment / EEG / treatment'),area('Underlying cause / definitive treatment'),area('Oxygen / ventilation / hemodynamic changes')],
 'Lab / investigation':[f('Test / investigation','text',null,true),sel('Investigation status',investigationStatuses),f('Result'),f('Units'),f('Requested time','datetime-local'),f('Specimen time','datetime-local'),f('Result time','datetime-local'),f('Reviewed time','datetime-local'),area('Interpretation / action'),area('Reason not obtained / cancelled')],
 'Handoff / closure':[sel('Outcome',['Select outcome','Encounter ongoing','Transferred for further care','Stabilized / transferred','Encounter completed','Other disposition','Ongoing resuscitation','Resuscitation ended']),f('Receiving team / clinician initials'),f('Handoff time','datetime-local'),f('Destination'),area('Airway / access'),area('Active infusions / rates'),area('Unresolved problems / pending results'),f('Decision-maker initials'),area('Clinical rationale / applicable protocol'),area('Communication: relationship, clinician initials, time, summary'),area('Non-identifying attachment / device export references'),f('Leader attestation (initials)'),f('Recorder attestation (initials)')],
 'Debrief':[area('Equipment / process / communication observations'),area('Follow-up actions')],
 'Note':[area('Clinical note')]
};
Object.assign(fields,Object.fromEntries(assessmentTools.map(tool=>[tool.eventType,assessmentToolFields(tool.id)])));
const TEAM_COLORS=[['Teal','#00796B'],['Blue','#2459A6'],['Purple','#7543A3'],['Rose','#B33B66'],['Orange','#A65012'],['Olive','#637020'],['Cyan','#087E99'],['Red','#B53E36'],['Indigo','#4B52AD'],['Brown','#795548']];
const safeColor=value=>TEAM_COLORS.some(([,hex])=>hex===value)?value:'#627880';
function actorBadge(e){const name=e.data['Performed by'];if(!name)return '';return `<span class="actor-badge" style="--actor:${safeColor(e.data['Team color'])}"><i aria-hidden="true"></i>${esc(name)}</span>`;}
function performerControl(selected=state.activeActor,includeInactive=false){return `<label class="performer-control"><span>Performed by</span><select aria-label="Performed by" name="Team member"><option value="">Unassigned</option>${state.team.filter(m=>!m.inactive||includeInactive||m.id===selected).map(m=>`<option value="${esc(m.id)}" ${m.id===selected?'selected':''}>${esc(m.name)}${m.role?' · '+esc(m.role):''}${m.inactive?' (off team)':''}</option>`).join('')}</select></label>`;}
function teamStrip(){return `<section class="team-strip" aria-label="Team attribution"><strong>Performed by</strong><div class="team-chips"><button class="team-chip ${!state.activeActor?'selected':''}" data-actor="" aria-pressed="${!state.activeActor}" style="--actor:#627880">Unassigned</button>${state.team.filter(m=>!m.inactive).map(m=>`<button class="team-chip ${state.activeActor===m.id?'selected':''}" style="--actor:${safeColor(m.color)}" data-actor="${esc(m.id)}" aria-pressed="${state.activeActor===m.id}"><i aria-hidden="true"></i>${esc(m.name)}</button>`).join('')}</div><button class="small" data-action="team">${state.team.length?'Manage team':'+ Add team'}</button></section>`;}
function openTeam(editId=''){
 const member=state.team.find(m=>m.id===editId),defaultColor=TEAM_COLORS.find(([,c])=>!state.team.some(m=>m.color===c&&!m.inactive))?.[1]||TEAM_COLORS[0][1];
 showDialog('Team',`<p class="muted">Add staff names or initials. Select a person before logging their actions. The roster lasts for this run only.</p><div class="team-roster">${state.team.map(m=>`<div class="roster-row" style="--actor:${safeColor(m.color)}"><span class="actor-badge"><i aria-hidden="true"></i>${esc(m.name)}${m.role?' · '+esc(m.role):''}${m.inactive?' · Off team':''}</span><button type="button" class="small" data-edit-member="${esc(m.id)}">Edit</button><button type="button" class="small" data-toggle-member="${esc(m.id)}">${m.inactive?'Restore':'Remove'}</button></div>`).join('')}</div><h3>${member?'Edit teammate':'Add teammate'}</h3><div class="form-grid">${inputField(f('Team member name','text',null,true,{maxLength:60}),member?.name)}${inputField(f('Role (optional)','text',null,false,{maxLength:60}),member?.role)}</div><fieldset class="color-picker"><legend>Team color</legend>${TEAM_COLORS.map(([n,c])=>`<label style="--actor:${c}"><input type="radio" name="Team color" value="${c}" ${c===(member?.color||defaultColor)?'checked':''}><span><i aria-hidden="true"></i>${n}</span></label>`).join('')}</fieldset>`,member?'Apply changes':'Add teammate');
 $('#entry-form .modal-foot').insertAdjacentHTML('afterbegin','<button type="button" id="team-done">Done</button>');$('#team-done').onclick=closeDialog;
 const reopen=()=>{$('#dialog').close();modalContext=null;render();openTeam();};
 document.querySelectorAll('[data-edit-member]').forEach(b=>b.onclick=()=>{if(modalContext.dirty&&!confirm('Discard the unsubmitted teammate entry?'))return;$('#dialog').close();openTeam(b.dataset.editMember);});
 document.querySelectorAll('[data-toggle-member]').forEach(b=>b.onclick=()=>{const m=state.team.find(x=>x.id===b.dataset.toggleMember);m.inactive=!m.inactive;if(m.inactive&&state.activeActor===m.id)state.activeActor='';reopen();});
 $('#entry-form').onsubmit=e=>{e.preventDefault();try{const d=formData(),name=d['Team member name'].trim();if(!name)throw Error('Enter a staff name or initials.');if(state.team.some(m=>m.id!==editId&&m.name.toLowerCase()===name.toLowerCase()))throw Error('Use a unique name or add distinguishing initials.');if(!TEAM_COLORS.some(([,c])=>c===d['Team color']))throw Error('Choose a team color.');const update={name,role:d['Role (optional)'].trim(),color:d['Team color']};if(member)Object.assign(member,update);else{const m={id:crypto.randomUUID(),...update,inactive:false};state.team.push(m);if(state.team.filter(m=>!m.inactive).length===1)state.activeActor=m.id;}reopen();}catch(err){fail(err);}};
}
function quickCPRHTML(c){return `<section class="quick-cpr" aria-label="Quick CPR controls"><div class="cpr-state"><span class="eyebrow">CPR</span><strong>${c.active?'Active':c.paused?'Paused':'Not active'}</strong></div><button class="primary" data-action="cpr-start" ${c.active||state.end?'disabled':''}>${c.paused?'Resume CPR':'Start CPR'}</button><button data-action="cpr-pause" ${!c.active||state.end?'disabled':''}>Pause CPR</button><button class="stop-cpr" data-action="cpr-stop" ${(!c.active&&!c.paused)||state.end?'disabled':''}>Stop CPR</button></section>`;}
function quickReceipt(){const e=effective().find(e=>e.id===state.quickEvent);return e?`<div class="quick-receipt" role="status"><span><strong>${esc(eventTitle(e))}</strong> logged ${clock(e.t)} · ${esc(e.data['Performed by'])}</span><button class="small" data-detail="${esc(e.id)}">${e.type==='Medication'?'Add details (optional)':e.data['Details status']==='Added'?'Edit details':'Add details'}</button><button class="small" data-undo="${esc(e.id)}">Undo</button></div>`:'';}
const quickTaps=new Map();
function quickAction(action){
 if(!canRecord())return;const now=Date.now();if(now-(quickTaps.get(action)||0)<700)return;quickTaps.set(action,now);
 const c=activeCPR();let type,data={'Quick entry':'Yes','Details status':'Pending','Time certainty':'Actual'};
 if(action==='cpr-start'){if(c.active)return;type=c.paused?'CPR resumed':'CPR started';if(c.paused)data['Interruption duration (seconds)']=fmt((now-c.paused)/1000);}
 else if(action==='cpr-pause'){if(!c.active)return;type='CPR paused';data['Interruption reason']='Not entered';}
 else if(action==='cpr-stop'){if(!c.active&&!c.paused)return;type='CPR stopped';data.Reason='Not entered';}
 else if(action==='compressor'){type='Compressor change';data['New compressor']=state.team.find(m=>m.id===state.activeActor)?.name||'Unassigned';}
 else if(action==='quick-rosc'){if(effective().filter(e=>['ROSC','Rearrest'].includes(e.type)).at(-1)?.type==='ROSC'){toast('ROSC already recorded. Add details from the log.');return;}type='ROSC';data['Evidence of circulation']='Not entered';}
 else if(action==='quick-rearrest'){type='Rearrest';data['Evidence / circumstances']='Not entered';}
 if(!type)return;const e=append(type,data,now);state.quickEvent=e.id;render();requestWake();
}
function undoQuick(id){const e=effective().find(e=>e.id===id);if(!e)return;delete state.doseDrafts[id];append('Correction',{'Original event':e.type,Reason:'Accidental quick tap - undone','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,voided:true});state.quickEvent=null;render();toast('Quick entry undone. Original retained in audit trail.');}
function pendingDetails(data,type){const has=k=>data[k]!==undefined&&!['','Not entered','Unknown','Unassigned'].includes(data[k]);if(type==='Medication')return medicationPending(data);if(type==='Electrical therapy')return data.Therapy==='Pacing'?!has('Pacing current (mA)'):!(Number(data['Energy actually delivered (J)'])>0);return !has('Details reviewed');}
function openQuickDetails(id){return openRecord(id);}
function eventTitle(e){return ['Treatment worksheet','Operations worksheet'].includes(e.type)?`${e.data.Worksheet||'Clinical'} worksheet`:e.type==='Physical assessment'?`${e.data.Region} · ${e.data.View}`:e.type==='Medication'?`${medicationName(e.data)||'Unnamed medication'} · ${e.data.Status||'Not entered'}`:e.type==='Electrical therapy'?e.data.Therapy:e.type==='Rhythm & pulse'?(e.data.Rhythm==='Not entered'?`Pulse ${e.data.Pulse.toLowerCase()}`:e.data.Rhythm):e.type==='Airway & breathing'?e.data.Intervention:e.type==='Vascular access / procedure'?`${e.data.Procedure} · ${e.data.Result||'recorded'}`:e.type;}
function recordFast(type,data,key=JSON.stringify(data)){
 if(!canRecord())return false;const now=Date.now();if(now-(quickTaps.get(key)||0)<700)return false;
 if(type==='Medication'){const {weight,basis}=currentMedicationWeight();if(!medicationWeightValid(weight,basis)){openMedication({...data,_eventTime:now});return false;}data=prepareMedicationRecord(data,weight,basis);updatePatientWeight(weight,basis,false);}
 quickTaps.set(key,now);const e=append(type,{'Quick entry':'Yes','Details status':'Pending','Time certainty':'Actual',...data},now,{},false);state.quickEvent=e.id;render();requestWake();return true;
}
function fastMedication(drug,context='Cardiac arrest',delivery='Bolus'){return recordFast('Medication',{Drug:drug,Status:'Administered',Context:context,Delivery:delivery,'Actual dose / rate':'','Dose units':'Not entered',Route:'Not entered','Weight basis (snapshot)':`${state.run['Weight (kg)']||'Unknown'} kg; ${state.run['Weight basis']}`});}
const fastChoices={
 rhythm:[...['VF','Pulseless VT','PEA','Asystole','Atrial fibrillation with RVR','Atrial flutter','Regular narrow-complex tachycardia','Monomorphic VT with pulse','Polymorphic VT','Bradycardia','Sinus rhythm','Other'].map(Rhythm=>[Rhythm,'Rhythm & pulse',{Rhythm,Pulse:'Not entered'}]),...['Present','Absent','Uncertain'].map(Pulse=>['Pulse '+Pulse.toLowerCase(),'Rhythm & pulse',{Rhythm:'Not entered',Pulse}])],
 airway:[...['Bag-mask ventilation','Oxygen support','Suction','Airway adjunct'].map(Intervention=>[Intervention,'Airway & breathing',{Intervention}]),['ET tube attempt','Airway & breathing',{Intervention:'Endotracheal tube',Result:'Attempt','Placement confirmation':'Not entered'}],['ET tube placed','Airway & breathing',{Intervention:'Endotracheal tube',Result:'Placed','Placement confirmation':'Not entered'}],['SGA placed','Airway & breathing',{Intervention:'Supraglottic airway',Result:'Placed','Placement confirmation':'Not entered'}],['Ventilator change','Airway & breathing',{Intervention:'Ventilator change'}]],
 access:[...['IV','IO'].flatMap(v=>['Attempt','Established'].map(Result=>[`${v} ${Result.toLowerCase()}`,'Vascular access / procedure',{Procedure:v+' access',Result}])),...['Ultrasound','ECG','Needle / finger decompression','Other'].map(Procedure=>[Procedure,'Vascular access / procedure',{Procedure,Result:'Not entered'}])],
 electrical:[['Shock delivered','Electrical therapy',{Therapy:'Defibrillation','Energy actually delivered (J)':'',Rhythm:'Not entered'}],['Cardioversion delivered','Electrical therapy',{Therapy:'Synchronized cardioversion',Synchronization:'Not entered','Energy actually delivered (J)':'',Rhythm:'Not entered'}],['Pacing started','Electrical therapy',{Therapy:'Pacing','Pacing current (mA)':'',Rhythm:'Not entered'}]],
 more:[['Assessment performed','Initial assessment',{}],['CPR quality checked','CPR details',{}],['Post-ROSC assessment','Post-ROSC assessment',{}],['Lab / investigation','Lab / investigation',{}],['Mark event / note','Note',{}]]
};
function openFastPicker(kind){if(kind==='meds')return openQuickMedications();if(!canRecord())return;const labels={rhythm:'Rhythm / pulse observed',airway:'Airway action performed',access:'Access / procedure performed',electrical:'Electrical therapy delivered',more:'Record an event',meds:'Cardiac-arrest bolus given'};const choices=kind==='meds'?['Amiodarone','Lidocaine','Epinephrine','Other medication / fluid']:fastChoices[kind]?.map(c=>c[0]);if(!choices)return;
 showDialog(labels[kind],`<p class="muted">Tap what happened to log it now. Add details later.</p><div class="fast-choices">${choices.map((label,i)=>`<button type="button" data-choice="${i}">${esc(label)}</button>`).join('')}</div>`);
 $('#entry-form .performer-control')?.remove();$('#entry-form .modal-foot').remove();$('#entry-form').onsubmit=e=>e.preventDefault();
 document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.choice);$('#dialog').close();modalContext=null;if(kind==='meds'){if(i===3)recordFast('Medication',{Drug:'Not entered',Status:'Administered',Context:'Not entered',Delivery:'Not entered','Actual dose / rate':'','Dose units':'Not entered',Route:'Not entered'});else fastMedication(choices[i]);}else{const [,type,data]=fastChoices[kind][i];recordFast(type,data);}});
}
function openQuickMedications(){
 if(!canRecord())return;
 const hot=['Epinephrine','Amiodarone','Lidocaine'];
 const others=medicationOptions.filter(n=>!['Amiodarone (Cordarone)','Lidocaine'].includes(n)).sort((a,b)=>a.localeCompare(b));
 showDialog('Medication',`<p class="muted">Hot medications: select the actual given dose and route, or record the event with details pending. A weight and its basis are required to record.</p><button type="button" id="quick-pending-med">Record medication · details later</button><h3>Quick medications</h3><div class="fast-choices med-hot">${hot.map(n=>`<button type="button" data-quick-med="${esc(n)}"><strong>${esc(n)}</strong><small>Cardiac arrest · choose dose & route</small></button>`).join('')}</div><h3>All other medications / fluids</h3><div class="med-list">${[...others,'Other medication / fluid'].map(n=>`<button type="button" data-quick-med="${esc(n)}">${esc(n)}${n!=='Other medication / fluid'?`<small>${medReferences(n).slice(0,2).map(r=>esc(r.label)+': '+esc(r.display)).join('<br>')}</small>`:''}</button>`).join('')}</div>`);
 $('#entry-form .performer-control')?.remove();$('#entry-form .modal-foot').remove();$('#entry-form').onsubmit=e=>e.preventDefault();
 $('#quick-pending-med').onclick=()=>openMedication();
 document.querySelectorAll('[data-quick-med]').forEach(b=>b.onclick=()=>{const n=b.dataset.quickMed;if(hot.includes(n))return openDosePresets(n);if(n==='Other medication / fluid')return openMedication({Context:'Cause-specific / fluids',Drug:'Other'});openCatalogMedication(n);});
}
function updatePatientWeight(weight,basis,refresh=true){
 if(storageConflict)throw Error(saveMessage);if(state.end)throw Error('Reopen the run before changing weight.');
 if(!validWeight(weight)||!['Measured','Estimated'].includes(basis))throw Error('Enter a weight above zero (up to 500 kg) and choose measured or estimated.');
 const changed=Number(state.run['Weight (kg)'])!==Number(weight)||state.run['Weight basis']!==basis;
 state.run['Weight (kg)']=String(Number(weight));state.run['Weight basis']=basis;state.weightDraft=null;
 if(changed&&state.start)append('Run details updated',{...state.run},Date.now(),{},refresh);else if(refresh)render();if(!refresh)autosave();
}
function calculatorPatient(){return {weightKg:state.run['Weight (kg)'],weightBasis:state.run['Weight basis'],mode:state.run.Mode};}
function openCalculatorMedication(draft){if(!canRecord())return;if(state.weightDraft){toast('Apply the patient weight before reviewing the medication record.');return;}try{openMedication(medicationCalculatorSeed(draft,calculatorPatient()));}catch(err){toast(err.message);}}
function currentMedicationWeight(){return {weight:state.run['Weight (kg)'],basis:state.run['Weight basis']};}
function medReferences(name){const {weight,basis}=currentMedicationWeight();return medicationReferences(name,state.run.Mode,weight,basis);}
function medicationRows(name){return medReferences(name).map(r=>`<div class="med-reference-row"><span>${esc(r.label)}</span><strong>${esc(r.display)}${r.routes.length?' · '+esc(r.routes.join(' / ')):''}</strong>${r.formula?`<small>${esc(r.formula)}</small>`:''}${r.volume?`<small>${esc(r.volume)} at ${esc(r.concentration)} ${esc(r.unit)}/mL</small>`:''}${r.note?`<small>${esc(r.note)}</small>`:''}${r.source?`<small class="med-source">${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source)}</a>`:esc(r.source)}</small>`:''}</div>`).join('');}
function medicationCardReceipt(){
 const e=effective().find(e=>e.type==='Medication'&&e.id===state.quickEvent);
 return e?`<div><strong>${esc(medicationName(e.data)||'Medication')} added</strong><span>${esc(clock(e.t))} · ${medicationPending(e.data)?'Details pending':'Details saved'}</span></div><button type="button" data-action="edit-med-event" data-kind="${esc(e.id)}">Open in timeline</button><button type="button" data-action="undo-med-event" data-kind="${esc(e.id)}">Undo</button>`:'';
}
function weightDosePreview(){
 const {weight,basis}=currentMedicationWeight(),ready=medicationWeightValid(weight,basis)&&!state.end;
 const query=String(state.medLibraryQuery||'').trim().toLowerCase();let visible=0;
 const pins=state.preferences?.pinnedMeds||[],ordered=[...medicationCatalog].sort((a,b)=>{const ai=pins.indexOf(a.name),bi=pins.indexOf(b.name);return ai<0&&bi<0?0:ai<0?1:bi<0?-1:ai-bi;});
 const pending=state.weightDraft&&ready?`<p class="weight-pending">Weight edit pending. Add event uses ${esc(weight)} kg · ${esc(basis)}.</p>`:'';
 const cards=ordered.map(m=>{
  const refs=medReferences(m.name),search=[m.name,...refs.map(r=>[r.label,r.routes.join(' '),r.display,r.note].join(' '))].join(' ').toLowerCase(),hidden=!!query&&!search.includes(query);if(!hidden)visible++;
  return `<article class="med-reference-card" data-med-card data-med-search-text="${esc(search)}" ${hidden?'hidden':''}><div class="med-card-heading"><h3>${esc(m.name)}</h3><button type="button" class="med-pin" data-action="pin-med" data-kind="${esc(m.name)}" aria-label="${pins.includes(m.name)?'Unpin':'Pin'} ${esc(m.name)}" aria-pressed="${pins.includes(m.name)}">${pins.includes(m.name)?'★ Pinned':'☆ Pin'}</button></div>${pending}${isAgencyMedication({Drug:m.name})?agencyMedicationButton({Drug:m.name}):''}<div class="med-card-actions"><button type="button" data-action="county-dose" data-kind="${esc(m.name)}">Dose &amp; volume</button><button type="button" class="med-card-add" data-action="add-med-event" data-kind="${esc(m.name)}" aria-label="Add ${esc(m.name)} event" ${ready?'':'disabled'}>+ Add event</button></div><details class="med-card-reference"><summary>Dose references${refs.length?' · '+refs.length:''}</summary>${medicationRows(m.name)||'<p>Use the selected medication order or protocol.</p>'}</details></article>`;
 }).join('');
 const otherSearch='other medication fluid custom unnamed',otherHidden=!!query&&!otherSearch.includes(query);if(!otherHidden)visible++;
 return `<section class="weight-preview"><div class="med-card-tools"><label class="med-search-label"><span class="sr-only">Find medication</span><input type="search" data-med-search placeholder="Find medication" aria-label="Find medication" title="Search by name, route or indication" autocomplete="off" autocapitalize="off" value="${esc(state.medLibraryQuery||'')}"></label><span class="med-library-result-count" role="status" data-med-count>${visible} card${visible===1?'':'s'}</span></div>${state.end?'<p class="notice">Encounter closed. Reopen from Disposition to add events.</p>':''}${pins.length?'<p class="med-pinned-heading">Pinned medications first · your chosen order</p>':''}<div class="med-catalog">${cards}<article class="med-reference-card" data-med-card data-med-search-text="${otherSearch}" ${otherHidden?'hidden':''}><div class="med-card-heading"><h3>Other medication / fluid</h3></div>${pending}<div class="med-card-actions"><button type="button" class="med-card-add" data-action="add-med-event" data-kind="" aria-label="Add unnamed medication event" ${ready?'':'disabled'}>+ Add event</button></div><small>Name and details can be entered from the timeline.</small></article></div><p class="med-library-empty" data-med-empty ${visible?'hidden':''}>No matching medications. Clear the search to see all cards.</p></section>`;
}
function patientWeightHTML(){
 const current=currentMedicationWeight(),ready=medicationWeightValid(current.weight,current.basis),{weight,basis}=state.weightDraft||current;
 return `<section class="patient-weight medication-library" aria-label="Medication library"><div class="med-library-header"><div><h1>Medications</h1></div><div class="med-library-context"><span>${esc(state.run.Mode)}</span><button type="button" data-tab="Medication calculator">Dose calculator</button><button type="button" data-tab="Timeline">Timeline</button></div></div>${agencyButton('meds',['medication','controlled','waste'])}<details class="med-weight-setup" ${!ready||state.weightDraft?'open':''}><summary id="med-weight-summary">${ready?`Using ${esc(current.weight)} kg · ${esc(current.basis)} · change`:'Set patient weight'}</summary><form id="patient-weight-form"><label for="patient-weight-kg">Weight (kg)</label><label for="patient-weight-basis">Weight basis</label><input id="patient-weight-kg" name="weight" type="number" min="0.000001" max="500" step="any" inputmode="decimal" placeholder="kg" value="${esc(weight)}" required ${state.end?'disabled':''}><select id="patient-weight-basis" name="basis" required ${state.end?'disabled':''}><option value="">Choose basis</option>${['Measured','Estimated'].map(x=>`<option ${basis===x?'selected':''}>${x}</option>`).join('')}</select><p id="patient-weight-status" role="status">${ready?`Using documented weight: ${esc(current.weight)} kg · ${esc(current.basis)}`:'Enter weight and basis to enable Add event.'}</p></form></details><div id="med-library-receipt" class="med-library-pending" role="status" aria-live="polite">${medicationCardReceipt()}</div>${Object.keys(state.medEntryDraft||{}).length?'<p class="notice">You have an unrecorded medication draft. <button type="button" data-tab="Medication entry">Continue saved draft</button></p>':''}<div id="weight-dose-preview">${weightDosePreview()}</div></section>`;
}
function openCatalogMedication(name){
 state.medLibraryQuery=name;const dialog=$('#dialog');if(dialog?.open){dialog.close();modalContext=null;}
 if(state.tab==='Patient weight'){render();return;}navigateWorkspace('Patient weight');
}
function recordMedicationCard(name,options={}){
 if(!canRecord()||(name&&!medicationCatalog.some(m=>m.name===name)))return false;
 const now=Date.now(),key='med-card-'+name;if(now-(quickTaps.get(key)||0)<700)return false;
 const {weight,basis}=currentMedicationWeight();
 if(!medicationWeightValid(weight,basis)){navigateWorkspace('Patient weight');toast('Enter weight and choose Measured or Estimated first.');$('#patient-weight-kg')?.focus();return false;}
 const data=prepareMedicationRecord({Drug:name||'Not entered','Entry method':'Medication library card','Time certainty':'Not entered','Administration time':'','Administration time status':'Not recorded',...(options.worksheetId?procedureMedicationRecordSeed(name,options.worksheetId):{})},weight,basis);
 quickTaps.set(key,now);
 const e=append('Medication',data,now,{},false);state.quickEvent=e.id;refreshTouchChrome();autosave();requestWake();
 const receipt=$('#med-library-receipt');if(receipt)receipt.innerHTML=medicationCardReceipt();
 toast((name||'Medication')+' added · finish details in the timeline');return e;
}
function wireMedicationSearch(){
 const input=$('[data-med-search]');if(!input)return;
 input.oninput=()=>{
  state.medLibraryQuery=input.value;const query=input.value.trim().toLowerCase();let count=0;
  document.querySelectorAll('[data-med-card]').forEach(card=>{card.hidden=!!query&&!card.dataset.medSearchText.includes(query);if(!card.hidden)count++;});
  const countNode=$('[data-med-count]'),empty=$('[data-med-empty]');if(countNode)countNode.textContent=count+(count===1?' card':' cards');if(empty)empty.hidden=!!count;autosave();
 };
}
function wireMedicationLibrary(){
 wireMedicationSearch();const form=$('#patient-weight-form');if(!form)return;let timer;
 // The displayed references depend on the documented weight. A new draft
 // only changes the pending state until the existing weight handler accepts it.
 const cardState=()=>JSON.stringify([currentMedicationWeight(),!!state.weightDraft]);
 let displayed=cardState();
 const refreshCards=()=>{
  const preview=$('#weight-dose-preview');if(!preview||displayed===cardState())return;
  // Leave the search field mounted and retain expanded references during a weight edit.
  const list=preview.querySelector('.med-catalog');
  const expanded=[...list.querySelectorAll('.med-card-reference')].map(el=>el.open);
  const next=document.createElement('template');next.innerHTML=weightDosePreview();
  const cards=next.content.querySelector('.med-catalog');
  cards.querySelectorAll('.med-card-reference').forEach((el,i)=>{el.open=!!expanded[i];});
  list.replaceWith(cards);
  preview.querySelector('[data-med-count]').textContent=next.content.querySelector('[data-med-count]').textContent;
  preview.querySelector('[data-med-empty]').hidden=next.content.querySelector('[data-med-empty]').hidden;
  displayed=cardState();
 };
 const apply=()=>{
  clearTimeout(timer);if($('#patient-weight-form')!==form)return;
  const weight=$('#patient-weight-kg').value,basis=$('#patient-weight-basis').value;
  if(!state.weightDraft&&weight===state.run['Weight (kg)']&&basis===state.run['Weight basis'])return;
  try{updatePatientWeight(weight,basis,false);$('#patient-weight-status').textContent=`Using documented weight: ${state.run['Weight (kg)']} kg · ${state.run['Weight basis']}`;const summary=$('#med-weight-summary');if(summary)summary.textContent=`Using ${state.run['Weight (kg)']} kg · ${state.run['Weight basis']} · change`;refreshCards();refreshTouchChrome();}
  catch(err){$('#patient-weight-status').textContent=err.message;refreshCards();}
 };
 form.oninput=()=>{state.weightDraft={weight:$('#patient-weight-kg').value,basis:$('#patient-weight-basis').value};$('#patient-weight-status').textContent='Updating weight…';autosave();refreshCards();clearTimeout(timer);timer=setTimeout(apply,500);};
 form.onchange=apply;form.onfocusout=apply;form.onsubmit=e=>{e.preventDefault();apply();};
}
function recordArrestPreset(drug,id){
 if(!canRecord())return;
 const p=arrestPresets(drug,state.run.Mode,currentMedicationWeight().weight,currentMedicationWeight().basis).find(p=>p.id===id);
 const {weight,basis}=currentMedicationWeight();if(!medicationWeightValid(weight,basis))throw Error('Enter the patient weight and choose measured or estimated.');
 const data=arrestPresetData(p);
 return recordFast('Medication',data,'arrest-preset-'+drug);
}
function openDosePresets(drug){
 if(!canRecord())return;
 const presets=arrestPresets(drug,state.run.Mode,currentMedicationWeight().weight,currentMedicationWeight().basis);
 const {weight,basis}=currentMedicationWeight(),missing=!medicationWeightValid(weight,basis);
 showDialog(`${drug} · dose & route`,`<p class="preset-context"><strong>${esc(state.run.Mode)} · Cardiac arrest</strong></p><p>Tap a dose and route actually given, or record administration with dose/route pending.</p>${`<details class="preset-weight" ${missing?'open':''}><summary>${missing?'Enter weight to enable presets':`${esc(weight)} kg · ${esc(basis)} · change`}</summary><div class="form-grid"><label>Weight (kg)<input id="preset-weight" type="number" inputmode="decimal" min="0.000001" max="500" step="any" value="${esc(weight)}"></label><label>Weight basis<select id="preset-basis"><option value="">Choose basis</option>${['Measured','Estimated'].map(b=>`<option ${basis===b?'selected':''}>${b}</option>`).join('')}</select></label></div><button type="button" id="apply-preset-weight">Use this weight</button></details>`}<div class="preset-grid">${presets.map(p=>`<button type="button" data-dose-preset="${esc(p.id)}" ${p.disabled||missing?'disabled':''}><strong>${p.disabled?'Weight needed':esc(p.amount)+' mg'} ${esc(p.route)}</strong><span>${esc(p.description)}</span>${p.formula?`<small>${esc(p.formula)}</small>`:''}</button>`).join('')}</div><div class="secondary-actions"><button type="button" id="preset-pending">Record given · details later</button><button type="button" id="preset-custom">Different dose / route</button><button type="button" id="preset-back">All medications</button></div>`);
 $('#entry-form .performer-control')?.remove();$('#entry-form .modal-foot').remove();$('#entry-form').onsubmit=e=>e.preventDefault();
 $('#apply-preset-weight').onclick=()=>{try{const w=$('#preset-weight').value,b=$('#preset-basis').value;if(!validWeight(w)||!['Measured','Estimated'].includes(b))throw Error('Enter a weight above zero (up to 500 kg) and select measured or estimated.');updatePatientWeight(w,b,false);refreshTouchChrome();openDosePresets(drug);}catch(e){fail(e);}};
 document.querySelectorAll('[data-dose-preset]').forEach(b=>b.onclick=()=>{try{if(recordArrestPreset(drug,b.dataset.dosePreset)){$('#dialog').close();modalContext=null;}}catch(e){fail(e);}});
 $('#preset-pending').onclick=()=>{if(fastMedication(drug)){$('#dialog').close();modalContext=null;}};
 $('#preset-custom').onclick=()=>openMedication({Drug:drug,Context:'Cardiac arrest'});
 $('#preset-back').onclick=openQuickMedications;
}
function toggleRunTimer(){if(!canRecord())return;const r=runTiming(effective());append(r.running?'Run timer stopped':r.started?'Run timer resumed':'Run timer started',{'Meaning':'Manual run stopwatch only; clinical timers and documentation remain independent'});requestWake();}
function fastWorkspace(){return `<div class="section-heading"><h2>Tap to log · details later</h2><button class="small" data-tab="Finish details">Finish details (${effective().filter(e=>(e.type==='Medication'?medicationPending(e.data):['Treatment worksheet','Operations worksheet'].includes(e.type)?e.data['Worksheet status']!=='Completed':e.data['Quick entry']&&e.data['Details status']!=='Added')).length})</button></div><div class="action-grid fast-grid">${action('Shock delivered','Logs defibrillation · energy later','ϟ','shock','fast-shock')}${action('Rhythm / pulse','Tap, then choose finding','⌁','','pick-rhythm')}${action('Medication','Tap, then choose drug','+','','pick-meds')}${action('Airway','Tap, then choose action','≋','','pick-airway')}${action('IV / IO / procedure','Tap, then choose action','⊕','','pick-access')}${action('ROSC','Log circulation returned','↻','','quick-rosc')}${action('Rearrest','Log loss of circulation','↻','','quick-rearrest')}${action('Compressor change','Log selected teammate','⇄','','compressor')}</div><div class="secondary-actions"><button data-tab="Vitals">Vitals</button><button data-action="pick-electrical">Cardioversion / pacing</button><button data-action="pick-more">Other event</button><button data-action="fast-note">Mark event / note</button></div><details class="full-entry"><summary>Full forms &amp; assessments</summary><div class="secondary-actions">${['Initial assessment','Rhythm & pulse','Electrical therapy','Airway & breathing','Vascular access / procedure','CPR details','Note'].map(t=>`<button data-action="form" data-kind="${esc(t)}">${esc(t)}</button>`).join('')}<button data-action="med">Medication / fluid full entry</button></div></details>`;}
function formFields(type,defs,values){
 const priority={
  'Run details':['Run name / number','Mode','Weight (kg)','Weight basis','Recorder initials','Clinical scope','Pediatric stage','Rescuer configuration','Estimation method'],
  'Initial assessment':['Responsiveness','Breathing','Pulse','Rhythm','Heart rate (beats/min)','Blood pressure (mm Hg)','SpO2 (%)','Working interpretation'],
  'Rhythm & pulse':['Rhythm','Pulse','Heart rate (beats/min)','Blood pressure (mm Hg)','Hemodynamic condition'],
  'Electrical therapy':['Therapy','Rhythm','Pulse','Shock number','Device adult maximum (J)','Energy actually delivered (J)','Synchronization','Pacing rate (per min)','Pacing current (mA)','Electrical capture','Mechanical capture'],
  'Airway & breathing':['Intervention','Oxygen device','Flow (L/min)','FiO2 (%)','Ventilation rate (breaths/min)','Chest rise','Bag-mask effectiveness'],
  'Diagnostic assessment':['Pathway reviewed','Assessment status','Working diagnosis / physiological problem','Supporting findings','Conflicting findings / important alternatives','Not assessed / examination limits','Tests planned / pending','Immediate care planned'],
  'Vascular access / procedure':['Procedure','Site / side','Device / size','Attempts','Procedure details']
 }[type];
 if(!priority)return `<div class="form-grid">${defs.map(d=>inputField(d,values[d.label],values)).join('')}</div>`;
 const primary=defs.filter(d=>priority.includes(d.label)),extra=defs.filter(d=>!priority.includes(d.label));
 return `<div class="form-grid">${primary.map(d=>inputField(d,values[d.label],values)).join('')}</div><details class="extra-fields"><summary>Additional details</summary><div class="form-grid">${extra.map(d=>inputField(d,values[d.label],values)).join('')}</div></details>`;
}

function effective(){if(effectiveCache.source!==state.events||effectiveCache.length!==state.events.length){effectiveCache={source:state.events,length:state.events.length,value:effectiveEvents(state.events)};}return effectiveCache.value;}
function activeCPR(){let active=false,since=null,paused=null,cycle=null;for(const e of effective()){if(['CPR started','CPR resumed'].includes(e.type)){active=true;since=e.t;paused=null;if(!cycle||e.type==='CPR started')cycle=e.t;}if(e.type==='CPR cycle reset')cycle=e.t;if(e.type==='CPR paused'){active=false;paused=e.t;}if(['CPR stopped','ROSC','Run closed'].includes(e.type)){active=false;paused=null;cycle=null;}}return{active,since,paused,cycle};}
function latestEpi(){const transitions=effective().filter(e=>['ROSC','Rearrest'].includes(e.type)),last=transitions.at(-1);if(last?.type==='ROSC')return null;return effective().filter(e=>e.type==='Medication'&&medicationIdentity(e.data)==='Epinephrine'&&e.data.Status==='Administered'&&e.data.Context==='Cardiac arrest'&&e.data['Delivery']==='Bolus'&&(!last||e.t>=last.t)).at(-1);}
function toast(s){
 const node=$('#toast');clearTimeout(toast.timer);node.textContent=s;node.classList.add('show');
 toast.timer=setTimeout(()=>node.classList.remove('show'),Math.min(9000,Math.max(4000,String(s).length*60)));
}
function append(type,data={},t=Date.now(),extra={},refresh=true){const entered=Date.now();const actorId=data['Team member']??state.activeActor;const member=state.team.find(m=>m.id===actorId);delete data['Team member'];if(!['Correction','Treatment worksheet','Operations worksheet','Run details','Run details updated','Run closed','Run reopened'].includes(type)){data={'Performed by':member?.name||'Unassigned','Team member ID':member?.id||'','Team color':member?.color||'','Team role':member?.role||'','Recorder initials':state.run['Recorder initials'],...data};}if(!state.start){state.start=entered;state.events.push({id:crypto.randomUUID(),type:'Run started',t:entered,entered,data:{...state.run}});}const e={id:crypto.randomUUID(),type,t,entered,data:{...data},mode:state.run.Mode,weight:state.run['Weight (kg)'],weightBasis:state.run['Weight basis'],...extra};state.events.push(e);if(refresh)render();return e;}
function canRecord(){if(encounterBusy){toast('Finishing encounter storage…');return false;}if(!storageReady||storageConflict){toast(storageConflict?saveMessage:'Open or start an encounter first.');return false;}if(state.end){toast('Encounter closed. Reopen from Disposition to add clinical events.');return false;}return true;}
function startRun(){if(state.start)return;append('Run opened',{'Details status':'Run setup optional'});requestWake();}
function closeDialog(){if(modalContext?.dirty&&!modalContext.savedDraftType&&!confirm('Discard the unrecorded entry?'))return;modalDictationMount?.destroy();modalDictationMount=null;$('#dialog').close();modalContext=null;refreshTouchChrome();autosave();}
function showDialog(title,html,submit){dictationMount?.stop();modalDictationMount?.destroy();modalDictationMount=null;const displayTitle=({'Run details':'Encounter details','Clear this run?':'Start a new encounter?'})[title]||title;const d=$('#dialog');d.classList.remove('erase-dialog');modalContext={dirty:false,openedAt:Date.now()};d.innerHTML=`<form id="entry-form" autocomplete="off"><div class="modal-head"><div><p class="eyebrow">${esc(state.run.Mode)} · ${esc(state.run['Run name / number']||'New encounter')}</p><h2 id="dialog-title">${esc(displayTitle)}</h2></div><button type="button" data-close aria-label="Close dialog">✕</button></div><div class="modal-body">${!['Team','Run details','Correct an event','Clear this run?','Quick event details','Medication event'].includes(title)?performerControl():''}${html}</div><div id="form-error" role="alert"></div><div class="modal-foot"><button type="button" data-close>Cancel</button><button class="primary" type="submit">${submit||'Record event'}</button></div></form>`;d.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeDialog);d.oncancel=e=>{e.preventDefault();closeDialog();};d.querySelector('form').oninput=()=>{modalContext.dirty=true;};d.showModal();modalDictationMount=mountDictation(d,{onStatus:({message})=>{if(message)toast(message);}});}
function inputField(def,val,values={}){if(def.choices?.length||def.presets?.length)return recordFieldHTML(def,val??def.value??'',values);if(def.label==='Problem / working differential')return icd10PickerHTML({...values,[def.label]:val??''},{required:!!def.required,maxLength:def.maxLength||500});const {label,type,options,required}=def;const value=val??def.value??'';const attrs=`aria-label="${esc(label)}" name="${esc(label)}" ${required?'required':''} ${def.min!==undefined?`min="${def.min}"`:type==='number'?'min="0"':''} ${def.max!==undefined?`max="${def.max}"`:''} ${type==='number'?'step="any" inputmode="decimal"':''} ${def.maxLength?`maxlength="${def.maxLength}"`:''}`;return `<label class="field ${type==='textarea'?'wide':''}"><span>${esc(label)}${required?' <b>*</b>':''}</span>${type==='select'?`<select ${attrs}>${options.map(o=>`<option ${o===value?'selected':''}>${esc(o)}</option>`).join('')}</select>`:type==='textarea'?`<textarea ${attrs} rows="2" maxlength="5000">${esc(value)}</textarea>`:`<input type="${type}" ${attrs} value="${esc(value)}" ${type==='datetime-local'?'step="0.001"':''}>`}</label>`;}
function common(){return `<details class="entry-meta"><summary>Time, recorder &amp; response (optional)</summary><div class="form-grid">${[f('Event time (blank = entry opened)','datetime-local'),sel('Time certainty',['Actual','Estimated']),f('Recorder initials','text',null,false,{value:state.run['Recorder initials']}),area('Response / reassessment'),sel('Missing values',['Unknown','Not measured','Not applicable'])].map(d=>inputField(d)).join('')}</div></details>`;}
function formData(){return Object.fromEntries(new FormData($('#entry-form')).entries());}
function wireModalDraft(type){
 const form=$('#entry-form');if(!form)return;state.modalDrafts=state.modalDrafts||{};
 const draft=state.modalDrafts[type];if(draft)for(const control of form.querySelectorAll('[name]'))if(Object.hasOwn(draft,control.name))control.value=draft[control.name];
 modalContext.savedDraftType=type;
 const status=document.createElement('small');status.className='modal-draft-state';status.setAttribute('data-draft-save-state','');status.textContent=draft?'Draft saved':'New entry';form.querySelector('.modal-foot')?.prepend(status);
 const capture=()=>{state.modalDrafts[type]=formData();autosave();};form.addEventListener('input',capture);form.addEventListener('change',capture);
 const cancel=form.querySelector('.modal-foot [data-close]');if(cancel)cancel.textContent='Close · keep draft';
}
function eventTime(data){const raw=data['Event time (blank = entry opened)'];const t=raw?new Date(raw).getTime():(modalContext?.openedAt??Date.now());if(!Number.isFinite(t)||t>Date.now()+1000)throw Error('Event time must be a valid time no later than now.');if(raw&&Date.now()-t>30000)data['Entry timing']='Late entry';delete data['Event time (blank = entry opened)'];return t;}
function fail(e){const form=$('#entry-form');if(form)displayFieldIssues(form,e,{focus:true});else toast(e.message||String(e));}
function complete(type,data,t,extra){if(state.modalDrafts?.[type])delete state.modalDrafts[type];if(modalContext?.savedDraftType)delete state.modalDrafts[modalContext.savedDraftType];append(type,data,t,extra);$('#dialog').close();modalContext=null;toast(type==='Medication'&&medicationPending(data)?'Medication recorded · details pending':`${type} recorded`);}
function openForm(type,seed=null,starting=false){if(!['Run details','Debrief','Note'].includes(type)&&!canRecord())return;const defs=procedureEntryFields(type,fields[type]);if(!defs)return;showDialog(type,`${type==='Run details'?'<p class="notice">Use a non-identifying encounter label. No patient names, dates of birth, addresses or medical record numbers. Run data is saved on this device when local storage is available.</p>':''}${type==='Diagnostic assessment'?'<p class="notice">Reviewing a pathway records no diagnosis. Submit your own findings and uncertainty here. Record delivered medication and procedures in Interventions.</p>':''}${type==='Electrical therapy'?'<div id="shock-reference" class="reference-box"></div>':''}${formFields(type,defs,seed??(type==='Run details'?state.run:{}))}${type==='Run details'?'':common()}`,type==='Run details'?(starting?'Start encounter':'Apply details'):'Record event');
 const form=$('#entry-form');wireModalDraft(type);wireTreatmentChoiceControls(form);if(type==='Clinical problem')wireICD10Pickers(form);if(type==='CPR pause'&&!state.modalDrafts[type])form.elements['Event time (blank = entry opened)'].value=localISO(Date.now());
 if(type==='Run details'){const update=()=>{const ped=form.elements.Mode.value==='Pediatric';for(const n of ['Pediatric stage','Rescuer configuration'])form.elements[n].closest('label').hidden=!ped;};form.elements.Mode.onchange=update;update();}
 if(type==='Airway & breathing'){form.elements.Intervention.onchange=()=>{if(['Endotracheal tube','Supraglottic airway','Ventilator change','Airway reassessment'].includes(form.elements.Intervention.value))form.querySelector('.extra-fields').open=true;};}
 if(type==='Electrical therapy'){const update=()=>{const d=formData();$('#shock-reference').innerHTML=`<p>${esc(shockReference(state.run.Mode,state.run['Weight (kg)'],d.Therapy,d['Shock number'],d['Device adult maximum (J)']))}</p>${lifepakHTML(d.Therapy)}`;};form.addEventListener('input',update);form.addEventListener('change',update);update();}
 form.onsubmit=async e=>{e.preventDefault();try{const data=formData();validateRecordNumbers(defs,data);if(type==='Run details'){if(data['Weight (kg)']&&!validWeight(data['Weight (kg)']))throw Error('Use a valid weight in kg, greater than zero and no more than 500.');if(data.Mode==='Pediatric'&&data['Weight (kg)']&&data['Weight basis']==='Unknown')throw Error('Mark the weight as measured or estimated.');state.run=data;state.weightDraft=null;delete state.modalDrafts[type];if(starting||state.start)append(starting?'Run details':'Run details updated',data);$('#dialog').close();modalContext=null;render();requestWake();return;}
 validateWorkstationEvent(type,data);const t=eventTime(data);if(type==='Electrical therapy'){if(!['Defibrillation','Synchronized cardioversion','Pacing'].includes(data.Therapy)){const error=Error('Choose the electrical therapy delivered.');error.field='Therapy';throw error;}if(data.Therapy!=='Pacing'&&(!Number.isInteger(Number(data['Shock number']))||Number(data['Shock number'])<1))throw Error('Shock number must be a positive whole number.');if(data.Therapy!=='Pacing'&&!(Number(data['Energy actually delivered (J)'])>0))throw Error('Record the actual energy delivered.');if(data.Therapy==='Synchronized cardioversion'&&data.Synchronization!=='Confirmed'&&!confirm('Synchronization is not confirmed. Record this as documented?'))return;}
 if(type==='CPR pause'){const c=activeCPR();if(!c.active)throw Error('CPR is not active.');complete('CPR paused',data,t);return;}
 if(type==='Handoff / closure'&&validateDisposition(data)){if(!(await reviewUnfinished('close')))return;delete state.modalDrafts[type];append(type,data,t,{},false);state.end=t;complete('Run closed',{Outcome:data.Outcome},t);return;}
 complete(type,data,t);if(type==='ROSC'){state.tab='Post-ROSC';render();}
 }catch(err){fail(err);}};}
function openMedication(seed={},inline=false){
 if(!canRecord())return;
 const wField='Patient weight (kg)',bField='Patient weight basis';
 const current=currentMedicationWeight();
 const contexts=['Not entered',...Object.keys(drugs)];
 const drugChoices=(context,selected='')=>['Not entered',...new Set([...(selected&&!['Not entered','Other'].includes(selected)?[selected]:[]),...(context==='Not entered'||context==='Cause-specific / fluids'?[...medicationOptions,...(drugs['Cause-specific / fluids']||[])]:drugs[context]||[]),'Other'].filter(x=>x!=='Not entered'))];
 const nextDose=(context,drug)=>context==='Not entered'||['Not entered','Other'].includes(drug)?'':effective().filter(e=>e.type==='Medication'&&e.data.Context===context&&e.data.Drug===drug&&e.data.Status==='Administered'&&e.data.Delivery==='Bolus').length+1;
 const selected=inline?{...seed,...state.medEntryDraft}:seed;
 const context=contexts.includes(selected.Context)?selected.Context:'Not entered',drug=selected.Drug||'Not entered';
 const schema=[num(wField,{min:0.000001,max:500,value:current.weight}),sel(bField,['Choose basis','Measured','Estimated']),sel('Context',contexts),sel('Drug',drugChoices(context,drug)),f('Other drug / fluid'),num('Dose number',{min:1,value:nextDose(context,drug)}),sel('Status',['Select status','Ordered','Prepared','Administered','Withheld']),sel('Delivery',['Not entered','Bolus','Infusion start','Infusion rate change','Infusion stop']),f('Ordered dose / rate'),num('Actual dose / rate'),sel('Dose units',['Not entered',...medicationUnits]),num('Concentration'),sel('Concentration units',['Not entered','mg/mL','micrograms/mL','g/mL','units/mL','mEq/mL','mmol/mL']),num('Administered volume (mL)'),sel('Route',['Select route',...medicationRoutes]),f('Site'),area('Indication / reason withheld'),f('Prescriber initials'),f('Independent check initials'),area('Safety concern / adverse event'),f('Protocol version','text',null,false,{value:''})];
 const values={...seed,Context:context,Drug:drug,[wField]:current.weight,[bField]:['Measured','Estimated'].includes(current.basis)?current.basis:'Choose basis',...(inline?state.medEntryDraft||{}:{})};
 const extra=['Site','Prescriber initials','Independent check initials','Safety concern / adverse event','Protocol version','Concentration','Concentration units','Administered volume (mL)','Ordered dose / rate','Dose number'];
 const field=d=>inputField(d,values[d.label],values);
 const show=inline?showInlineMedication:showDialog;
 if(inline&&!state.medEntryStartedAt)state.medEntryStartedAt=Date.now();
 show('Medication / fluid',`<div data-med-agency></div><p class="notice">Weight and measured/estimated basis are the only required fields. Record what you know now; unknown status does not mean administered. You can finish details later.</p><div class="med-required-weight"><div class="form-grid">${schema.slice(0,2).map(field).join('')}</div></div><div class="form-grid">${schema.slice(2).filter(d=>!extra.includes(d.label)).map(field).join('')}</div>${inline?'<section class="sheet-section"><h2>Order, preparation &amp; additional details</h2><div class="form-grid">'+schema.filter(d=>extra.includes(d.label)).map(field).join('')+'</div></section>':'<details class="extra-fields"><summary>Additional details / ordered dose / preparation</summary><div class="form-grid">'+schema.filter(d=>extra.includes(d.label)).map(field).join('')+'</div></details>'}<details class="extra-fields med-reference-fold" ${seed._calculator||seed._catalog?'open':''}><summary>Dose reference &amp; recorded totals</summary><div id="calculator-order-reference" class="reference-box" hidden></div><div id="dose-reference" class="reference-box"></div><div id="med-totals" class="muted"></div><div id="volume-reference" class="notice"></div></details>${common()}`,'Record medication');
 const q=selector=>inline?$('#med-sheet-mount')?.querySelector(selector.replace(/^#/,'#med-inline-')):$(selector);
 const form=inline?$('#med-entry-form'):$('#entry-form');
 const read=()=>inline?Object.fromEntries(new FormData(form).entries()):formData();
 const reportError=err=>{if(inline){const node=$('#med-sheet-error');if(node)node.textContent=err.message||String(err);}else fail(err);};
 const patientFrom=d=>({mode:state.run.Mode,weightKg:d[wField],weightBasis:d[bField]});
 const catalogMatches=(d,patient)=>seed._catalog&&d.Drug===seed.Drug&&d.Context===seed.Context&&(!seed._catalog.weighted||(Number(seed._catalog.weight)===Number(patient.weightKg)&&seed._catalog.basis===patient.weightBasis))&&seed._catalog.mode===patient.mode&&(!seed._catalog.countyRoute||d.Route===seed._catalog.countyRoute);
 const update=()=>{
  const d=read(),patient=patientFrom(d),known=medicationWeightValid(patient.weightKg,patient.weightBasis),catalog=catalogMatches(d,patient)?seed._catalog:null;
  const agency=form.querySelector?.('[data-med-agency]');if(agency)agency.innerHTML=agencyMedicationButton(d);
  const r=doseReference(d.Context,d.Drug,state.run.Mode,known?patient.weightKg:'',d['Dose number']||1);
  q('#dose-reference').innerHTML=`<div class="ref-label">REFERENCE · ${esc(state.run.Mode)}${known?' · '+esc(patient.weightKg)+' kg ('+esc(patient.weightBasis)+')':' · weight/basis required'}</div><strong>${r.dose!==null?fmt(r.dose)+' '+r.unit:r.range?fmt(r.range[0])+'–'+fmt(r.range[1])+' '+r.unit:'Protocol-specific dose'}</strong><p>${esc(r.text)}</p>${r.calculation?'<p>'+esc(r.calculation)+'</p>':''}<a href="${sources[r.source][1]}" target="_blank" rel="noopener">2025 AHA source (online)</a>${r.dose!==null?'<button type="button" id="'+(inline?'med-inline-use-dose':'use-dose')+'">Copy to ordered dose</button>':''}`;
  if(catalog)q('#dose-reference').innerHTML=`<div class="ref-label">${esc(catalog.source||'Selected reference')} · ${esc(catalog.mode)}${catalog.weight?' · '+esc(catalog.weight)+' kg':''}</div><strong>${esc(catalog.display)}</strong><p>${esc(catalog.label)} · ${esc(catalog.routes.join(' / '))}</p><p>${esc(catalog.formula||'')} ${esc(catalog.note||'')}</p>`;
  if(q('#use-dose'))q('#use-dose').onclick=()=>{form.elements['Ordered dose / rate'].value=fmt(r.dose)+' '+r.unit;if(modalContext)modalContext.dirty=true;update();if(inline)saveDraft();};
  const name=medicationIdentity(d),logged=name?effective().filter(e=>e.type==='Medication'&&medicationIdentity(e.data)===name&&e.data.Context===d.Context&&e.data.Status==='Administered'&&e.data.Delivery==='Bolus'):[],totals={};
  logged.filter(e=>medicationBolusEligible(e.data)).forEach(e=>{const u=e.data['Dose units'];totals[u]=(totals[u]||0)+Number(e.data['Actual dose / rate']);});
  q('#med-totals').textContent='Recorded administered boluses: '+logged.length+(Object.keys(totals).length?' · '+Object.entries(totals).map(([u,n])=>fmt(n)+' '+u).join(' + '):'')+'. '+logged.filter(e=>!medicationBolusEligible(e.data)).length+' incomplete bolus(es) excluded from totals.';
  const units=d['Dose units'],cu=d['Concentration units'].split('/')[0],mass={g:1000,mg:1,micrograms:.001},factor=units===cu&&units!=='Not entered'?1:(mass[units]&&mass[cu]?mass[units]/mass[cu]:null);
  const v=factor===null?null:volumeFor(Number(d['Actual dose / rate'])*factor,d.Concentration);
  q('#volume-reference').textContent=v!==null&&d.Delivery==='Bolus'?'Calculated volume: '+formatMedicationNumber(v)+' mL. Record actual volume separately.':'Volume calculation requires a bolus dose and matching concentration units.';
  const calculation=matchingCalculatorSnapshot(seed,d,patient),box=q('#calculator-order-reference');box.hidden=!seed._calculator;
  box.innerHTML=calculation?'<div class="ref-label">ORDER CALCULATION</div>'+calculation.summary.map(line=>'<p>'+esc(line)+'</p>').join('')+'<p>Administration is documented separately.</p>':'<p>The order or patient inputs changed. Recalculate the order if needed.</p>';
  q('#dose-reference').hidden=!!calculation;form.elements['Other drug / fluid'].closest('label').hidden=d.Drug!=='Other';
 };
 const resetMedication=()=>{
  for(const name of ['Ordered dose / rate','Actual dose / rate','Concentration','Administered volume (mL)','Other drug / fluid','Site','Indication / reason withheld'])form.elements[name].value='';
  form.elements.Delivery.value='Not entered';form.elements['Dose units'].value='Not entered';form.elements['Concentration units'].value='Not entered';form.elements.Status.value='Select status';form.elements.Route.value='Select route';
  form.elements['Dose number'].value=nextDose(form.elements.Context.value,form.elements.Drug.value);update();
 };
 form.elements.Context.onchange=()=>{form.elements.Drug.innerHTML=drugChoices(form.elements.Context.value).map(name=>'<option>'+esc(name)+'</option>').join('');form.elements.Drug.value='Not entered';resetMedication();};
 const saveDraft=()=>{if(!inline)return;state.medEntryDraft=read();if(!state.medEntryStartedAt)state.medEntryStartedAt=Date.now();autosave();};
 form.elements.Drug.onchange=resetMedication;form.addEventListener('input',()=>{update();saveDraft();});form.addEventListener('change',()=>{update();saveDraft();});update();
 form.onsubmit=e=>{e.preventDefault();if(!canRecord())return;try{
  const d=read(),t=inline&&!d['Event time (blank = entry opened)']?(state.medEntryStartedAt||Date.now()):Number.isFinite(seed._eventTime)?seed._eventTime:eventTime(d),patient=patientFrom(d);
  delete d[wField];delete d[bField];delete d['Event time (blank = entry opened)'];
  const calculation=matchingCalculatorSnapshot(seed,d,patient);
  const prepared=prepareMedicationRecord(d,patient.weightKg,patient.weightBasis);
  if(catalogMatches(d,patient)){prepared['Reference source']=seed._catalog.source||'Manual dose';prepared['Reference indication']=seed._catalog.label;prepared['Reference calculation']=(seed._catalog.formula||'Fixed / manual')+'; '+(seed._catalog.weight||'Unknown')+' kg ('+seed._catalog.basis+')';}
  if(calculation)Object.assign(prepared,calculation.data);
  updatePatientWeight(patient.weightKg,patient.weightBasis,false);
  if(inline){append('Medication',prepared,t,{},false);state.medEntryDraft={};state.medEntryStartedAt=0;navigateWorkspace('Timeline');toast(medicationPending(prepared)?'Medication recorded · details pending':'Medication recorded');}else complete('Medication',prepared,t);
 }catch(err){reportError(err);}};
}
function openMedicationEvent(id){return openRecord(id);}
function medicationEventDefinitions(entry){
 const choices=['Not entered',...new Set([...medicationOptions,...Object.values(drugs).flat(),entry.data.Drug].filter(n=>n&&!['Not entered','Other'].includes(n))),'Other'];
 return [sel('Drug',choices),f('Other drug / fluid'),sel('Status',['Not entered','Ordered','Prepared','Administered','Withheld']),num('Actual dose / rate'),sel('Dose units',['Not entered',...medicationUnits]),sel('Route',['Not entered',...medicationRoutes]),sel('Delivery',['Not entered','Bolus','Infusion start','Infusion rate change','Infusion stop']),f('Administration time','datetime-local'),area('Indication / reason withheld'),area('Response / reassessment'),sel('Context',['Not entered',...Object.keys(drugs)]),f('Ordered dose / rate'),num('Dose number',{min:1}),num('Concentration'),f('Concentration units'),num('Administered volume (mL)'),f('Site'),f('Prescriber initials'),f('Independent check initials'),area('Safety concern / adverse event'),f('Protocol version'),area('Details'),sel('Time certainty',['Not entered','Actual','Estimated']),f('Recorder initials'),sel('Missing values',['Not entered','Unknown','Not measured','Not applicable'])];
}
function recordDefinitions(entry){
 if(entry.type==='Medication')return medicationEventDefinitions(entry);
 if(entry.type==='Narrative')return [area('Narrative')];
 if(fields[entry.type])return procedureEntryFields(entry.type,entry.type==='Diagnostic assessment'?[...fields[entry.type],area('Additional observations')]:fields[entry.type]);
 const hidden=new Set(['Performed by','Team member ID','Team color','Team role','Quick entry','Details status','Details reviewed','Linked records']);
 return Object.entries(entry.data).filter(([key,value])=>!hidden.has(key)&&!Array.isArray(value)&&typeof value!=='object').map(([key,value])=>String(value||'').length>90?area(key):f(key));
}
function recordDraftState(id){return storageConflict?'Needs attention · local save failed':!sessionStore?'Needs attention · local saving unavailable':recordErrors.has(id)?'Needs attention · draft saved':savePending?'Saving…':state.eventDrafts?.[id]?'Draft saved':'Recorded';}
function updateRecordSaveState(){const el=$('.record-save-state');if(el)el.textContent=recordDraftState(state.activeRecordId);}
function updateDraftSaveStates(){
 const items=unfinishedItems(state,effective()),drafts=new Set(items.filter(item=>item.draft).map(item=>item.id));
 document.querySelectorAll('[data-draft-save-state]').forEach(el=>{
  const form=el.closest('form'),type=form?.getAttribute('data-flow-form');let id=type?'flow:'+type:'',fallback='New entry';
  if(form?.id==='vitals-form'){id=vitalsEdit?'event:'+vitalsEdit.event.id:'draft:vitals';fallback=vitalsEdit?'Recorded':'New set';}
  if(form?.id==='assessment-tool-form'){id=form.dataset.recordId?'event:'+form.dataset.recordId:'flow:'+(assessmentTools.find(tool=>tool.id===form.dataset.tool)?.eventType||'');fallback=form.dataset.recordId?'Recorded':'New assessment';}
  if(form?.id==='handoff-summary-form'){id='draft:handoff';fallback='No handoff draft';}
  if(form?.id==='entry-form'&&modalContext?.savedDraftType)id='modal:'+modalContext.savedDraftType;
  el.textContent=draftSaveLabel({hasDraft:drafts.has(id),fallback,available:!!sessionStore,conflict:storageConflict,pending:!!savePending});
  const status=type&&form.previousElementSibling?.querySelector('.entry-draft');
  if(status){
   const hasDraft=drafts.has(id);
   status.hidden=!hasDraft;
   status.textContent=hasDraft?el.textContent:'';
   const empty=status.parentElement.querySelector('[data-entry-status="empty"]');
   if(empty)empty.hidden=hasDraft;
  }
 });
}

function activeRecordHTML(){
 const entry=effective().find(e=>e.id===state.activeRecordId);if(!entry){state.activeRecordId='';return timelineHTML();}
 const values={...entry.data,...state.eventDrafts?.[entry.id]},reference=entry.type==='Medication'?`<div data-med-agency>${agencyMedicationButton(values)}</div><div class="record-policy-actions"><button type="button" data-action="record-policy-variance" data-kind="${esc(entry.id)}">Policy / medical control</button><button type="button" data-action="record-controlled-reconciliation" data-kind="${esc(entry.id)}">Controlled substances · waste / discrepancy</button></div>`+'<details class="med-reference-fold"><summary>Dose references &amp; recorded totals</summary><div id="med-event-reference"></div><p id="med-event-totals" class="muted"></p></details>':'';
 const returnSheet=state.procedureMedicationReturn?.recordId===entry.id?currentTreatmentWorksheet(state.procedureMedicationReturn.worksheetId):null;
 const findingReference=entry.type==='Diagnostic assessment'&&entry.data['Finding-state snapshot']?'<div class="record-policy-actions"><button type="button" data-action="assessment-page" data-kind="differential">Review current findings</button></div><p class="muted">Editing the finding text clears its structured selections from the live differential. Record updated selections in Findings &amp; differential.</p>':'';
 return recordEditorHTML({entry,values,returnLabel:returnSheet?'Return to '+returnSheet.data.Worksheet:undefined,definitions:recordDefinitions(entry),records:effective(),clock,saveState:recordDraftState(entry.id),closed:!!state.end,attribution:performerControl(values['Team member']??entry.data['Team member ID']??'',true),reference:reference+findingReference});
}
function openRecord(id){
 const entry=effective().find(e=>e.id===id);if(!entry){toast('This record is not on the current clinical timeline. Its history remains in the full audit.');return;}
 if(!storageReady||storageConflict){toast(saveMessage);return;}
 if(['Treatment worksheet','Operations worksheet'].includes(entry.type))return openTreatmentSheet(id,{view:'full'});
 if(entry.type==='Vitals')return openVitalAmendment(id);
 if(assessmentToolForType(entry.type))return openAssessmentRecord(id);
 if(renderedTab)viewPositions.set(renderedTab,window.scrollY);flushTreatmentDrafts();flushRecordDrafts();
 const oldDose=state.doseDrafts?.[id];if(oldDose){state.eventDrafts[id]={...state.eventDrafts[id],'Actual dose / rate':oldDose.amount,'Dose units':oldDose.units,Route:oldDose.route};delete state.doseDrafts[id];}
 state.activeRecordId=id;state.timelineUi={...state.timelineUi,selectedId:id};state.tab='Timeline';render();window.scrollTo(0,0);$('#record-editor-form h1')?.focus?.({preventScroll:true});
}
function captureRecordDraft(id,values){
 if(!storageReady)return;state.eventDrafts={...state.eventDrafts,[id]:values};recordErrors.delete(id);autosave();updateRecordSaveState();
 if(recordSaveTimer!==null)clearTimeout(recordSaveTimer);recordSaveTimer=setTimeout(()=>{recordSaveTimer=null;flushRecordDraft(id);},650);
}
function flushRecordDraft(id){
 const draft=state.eventDrafts?.[id];if(!draft)return true;const entry=effective().find(e=>e.id===id);if(!entry)return false;if(entry.type==='Vitals')return true;
 try{
  if(!storageReady||storageConflict)throw Error(saveMessage);const data=validateRecordNumbers(recordDefinitions(entry),validateEnteredTimes({...draft})),actorId=data['Team member'];delete data['Team member'];
  const member=state.team.find(m=>m.id===actorId);
  if(actorId!==undefined&&actorId!==(entry.data['Team member ID']||''))Object.assign(data,{'Performed by':member?.name||'Unassigned','Team member ID':member?.id||'','Team color':member?.color||'','Team role':member?.role||''});
  if(entry.type==='Medication'&&Object.hasOwn(data,'Administration time'))data['Administration time status']=data['Administration time']?'Recorded':'Not recorded';
  const tool=assessmentToolForType(entry.type);
  let replacement=entry.type==='Medication'?amendMedicationRecord(entry.data,data):tool?normalizeAssessmentTool(tool.id,{...entry.data,...data},{allowEmpty:true}):{...entry.data,...data};
  if(entry.type==='Diagnostic assessment')replacement=reconcileDifferentialSnapshot(entry.data,replacement);
  if(entry.type!=='Medication')validateWorkstationEvent(entry.type,replacement);
  if(entry.type!=='Medication'&&replacement['Quick entry'])Object.assign(replacement,{'Details reviewed':'Yes','Details status':pendingDetails({...replacement,'Details reviewed':'Yes'},entry.type)?'Pending':'Added'});
  if(JSON.stringify(replacement)!==JSON.stringify(entry.data))append('Correction',{'Original event':entry.type,Reason:'Live sheet updated','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,replacement,correctedTime:entry.t,voided:false},false);
  delete state.eventDrafts[id];recordErrors.delete(id);autosave();updateRecordSaveState();refreshDifferentialPanel();const form=$('#record-editor-form')||$('#assessment-tool-form');if(form?.dataset.recordId===id){displayFieldIssues(form,null);if(entry.type==='Medication')updateMedicationEditor(form,entry);}return true;
 }catch(error){recordErrors.set(id,error);const form=$('#record-editor-form')||$('#assessment-tool-form');if(form?.dataset.recordId===id)displayFieldIssues(form,error);updateRecordSaveState();return false;}
}
function flushRecordDrafts(){if(recordSaveTimer!==null)clearTimeout(recordSaveTimer);recordSaveTimer=null;return Object.keys(state.eventDrafts||{}).map(flushRecordDraft).every(Boolean);}
function updateMedicationEditor(form,entry){
 const data=readRecordForm(form),other=form.elements.namedItem('Other drug / fluid');if(other)other.closest('.field').hidden=data.Drug!=='Other';
 const agency=form.querySelector?.('[data-med-agency]');if(agency)agency.innerHTML=agencyMedicationButton(data);
 const refs=medicationReferences(medicationName(data),entry.mode||state.run.Mode,entry.weight,entry.weightBasis),target=$('#med-event-reference');
 if(target)target.innerHTML=refs.length?refs.map(r=>`<div class="med-reference-row"><span>${esc(r.label)}</span><strong>${esc(r.display)} · ${esc(r.routes.join(' / '))}</strong>${r.note?'<small>'+esc(r.note)+'</small>':''}${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.source)}</a>`:''}</div>`).join(''):'<p>Use the selected order or protocol for this medication.</p>';
 const totals={};effective().filter(e=>e.type==='Medication'&&medicationIdentity(e.data)===medicationIdentity(data)&&e.data.Context===data.Context&&medicationBolusEligible(e.data)).forEach(e=>{const unit=e.data['Dose units'];totals[unit]=(totals[unit]||0)+Number(e.data['Actual dose / rate']);});
 const total=$('#med-event-totals');if(total)total.textContent='Recorded administered boluses: '+(Object.entries(totals).map(([unit,n])=>fmt(n)+' '+unit).join(' + ')||'None with complete dose and route')+'.';
}
function wireRecordEditor(){
 const form=$('#record-editor-form');if(!form)return;const entry=effective().find(e=>e.id===form.dataset.recordId);if(!entry)return;
 const capture=()=>{captureRecordDraft(entry.id,readRecordForm(form));if(entry.type==='Medication')updateMedicationEditor(form,entry);updateChoiceButtons(form);};
 form.oninput=capture;form.onchange=capture;form.addEventListener('focusout',()=>flushRecordDraft(entry.id));wireTreatmentChoiceControls(form);
 if(entry.type==='Medication'){
  form.elements.Drug.addEventListener('change',()=>{for(const name of ['Other drug / fluid','Ordered dose / rate','Actual dose / rate','Dose number','Concentration','Concentration units','Administered volume (mL)','Indication / reason withheld','Site','Administration time'])form.elements[name].value='';for(const name of ['Context','Status','Delivery','Dose units','Route'])form.elements[name].value='Not entered';capture();});updateMedicationEditor(form,entry);
 }
 form.onsubmit=e=>{e.preventDefault();capture();if(flushRecordDraft(entry.id))closeRecordEditor();else displayFieldIssues(form,recordErrors.get(entry.id),{focus:true});};
 if(recordErrors.has(entry.id))displayFieldIssues(form,recordErrors.get(entry.id));
}
function updateChoiceButtons(form){for(const button of form.querySelectorAll('[data-action="record-choice"]'))button.setAttribute('aria-pressed',String(form.elements.namedItem(button.dataset.field)?.value===button.dataset.value));for(const details of form.querySelectorAll('[data-counted-details]')){const count=[...details.querySelectorAll('[name]')].filter(el=>el.value&&!['Unknown','Not recorded','Not entered','Not assessed'].includes(el.value)).length;const el=details.querySelector('[data-populated-count]');if(el)el.textContent=count;}}
function closeRecordEditor(){
 const id=state.activeRecordId,target=state.procedureMedicationReturn?.recordId===id?state.procedureMedicationReturn:null;
 if(target&&id&&!flushRecordDraft(id))return false;flushRecordDrafts();state.activeRecordId='';
 if(target&&currentTreatmentWorksheet(target.worksheetId)){state.procedureMedicationReturn=null;openTreatmentSheet(target.worksheetId,{view:target.view||'quick'});return true;}
 state.tab='Timeline';render();const row=[...document.querySelectorAll('[data-log-event]')].find(el=>el.dataset.logEvent===id);if(row){row.scrollIntoView({block:'center'});row.querySelector('button,summary')?.focus({preventScroll:true});}return true;
}
function openVitalAmendment(id){
 const event=effective().find(e=>e.id===id&&e.type==='Vitals');if(!event)return;
 if(vitalsEdit)state.eventDrafts[vitalsEdit.event.id]=vitalsEdit.draft;
 const stored=state.vitalsAmendment?.eventId===id?state.vitalsAmendment.draft:state.eventDrafts?.[id];
 vitalsEdit={event,draft:stored||Object.fromEntries(vitalDefinitions().map(d=>[d.label,event.data[d.label]??'']).concat([['GCS total',event.data['GCS total']||''],['Measurement source',event.data['Measurement source']||''],['Linked records',event.data['Linked records']||[]]]))};
 state.vitalsAmendment={eventId:id,draft:vitalsEdit.draft};state.assessmentPage='vitals';state.tab='Vitals';state.activeRecordId='';render();window.scrollTo(0,0);
}
function reassessRecord(id){
 const event=effective().find(e=>e.id===id);if(!event)return;
 const draft=state.flowDrafts['Clinical reassessment']||{},links=[...new Set([...(draft['Linked records']||[]),id])];
 state.flowDrafts['Clinical reassessment']={...draft,'Problem / intervention reviewed':draft['Problem / intervention reviewed']||timelineEventLabel(event)+' · recorded '+clock(event.t),'Linked records':links};
 navigateWorkspace('Reassessment','sheet-reassessment');autosave();
}
function contextReturnHTML(){
 const pending=state.pendingProcedureMedication,event=currentTreatmentWorksheet(pending?.worksheetId||state.activeTreatmentSheet);
 if(!event||state.tab===(event.type==='Operations worksheet'?'Operations':'Management'))return '';
 return `<div id="procedure-medication-return" class="context-return procedure-med-return"><button type="button" data-action="open-treatment-sheet" data-kind="${esc(event.id)}">Return to ${esc(event.data.Worksheet)} worksheet</button>${pending?`<button type="button" class="primary" data-action="resume-procedure-medication">Continue ${esc(pending.name||'medication')}</button><small>Enter weight and select Measured or Estimated, then continue the selected medication.</small>`:`<small>Worksheet started ${esc(clock(event.t))}</small>`}</div>`;
}
function compactCPRHTML(c){return `<div class="compact-cpr" role="status"><strong>${c.active?'CPR active':'CPR paused'}</strong><span id="compact-cpr-time"></span><button type="button" data-tab="Interventions">Open resuscitation controls</button></div>`;}
function wireMedicationEvents(root=document){root.querySelectorAll('[data-edit-med]').forEach(button=>button.onclick=()=>openMedicationEvent(button.dataset.editMed));}
function openCause(index){if(!canRecord())return;const c=causes[index],prev=effective().filter(e=>e.type==='Reversible cause'&&e.data.Cause===c[1]).at(-1)?.data||{};showDialog(c[1],`<p class="notice">${esc(c[2])}</p><div class="form-grid">${[sel('Status',['Not assessed','Suspected','Supported','Less likely','Unresolved','Treated']),area('Supporting / conflicting evidence'),area('Investigation / corrective treatment'),area('Response / current status')].map(d=>inputField(d,prev[d.label])).join('')}</div>${common()}`,'Record cause update');$('#entry-form').onsubmit=e=>{e.preventDefault();try{const d=formData(),t=eventTime(d);complete('Reversible cause',{Cause:c[1],...d},t);}catch(err){fail(err);}};}
function openCorrection(id){const original=state.events.find(e=>e.id===id);const curr=effective().find(e=>e.id===id)||original;showDialog('Correct an event',`<p class="notice">Original entry stays in the PDF audit trail. Corrections update the working timeline and timers. To change an event’s type, void it and record a replacement.</p><div class="form-grid">${[sel('Correction action',[curr.type==='Clinical problem'?'Amend event time':'Amend fields / time','Void event']),f('Reason','text',null,true),f('Corrected event time','datetime-local',null,false,{value:localISO(curr.t)}),f('Correction by (initials)')].map(d=>inputField(d)).join('')}${Object.entries(curr.data).filter(([k,v])=>curr.type!=='Clinical problem'&&!['Performed by','Team member ID','Team color','Team role','Weight basis (snapshot)'].includes(k)&&!Array.isArray(v)&&typeof v!=='object').map(([k,v])=>inputField(f('Field: '+k,'textarea'),v)).join('')}${performerControl(curr.data['Team member ID']||'',true)}</div>${curr.type==='Clinical problem'?'<p class="muted">Edit differential wording and the optional code on the record sheet.</p>':''}`,'Record correction');$('#entry-form').onsubmit=e=>{e.preventDefault();try{const d=formData(),t=new Date(d['Corrected event time']).getTime();if(!Number.isFinite(t)||t>Date.now()+1000)throw Error('Choose a valid event time no later than now.');const replacement={...curr.data,...Object.fromEntries(Object.entries(d).filter(([k])=>k.startsWith('Field: ')).map(([k,v])=>[k.slice(7),v]))};const actor=state.team.find(m=>m.id===d['Team member']);replacement['Performed by']=actor?.name||'Unassigned';replacement['Team member ID']=actor?.id||'';replacement['Team color']=actor?.color||'';replacement['Team role']=actor?.role||'';const voided=d['Correction action']==='Void event';if(!voided&&original.type==='Diagnostic assessment')Object.assign(replacement,reconcileDifferentialSnapshot(curr.data,replacement));if(!voided&&original.type==='Medication'){const normalized=amendMedicationRecord(curr.data,replacement);for(const key of Object.keys(replacement))delete replacement[key];Object.assign(replacement,normalized);}if(!voided&&original.type==='Vitals'){const normalized=normalizeVitals(replacement);for(const key of Object.keys(replacement))delete replacement[key];Object.assign(replacement,normalized);}if(!voided&&assessmentToolForType(original.type)){const normalized=normalizeAssessmentTool(assessmentToolForType(original.type).id,replacement,{allowEmpty:true});for(const key of Object.keys(replacement))delete replacement[key];Object.assign(replacement,normalized);}delete state.doseDrafts[id];append('Correction',{'Original event':original.type,Reason:d.Reason,'Recorder initials':d['Correction by (initials)']},Date.now(),{target:id,replacement,correctedTime:t,voided});$('#dialog').close();modalContext=null;toast('Correction recorded; original retained.');}catch(err){fail(err);}};}
function localISO(t){const d=new Date(t);return new Date(t-d.getTimezoneOffset()*60000).toISOString().slice(0,23);}
function saveDose(id,amount,units,route){const e=effective().find(e=>e.id===id);if(!e||e.type!=='Medication')throw Error('Medication entry not found.');const replacement=normalizeMedicationRecord({...e.data,'Actual dose / rate':amount,'Dose units':units,Route:route});delete state.doseDrafts[id];append('Correction',{'Original event':'Medication',Reason:'Dose or route details updated from event log','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,replacement,correctedTime:e.t,voided:false});toast('Details saved; original time preserved.');}
const expandedLogEvents=new Set();
function eventLabel(e){return e.type==='Medication'?(medicationName(e.data)||'Unnamed medication'):e.type==='Vascular access / procedure'?e.data.Procedure:e.type==='Reversible cause'?e.data.Cause:eventTitle(e);}
function eventIcon(e){
 const paths={
 medication:'<path d="m14 3 7 7m-5-5-3 3m-5 1 7 7m-9-5 7-7 7 7-7 7H6v-7Zm0 7-3 3m6-9 3 3"/>',
 electrical:'<path d="m13 2-9 12h7l-1 8 10-13h-8l1-7Z"/>',
 heart:'<path d="M20.5 5.5a5 5 0 0 0-8.5 1 5 5 0 0 0-8.5-1C-1 11 8 18 12 21c4-3 13-10 8.5-15.5Z"/><path d="M3 12h4l2-4 3 8 2-4h7"/>',
 airway:'<path d="M12 3v10m0-6L8 5 4 9 2 17q0 4 5 3l5-4m0-9 4-2 4 4 2 8q0 4-5 3l-5-4"/>',
 access:'<path d="M9 2h6v4H9zM8 6h8v11H8zM10 10h4m-2 7v3q0 2 3 2h3"/>',
 body:'<circle cx="12" cy="4" r="2"/><path d="M8 22v-8L5 9l3-2h8l3 2-3 5v8m-4-8v8M8 7v7h8V7"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 note:'<path d="M6 3h9l4 4v14H6V3Zm9 0v5h4M9 12h7m-7 4h7"/>',
 team:'<circle cx="9" cy="7" r="3"/><path d="M3 21v-4a6 6 0 0 1 12 0v4m0-17a3 3 0 0 1 0 6m3 3q4 1 4 5v3"/>',
 assessment:'<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v5H9zM8 13h2l2-3 2 6 2-3"/>'
 };
 const kind=e.type==='Treatment worksheet'?(['Defibrillation','Synchronized cardioversion','Transcutaneous pacing'].includes(e.data.Worksheet)?'electrical':e.data.Worksheet==='12-lead ECG'?'assessment':['Intubation','Oxygen/ventilation','Supraglottic airway'].includes(e.data.Worksheet)?'airway':['Vascular access','Procedure','Needle decompression','Hemorrhage control','Splinting / stabilization'].includes(e.data.Worksheet)?'access':'note'):e.type==='Medication'?'medication':e.type==='Electrical therapy'?'electrical':e.type==='Airway & breathing'?'airway':e.type==='Vascular access / procedure'?'access':e.type==='Physical assessment'?'body':e.type==='Compressor change'?'team':/CPR|Rhythm|ROSC|Rearrest/.test(e.type)?'heart':/Vitals|assessment|Reversible/.test(e.type)?'assessment':/Run|timer/.test(e.type)?'clock':'note';
 return `<span class="event-icon event-icon-${kind}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[kind]}</svg></span>`;
}
function listHTML(){
 const all=effective(),pendingIds=new Set(unfinishedItems(state,all).map(item=>item.eventId).filter(Boolean)),matches=filterTimelineEvents(all,{...state.timelineUi,isUnfinished:e=>pendingIds.has(e.id)}).slice().reverse(),limit=state.timelineUi?.visible||100,ev=matches.slice(0,limit);
 const html=ev.map(e=>{
  const heading=`${eventIcon(e)}<span class="timeline-time">${esc(clock(e.t))}</span><span class="event-name"><strong>${esc(timelineEventLabel(e))}</strong><small class="timeline-summary">${esc(timelineEventSummary(e))}</small></span>${pendingIds.has(e.id)?'<small class="med-pending-chip">Unfinished</small>':''}`;
  if(assessmentToolForType(e.type)||['Treatment worksheet','Operations worksheet','Medication','Vitals'].includes(e.type))return `<article class="log-item compact-event" data-log-event="${esc(e.id)}"><button type="button" class="event-heading" data-action="edit-event" data-kind="${esc(e.id)}" aria-label="Open ${esc(timelineEventLabel(e))}, ${esc(clock(e.t))}">${heading}</button></article>`;
  return `<details class="log-item compact-event" data-log-event="${esc(e.id)}" ${expandedLogEvents.has(e.id)?'open':''}><summary class="event-heading">${heading}</summary><div class="event-body"><button type="button" data-action="edit-event" data-kind="${esc(e.id)}">Open record sheet</button>${e.id===state.quickEvent?`<button class="small" data-undo="${esc(e.id)}">Undo</button>`:''}${eventDetailHTML(e,{events:[...all,...state.events.filter(raw=>raw.type==='Correction'&&raw.target===e.id)],clock})}</div></details>`;
 }).join('');
 return html+(matches.length>limit?`<button type="button" class="timeline-load-more" data-action="timeline-more">Show 100 earlier events · ${matches.length-limit} remaining</button>`:'')||'<div class="empty"><h3>'+ (all.length?'No matching events':'A clear record starts here.')+'</h3><p>'+(all.length?'Change the filter or search to see other records.':'Choose a tool to record an event.')+'</p></div>';
}

function summary(e){return timelineEventSummary(e);}

function action(label,sub,symbol,cls='',act='form'){return `<button class="action ${cls}" data-action="${act}" data-kind="${esc(label)}"><span class="action-symbol" aria-hidden="true">${symbol}</span><strong>${label}</strong><small>${sub}</small></button>`;}

let physicalView='Anterior';
const bodyRegions=[
 ['head','Head','M150 18 C126 18 124 40 128 58 Q131 73 150 78 Q169 73 172 58 C176 40 174 18 150 18Z'],
 ['neck','Neck','M138 78 L162 78 L165 100 L135 100Z'],
 ['chest','Chest','M135 100 L165 100 L193 111 L182 177 L118 177 L107 111Z'],
 ['abdomen','Abdomen','M118 181 L182 181 L181 233 L119 233Z'],
 ['pelvis','Pelvis','M119 237 L181 237 L190 276 L151 288 L110 276Z'],
 ['right-arm','Right arm','M103 112 L115 180 L91 258 L65 249 L82 176 L83 121Z'],
 ['left-arm','Left arm','M197 112 L217 121 L218 176 L235 249 L209 258 L185 180Z'],
 ['right-hand','Right hand','M64 253 L90 262 L84 292 L70 307 L52 297 L50 281Z'],
 ['left-hand','Left hand','M236 253 L250 281 L248 297 L230 307 L216 292 L210 262Z'],
 ['right-leg','Right leg','M111 281 L147 292 L141 376 L136 474 L108 474 L105 373Z'],
 ['left-leg','Left leg','M153 292 L189 281 L195 373 L192 474 L164 474 L159 376Z'],
 ['right-foot','Right foot','M108 479 L136 479 L135 511 L98 517 L92 503Z'],
 ['left-foot','Left foot','M164 479 L192 479 L208 503 L202 517 L165 511Z']
];
const physicalFindings=['No abnormality noted','Pain','Tenderness','Swelling','Bleeding','Bruising','Deformity','Skin change','Other finding','Not assessed'];
function bodyLabel(id,view=physicalView){if(view==='Posterior'){if(id==='chest')return 'Upper back';if(id==='abdomen')return 'Lower back';if(id==='pelvis')return 'Buttocks / pelvis';}return bodyRegions.find(r=>r[0]===id)?.[1]||'';}
function physicalAssessmentHTML(){
 return `<div class="section-heading"><div><h2>Physical assessment</h2><p class="muted">Select a region on the map or list, then tap a finding to record it.</p></div></div><div class="body-view" role="group" aria-label="Body view">${['Anterior','Posterior'].map(v=>`<button data-body-view="${v}" aria-pressed="${physicalView===v}">${v==='Anterior'?'Front':'Back'}</button>`).join('')}</div><div class="body-assessment">${bodyRegionsHTML()}</div>`;
}
function bodyRegionsHTML(){
 const previous=effective().filter(e=>e.type==='Physical assessment'&&e.data.View===physicalView);
 return `<div class="body-map"><p>${physicalView==='Anterior'?'Front · palms forward':'Back'} · patient’s R / L</p><svg viewBox="0 0 300 540" role="group" aria-label="${physicalView} body regions"><text x="30" y="35">${physicalView==='Anterior'?'R':'L'}</text><text x="256" y="35">${physicalView==='Anterior'?'L':'R'}</text>${bodyRegions.map(([id,,path])=>{const last=previous.filter(e=>e.data['Region ID']===id).at(-1);const label=bodyLabel(id);return `<g role="button" tabindex="0" aria-label="${esc(label)}${last?' — '+esc(last.data.Finding):''}" data-body-region="${id}" class="body-region ${last?'assessed':''}" ${physicalView==='Posterior'?'transform="translate(300 0) scale(-1 1)"':''}><title>${esc(label)}</title><path d="${path}"/></g>`;}).join('')}</svg><p class="muted">Purple marks a recorded finding on this side. Unmarked regions are undocumented.</p></div><div class="body-region-list" aria-label="Body regions">${bodyRegions.map(([id])=>{const last=previous.filter(e=>e.data['Region ID']===id).at(-1);return `<button data-body-region="${id}" data-recorded="${!!last}"><strong>${esc(bodyLabel(id))}</strong><small>${last?esc(last.data.Finding)+' · '+clock(last.t):'Not documented'}</small></button>`;}).join('')}</div>`;
}
function wirePhysicalAssessment(){
 const regions=$('.body-assessment');
 if(!regions)return;
 const views=document.querySelectorAll('[data-body-view]');
 for(const button of views)button.onclick=()=>{
  if(physicalView===button.dataset.bodyView)return;
  physicalView=button.dataset.bodyView;
  for(const view of views)view.setAttribute('aria-pressed',String(view===button));
  // Keep the switch, the rest of the worksheet and its scroll position intact.
  regions.innerHTML=bodyRegionsHTML();
 };
 regions.onclick=e=>{
  const target=e.target.closest('[data-body-region]');
  if(target)openPhysicalRegion(target.dataset.bodyRegion);
 };
 regions.onkeydown=e=>{
  if(e.target.matches('g[data-body-region]')&&(e.key==='Enter'||e.key===' ')){
   e.preventDefault();openPhysicalRegion(e.target.dataset.bodyRegion);
  }
 };
}
function recordPhysical(region,view,finding){if(!bodyRegions.some(r=>r[0]===region)||!['Anterior','Posterior'].includes(view)||!physicalFindings.includes(finding))throw Error('Choose a valid body region and finding.');recordFast('Physical assessment',{'Region ID':region,Region:bodyLabel(region,view),View:view,Finding:finding});}
function openPhysicalRegion(region){if(!canRecord())return;const view=physicalView;if(!bodyRegions.some(r=>r[0]===region))return;showDialog(`${bodyLabel(region,view)} · ${view}`,`<p class="notice">Tap a finding to record it now. Only this region and view will be documented. Add location specifics or other details afterward.</p><div class="physical-findings">${physicalFindings.map(f=>`<button type="button" data-physical-finding="${esc(f)}">${esc(f)}</button>`).join('')}</div>`);$('#dialog .modal-foot .primary').hidden=true;$('#entry-form').onsubmit=e=>e.preventDefault();document.querySelectorAll('[data-physical-finding]').forEach(b=>b.onclick=()=>{const actor=$('#entry-form').elements['Team member'];if(actor)state.activeActor=actor.value;recordPhysical(region,view,b.dataset.physicalFinding);$('#dialog').close();modalContext=null;});}


const vitalShort={'Heart rate (beats/min)':'HR','Systolic BP (mm Hg)':'SBP','Diastolic BP (mm Hg)':'DBP','SpO2 (%)':'SpO₂','Respiratory rate (breaths/min)':'RR','EtCO2 (mm Hg)':'EtCO₂','MAP (mm Hg)':'MAP','Temperature (°C)':'Temp °C','Pain (0–10)':'Pain','Oxygen flow (L/min)':'O₂ L/min','Capillary refill (seconds)':'Cap refill'};
function vitalDefinitions(){return [...VITAL_NUMBERS.map(k=>num(k,{...(k==='SpO2 (%)'?{max:100}:k==='Pain (0–10)'?{max:10}:{})})),sel('Orientation (A&O)',['','x0','x1','x2','x3','x4','Unable to assess']),sel('Alertness',['','Alert','Responds to voice','Responds to pain','Unresponsive','Unable to assess']),...Object.entries(GCS_CHOICES).map(([k,v])=>sel(k,['',...v])),sel('RASS',['',...RASS_CHOICES]),num('NIHSS total',{min:0,max:42,step:1}),num('RACE total',{min:0,max:9,step:1}),area('Stroke findings / limitations'),f('Blood glucose'),sel('Glucose units',['mg/dL','mmol/L']),sel('Pupils',['','Equal / reactive','Unequal','Nonreactive','Unable to assess']),f('Skin / perfusion'),sel('Oxygen device',['','Room air','Nasal cannula','Mask','Nonrebreather','BVM','CPAP / BiPAP','Ventilator','Other']),area('Details')];}
function legacyVitalLabels(){return ['Orientation (A&O)','Alertness','Pupils',...Object.keys(GCS_CHOICES),'RASS','NIHSS total','RACE total','Stroke findings / limitations'];}
function legacyGcsDisplay(draft){return gcsTotal(draft)??(!Object.keys(GCS_CHOICES).some(key=>vitalsEdit?.event?.data[key]||draft[key])?draft['GCS total']:null)??'—';}
function legacyVitalFieldsHTML(draft,field){
 const populated=legacyVitalLabels().filter(key=>String(draft[key]??'').trim());
 if(!populated.length&&!String(draft['GCS total']??'').trim())return '';
 return '<details class="record-additional legacy-vital-assessments"><summary>Earlier neurological / stroke entries · retained with this vital set</summary><p class="muted">These entries remain part of this vital set. Start a new examination from its Assessment page.</p><div class="sheet-fields">'+legacyVitalLabels().map(field).join('')+'</div><div class="gcs-heading"><strong>GCS total</strong><output id="gcs-preview">'+legacyGcsDisplay(draft)+'</output></div></details>';
}
function vitalsSummary(d){return Object.entries(d).filter(([k,v])=>v!==''&&([...VITAL_NUMBERS,'Orientation (A&O)','GCS total','RASS','NIHSS total','RACE total','Blood glucose'].includes(k))).map(([k,v])=>`${vitalShort[k]||({'Orientation (A&O)':'A&O','GCS total':'GCS','Blood glucose':'BGL'}[k])||k} ${k==='RASS'?v.split(' · ')[0]:v}${k==='Blood glucose'?' '+d['Glucose units']:''}`).join(' · ')||'Assessment recorded';}
function narrativeHTML(){const entries=effective().filter(e=>e.type==='Narrative');return `<section class="narrative-tool" aria-label="Narrative"><div class="section-heading"><h2>Narrative</h2></div><p class="muted">Describe the presentation, care provided, response, and handoff. Keep entries non-identifying.</p><form id="narrative-form" autocomplete="off"><label class="field"><span>Clinical narrative</span><textarea id="narrative-text" name="narrative" rows="12" required placeholder="Write your narrative here…" ${state.end?'disabled':''}>${esc(state.narrativeDraft||'')}</textarea></label><div class="narrative-actions"><span class="muted">Draft saves on this device. Record it to include it in the PDF.</span><button class="primary" type="submit" ${state.end?'disabled':''}>Record narrative</button></div><p id="narrative-error" role="alert"></p></form>${state.end?'<p class="notice">Run closed. Reopen from Handoff to record a narrative.</p>':''}${entries.length?`<h3>Recorded narratives</h3>${entries.slice().reverse().map(e=>`<article class="recorded-narrative"><div class="log-top"><time>${clock(e.t)}</time>${actorBadge(e)}</div><p>${esc(e.data.Narrative)}</p><button class="small" data-correct="${esc(e.id)}">Correct narrative</button></article>`).join('')}`:''}</section>`;}
function recordNarrative(value){if(!canRecord())return;const text=String(value||'').trim();if(!text)throw Error('Enter a narrative before recording.');state.narrativeDraft='';const e=append('Narrative',{Narrative:text,'Time certainty':'Actual'});toast('Narrative recorded and included in PDF.');return e;}
function wireNarrative(){const form=$('#narrative-form');if(!form)return;$('#narrative-text').oninput=()=>{state.narrativeDraft=$('#narrative-text').value;autosave();};form.onsubmit=e=>{e.preventDefault();try{recordNarrative($('#narrative-text').value);}catch(err){$('#narrative-error').textContent=err.message;}};}
let vitalsEdit=null;
function vitalsHTML(){
 const draft=vitalsEdit?.draft||state.vitalsDraft||{},defs=vitalDefinitions(),latest=effective().filter(e=>e.type==='Vitals').at(-1);
 const field=k=>recordFieldHTML(defs.find(d=>d.label===k),draft[k]);
 const short=k=>field(k).replace(`<span>${k}`,`<span>${vitalShort[k]||k}`);
 const disabled=!!state.end&&!vitalsEdit;
 return `<section class="sheet-card continuous-vitals" aria-label="Vital signs sheet">
 <form id="vitals-form" autocomplete="off" novalidate><fieldset ${disabled?'disabled':''}><legend class="sr-only">Vital signs</legend>
 <div class="sheet-heading"><div><h2>${vitalsEdit?'Amend recorded vitals':'Vitals'}</h2><p>${vitalsEdit?(vitalsEdit.event.data['Measurement time status']==='Not recorded'?'Record created '+esc(clock(vitalsEdit.event.t))+' · measurement time not recorded':'Original measurement '+esc(clock(vitalsEdit.event.t))+' · original time retained'):'Enter any measured values. Blank fields remain unknown.'}</p></div>${vitalsEdit?'<button type="button" data-action="new-vitals">New set</button>':''}</div>
 <p id="vitals-error" role="alert"></p>
 <div class="vital-block circulation sheet-section"><h3>Circulation <small>bpm · mm Hg</small></h3><div class="sheet-fields">${VITAL_NUMBERS.slice(0,3).map(short).join('')}${short('MAP (mm Hg)')}${short('Capillary refill (seconds)')}${field('Skin / perfusion')}</div></div>
 <div class="vital-block breathing sheet-section"><h3>Respiration <small>% · breaths/min · mm Hg</small></h3><div class="sheet-fields">${VITAL_NUMBERS.slice(3,6).map(short).join('')}${field('Oxygen device')}${short('Oxygen flow (L/min)')}</div></div>
 <div class="vital-block sheet-section"><h3>Temperature, glucose & pain</h3><div class="sheet-fields">${short('Temperature (°C)')}${field('Blood glucose')}${field('Glucose units')}${short('Pain (0–10)')}</div></div>
 ${legacyVitalFieldsHTML(draft,field)}
 <div class="vital-block sheet-section"><h3>Measurement details</h3><div class="sheet-fields">${vitalsEdit?'':recordFieldHTML(f('Measured at (optional)','datetime-local'),draft['Measured at (optional)'])}${inputField(sel('Measurement source',['','Monitor','Manual','Mixed','Clinical estimate']),draft['Measurement source'])}</div>${field('Details')}</div>
 ${linkedRecordsHTML({records:effective(),links:draft['Linked records'],currentId:vitalsEdit?.event.id,clock})}<div class="sheet-save"><div><small data-draft-save-state>${vitalsEdit||Object.keys(state.vitalsDraft||{}).length?'Draft saved':'New set'}</small><span id="vitals-draft-count"></span><small>${vitalsEdit?'Amendment retains original event and time':'New measurement set · separate timeline event'}</small></div><button type="submit" class="primary">${vitalsEdit?'Save amendment':'Record vitals'}</button></div>
 </fieldset></form>${latest?`<section class="sheet-section sheet-previous"><h3>Last recorded set · ${clock(latest.t)}</h3><p>${esc(vitalsSummary(latest.data))}</p><button type="button" data-action="edit-vitals" data-kind="${esc(latest.id)}">Open recorded set</button></section>`:''}</section>`;
}
function recordVitals(input){
 if(vitalsEdit){if(!storageReady||storageConflict){toast(saveMessage);return;}}else if(!canRecord())return;validateEnteredTimes(input);
 const previous=vitalsEdit?.draft||state.vitalsDraft||{},legacy=Object.fromEntries(legacyVitalLabels().filter(key=>Object.hasOwn(previous,key)).map(key=>[key,previous[key]]));
 input={...legacy,...input};
 const data=normalizeVitals(input),raw=data['Measured at (optional)'],t=raw?new Date(raw).getTime():Date.now();
 if(!Number.isFinite(t)||t>Date.now()+1000)throw Error('Choose a valid measurement time no later than now.');
 delete data['Measured at (optional)'];if(!vitalsEdit){data['Measurement time status']=raw?'Recorded':'Not recorded';data['Measured at']=raw||'';}data['Time certainty']=raw?(data['Measurement source']==='Clinical estimate'?'Estimated':'Actual'):'Not entered';if(raw&&Date.now()-t>30000)data['Entry timing']='Late entry';
 if(vitalsEdit){
  const e=effective().find(x=>x.id===vitalsEdit.event.id&&x.type==='Vitals');if(!e)throw Error('The recorded set is no longer available.');
  const replaceKeys=new Set([...vitalDefinitions().map(d=>d.label),'Measurement source','Measured at (optional)','GCS total']);
  const replacement={...Object.fromEntries(Object.entries(e.data).filter(([k])=>!replaceKeys.has(k))),...data,'Details reviewed':'Yes','Details status':'Added'};
  if(e.data['GCS total']&&!Object.keys(GCS_CHOICES).some(key=>String(e.data[key]??'').trim()||String(input[key]??'').trim()))replacement['GCS total']=e.data['GCS total'];
  replacement['Time certainty']=e.data['Time certainty']||'Not entered';
  append('Correction',{'Original event':'Vitals',Reason:'Vital sheet amended','Recorder initials':state.run['Recorder initials']},Date.now(),{target:e.id,replacement,correctedTime:e.t,voided:false},false);delete state.eventDrafts[e.id];state.vitalsAmendment=null;vitalsEdit=null;toast('Vital set amended · original time retained');
 }else{state.vitalsDraft={};const e=append('Vitals',{...data,'Quick entry':'Yes','Details status':'Added','Details reviewed':'Yes'},t,{},false);state.quickEvent=e.id;toast('Vitals recorded');}
 closeFlowSheet();navigateWorkspace('Timeline');autosave();
}
function wireVitals(){
 const form=$('#vitals-form');if(!form)return;
 const draft=()=>vitalsEdit?.draft||state.vitalsDraft||{};
 const count=()=>{const values=Object.entries(draft()).filter(([k,v])=>v!==''&&!['Glucose units','Measured at (optional)','Measurement source'].includes(k));const el=$('#vitals-draft-count');if(el)el.textContent=values.length+' observations entered';};
 form.oninput=()=>{const d={...draft(),...readRecordForm(form)};if(vitalsEdit){vitalsEdit.draft=d;state.vitalsAmendment={eventId:vitalsEdit.event.id,draft:d};state.eventDrafts[vitalsEdit.event.id]=d;}else state.vitalsDraft=d;const preview=$('#gcs-preview');if(preview)preview.textContent=legacyGcsDisplay(d);count();autosave();};form.onchange=form.oninput;
 form.onsubmit=e=>{e.preventDefault();try{recordVitals({...draft(),...readRecordForm(form)});}catch(err){displayFieldIssues(form,err,{focus:true});}};count();
}
function assessmentVitals(){const v=effective().filter(e=>e.type==='Vitals').at(-1);return v?{data:v.data,time:clock(v.t)}:null;}
function tabHTML(){if(state.activeRecordId&&state.tab==='Timeline')return activeRecordHTML();if(state.tab==='Timeline')return timelineHTML();if(state.tab==='Medication entry')return '<div id="sheet-med"><section class="sheet-card" id="med-sheet-mount"></section></div>';if(['Management','Operations'].includes(state.tab))return treatmentSheetHTML();if(state.tab==='Encounter record')return recordSheetHTML();if(state.tab==='Reassessment')return reassessmentSheetHTML();if(generalWorkspaces.includes(state.tab))return workstationHTML(state.tab,state,effective(),clock);const c=activeCPR();if(state.tab==='Diagnostics')return assessmentSheetHTML();if(state.tab==='Medication calculator')return medicationCalculatorHTML({draft:state.medicationCalculator,patient:calculatorPatient(),weightDraft:state.weightDraft,closed:!!state.end});if(state.tab==='Narrative')return narrativeHTML();if(state.tab==='Vitals')return assessmentWorkspaceHTML();if(state.tab==='Patient weight')return patientWeightHTML();if(state.tab==='Physical assessment')return physicalAssessmentHTML();if(state.tab==='Finish details')return '<div class="sheet-heading"><h1>Unfinished work</h1><button data-tab="Timeline">Timeline</button></div>'+pendingRecordsHTML();if(state.tab==='Interventions')return fastWorkspace();
 if(state.tab==='H’s & T’s')return `<div class="section-heading"><div><h2>Reversible causes</h2><p class="muted">Evidence, treatment and response remain linked to the timeline.</p></div></div><div class="cause-grid">${causes.map((c,i)=>{const last=effective().filter(e=>e.type==='Reversible cause'&&e.data.Cause===c[1]).at(-1);return `<button class="cause" data-cause="${i}"><span class="cause-letter">${c[0]}</span><span><strong>${esc(c[1])}</strong><small>${i===5?'Explicit pediatric cause · ':''}${esc(last?.data.Status||'Not assessed')}</small></span></button>`;}).join('')}</div>`;
 if(state.tab==='Post-ROSC')return `<div class="section-heading"><h2>After circulation returns</h2></div><div class="reference-box"><strong>${state.run.Mode==='Adult'?'Adult post-arrest reference':'Pediatric post-arrest care'}</strong><p>${state.run.Mode==='Adult'?'Once measurement is reliable: SpO2 90–98%; PaCO2 generally 35–45 mm Hg; MAP at least 65 mm Hg. Record the treating team’s targets and actual values.':'Record age-appropriate blood pressure and oxygenation / ventilation targets selected by the treating team. Adult MAP targets are not applied.'}</p><p>Continue cause-directed care, neurologic / seizure assessment and temperature management. Record each ROSC and rearrest.</p></div><div class="action-grid">${action('Post-ROSC assessment','Vitals, targets & organ support','⌁')}${action('Lab / investigation','Specimen, result & action','+')}${action('Rearrest','Tap to record · details later','↻','','quick-rearrest')}</div>`;
 if(state.tab==='Handoff')return `<div class="section-heading"><h2>Disposition and handoff</h2><span class="badge dark">${state.end?'CLOSED':'IN PROGRESS'}</span></div><div class="action-grid">${action('Handoff / closure','Disposition, rationale & receiving team','✓')}${action('Debrief','Separate quality-review observations','≡')}${action('Export PDF','Complete log & amendment history','↓','','export')}</div><div class="support-strip"><strong>Export a lasting copy.</strong><span>This browser saves the current run on this device. Export PDF before starting a new run or clearing browser data.</span></div><div class="secondary-actions">${state.end?'<button data-action="reopen">Reopen run</button>':''}<button class="danger-outline" data-action="clear">Close / start new encounter</button></div>`;
 return referenceHTML();}
function referenceHTML(){return `<div class="section-heading"><h2>2025 AHA reference</h2><button type="button" data-action="county-guide">SNHD field guide</button><span class="muted">${esc(state.run.Mode)}</span></div><p class="notice">Testing build · Independent clinical validation pending. These summaries and calculators support a trained clinician’s selected treatment; they are not orders or an AHA-endorsed product. Neonatal resuscitation at birth is outside scope.</p><details class="ref-section" open><summary>LIFEPAK 15 device profile</summary><p>Biphasic · maximum 360 J. Adult VF/pVT manufacturer sequence: 200 → 300 → 360 J. This is separate from rhythm-specific synchronized cardioversion energy. Follow your local protocol and the actual device configuration.</p><p>Available manual energy settings: ${LIFEPAK15.energies.join(", ")} J. For pediatric weight-based references, select an available setting according to your protocol; the app does not round automatically.</p><p>These prompts do not connect to or control the monitor.</p>${lifepakHTML("Synchronized cardioversion")}${lifepakHTML("Pacing")}<a href="${sources[11][1]}" target="_blank" rel="noopener">Manufacturer energy reference (online)</a></details><details class="ref-section"><summary>CPR &amp; ventilation</summary><p>Compression rate 100–120/min, full recoil, minimal interruption; change compressor about every 2 minutes.</p><p>${state.run.Mode==='Adult'?'Adult depth at least 5 cm, avoiding >6 cm. Without advanced airway, 30:2. With advanced airway: continuous compressions and 10 breaths/min.':'Pediatric depth at least one-third chest AP diameter. Without advanced airway: single rescuer 30:2; two rescuers, prepubertal 15:2 and postpubertal 30:2. With advanced airway: 20–30 breaths/min during continuous compressions.'}</p><p>Visible chest rise; avoid overventilation. Waveform capnography confirms and monitors endotracheal tube placement.</p></details>${Object.entries(drugs).map(([g,ds])=>`<details class="ref-section"><summary>${esc(g)}</summary>${ds.map(d=>{const r=doseReference(g,d,state.run.Mode,state.run['Weight (kg)'],1);return `<div class="drug-ref"><h3>${esc(d)}</h3><p>${esc(r.text)} ${r.dose!==null?`Reference first dose: ${fmt(r.dose)} ${r.unit}.`:r.range?`${fmt(r.range[0])}–${fmt(r.range[1])} ${r.unit}.`:''} ${esc(r.calculation)}</p><button class="small" data-med="${esc(d)}" data-group="${esc(g)}">Open medication entry</button></div>`;}).join('')}</details>`).join('')}<details class="ref-section"><summary>Source documents &amp; app behavior</summary><p>${VERSION}. Embedded summaries and calculations work offline. Source links require internet.</p>${sources.map(([n,url])=>`<p><a href="${url}" target="_blank" rel="noopener">${esc(n)}</a></p>`).join('')}<p>Application files are cached for offline use. The current run, team roster and display preference are saved in IndexedDB on this device. No run data is sent to a server. Clearing browser data removes the local copy. This does not prevent identifiers being typed into free-text fields; keep entries non-identifying.</p><p>Timers use this device’s clock. Keep the screen awake: browser backgrounding may delay visual reminders. Reminders never document an action automatically.</p></details>`;}

function currentRhythmPrompt(){if(clockAlert||storageConflict)return null;return rhythmPrompt(state.run.Mode,effective(),state.end);}
function lifepakHTML(therapy){const steps=lifepakSteps(therapy);return steps.length?`<details class="lifepak-guide"><summary>LIFEPAK 15 · ${esc(therapy)}</summary><ol>${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol><a href="${sources[10][1]}" target="_blank" rel="noopener">Device instructions (online)</a></details>`:'';}
function algorithmHTML(){const p=currentRhythmPrompt();if(!p)return '';const e=p.event;return `<section class="algorithm-prompt" aria-label="Algorithmic prompt"><div class="algorithm-heading"><strong>2025 AHA · ${esc(state.run.Mode)} · LIFEPAK 15</strong><small>Based on ${esc(eventTitle(e))} · ${clock(e.t)}</small></div><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p>${lifepakHTML(p.therapy||p.deviceTherapy)}${p.assess?`<div class="algorithm-choices"><button data-stability="unstable" data-assessment="${esc(e.id)}">Pulse present · unstable from rhythm</button><button data-stability="stable" data-assessment="${esc(e.id)}">Pulse present · stable</button><button data-stability="absent" data-assessment="${esc(e.id)}">Pulse absent</button><button data-stability="uncertain" data-assessment="${esc(e.id)}">Pulse present · cause uncertain</button></div>`:''}<div class="algorithm-actions"><button data-algorithm="reassess">Reassess rhythm / pulse</button>${p.therapy?`<button data-algorithm="electrical">Document ${p.therapy==='Defibrillation'?'defibrillation':'cardioversion'}</button>`:''}<a href="${sources[p.source][1]}" target="_blank" rel="noopener">AHA source (online)</a></div><small>Clinician reference · confirm current findings and device/local protocol. Treatment is logged only when you document it.</small></section>`;}
function recordPromptAssessment(id,choice){if(!canRecord())return;const p=currentRhythmPrompt();if(!p?.assess||p.event.id!==id)return;const opts={unstable:['Present','Compromise attributable to arrhythmia'],stable:['Present','Stable'],absent:['Absent','Unknown'],uncertain:['Present','Uncertain cause']};if(!opts[choice])return;const [Pulse,condition]=opts[choice];recordFast('Rhythm & pulse',{Rhythm:p.event.data.Rhythm,Pulse,'Hemodynamic condition':condition,'Prompt basis':'Current bedside assessment confirmed'});}
function wireAlgorithm(){document.querySelectorAll('[data-stability]').forEach(b=>b.onclick=()=>recordPromptAssessment(b.dataset.assessment,b.dataset.stability));document.querySelectorAll('[data-algorithm]').forEach(b=>b.onclick=()=>{if(b.dataset.algorithm==='reassess')return openFastPicker('rhythm');const p=currentRhythmPrompt();if(!p?.therapy)return;openForm('Electrical therapy',{Therapy:p.therapy,Rhythm:p.event.data.Rhythm,Pulse:p.event.data.Pulse||'Unknown','Device adult maximum (J)':360,'Shock number':p.repeat?'':1,'Energy actually delivered (J)':'',Synchronization:p.therapy==='Synchronized cardioversion'?'Not confirmed':'Not applicable','Indication / device details':`Reference displayed: ${p.title}. Document actual delivered settings.`});});}
function refreshAlgorithm(){const target=$('#algorithm-panel');if(!target)return;const html=algorithmHTML();if(target._promptHTML===html)return;target._promptHTML=html;target.innerHTML=html;wireAlgorithm();}


function flowEntryHTML(type,continuous=false){
 const draft=type==='Run details'?{...state.run,...state.flowDrafts?.[type]}:state.flowDrafts?.[type]||{},defs=(fields[type]||[]).map(d=>({...d,...(d.type==='select'&&!['Primary survey','Run details','Handoff / closure'].includes(type)?{options:['',...d.options.filter(x=>x!=='')]}:{})})),latest=effective().filter(e=>e.type===type||(type==='Run details'&&e.type==='Run details updated')).at(-1),closed=!!state.end&&type!=='Debrief';
 const label={'Patient history':'History','Primary survey':'Primary survey (ABCDE)','Clinical reassessment':'Reassessment','Lab / investigation':'Test / result','Clinical problem':'Clinical problem','Airway & breathing':'Airway / respiratory care','Vascular access / procedure':'Access / procedure','Management plan':'Management plan','Note':'Clinical note','Run details':'Encounter details','Handoff / closure':'Disposition / handoff','Debrief':'Debrief'}[type]||type;
 const field=d=>recordFieldHTML(d,draft[d.label],draft);
 let body='';
 if(type==='Primary survey'){
  body='<div class="flow-primary-rows">'+defs.filter(d=>d.type==='select').map(d=>{
   const val=draft[d.label]||d.options[0];return '<section class="flow-primary-row"><strong><span class="survey-initial" aria-hidden="true">'+esc(d.label[0])+'</span>'+esc(d.label)+'</strong><input type="hidden" name="'+esc(d.label)+'" value="'+esc(val)+'"><div class="flow-primary-options" role="group" aria-label="'+esc(d.label)+'">'+d.options.map(v=>'<button type="button" data-flow-choice="'+esc(d.label)+'" data-flow-value="'+esc(v)+'" aria-pressed="'+(v===val)+'" '+(closed?'disabled':'')+'>'+esc(v)+'</button>').join('')+'</div></section>';
  }).join('')+'</div><div class="form-grid">'+defs.filter(d=>d.type!=='select').map(field).join('')+'</div>';
 }else body='<div class="form-grid">'+defs.map(field).join('')+'</div>';
 if(type==='Handoff / closure')body='<button type="button" data-action="county-facility">Browse SNHD destinations</button>'+body;
 const summary=latest?'Last recorded '+clock(latest.t):'Not recorded';
 const form='<form class="flow-inline-form" data-flow-form="'+esc(type)+'" autocomplete="off" novalidate><fieldset '+(closed?'disabled':'')+'>'+body+(!['Run details','Debrief'].includes(type)?linkedRecordsHTML({records:effective(),links:draft['Linked records'],clock}):'')+'<div class="flow-entry-actions"><span data-flow-error role="alert"></span><small data-draft-save-state>'+ (state.flowDrafts?.[type]?'Draft saved':'New entry')+'</small><button class="primary" type="submit">'+esc(type==='Run details'?'Save encounter details':type==='Handoff / closure'?'Record disposition':'Record '+label.toLowerCase())+'</button></div></fieldset></form>';
 return continuous?'<section class="flow-entry continuous-entry" data-flow-entry="'+esc(type)+'" data-continuous="true"><div class="continuous-entry-head"><h2>'+esc(label)+'</h2><small data-entry-status="'+(latest?'recorded':'empty')+'">'+esc(summary)+'</small><small class="entry-draft" hidden></small>'+(latest&&type!=='Run details'?'<button type="button" data-action="edit-event" data-kind="'+esc(latest.id)+'">Open recorded '+esc(label.toLowerCase())+'</button>':'')+'</div>'+form+'</section>':'<details class="flow-entry" data-flow-entry="'+esc(type)+'" '+(flowOpen.has(type)?'open':'')+'><summary><span>'+esc(label)+'</span><small>'+esc(summary)+'</small></summary>'+form+'</details>';
}
function flowAssessmentIntroHTML(){
 return '<div class="flow-intake">'+flowEntryHTML('Patient history')+flowEntryHTML('Primary survey')+'</div>';
}
function assessmentSheetHTML(){
 return '<div class="sheet-heading"><div><h1>Workup</h1><p>Record each completed section.</p></div></div><div class="sheet-jumps" role="navigation" aria-label="Workup sections"><a href="#sheet-primary">ABCDE</a><a href="#sheet-history">History</a><a href="#sheet-exam">Focused exam</a><a href="#sheet-body">Body</a><a href="#sheet-test">Tests</a><a href="#sheet-problem">Differentials</a></div>'+differentialSummaryMountHTML()+'<div id="sheet-primary">'+flowEntryHTML('Primary survey',true)+'</div><div id="sheet-history">'+flowEntryHTML('Patient history',true)+'</div><section class="sheet-card" id="sheet-exam"><div class="continuous-entry-head"><h2>Focused exam</h2></div>'+diagnosticsHTML({ui:state.diagnosticsUi,mode:state.run.Mode,vitals:assessmentVitals()})+'</section><section class="sheet-card" id="sheet-body">'+physicalAssessmentHTML()+'</section><div id="sheet-test">'+flowEntryHTML('Lab / investigation',true)+'</div><div id="sheet-problem">'+flowEntryHTML('Clinical problem',true)+'<section class="sheet-card" aria-label="Recorded differentials"><h3>Recorded differentials</h3>'+clinicalProblemListHTML(effective(),clock)+'</section></div>';
}
function treatmentWorksheets(){return effective().filter(e=>['Treatment worksheet','Operations worksheet'].includes(e.type));}
function currentTreatmentWorksheet(id=state.activeTreatmentSheet){return treatmentWorksheets().find(e=>e.id===id);}
function worksheetSaveState(id=state.activeTreatmentSheet){
 if(storageConflict)return saveMessage;
 if(!sessionStore)return 'Needs attention · local saving unavailable';
 if(worksheetErrors.has(id))return 'Needs attention · draft saved';
 if(savePending)return 'Saving…';
 if(state.worksheetDrafts?.[id])return 'Draft saved';
 return 'Recorded';
}
function updateWorksheetSaveState(){
 const status=$('.worksheet-save-state');if(status)status.textContent=worksheetSaveState();
 const error=$('[data-worksheet-error]');if(error)error.textContent=worksheetErrors.get(state.activeTreatmentSheet)?.message||'';const form=$('#treatment-worksheet-form');if(form)updateTreatmentWorksheetControls(form,{issues:worksheetErrors.get(state.activeTreatmentSheet)?.issues||{}});
}
function flushTreatmentDraft(id=state.activeTreatmentSheet){
 const patch=state.worksheetDrafts?.[id];if(!patch)return true;
 if(!storageReady||storageConflict){updateWorksheetSaveState();return false;}
 const event=currentTreatmentWorksheet(id);if(!event){delete state.worksheetDrafts[id];worksheetErrors.delete(id);autosave();return true;}
 try{
  const replacement=normalizeTreatmentWorksheet(event.data.Worksheet,patch,event.data);
  if(JSON.stringify(replacement)!==JSON.stringify(event.data))append('Correction',{'Original event':event.type,Reason:'Live worksheet update','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,replacement,correctedTime:event.t,voided:false},false);
  delete state.worksheetDrafts[id];worksheetErrors.delete(id);autosave();refreshTouchChrome();updateWorksheetSaveState();return true;
 }catch(error){worksheetErrors.set(id,error);autosave();updateWorksheetSaveState();return false;}
}
function flushTreatmentDrafts(){
 if(worksheetSaveTimer!==null){clearTimeout(worksheetSaveTimer);worksheetSaveTimer=null;}
 let valid=true;for(const id of Object.keys(state.worksheetDrafts||{}))if(!flushTreatmentDraft(id))valid=false;return valid;
}
function captureTreatmentDraft(id,values){
 const event=currentTreatmentWorksheet(id);if(!event||event.data['Worksheet status']==='Completed')return false;
 state.worksheetDrafts={...state.worksheetDrafts,[id]:{...values}};worksheetErrors.delete(id);
 if(worksheetSaveTimer!==null)clearTimeout(worksheetSaveTimer);
 worksheetSaveTimer=setTimeout(()=>{worksheetSaveTimer=null;flushTreatmentDraft(id);},600);
 autosave();updateWorksheetSaveState();return true;
}
function openTreatmentSheet(id,{view}={}){
 const event=currentTreatmentWorksheet(id);if(!event)return false;
 if(['Management','Operations'].includes(state.tab)&&state.activeTreatmentSheet&&$('#treatment-worksheet-form'))worksheetPositions.set(state.activeTreatmentSheet,window.scrollY);
 const sameSheet=state.activeTreatmentSheet===id,nextView=view||(sameSheet?state.treatmentSheetView:'quick')||'quick',viewChanged=nextView!==state.treatmentSheetView;
 flushTreatmentDrafts();flushRecordDrafts();state.activeTreatmentSheet=id;state.treatmentSheetView=nextView==='full'?'full':'quick';state.activeRecordId='';state.tab=event.type==='Operations worksheet'?'Operations':'Management';railSection='';render();
 window.scrollTo(0,viewChanged?0:worksheetPositions.get(id)||0);const heading=$('.worksheet-head h1');if(heading){heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}return event;
}
function startTreatmentSheet(kind,forceNew=false,{seed={}}={}){
 if(!clinicalWorksheetTypes.includes(kind))return false;
 const previous=treatmentWorksheets().filter(e=>e.data.Worksheet===kind&&e.data['Worksheet status']!=='Completed').at(-1);
 if(previous&&!forceNew)return openTreatmentSheet(previous.id,{view:'quick'});
 if(!canRecord())return false;
 const now=Date.now(),key='worksheet:'+kind;if(forceNew&&now-(quickTaps.get(key)||0)<700)return false;
 flushTreatmentDrafts();quickTaps.set(key,now);
 const member=state.team.find(m=>m.id===state.activeActor);
 const data=initializeTreatmentWorksheetRows(kind,normalizeTreatmentWorksheet(kind,seed, {'Worksheet created by':member?.name||'Unassigned','Documenter ID':member?.id||'','Recorder initials':state.run['Recorder initials']}),{id:crypto.randomUUID()});
 const event=append(operationsWorksheetTypes.includes(kind)?'Operations worksheet':'Treatment worksheet',data,now,{},false);state.quickEvent=event.id;requestWake();openTreatmentSheet(event.id,{view:'quick'});return event;
}
function setTreatmentWorksheetStatus(status){
 if(!['In progress','Completed'].includes(status)||!storageReady||storageConflict)return false;
 const id=state.activeTreatmentSheet;if(!flushTreatmentDraft(id)){toast('Review the worksheet field before completing documentation.');$('[data-worksheet-error]')?.scrollIntoView({block:'center'});return false;}
 const event=currentTreatmentWorksheet(id);if(!event)return false;
 if(event.data['Worksheet status']===status)return true;
 const replacement=normalizeTreatmentWorksheet(event.data.Worksheet,{'Worksheet status':status},event.data);
 append('Correction',{'Original event':event.type,Reason:status==='Completed'?'Worksheet documentation completed':'Worksheet documentation reopened','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,replacement,correctedTime:event.t,voided:false},false);
 render();toast(status==='Completed'?'Documentation completed':'Worksheet reopened for live editing');return true;
}
function removeTreatmentSheet(id=state.activeTreatmentSheet){
 const event=currentTreatmentWorksheet(id);if(!event||!storageReady||storageConflict)return false;
 if(!confirm('Remove this '+event.data.Worksheet.toLowerCase()+' worksheet from the timeline? Its original record and edit history remain in the PDF audit.'))return false;
 flushTreatmentDraft(id);const latest=currentTreatmentWorksheet(id);
 append('Correction',{'Original event':event.type,Reason:'Worksheet removed by recorder','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,replacement:latest.data,correctedTime:latest.t,voided:true},false);
 delete state.worksheetDrafts[id];worksheetErrors.delete(id);worksheetPositions.delete(id);state.activeTreatmentSheet='';state.tab=event.type==='Operations worksheet'?'Operations':'Management';render();toast('Worksheet removed · original retained in audit');return true;
}
function wireTreatmentWorksheet(){
 const form=$('#treatment-worksheet-form');if(!form)return;const id=state.activeTreatmentSheet;
 const capture=()=>{captureTreatmentDraft(id,readTreatmentWorksheetForm(form));updateTreatmentWorksheetControls(form);};
 form.oninput=capture;form.onchange=capture;form.onsubmit=e=>{e.preventDefault();capture();flushTreatmentDraft(id);};
 form.addEventListener('focusout',()=>flushTreatmentDraft(id));wireTreatmentChoiceControls(form);wireProcedureMedicationSearch(form);wireECGLeadPickers(form);updateWorksheetSaveState();
}
function treatmentSheetHTML(){
 const event=currentTreatmentWorksheet(),operations=state.tab==='Operations';if(event&&operations===(event.type==='Operations worksheet')){const data={...event.data,...state.worksheetDrafts?.[event.id]},records=effective(),patient=currentMedicationWeight();return treatmentWorksheetHTML({kind:event.data.Worksheet,event,data,view:state.treatmentSheetView||'quick',saveState:worksheetSaveState(event.id),clock,records,issues:worksheetErrors.get(event.id)?.issues||{},medicationsHTML:operations?'':procedureMedicationsHTML({kind:event.data.Worksheet,worksheetId:event.id,records,linkedIds:data['Linked records'],completed:data['Worksheet status']==='Completed',closed:!!state.end,clock,weight:patient.weight,basis:patient.basis,compact:state.treatmentSheetView!=='full',pendingName:state.pendingProcedureMedication?.worksheetId===event.id?state.pendingProcedureMedication.name:''})});}
 if(operations)return operationsHubHTML({worksheets:treatmentWorksheets().filter(event=>event.type==='Operations worksheet'),clock,closed:!!state.end,extraOptions:policyQuickOptions});
 const legacy=['Airway & breathing','Vascular access / procedure','Management plan','Note'].filter(type=>Object.keys(state.flowDrafts?.[type]||{}).length);
 return treatmentHubHTML({worksheets:treatmentWorksheets(),clock,closed:!!state.end})+(legacy.length?'<section class="sheet-card legacy-treatment-drafts"><h2>Saved drafts from the previous layout</h2><p class="muted">These unfinished drafts are still available. Record each one when ready.</p>'+legacy.map(type=>flowEntryHTML(type,true)).join('')+'</section>':'');
}
function startPolicyWorksheet(kind,sourceId=''){
 if(![POLICY_VARIANCE,CONTROLLED_RECONCILIATION].includes(kind)||!canRecord())return false;
 const form=$('#treatment-worksheet-form');if(form&&state.activeTreatmentSheet)captureTreatmentDraft(state.activeTreatmentSheet,readTreatmentWorksheetForm(form));
 flushTreatmentDrafts();flushRecordDrafts();
 const source=effective().find(event=>event.id===sourceId);
 const existing=source&&treatmentWorksheets().filter(event=>event.type==='Operations worksheet'&&event.data.Worksheet===kind&&event.data['Worksheet status']!=='Completed'&&event.data['Linked records']?.includes(source.id)).at(-1);
 if(existing)return openTreatmentSheet(existing.id,{view:'quick'});
 return startTreatmentSheet(kind,Boolean(source),{seed:policyContextSeed(source,state.run)});
}
function startProcedureMedication(name,worksheetId=state.activeTreatmentSheet){
 if(!canRecord())return false;
 const worksheet=currentTreatmentWorksheet(worksheetId);if(!worksheet||worksheet.data['Worksheet status']==='Completed'){toast('Reopen the treatment worksheet to add medications.');return false;}
 const view=(state.pendingProcedureMedication?.worksheetId===worksheet.id?state.pendingProcedureMedication.view:state.treatmentSheetView)==='full'?'full':'quick';
 procedureMedicationRecordSeed(name,worksheet.id);
 const form=$('#treatment-worksheet-form');if(form?.dataset.worksheetId===worksheet.id)captureTreatmentDraft(worksheet.id,readTreatmentWorksheetForm(form));flushTreatmentDrafts();
 const {weight,basis}=currentMedicationWeight();
 if(!medicationWeightValid(weight,basis)){state.pendingProcedureMedication={worksheetId:worksheet.id,name,view};state.activeTreatmentSheet=worksheet.id;autosave();navigateWorkspace('Patient weight');toast('Enter weight and its basis, then continue '+(name||'the medication')+'.');$('#patient-weight-kg')?.focus();return false;}
 const medication=recordMedicationCard(name,{worksheetId:worksheet.id});if(!medication)return false;
 const latest=currentTreatmentWorksheet(worksheet.id),data={...latest.data,...state.worksheetDrafts?.[worksheet.id]};
 captureTreatmentDraft(worksheet.id,{...data,'Linked records':[...new Set([...(data['Linked records']||[]),medication.id])]});flushTreatmentDraft(worksheet.id);
 state.pendingProcedureMedication=null;state.activeTreatmentSheet=worksheet.id;
 if(view==='full'){state.procedureMedicationReturn={worksheetId:worksheet.id,recordId:medication.id,view};openRecord(medication.id);}
 else{state.procedureMedicationReturn=null;openTreatmentSheet(worksheet.id,{view:'quick'});}
 return medication;
}
function linkProcedureMedication(id,worksheetId=state.activeTreatmentSheet){
 if(!canRecord())return false;
 const worksheet=currentTreatmentWorksheet(worksheetId),medication=effective().find(record=>record.id===id&&record.type==='Medication');
 if(!worksheet||!medication||worksheet.data['Worksheet status']==='Completed')return false;
 const form=$('#treatment-worksheet-form'),data={...worksheet.data,...state.worksheetDrafts?.[worksheet.id],...(form?.dataset.worksheetId===worksheet.id?readTreatmentWorksheetForm(form):{})};
 const links=toggleProcedureMedicationLink(data['Linked records'],id),selected=links.includes(id),recordLinks=[...new Set(medication.data['Linked records']||[])],nextRecordLinks=selected?[...new Set([...recordLinks,worksheet.id])]:recordLinks.filter(value=>value!==worksheet.id);
 captureTreatmentDraft(worksheet.id,{...data,'Linked records':links});flushTreatmentDraft(worksheet.id);
 if(JSON.stringify(recordLinks)!==JSON.stringify(nextRecordLinks))append('Correction',{'Original event':'Medication',Reason:'Treatment worksheet link updated','Recorder initials':state.run['Recorder initials']},Date.now(),{target:id,replacement:{...medication.data,'Linked records':nextRecordLinks},correctedTime:medication.t,voided:false},false);
 if(state.eventDrafts?.[id]){const draft=state.eventDrafts[id],draftLinks=[...new Set(draft['Linked records']||medication.data['Linked records']||[])];state.eventDrafts[id]={...draft,'Linked records':selected?[...new Set([...draftLinks,worksheet.id])]:draftLinks.filter(value=>value!==worksheet.id)};}
 autosave();render();return true;
}
function openProcedureMedication(id,worksheetId=state.activeTreatmentSheet){
 const worksheet=currentTreatmentWorksheet(worksheetId),medication=effective().find(record=>record.id===id&&record.type==='Medication');if(!worksheet||!medication)return false;
 state.procedureMedicationReturn={worksheetId:worksheet.id,recordId:id,view:state.treatmentSheetView==='full'?'full':'quick'};state.activeTreatmentSheet=worksheet.id;openRecord(id);return true;
}
function differentialViewState(){
 const session=normalizeDifferentialSession(state.differentialUi),events=effective();
 const result=deriveDifferentials({events,run:state.run,draftAssessment:session.assessment,priors:session.priors,contexts:session.contexts});
 return {assessment:session.assessment||result.evidence.recordedAssessment,result,settings:{priors:session.priors,contexts:session.contexts},closed:!!state.end,locked:storageConflict||!storageReady,clock};
}
function differentialSummaryMountHTML(){return '<div data-live-differential-summary>'+differentialSummaryHTML({result:differentialViewState().result})+'</div>';}
function refreshDifferentialPanel(){
 differentialController?.refresh?.();
 const mounts=document.querySelectorAll('[data-live-differential-summary]');if(!mounts.length)return;
 const html=differentialSummaryHTML({result:differentialViewState().result});for(const mount of mounts){mount.innerHTML=html;mount.querySelector('[data-action="assessment-page"]')?.addEventListener('click',()=>openAssessmentPage('differential'));}
}
function recordDifferentialFindings(){
 if(!canRecord())return false;
 const current=differentialViewState();if(!current.result.evidence.hasDraft){toast('Current observations are already recorded.');return false;}
 append('Diagnostic assessment',differentialFindingSeed(current.assessment),Date.now(),{},false);
 state.differentialUi={...normalizeDifferentialSession(state.differentialUi),assessment:null};
 autosave();refreshTouchChrome();toast('Findings recorded · differential updated');return true;
}
function addSuggestedDifferential(id){
 if(!canRecord())return false;
 const current=differentialViewState(),candidate=current.result.candidates.find(item=>item.id===id);if(!candidate)return false;
 const existing=effective().filter(event=>event.type==='Clinical problem'&&String(event.data['Problem / working differential']||'').trim().toLowerCase()===candidate.title.toLowerCase()).at(-1);
 if(existing){openRecord(existing.id);return true;}
 const seed=differentialProblemSeed(candidate,current.result);
 const event=append('Clinical problem',seed,Date.now(),{},false);openRecord(event.id);toast('Added as under evaluation · review and edit the reasoning');return true;
}
function wireLiveDifferential(){
 differentialController=wireDifferentialWorkspace($('#tab-content'),{getState:differentialViewState,onAssessmentChange:assessment=>{if(state.end||storageConflict||!storageReady)return;state.differentialUi={...normalizeDifferentialSession(state.differentialUi),assessment:normalizeDifferentialAssessment(assessment)};autosave();},onSettingsChange:settings=>{if(state.end||storageConflict||!storageReady)return;state.differentialUi=normalizeDifferentialSession({...state.differentialUi,...settings});autosave();},onAdd:addSuggestedDifferential,onRecord:recordDifferentialFindings,onOpenSource:id=>openRecord(id)});
}
function assessmentNavigationHTML(active){
 const pages=[{id:'differential',label:'Findings & differential'},{id:'vitals',label:'Vitals'},...assessmentTools,{id:'reassessment',label:'Reassessment'},{id:'trends',label:'Trends'}];
 return '<div class="sheet-heading"><div><h1>Assessment</h1></div></div><nav class="assessment-tabs assessment-page-tabs" aria-label="Assessment pages">'+pages.map(page=>'<button type="button" data-action="assessment-page" data-kind="'+esc(page.id)+'" '+(active===page.id?'aria-current="page"':'')+'>'+esc(page.label)+'</button>').join('')+'</nav>';
}
function currentAssessmentRecord(toolId=state.assessmentPage){
 const tool=assessmentTools.find(tool=>tool.id===toolId);return tool?effective().find(event=>event.id===state.activeRecordId&&event.type===tool.eventType)||null:null;
}
function assessmentWorkspaceHTML(){
 const tool=assessmentTools.find(tool=>tool.id===state.assessmentPage),page=tool?.id||(['differential','trends'].includes(state.assessmentPage)?state.assessmentPage:'vitals');
 const navigation=assessmentNavigationHTML(page)+(page==='differential'?'':differentialSummaryMountHTML());
 if(page==='differential')return navigation+'<div id="sheet-assessment-differential">'+differentialWorkspaceHTML(differentialViewState())+'</div>';
 if(page==='vitals')return navigation+'<div id="sheet-vitals">'+vitalsHTML()+'</div>';
 if(page==='trends')return navigation+'<section class="cw-panel cw-serial" id="sheet-vital-trends">'+vitalTrendsHTML({events:effective(),...state.trendsUi,clock})+serialVitalsHTML(effective(),clock)+'</section>';
 const entry=currentAssessmentRecord(tool.id),values=entry?{...entry.data,...state.eventDrafts?.[entry.id]}:state.flowDrafts?.[tool.eventType]||{};
 const prior=effective().filter(event=>event.type===tool.eventType&&event.id!==entry?.id).slice(-3).reverse();
 const history=prior.length?'<section class="sheet-card assessment-previous"><h2>Previous '+esc(tool.label)+' assessments</h2>'+prior.map(event=>'<article><div><strong>'+esc(timelineEventSummary(event)||tool.label)+'</strong><small>Recorded '+esc(clock(event.t))+(event.data['Assessment time']?' · assessed '+esc(String(event.data['Assessment time']).replace('T',' ')):' · assessment time not recorded')+'</small></div><button type="button" data-action="edit-event" data-kind="'+esc(event.id)+'">Open recorded '+esc(tool.label)+'</button></article>').join('')+'</section>':'';
 return navigation+'<div id="sheet-assessment-'+esc(tool.id)+'">'+assessmentToolHTML({toolId:tool.id,values,entry,records:effective(),clock,closed:!!state.end,mode:entry?.mode||state.run.Mode,saveState:entry?recordDraftState(entry.id):(Object.keys(values).length?'Draft saved':'New assessment'),attribution:performerControl(values['Team member']??entry?.data['Team member ID']??state.activeActor,true)})+'</div>'+history;
}
function openAssessmentPage(page,{fresh=false}={}){
 if(page==='reassessment')return navigateWorkspace('Reassessment','sheet-reassessment');
 if(!['differential','vitals','trends',...assessmentTools.map(tool=>tool.id)].includes(page))return;
 flushTreatmentDrafts();flushRecordDrafts();dictationMount?.stop();
 if(vitalsEdit)state.vitalsAmendment={eventId:vitalsEdit.event.id,draft:vitalsEdit.draft};
 const keepRecord=!fresh&&state.tab==='Vitals'&&state.assessmentPage===page&&currentAssessmentRecord(page);
 if(!keepRecord)state.activeRecordId='';
 if(page==='vitals'&&fresh){if(vitalsEdit)state.eventDrafts[vitalsEdit.event.id]=vitalsEdit.draft;vitalsEdit=null;state.vitalsAmendment=null;}
 state.assessmentPage=page;state.tab='Vitals';railSection=page==='vitals'?'sheet-vitals':page==='trends'?'sheet-vital-trends':'sheet-assessment-'+page;
 render();window.scrollTo(0,0);autosave();
}
function openAssessmentRecord(id){
 const event=effective().find(event=>event.id===id),tool=assessmentToolForType(event?.type);if(!tool)return;
 if(!storageReady||storageConflict){toast(saveMessage);return;}
 flushTreatmentDrafts();flushRecordDrafts();dictationMount?.stop();
 if(vitalsEdit)state.vitalsAmendment={eventId:vitalsEdit.event.id,draft:vitalsEdit.draft};
 state.activeRecordId=id;state.assessmentPage=tool.id;state.timelineUi={...state.timelineUi,selectedId:id};state.tab='Vitals';railSection='sheet-assessment-'+tool.id;
 render();window.scrollTo(0,0);$('#assessment-tool-form h1')?.focus?.({preventScroll:true});
}
function captureAssessmentDraft(toolId,values){
 const tool=assessmentTools.find(tool=>tool.id===toolId);if(!tool)return;
 const entry=currentAssessmentRecord(toolId);
 if(entry)captureRecordDraft(entry.id,values);
 else{state.flowDrafts={...state.flowDrafts,[tool.eventType]:values};autosave();updateDraftSaveStates();}
}
function recordAssessmentTool(toolId,input){
 const tool=assessmentTools.find(tool=>tool.id===toolId);if(!tool)return false;
 const entry=currentAssessmentRecord(toolId);
 if(entry){if(!storageReady||storageConflict||encounterBusy){toast(saveMessage);return false;}captureRecordDraft(entry.id,input);if(!flushRecordDraft(entry.id))return false;closeRecordEditor();toast(tool.label+' amended · original record time retained');return true;}
 if(!canRecord())return false;
 const data=normalizeAssessmentTool(toolId,validateEnteredTimes({...input}));
 const event=append(tool.eventType,data,Date.now(),{},false);delete state.flowDrafts[tool.eventType];state.quickEvent=event.id;
 navigateWorkspace('Timeline');autosave();toast(tool.label+' assessment recorded');return true;
}
function wireAssessmentTool(){
 const form=$('#assessment-tool-form');if(!form)return;const toolId=form.dataset.tool;
 const capture=()=>{const tool=assessmentTools.find(tool=>tool.id===toolId),entry=currentAssessmentRecord(toolId),previous=entry?state.eventDrafts?.[entry.id]||{}:state.flowDrafts?.[tool?.eventType]||{};captureAssessmentDraft(toolId,{...previous,...readRecordForm(form)});updateAssessmentToolControls(form);updateChoiceButtons(form);};
 form.oninput=capture;form.onchange=capture;
 form.addEventListener('focusout',()=>{const entry=currentAssessmentRecord(toolId);if(entry)flushRecordDraft(entry.id);});
 form.onsubmit=event=>{event.preventDefault();capture();try{if(!recordAssessmentTool(toolId,readRecordForm(form))&&form.dataset.recordId&&recordErrors.has(form.dataset.recordId))displayFieldIssues(form,recordErrors.get(form.dataset.recordId),{focus:true});}catch(error){displayFieldIssues(form,error,{focus:true});}};
 updateAssessmentToolControls(form);const entry=currentAssessmentRecord(toolId);if(entry&&recordErrors.has(entry.id))displayFieldIssues(form,recordErrors.get(entry.id));
}
function wireAssessmentPageTabs(){
 const nav=$('.assessment-page-tabs'),active=nav?.querySelector('[aria-current="page"]');if(!active)return;
 if(!active.offsetWidth)return;
 const bar=nav.getBoundingClientRect(),item=active.getBoundingClientRect();
 if(item.left<bar.left)nav.scrollLeft+=item.left-bar.left;
 else if(item.right>bar.right)nav.scrollLeft+=item.right-bar.right;
}
function reassessmentSheetHTML(){
 return assessmentNavigationHTML('reassessment')+differentialSummaryMountHTML()+'<div id="sheet-reassessment">'+flowEntryHTML('Clinical reassessment',true)+'</div><section class="sheet-card" id="sheet-recheck-trends"><h2>Serial vital sets</h2>'+serialVitalsHTML(effective(),clock)+'</section>';
}
function timelineHTML(){
 const ev=effective(),items=unfinishedItems(state,ev),ids=new Set(items.map(item=>item.eventId).filter(Boolean));
 return '<div class="sheet-heading"><div><h1>Timeline</h1>'+(ev.length?'<p>'+ev.length+' recorded '+(ev.length===1?'event':'events')+' · newest first</p>':'')+'</div><div class="sheet-heading-actions">'+(items.length?'<button data-tab="Finish details">'+items.length+' unfinished</button>':'')+'<button data-tab="Encounter record">Record / export</button></div></div>'+agencyButton('practice')+timelineControlsHTML({events:ev,...state.timelineUi,closed:!!state.end,isUnfinished:e=>ids.has(e.id)})+'<div class="timeline-main"><div class="log-content">'+listHTML()+'</div></div>';
}

function showInlineMedication(title,html,submit){
 const mount=$('#med-sheet-mount');if(!mount)return;
 const scoped=html.replace(/id="(calculator-order-reference|dose-reference|med-totals|volume-reference)"/g,(_,id)=>'id="med-inline-'+id+'"');
 mount.innerHTML='<form id="med-entry-form" autocomplete="off"><div class="sheet-heading"><div><h1>Medication / fluid</h1><p>Record now, complete missing details later.</p></div><button type="button" data-tab="Patient weight">Library / weight</button></div>'+scoped+'<div id="med-sheet-error" role="alert"></div><div class="sheet-save"><div><small>Weight and basis required. Other fields optional.</small></div><button class="primary" type="submit">'+esc(submit)+'</button></div></form>';
}
function pendingRecordsHTML(){
 const pending=unfinishedItems(state,effective());
 return '<p class="muted">Saved drafts, incomplete records and outstanding investigation results.</p>'+(pending.length?'<div class="unfinished-list">'+pending.map(item=>`<article class="unfinished-row ${item.acknowledged?'unfinished-acknowledged':''}"><div><h3>${esc(item.title)}</h3><p class="unfinished-reason">${esc(item.reason)}</p>${item.time?'<time>Recorded '+esc(clock(item.time))+'</time>':''}${item.acknowledged?'<p>Left incomplete: '+esc(item.acknowledgementReason)+'</p>':''}</div><div class="secondary-actions"><button type="button" data-action="open-unfinished" data-kind="${esc(item.id)}">Continue</button>${item.acknowledged?'':`<button type="button" data-action="acknowledge-unfinished" data-kind="${esc(item.id)}">Leave incomplete…</button>`}</div></article>`).join('')+'</div>':'<p>No unfinished work.</p>');
}
function continueUnfinished(id){
 const item=unfinishedItems(state,effective()).find(item=>item.id===id);if(!item)return;
 if($('#dialog')?.open){$('#dialog').close();modalContext=null;}
 if(item.action==='open-modal-draft'){openForm(item.formType);return;}
 if(item.eventId){openRecord(item.eventId);const form=$('#record-editor-form')||$('#vitals-form')||$('#assessment-tool-form');if(form){const target=[...form.querySelectorAll('[name]')].find(el=>item.reason.toLowerCase().includes(el.name.toLowerCase())&&(!el.value||['Not entered','Not recorded'].includes(el.value)));if(target)focusField(form,target.name);}return;}
 if(item.action==='open-differential-draft'){openAssessmentPage('differential');return;}
 if(item.action==='open-assessment-draft'){openAssessmentPage(item.toolId,{fresh:true});return;}
 if(item.action==='new-vitals'){state.assessmentPage='vitals';if(vitalsEdit)state.eventDrafts[vitalsEdit.event.id]=vitalsEdit.draft;vitalsEdit=null;state.vitalsAmendment=null;}
 navigateWorkspace(item.tab||'Encounter record',item.section||'');
}
function acknowledgeItem(id){
 const item=unfinishedItems(state).find(item=>item.id===id);if(!item)return;
 showDialog('Leave documentation incomplete',`<p><strong>${esc(item.title)}</strong></p><p>${esc(item.reason)}</p>${inputField(area('Reason left incomplete'),'')}`,'Save acknowledgement');$('#entry-form .performer-control')?.remove();
 $('#entry-form').onsubmit=e=>{e.preventDefault();try{state.unfinishedAcknowledgements=acknowledgeUnfinished(state,id,formData()['Reason left incomplete']);$('#dialog').close();modalContext=null;render();}catch(error){fail(error);}};
}
function reviewUnfinished(purpose){
 const items=unfinishedItems(state).filter(item=>!item.acknowledged&&!(purpose==='close'&&['flow:Handoff / closure','modal:Handoff / closure'].includes(item.id)));
 if(!items.length)return Promise.resolve(true);
 return new Promise(resolve=>{
  showDialog('Review unfinished work',`<p>${purpose==='close'?'Closing':'Exporting'} will preserve the current documentation. ${storageConflict||!sessionStore?'Local saving is unavailable. Download an editable backup to keep the drafts currently in memory.':'Unrecorded drafts remain saved for later.'}</p><div class="unfinished-list">${items.map(item=>`<div class="unfinished-row"><div><strong>${esc(item.title)}</strong><p>${esc(item.reason)}</p></div><button type="button" data-review-item="${esc(item.id)}">Continue this item</button></div>`).join('')}</div><label class="check"><input name="Acknowledge incomplete" type="checkbox" required> Continue with these items unfinished</label>${inputField(area('Reason left incomplete'),'')}`,'Continue '+(purpose==='close'?'closing':'export'));
  const dialog=$('#dialog'),form=$('#entry-form');form.querySelector('.performer-control')?.remove();
  const cancel=()=>{dialog.close();modalContext=null;resolve(false);};form.querySelectorAll('[data-close]').forEach(b=>b.onclick=cancel);dialog.oncancel=e=>{e.preventDefault();cancel();};
  form.querySelectorAll('[data-review-item]').forEach(button=>button.onclick=()=>{cancel();continueUnfinished(button.dataset.reviewItem);});
  form.onsubmit=e=>{e.preventDefault();try{const data=formData();if(!data['Acknowledge incomplete'])return;const reason=String(data['Reason left incomplete']||'').trim();if(!reason)throw Error('Enter why these items are being left incomplete.');for(const item of items)state.unfinishedAcknowledgements=acknowledgeUnfinished(state,item.id,reason);autosave();dialog.close();modalContext=null;resolve(true);}catch(error){fail(error);}};
 });
}
function handoffFieldText(field){
 const records=effective();
 if(field.label==='Linked records'&&Array.isArray(field.value))return field.value.map(id=>{const record=records.find(event=>event.id===id);return record?timelineEventLabel(record)+' · recorded '+clock(record.t):'Source no longer on the clinical timeline';}).join('; ');
 const clean=value=>Array.isArray(value)?value.map(clean).filter(item=>!(item&&typeof item==='object'&&!Object.keys(item).length)):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([key])=>!['id','Team member ID','Team color'].includes(key)&&!key.startsWith('_')).map(([key,v])=>[key,clean(v)])):value;
 return formatRecordValue(clean(field.value));
}
function handoffText(summary){return summary.sections.map(section=>section.title+'\n'+section.items.map(item=>item.label+' · recorded '+clock(item.time)+'\n'+item.fields.map(field=>{const value=handoffFieldText(field);return value?field.label+': '+value:'';}).filter(Boolean).join('\n')).join('\n\n')).join('\n\n')+(summary.unfinished.length?'\n\nUnresolved documentation\n'+summary.unfinished.map(item=>item.title+': '+item.reason).join('\n'):'');}
function handoffSummaryHTML(){
 const summary=buildHandoffSummary(state,effective());
 return `<section class="sheet-card handoff-summary" id="sheet-handoff-summary"><div class="sheet-heading"><div><h2>Handoff</h2><p>Documented facts with links to the original records.</p></div><button type="button" data-action="export-handoff">Handoff PDF</button></div>${summary.sections.length?summary.sections.map(section=>`<details class="handoff-section"><summary>${esc(section.title)} · ${section.items.length}</summary>${section.items.map(item=>`<article><button type="button" class="handoff-source" data-action="open-linked-record" data-kind="${esc(item.sourceId)}">${esc(item.label)} · ${esc(item.timeLabel||'Recorded')} ${esc(clock(item.time))}</button><dl>${item.fields.filter(field=>handoffFieldText(field)).map(field=>`<dt>${esc(field.label)}</dt><dd>${esc(handoffFieldText(field))}</dd>`).join('')}</dl></article>`).join('')}</details>`).join(''):'<p>No clinical records available yet.</p>'}${summary.unfinished.length?`<p class="notice">${summary.unfinished.length} item${summary.unfinished.length===1?'':'s'} remain unfinished. <button type="button" data-tab="Finish details">Review</button></p>`:''}<button type="button" data-action="prepare-handoff">Use summary as an editable draft</button><form id="handoff-summary-form"><label class="field wide"><span>Handoff wording</span><textarea name="Handoff wording" rows="7" maxlength="30000" placeholder="Prepare the recorded summary above, or enter your handoff wording.">${esc(state.handoffDraft||'')}</textarea></label><label class="check"><input name="Reviewed" type="checkbox" required> I reviewed this handoff wording</label><div class="sheet-save"><span data-draft-save-state>${state.handoffDraft?'Draft saved':'No handoff draft'}</span><button type="submit" class="primary">Record reviewed handoff</button></div><p data-flow-error role="alert"></p></form></section>`;
}
function wireHandoff(){const form=$('#handoff-summary-form');if(!form)return;form.oninput=()=>{state.handoffDraft=form.elements['Handoff wording'].value;autosave();};form.onsubmit=e=>{e.preventDefault();if(!canRecord())return;const text=form.elements['Handoff wording'].value.trim();if(!text){form.querySelector('[data-flow-error]').textContent='Enter and review the handoff wording first.';return;}if(!form.elements.Reviewed.checked)return;state.handoffReviewedAt=Date.now();const sources=buildHandoffSummary(state,effective()).sourceIds;append('Handoff summary',{'Reviewed handoff':text,'Linked records':sources,'Reviewed at':new Date(state.handoffReviewedAt).toISOString()},Date.now(),{},false);state.handoffDraft='';render();toast('Reviewed handoff recorded');};}
function dataManagementHTML(){return `<section class="sheet-card" id="sheet-export"><h2>Export &amp; encounters</h2>${agencyButton('export')}<div class="secondary-actions"><button type="button" class="primary" data-action="export">Clinical record PDF</button><button type="button" data-action="export-full">Full audit PDF</button><button type="button" data-action="backup">Editable backup (.json)</button><button type="button" data-action="archive-new">Archive &amp; start new</button><button type="button" data-action="archives">Previous encounters</button></div><details class="advanced-data"><summary>Advanced data management</summary><p>Local archives stay in this browser. Download an editable backup for a copy outside this device.</p><label class="backup-import">Import an editable encounter backup<input type="file" id="backup-file" accept=".json,application/json"></label><button type="button" class="danger-outline" data-action="clear-everything">Clear all local encounters and preferences</button></details></section>`;}
async function saveBeforeReplacing(){flushTreatmentDrafts();flushRecordDrafts();autosave();await saveChain;if(storageConflict||!sessionStore)throw Error(saveMessage);}
async function encounterTransition(label,operation){
 if(encounterBusy)return;encounterBusy=true;dictationMount?.stop();modalDictationMount?.stop();
 const dialog=document.createElement('dialog');dialog.className='encounter-transition';dialog.innerHTML='<p role="status">'+esc(label)+'</p>';dialog.oncancel=event=>event.preventDefault();document.body.append(dialog);dialog.showModal();
 try{return await operation();}finally{dialog.close();dialog.remove();encounterBusy=false;}
}
function activateSavedEncounter(saved){
 resetTreatmentState();if(recordSaveTimer!==null)clearTimeout(recordSaveTimer);recordSaveTimer=null;recordErrors.clear();dictationMount?.destroy();dictationMount=null;
 saveRevision=saved.revision;state={...initial(),...saved.state};state.preferences={...initial().preferences,...state.preferences};state.tab='Timeline';state.activeRecordId='';
 vitalsEdit=state.vitalsAmendment?{event:effectiveEvents(state.events).find(e=>e.id===state.vitalsAmendment.eventId),draft:state.vitalsAmendment.draft}:null;if(vitalsEdit&&!vitalsEdit.event)vitalsEdit=null;
 railExpanded='';railSection='';railScroll=0;viewPositions.clear();flowOpen.clear();renderedTab=null;quickTaps.clear();lastSnapshot=JSON.stringify(saved.state);storageConflict=false;saveMessage='Saved on this device';if(lastPDF)URL.revokeObjectURL(lastPDF);lastPDF=null;
 if($('#dialog')?.open)$('#dialog').close();modalContext=null;render();
}
async function archiveAndStartNew(){try{await encounterTransition('Saving and archiving this encounter…',async()=>{await saveBeforeReplacing();const saved=await sessionStore.archiveAndReplace(state,freshRun(state,initial()),saveRevision);activateSavedEncounter(saved);toast(saved.archiveId?'Encounter archived · new encounter ready':'New encounter ready');});}catch(error){toast(error.message);}}
function downloadJSON(value,label){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='resus-record-'+String(label||'encounter').replace(/[^a-z0-9_-]/gi,'_')+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function backupEncounter(){try{flushTreatmentDrafts();flushRecordDrafts();autosave();await saveChain;downloadJSON(createEncounterBackup(state),state.run['Run name / number']);toast('Editable backup prepared, including drafts and audit history.');}catch(error){toast(error.message);}}
async function openArchives(){
 try{if(!sessionStore)throw Error(saveMessage);const archives=await sessionStore.listArchives();showDialog('Previous encounters',`<p>${archives.length} of 20 local archive spaces used.</p><div class="archive-list">${archives.length?archives.map(item=>`<article class="archive-row"><div><h3>${esc(item.label)}</h3><p>${esc(new Date(item.savedAt).toLocaleString())} · ${item.eventCount} clinical events · ${item.unfinishedCount} unfinished</p></div><div class="secondary-actions"><button type="button" data-restore-archive="${esc(item.id)}">Restore</button><button type="button" data-backup-archive="${esc(item.id)}">Download backup</button><details><summary>Manage</summary><button type="button" class="danger-outline" data-delete-archive="${esc(item.id)}">Delete this archive</button></details></div></article>`).join(''):'<p>No archived encounters.</p>'}</div>`,'Done');const form=$('#entry-form');form.querySelector('.performer-control')?.remove();form.onsubmit=e=>{e.preventDefault();$('#dialog').close();modalContext=null;};form.querySelectorAll('[data-restore-archive]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{await encounterTransition('Saving and restoring the selected encounter…',async()=>{await saveBeforeReplacing();const saved=await sessionStore.restoreArchive(button.dataset.restoreArchive,state,saveRevision);activateSavedEncounter(saved);toast('Encounter restored · the previous encounter was archived.');});}catch(error){button.disabled=false;fail(error);}});form.querySelectorAll('[data-backup-archive]').forEach(button=>button.onclick=async()=>{try{const archive=await sessionStore.readArchive(button.dataset.backupArchive);if(!archive)throw Error('Archive unavailable.');downloadJSON(createEncounterBackup(archive.state),archive.state.run['Run name / number']);}catch(error){fail(error);}});form.querySelectorAll('[data-delete-archive]').forEach(button=>button.onclick=async()=>{if(!confirm('Permanently delete this archived encounter from this device? Download a backup first if you need to keep it.'))return;try{await sessionStore.deleteArchive(button.dataset.deleteArchive);$('#dialog').close();modalContext=null;openArchives();}catch(error){fail(error);}});
 }catch(error){toast(error.message);}
}
async function importBackupFile(file){
 if(!file)return;try{if(file.size>25*1024*1024)throw Error('This backup exceeds the 25 MB import limit.');const imported=validateEncounterBackup(JSON.parse(await file.text())),events=effectiveEvents(imported.events);showDialog('Import encounter backup',`<h3>${esc(imported.run['Run name / number']||'Unnamed encounter')}</h3><p>${events.length} clinical events · ${imported.events.length} audit entries · ${unfinishedItems(imported,events).length} unfinished items</p><p>The current encounter will be archived before this backup opens.</p>`,'Archive current & import');$('#entry-form .performer-control')?.remove();$('#entry-form').onsubmit=async e=>{e.preventDefault();const button=$('#entry-form .primary');button.disabled=true;try{await encounterTransition('Saving and importing the backup…',async()=>{await saveBeforeReplacing();const saved=await sessionStore.archiveAndReplace(state,imported,saveRevision);activateSavedEncounter(saved);toast('Backup imported with its drafts and full audit history.');});}catch(error){button.disabled=false;fail(error);}};
 }catch(error){toast('Could not import backup: '+error.message);}
}
function recordSheetHTML(){
 return '<div class="sheet-heading"><div><h1>Encounter record</h1></div><button type="button" data-tab="Timeline">Timeline</button></div>'+
 '<nav class="sheet-jumps" aria-label="Record sections"><a href="#sheet-overview">Overview</a><a href="#sheet-handoff-summary">Handoff</a><a href="#sheet-details" aria-label="Encounter"><span class="jump-full">Encounter</span><span class="jump-short" aria-hidden="true">Details</span></a><a href="#sheet-narrative">Narrative</a><a href="#sheet-disposition" aria-label="Disposition"><span class="jump-full">Disposition</span><span class="jump-short" aria-hidden="true">Dispo</span></a><a href="#sheet-pending" aria-label="Unfinished"><span class="jump-full">Unfinished</span><span class="jump-short" aria-hidden="true">Pending</span></a><a href="#sheet-debrief">Debrief</a><a href="#sheet-export">Export</a></nav>'+
 agencyRecordButton(effective())+'<section class="sheet-card" id="sheet-overview"><h2>Overview</h2><div id="record-overview-content">'+encounterOverviewHTML(state,effective(),clock)+'</div></section>'+
 '<div id="sheet-details">'+flowEntryHTML('Run details',true)+'</div>'+
 '<section class="sheet-card" id="sheet-narrative">'+narrativeHTML()+'</section>'+
 '<div id="sheet-disposition">'+agencyRecordButton(effective())+(state.end?'<section class="sheet-card"><h2>Encounter closed</h2><p class="muted">Reopen before recording a new clinical event.</p><button type="button" data-action="reopen">Reopen encounter</button></section>':'')+flowEntryHTML('Handoff / closure',true)+'</div>'+
 handoffSummaryHTML()+'<section class="sheet-card" id="sheet-pending"><h2>Unfinished work</h2><div id="record-pending-content">'+pendingRecordsHTML()+'</div></section>'+
 '<div id="sheet-debrief">'+flowEntryHTML('Debrief',true)+'</div>'+
 dataManagementHTML();
}
function submitFlowRecord(type,data){
 const t=Date.now();validateEnteredTimes(data);validateRecordNumbers(fields[type]||[],data);
 if(type==='Run details'){
  if(!String(data['Run name / number']||'').trim())throw Error('Enter a non-identifying encounter label.');
  if(!['Adult','Pediatric'].includes(data.Mode))throw Error('Select Adult or Pediatric.');
  if(data['Weight (kg)']&&!validWeight(data['Weight (kg)']))throw Error('Use a valid patient weight in kg, above zero and up to 500.');
  if(data['Weight (kg)']&&!['Measured','Estimated'].includes(data['Weight basis']))throw Error('Choose measured or estimated for the entered weight.');
  if(!data['Weight (kg)'])data['Weight basis']='Unknown';
  const wasStarted=!!state.start;state.run={...state.run,...data};state.weightDraft=null;
  append(wasStarted?'Run details updated':'Run details',{...state.run},t,{},false);requestWake();return {closed:false,message:'Encounter details saved'};
 }
 if(type==='Handoff / closure'){
  if(!data.Outcome||data.Outcome==='Select outcome')throw Error('Select the actual disposition.');
  const close=!['Ongoing resuscitation','Encounter ongoing'].includes(data.Outcome);
  if(close&&(!String(data['Decision-maker initials']||'').trim()||!String(data['Clinical rationale / applicable protocol']||'').trim()))throw Error('Record the decision-maker and clinical rationale before closing.');
  append(type,data,t,{},false);
  if(close){state.end=t;append('Run closed',{Outcome:data.Outcome},t,{},false);}
  return {closed:close,message:close?'Encounter closed':'Disposition recorded'};
 }
 if(type==='Debrief'&&!Object.values(data).some(v=>String(v||'').trim()))throw Error('Enter a debrief observation or follow-up action.');
 validateWorkstationEvent(type,data);
 const required={'Airway & breathing':'Intervention','Vascular access / procedure':'Procedure','Lab / investigation':'Test / investigation','Note':'Clinical note'}[type];
 if(required&&!String(data[required]||'').trim())throw Error('Enter '+required+' before recording.');
 append(type,data,t,{},false);
 return {closed:false,message:type+' recorded'};
}
function validateDisposition(data){
 validateEnteredTimes(data);
 if(!data.Outcome||data.Outcome==='Select outcome'){const error=Error('Select the actual disposition.');error.field='Outcome';throw error;}
 const closes=!['Ongoing resuscitation','Encounter ongoing'].includes(data.Outcome);
 if(closes)for(const field of ['Decision-maker initials','Clinical rationale / applicable protocol'])if(!String(data[field]||'').trim()){const error=Error('Record '+field.toLowerCase()+' before closing.');error.field=field;throw error;}
 return closes;
}
function wireFlowEntries(){
 document.querySelectorAll('[data-flow-form]').forEach(form=>{
  const type=form.getAttribute('data-flow-form');
  const save=()=>{state.flowDrafts={...state.flowDrafts,[type]:readRecordForm(form)};autosave();};
  form.oninput=save;form.onchange=save;
  form.onclick=e=>{const b=e.target.closest?.('[data-flow-choice]');if(!b||!form.contains(b))return;const key=b.getAttribute('data-flow-choice'),v=b.getAttribute('data-flow-value'),input=form.elements.namedItem(key);if(!input)return;input.value=v;for(const x of form.querySelectorAll('[data-flow-choice]'))if(x.getAttribute('data-flow-choice')===key)x.setAttribute('aria-pressed',String(x.getAttribute('data-flow-value')===v));save();};
  form.onsubmit=async e=>{e.preventDefault();if(type==='Debrief'&&state.end){if(!storageReady||storageConflict){toast(saveMessage);return;}}else if(!canRecord())return;try{
   const data=readRecordForm(form);if(type==='Handoff / closure'&&validateDisposition(data)&&!(await reviewUnfinished('close')))return;const result=submitFlowRecord(type,data);state.flowDrafts={...state.flowDrafts};delete state.flowDrafts[type];if(result.closed){render();toast(result.message);return;}
   flowOpen.delete(type);render();toast(result.message);
  }catch(err){const target=form.querySelector('[data-flow-error]');if(target)target.textContent=err.message;displayFieldIssues(form,err,{focus:true});}};
 });
}
function flowTreatmentHTML(){return '<div class="flow-sheet-actions"><button type="button" data-action="general-med">Record medication / fluid</button><button type="button" data-tab="Patient weight">Medication library / weight</button><button type="button" data-tab="Medication calculator">Dose calculator</button><button type="button" data-action="form" data-kind="Airway &amp; breathing">Airway / respiratory support</button><button type="button" data-action="form" data-kind="Vascular access / procedure">Access / procedure</button><button type="button" data-action="form" data-kind="Management plan">Document treatment plan</button><button type="button" data-action="form" data-kind="Note">Clinical note</button><button type="button" data-tab="Management">View management workspace</button><button type="button" data-tab="Finish details">Finish pending entries</button></div><p class="flow-caption">Record delivered care separately from plans or calculations.</p>';}
function openFlowSheet(kind){
 if(kind==='vitals')return navigateWorkspace('Vitals');if(kind==='treat')return navigateWorkspace('Management');
 const sheet=$('#flow-sheet');if(!sheet||sheet.open)return;flowSheetTrigger=document.activeElement;
 const label=kind==='team'?'Performer':null;
 if(!label)return;

 const content=teamStrip();
 sheet.innerHTML='<div class="flow-sheet-head"><h2 id="flow-sheet-title">'+esc(label)+'</h2><button type="button" data-action="close-flow-sheet" aria-label="Close">Close</button></div><div class="flow-sheet-body">'+content+'</div>';
 sheet.oncancel=e=>{e.preventDefault();closeFlowSheet();};sheet.onclose=()=>{flowSheetTrigger?.focus?.({preventScroll:true});flowSheetTrigger=null;};
 sheet.showModal();if(kind==='vitals')wireVitals();
}
function closeFlowSheet(){const sheet=$('#flow-sheet');if(!sheet)return;if(sheet.open)sheet.close();sheet.innerHTML='';}
function wireFlowActions(){
 const app=$('#app');if(!app)return;
 app.onclick=e=>{
  const b=e.target.closest?.('button');if(!b||!app.contains(b)||b.disabled)return;
  if(b.hasAttribute('data-actor')){
   state.activeActor=b.dataset.actor;closeFlowSheet();refreshTouchChrome();autosave();return;
  }
  if(b.hasAttribute('data-action')){
   const a=b.dataset.action,k=b.dataset.kind;
   if(b.closest('#flow-sheet')&&a!=='close-flow-sheet')closeFlowSheet();
   act(a,k,b);return;
  }
  if(b.hasAttribute('data-tab')){
   if(b.hasAttribute('data-tool')&&b.dataset.tab===state.tab&&!state.activeRecordId&&!(['Management','Operations'].includes(state.tab)&&state.activeTreatmentSheet)){
    window.scrollTo(0,0);
    const heading=$('#tab-content h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    return;
   }
   if(b.closest('#flow-sheet'))closeFlowSheet();
   if(state.weightDraft&&state.weightDraft.source!=='Medication calculator'&&validWeight(state.weightDraft.weight)&&['Measured','Estimated'].includes(state.weightDraft.basis)){try{updatePatientWeight(state.weightDraft.weight,state.weightDraft.basis,false);}catch{}}
   if(b.hasAttribute('data-rail-parent')){const parent=b.dataset.railParent,group=railGroups.find(g=>g.id===parent);railExpanded=railExpanded===parent?'':group?.children.length?parent:'';}else if(b.hasAttribute('data-rail-child'))railExpanded=b.dataset.railChild;
   navigateWorkspace(b.dataset.tab,b.dataset.sheetSection||'');
  }
 };
}
// Prefer the active exam. Never fill an incomplete assessment with an older score.
function countyRaceSource(){
 const form=$('#assessment-tool-form');
 if(form?.dataset.tool==='race'){
  const entry=currentAssessmentRecord('race');
  return {data:readRecordForm(form),mode:entry?.mode||state.run.Mode,label:entry?'Open RACE record · '+clock(entry.t):'Current exam · unrecorded draft'};
 }
 const pending=state.flowDrafts?.['RACE assessment'];
 if(pending&&Object.keys(pending).length)return {data:pending,mode:'',label:'A RACE draft is pending. Open the assessment and verify its mode and findings.'};
 const at=r=>r.data['Assessment time']?Date.parse(r.data['Assessment time']):r.t;
 const records=effective().filter(r=>r.type==='RACE assessment');
 if(records.some(r=>!Number.isFinite(at(r))||state.eventDrafts?.[r.id]))return {data:{},mode:'',label:'Check pending edits and measurement times in the timeline.'};
 const r=records.sort((a,b)=>at(a)-at(b)||a.t-b.t).at(-1);
 return r?{data:r.data,mode:r.mode,label:'Latest recorded exam · '+new Date(at(r)).toLocaleString()}:null;
}
function countyPatient(){
 const draft=state.flowDrafts?.['Run details'];
 const conflict=draft&&['Mode','Weight (kg)','Weight basis'].some(key=>draft[key]!=null&&draft[key]!==state.run[key]);
 return {...calculatorPatient(),weightDraft:state.weightDraft||conflict,detailsPending:!!conflict,encounterId:state.start};
}
function draftCountyDestination(destination){
 if(!canRecord())return false;
 const type='Handoff / closure',draft=state.flowDrafts?.[type]||{};
 if(draft.Destination&&draft.Destination!==destination&&!confirm('Replace the destination in your handoff draft?'))return false;
 state.flowDrafts={...state.flowDrafts,[type]:{...draft,Destination:destination}};
 autosave();return true;
}
async function launchCountyGuide(action,kind){
 dictationMount?.stop();
 const {openCountyGuide}=await import('./county-guide.mjs');
 await openCountyGuide({
  patient:countyPatient,destination:draftCountyDestination,
  cpr:()=>!state.end&&!!(activeCPR().active||activeCPR().paused),
  writable:()=>storageReady&&!storageConflict&&!state.end&&!encounterBusy,
  document:seed=>openMedication(seed),weight:(kg,basis)=>updatePatientWeight(kg,basis),
  details:()=>navigateWorkspace('Encounter record','sheet-details'),race:countyRaceSource,assess:id=>openAssessmentPage(id),
  navigate:(tab,anchor)=>{
   if(tab==='Encounter record'&&state.tab===tab&&anchor==='sheet-disposition'){render();scrollToSheetSection(anchor);}
   else navigateWorkspace(tab,anchor);
  }
 },action==='county-facility'?'facility':action==='county-dose'?'dose':action==='county-stroke'?'tool':'guide',action==='county-stroke'?'stroke':kind);
}
function handleWorkspaceAction(action,kind,button){
 const done=fn=>{try{const result=fn();if(result?.catch)result.catch(error=>toast(error.message));}catch(error){toast(error.message);}return true;};
 if(['county-guide','county-dose','county-stroke','county-facility'].includes(action))return done(()=>launchCountyGuide(action,kind));
 if(action==='record-policy-variance')return done(()=>startPolicyWorksheet(POLICY_VARIANCE,kind));
 if(action==='record-controlled-reconciliation')return done(()=>startPolicyWorksheet(CONTROLLED_RECONCILIATION,kind));
 if(action==='add-procedure-medication')return done(()=>startProcedureMedication(kind,button?.dataset.worksheetId));
 if(action==='resume-procedure-medication')return done(()=>{const pending=state.pendingProcedureMedication;if(pending)startProcedureMedication(pending.name,pending.worksheetId);});
 if(action==='link-procedure-medication')return done(()=>linkProcedureMedication(kind,button?.dataset.worksheetId));
 if(action==='edit-procedure-medication')return done(()=>openProcedureMedication(kind,button?.dataset.worksheetId));
 if(action==='assessment-page')return done(()=>openAssessmentPage(kind));
 if(action==='new-assessment')return done(()=>openAssessmentPage(kind,{fresh:true}));
 if(action==='edit-event'||action==='open-linked-record')return done(()=>openRecord(kind));
 if(action==='edit-vitals')return done(()=>openVitalAmendment(kind));
 if(action==='close-record-editor')return done(closeRecordEditor);
 if(action==='record-correction')return done(()=>{if(flushRecordDraft(kind))openCorrection(kind);else displayFieldIssues($('#record-editor-form')||$('#assessment-tool-form'),recordErrors.get(kind),{focus:true});});
 if(action==='worksheet-library')return done(()=>{const event=currentTreatmentWorksheet();flushTreatmentDrafts();state.activeTreatmentSheet='';state.tab=event?.type==='Operations worksheet'?'Operations':'Management';render();window.scrollTo(0,0);});
 if(action==='treatment-view')return done(()=>{const form=$('#treatment-worksheet-form');if(form)captureTreatmentDraft(state.activeTreatmentSheet,readTreatmentWorksheetForm(form));openTreatmentSheet(state.activeTreatmentSheet,{view:kind});});
 if(action==='quick-treatment-done')return done(()=>{const form=$('#treatment-worksheet-form');if(form)captureTreatmentDraft(state.activeTreatmentSheet,readTreatmentWorksheetForm(form));if(!flushTreatmentDraft(state.activeTreatmentSheet)){toast('Review the highlighted value. Your draft is saved.');$('[data-worksheet-error]')?.scrollIntoView({block:'center'});return;}navigateWorkspace('Timeline');});
 if(action==='reassess-treatment-sheet'||action==='reassess-record')return done(()=>reassessRecord(kind));
 if(action==='new-vitals')return done(()=>{if(vitalsEdit)state.eventDrafts[vitalsEdit.event.id]=vitalsEdit.draft;vitalsEdit=null;state.vitalsAmendment=null;state.activeRecordId='';state.tab='Vitals';render();scrollToSheetSection('sheet-vitals');});
 if(action==='record-choice'||action==='worksheet-choice')return done(()=>{const form=button.closest('form'),field=form?.elements.namedItem(button.dataset.field);if(!field)return;field.value=button.dataset.value;field.dispatchEvent(new Event('input',{bubbles:true}));updateChoiceButtons(form);if(action==='worksheet-choice')updateTreatmentWorksheetControls(form);});
 if(action.startsWith('worksheet-time-'))return done(()=>{const form=button?.closest('form'),field=form?.elements.namedItem(button.dataset.field);if(!field)return;if(action==='worksheet-time-now')field.value=localDateTime();if(action==='worksheet-time-clear')field.value='';if(action!=='worksheet-time-earlier')field.dispatchEvent(new Event('input',{bubbles:true}));focusField(form,field.name);if(action==='worksheet-time-earlier')try{field.showPicker?.();}catch{}});
 if(action==='add-treatment-attempt'||action==='add-treatment-reassessment'||action==='add-treatment-row'||action==='remove-treatment-row')return done(()=>{
  const event=currentTreatmentWorksheet(kind||state.activeTreatmentSheet);if(!event)return;const form=$('#treatment-worksheet-form'),data={...event.data,...state.worksheetDrafts[event.id],...(form?readTreatmentWorksheetForm(form):{})};
  const rowKind=action==='add-treatment-attempt'?'Attempts':action==='add-treatment-reassessment'?'Reassessments':button.dataset.rowKind;
  const updated=action==='remove-treatment-row'?removeTreatmentWorksheetRow(event.data.Worksheet,data,rowKind,button.dataset.rowId):addTreatmentWorksheetRow(event.data.Worksheet,data,rowKind,{id:crypto.randomUUID()});
  captureTreatmentDraft(event.id,updated);render();const last=[...document.querySelectorAll('[name]')].filter(el=>el.name.startsWith(rowKind+'[')).at(-1);const row=last?.closest('[data-worksheet-row]');if(row){row.scrollIntoView({block:'center'});row.querySelector('input:not([type=hidden]),select,textarea')?.focus({preventScroll:true});}
 });
 if(action==='timeline-more')return done(()=>{state.timelineUi={...state.timelineUi,visible:(state.timelineUi?.visible||100)+100};refreshTouchChrome();});
 if(action==='pin-med')return done(()=>{const pins=[...(state.preferences.pinnedMeds||[])],index=pins.indexOf(kind);if(index<0)pins.push(kind);else pins.splice(index,1);state.preferences={...state.preferences,pinnedMeds:pins};render();});
 if(action==='open-unfinished')return done(()=>continueUnfinished(kind));
 if(action==='acknowledge-unfinished')return done(()=>acknowledgeItem(kind));
 if(action==='prepare-handoff')return done(()=>{if(state.handoffDraft?.trim()){toast('Your saved handoff draft is ready to edit below.');$('#handoff-summary-form textarea')?.focus();return;}state.handoffDraft=handoffText(buildHandoffSummary(state,effective()));render();scrollToSheetSection('sheet-handoff-summary');});
 if(action==='export-full')return done(()=>downloadPDF('full'));
 if(action==='export-handoff')return done(()=>downloadPDF('handoff'));
 if(action==='backup')return done(backupEncounter);
 if(action==='archives')return done(openArchives);
 if(action==='clear'||action==='archive-new')return done(archiveAndStartNew);
 if(action==='apply-update')return done(applyReadyUpdate);
 return false;
}
function wireNewWorkspace(){
 wireRecordEditor();wireHandoff();wireLinkSearch();
 const controls=$('[data-timeline-controls]')||$('.timeline-controls');if(controls)wireTimelineControls(controls,{onChange:patch=>{state.timelineUi={...state.timelineUi,...patch,visible:100};refreshTouchChrome();autosave();}});
 const trends=$('#sheet-vital-trends');if(trends)wireNewTrends(trends);
 const file=$('#backup-file');if(file)file.onchange=()=>{importBackupFile(file.files?.[0]);file.value='';};
 wireSectionHighlighting();
 dictationMount=mountDictation($('#tab-content'),{onStatus:({message})=>{if(message)toast(message);}});
}
function wireLinkSearch(){document.querySelectorAll('[data-link-search]').forEach(input=>{input.oninput=()=>{const form=input.closest('form'),container=input.closest('details')||input.parentElement,list=container.querySelector('[data-link-choices]');if(!form||!list)return;const treatment=input.dataset.linkScope==='treatment',name=treatment?'linked-record':'Linked records',selected=[...form.querySelectorAll('input[type="checkbox"]')].filter(control=>control.name===name&&control.checked).map(control=>control.value),props={records:effective(),currentRecord:input.dataset.currentRecord||'',selected,query:input.value,clock,completed:currentTreatmentWorksheet()?.data['Worksheet status']==='Completed'};list.innerHTML=treatment?treatmentLinkedRecordChoicesHTML(props):linkedRecordChoicesHTML(props);};});}
function wireNewTrends(element){wireVitalTrends(element,{onChange:patch=>{state.trendsUi={...state.trendsUi,...patch};element.innerHTML=vitalTrendsHTML({events:effective(),...state.trendsUi,clock})+serialVitalsHTML(effective(),clock);autosave();}});}
function wireSectionHighlighting(){
 const strip=$('.sheet-jumps,.treatment-category-jumps,.operations-category-jumps');
 const jumps=[...document.querySelectorAll('.sheet-jumps a[href^="#"],.sheet-jumps button[data-sheet-section],.treatment-category-jumps a,.operations-category-jumps a')];if(!jumps.length)return;
 const sections=[...new Set(jumps.map(link=>link.dataset.sheetSection||link.getAttribute('href')?.slice(1)))].map(id=>document.getElementById(id)).filter(Boolean);if(!sections.length)return;
 const update=()=>{
  const bottom=strip?.getBoundingClientRect().bottom||0;
  // In the folded Workup, a preceding form's save row can still occupy
  // the first strip of the screen after the next heading comes into view.
  const readingLine=strip?.matches?.('div.sheet-jumps')?Math.min(185,window.innerHeight*.28):118;
  const top=Math.max(118,readingLine,bottom+48);
  const page=document.scrollingElement;
  const end=page&&page.scrollTop>0&&page.scrollHeight-page.clientHeight-page.scrollTop<2;
  // Hand-off appears early in the menu and farther down the worksheet.
  let visible=sections[0],nearest=-Infinity;
  for(const el of sections){const y=el.getBoundingClientRect().top;if((y<=top||end&&y<page.clientHeight)&&y>nearest){visible=el;nearest=y;}}
  for(const link of jumps){const selected=(link.dataset.sheetSection||link.getAttribute('href')?.slice(1))===visible.id;if(selected){if(link.getAttribute?.('aria-current')!=='location')link.setAttribute('aria-current','location');}else if(link.hasAttribute?.('aria-current')!==false)link.removeAttribute('aria-current');}railSection=visible.id;
  strip?.syncSection?.(visible.id,bottom);
 };
 const observer=new IntersectionObserver(update,{rootMargin:'-80px 0px -40px 0px',threshold:[0,1]});
 sections.forEach(section=>observer.observe(section));
 let frame=0;
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;update();});};
 if(typeof window!=='undefined'){window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);}
 sectionObserver={disconnect(){observer.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);if(frame)cancelAnimationFrame(frame);}};
 jumps.forEach(link=>link.addEventListener('click',()=>setTimeout(update,30)));update();
}
function updateReadyHTML(){return waitingWorker?'<div class="update-ready" role="status"><span>An app update is ready.</span><button type="button" data-action="apply-update">Save drafts &amp; update</button></div>':'';}
function showUpdateReady(worker){waitingWorker=worker;if(!worker)return;let banner=$('.update-ready');if(!banner){const target=$('#tab-content');if(target)target.insertAdjacentHTML('beforebegin',updateReadyHTML());}}
async function applyReadyUpdate(){if(!waitingWorker)return;try{dictationMount?.stop();await saveBeforeReplacing();applyingUpdate=true;const button=$('[data-action="apply-update"]');if(button){button.disabled=true;button.textContent='Updating…';}waitingWorker.postMessage({type:'SKIP_WAITING'});}catch(error){applyingUpdate=false;toast(error.message);}}
function recordSelectedFindings(seed){
 if(!canRecord())return null;
 if(!seed||!['Supporting findings','Conflicting findings / important alternatives','Not assessed / examination limits'].some(k=>typeof seed[k]==='string'&&seed[k].trim()))return null;
 const t=Date.now();append('Diagnostic assessment',{...seed,'Assessment status':'Not assessed','Entry method':'Explicit finding-state snapshot; diagnosis not assigned'},t,{},false);
 refreshTouchChrome();autosave();return t;
}
function refreshTouchChrome(){
 const ctx=$('#flow-context'),overview=$('#record-overview-content'),pending=$('#record-pending-content');
 const returnPanel=$('#procedure-medication-return');if(returnPanel)returnPanel.outerHTML=contextReturnHTML();
 if(overview)overview.innerHTML=encounterOverviewHTML(state,effective(),clock);if(pending)pending.innerHTML=pendingRecordsHTML();
 if(ctx)ctx.innerHTML=compactContextHTML(state,{offlineReady,saveMessage,showResus:isResuscitationWorkspace(state.tab,{active:false,paused:null})});

 const log=$('.log-content');if(log){
  const all=effective(),ids=new Set(unfinishedItems(state,all).map(item=>item.eventId).filter(Boolean)),count=$('[data-timeline-count]');if(count)count.textContent=filterTimelineEvents(all,{...state.timelineUi,isUnfinished:e=>ids.has(e.id)}).length+' of '+all.length+' events';
  expandedLogEvents.clear();log.querySelectorAll('[data-log-event][open]').forEach(el=>expandedLogEvents.add(el.dataset.logEvent));
  const top=log.scrollTop;log.innerHTML=listHTML();log.scrollTop=top;wireMedicationEvents(log);
  log.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>openQuickDetails(b.dataset.detail));
  log.querySelectorAll('[data-undo]').forEach(b=>b.onclick=()=>undoQuick(b.dataset.undo));
  log.querySelectorAll('[data-correct]').forEach(b=>b.onclick=()=>openCorrection(b.dataset.correct));
  log.querySelectorAll('[data-dose-form]').forEach(form=>{form.oninput=()=>{const d=new FormData(form);state.doseDrafts[form.dataset.doseForm]={amount:d.get('amount'),units:d.get('units'),route:d.get('route')};autosave();};form.onsubmit=ev=>{ev.preventDefault();try{const d=new FormData(form);saveDose(form.dataset.doseForm,d.get('amount'),d.get('units'),d.get('route'));}catch(err){form.querySelector('.dose-error').textContent=err.message;}};});
 }
 const count=$('aside .count');if(count)count.textContent=effective().length;refreshDifferentialPanel();
}

function render(){differentialController=null;dictationMount?.destroy();dictationMount=null;sectionObserver?.disconnect();applyTheme();const rail=$('.nested-rail');if(rail)railScroll=rail.scrollTop;const scroll=renderedTab===state.tab?window.scrollY:(viewPositions.get(state.tab)||0);if(renderedTab!==null)document.querySelectorAll('[data-flow-entry]').forEach(d=>{if(d.open)flowOpen.add(d.getAttribute('data-flow-entry'));else flowOpen.delete(d.getAttribute('data-flow-entry'));});expandedLogEvents.clear();document.querySelectorAll('[data-log-event][open]').forEach(el=>expandedLogEvents.add(el.dataset.logEvent));const c=activeCPR(),ev=effective(),r=runTiming(ev),showResus=isResuscitationWorkspace(state.tab,{active:false,paused:null});$('#app').innerHTML=`<div id="flow-context">${compactContextHTML(state,{offlineReady,saveMessage,showResus})}</div><main class="cw-main flow-main sheet-main"><section class="workspace cw-workspace flow-workspace ${state.tab==='Vitals'?'vitals-workspace':''} ${state.start?'has-run':''}"><div id="clock-alert" class="notice warning" ${clockAlert?'':'hidden'}>Device clock changed. Verify event times and timers against the clinical clock.</div>${showResus?`<section class="cw-resus-panel"><div class="cw-resus-head"><div><strong>Resuscitation controls</strong><small>${c.active||c.paused?'CPR timing remains visible while active or paused.':'Dedicated time-critical workspace'}</small></div><button data-tab="Overview">Encounter overview</button></div><div class="cw-resus-nav"><button data-tab="Interventions">Resuscitation log</button><button data-tab="H’s & T’s">Arrest causes</button><button data-tab="Post-ROSC">Post-ROSC</button><button data-tab="Reference">Protocol references</button></div>${quickCPRHTML(c)}<div class="timers"><div class="timer run-timer"><span>RUN TIME</span><strong id="run-time">00:00</strong><button class="run-toggle" data-action="run-timer" ${state.end?'disabled':''}>${r.running?'Stop run timer':r.started?'Resume run timer':'Start run timer'}</button><small>${r.running?'Running':r.started?'Stopped · elapsed time retained':'Manual start'}</small></div><div class="timer ${c.active?'running':''}" id="cpr-timer"><span>${c.paused?'CPR PAUSE':'CPR CYCLE'}</span><strong id="cpr-time">02:00</strong><small id="cpr-caption">Start CPR to begin</small>${c.active?'<button class="timer-control" data-action="cycle">Reset cycle</button>':''}</div><button class="timer epi-given" id="epi-timer" data-action="fast-epi" aria-label="Epinephrine — choose arrest dose and route" ${state.end?'disabled':''}><span>LAST EPINEPHRINE</span><strong id="epi-time">—</strong><small id="epi-caption">No arrest bolus recorded</small><span class="timer-cta">+ Epinephrine dose & route</span></button></div><div id="algorithm-panel"></div></section>`:''}${!showResus&&(c.active||c.paused)?compactCPRHTML(c):''}${contextReturnHTML()}${updateReadyHTML()}<div id="tab-content" class="cw-tab-content">${tabHTML()}</div></section></main>${touchDockHTML(state.tab,railExpanded,railSection,currentTheme())}<dialog id="flow-sheet" class="flow-sheet" aria-labelledby="flow-sheet-title"></dialog><footer class="flow-footer"><span>Evaluation build · clinical validation pending</span><span id="wake-status">${wake?'Screen awake':'Keep screen awake'}</span></footer>`;renderedTab=state.tab;wire();tick();autosave();if($('.entry-draft'))updateDraftSaveStates();const newRail=$('.nested-rail');if(newRail)newRail.scrollTop=railScroll;window.scrollTo(0,scroll);}
function scrollToSheetSection(section){
 if(!section)return;
 const el=document.getElementById(section);
 if(el)el.scrollIntoView({block:'start',behavior:'auto'});
}
function refreshRail(){
 const nav=$('.nested-rail');if(!nav)return;
 railScroll=nav.scrollTop;nav.outerHTML=touchDockHTML(state.tab,railExpanded,railSection,currentTheme());
 const next=$('.nested-rail');if(next)next.scrollTop=railScroll;
}
function navigateWorkspace(section,anchor=''){
 const route=sheetDestination(section,anchor);
 if(!workspaceNames.includes(route.tab))return;
 const nextAssessment=route.tab==='Vitals'?(route.section==='sheet-vitals'?'vitals':route.section==='sheet-vital-trends'?'trends':route.section?.startsWith('sheet-assessment-')?route.section.slice('sheet-assessment-'.length):state.assessmentPage||'vitals'):null;
 const assessmentChanged=nextAssessment!==null&&nextAssessment!==state.assessmentPage;if(nextAssessment!==null)state.assessmentPage=nextAssessment;
 if(renderedTab)viewPositions.set(renderedTab,window.scrollY);
 if(vitalsEdit)state.vitalsAmendment={eventId:vitalsEdit.event.id,draft:vitalsEdit.draft};
 const leavingRecord=!!state.activeRecordId;flushRecordDrafts();state.activeRecordId='';dictationMount?.stop();
 if(['Management','Operations'].includes(state.tab)&&state.activeTreatmentSheet&&$('#treatment-worksheet-form'))worksheetPositions.set(state.activeTreatmentSheet,window.scrollY);
 flushTreatmentDrafts();
 const returnToTreatment=['Management','Operations'].includes(route.tab)&&!!state.activeTreatmentSheet;
 railSection=route.section;
 if(railExpanded&&railExpanded!==dockGroup(route.tab))railExpanded='';
 if(route.tab===state.tab){
  if(returnToTreatment||leavingRecord||assessmentChanged){render();if(returnToTreatment)window.scrollTo(0,0);}
  else if(route.tab==='Diagnostics'&&route.section==='sheet-exam'&&state.diagnosticsUi?.view!=='assessment'){state.diagnosticsUi={...state.diagnosticsUi,view:'assessment'};render();}
  else refreshRail();
  scrollToSheetSection(route.section);return;
 }
 state.tab=route.tab;
 if(route.tab==='Diagnostics'&&route.section==='sheet-exam')state.diagnosticsUi={...state.diagnosticsUi,view:'assessment'};
 render();if(returnToTreatment)window.scrollTo(0,0);scrollToSheetSection(route.section);
}
function wire(){mountWorkspaceUI();wireNewWorkspace();wireLiveDifferential();wireAssessmentPageTabs();wireAssessmentTool();wireTreatmentWorksheet();wireNarrative();wireVitals();wireFlowEntries();wireFlowActions();wireICD10Pickers($('#tab-content'));if(state.tab==='Medication entry'&&!$('#med-entry-form')){if(!state.end)openMedication({},true);else $('#med-sheet-mount').innerHTML='<h1>Medication</h1><p>Encounter closed. Reopen from disposition to record new care.</p>';}if(state.tab==='Medication calculator')wireMedicationCalculator($('#tab-content'),{draft:state.medicationCalculator,patient:calculatorPatient(),weightDraft:state.weightDraft,closed:!!state.end,onDraftChange:draft=>{state.medicationCalculator=draft;autosave();},onWeightDraft:draft=>{state.weightDraft={...draft,source:'Medication calculator'};autosave();},onApplyWeight:(weight,basis)=>updatePatientWeight(weight,basis),onDocument:({draft})=>openCalculatorMedication(draft),onNavigate:section=>navigateWorkspace(section==='Interventions'?'Management':section)});if(state.tab==='Diagnostics')wireDiagnostics($('#tab-content'),{ui:state.diagnosticsUi,mode:state.run.Mode,vitals:assessmentVitals(),onAssessmentDocument:seed=>openForm('Diagnostic assessment',seed),onAssessmentQuickRecord:recordSelectedFindings,onStateChange:patch=>{state.diagnosticsUi={...state.diagnosticsUi,...patch};autosave();},onDocument:({pathwayId})=>{const seed=diagnosticAssessmentSeed(pathwayId);if(seed)openForm('Diagnostic assessment',seed);},onNavigate:section=>navigateWorkspace(section==='Interventions'?'Management':section)});wireMedicationLibrary();wireMedicationEvents();wirePhysicalAssessment();document.querySelectorAll('[data-dose-form]').forEach(form=>{form.oninput=()=>{const d=new FormData(form);state.doseDrafts[form.dataset.doseForm]={amount:d.get('amount'),units:d.get('units'),route:d.get('route')};autosave();};form.onsubmit=ev=>{ev.preventDefault();try{const d=new FormData(form);saveDose(form.dataset.doseForm,d.get('amount'),d.get('units'),d.get('route'));}catch(err){form.querySelector('.dose-error').textContent=err.message;}};});document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>openQuickDetails(b.dataset.detail));document.querySelectorAll('[data-undo]').forEach(b=>b.onclick=()=>undoQuick(b.dataset.undo));document.querySelectorAll('[data-cause]').forEach(b=>b.onclick=()=>openCause(Number(b.dataset.cause)));document.querySelectorAll('[data-correct]').forEach(b=>b.onclick=()=>openCorrection(b.dataset.correct));document.querySelectorAll('[data-med]').forEach(b=>b.onclick=()=>openMedication({Context:b.dataset.group,Drug:b.dataset.med}));}
function act(a,k,button){if(handleWorkspaceAction(a,k,button))return;if(a==='toggle-theme')return toggleTheme();if(a==='start-treatment-sheet')return startTreatmentSheet(k);if(a==='new-treatment-sheet')return startTreatmentSheet(k,true);if(a==='open-treatment-sheet')return openTreatmentSheet(k);if(a==='finish-treatment-sheet')return setTreatmentWorksheetStatus('Completed');if(a==='reopen-treatment-sheet')return setTreatmentWorksheetStatus('In progress');if(a==='remove-treatment-sheet')return removeTreatmentSheet(k);if(a==='worksheet-timeline')return navigateWorkspace('Timeline');if(a==='worksheet-library')return navigateWorkspace('Management');if(a==='add-med-event')return recordMedicationCard(k);if(a==='edit-med-event')return openMedicationEvent(k);if(a==='undo-med-event')return undoQuick(k);if(a==='open-pending')return openQuickDetails(k);if(a==='flow-more')return navigateWorkspace('Encounter record');if(a==='flow-team')return openFlowSheet('team');if(a==='flow-treat')return openFlowSheet('treat');if(a==='quick-vitals')return openFlowSheet('vitals');if(a==='close-flow-sheet')return closeFlowSheet();if(a==='clear-everything')return openClearEverything();if(a==='run-timer')return toggleRunTimer();if(a.startsWith('pick-'))return openFastPicker(a.slice(5));if(a==='fast-shock')return recordFast('Electrical therapy',{Therapy:'Defibrillation','Energy actually delivered (J)':'',Rhythm:'Not entered'});if(a==='fast-epi')return openDosePresets('Epinephrine');if(a==='fast-note')return recordFast('Note',{});if(a==='team')return openTeam();if(['cpr-start','cpr-pause','cpr-stop','quick-rosc','quick-rearrest','compressor'].includes(a))return quickAction(a);if(a==='form')return openForm(k);if(a==='update-problem')return openRecord(k);if(a==='general-med')return navigateWorkspace('Patient weight');if(a==='med')return openMedication(isResuscitationWorkspace(state.tab,activeCPR())?{Context:'Cardiac arrest'}:{});if(a==='details')return navigateWorkspace('Encounter record','sheet-details');if(a==='start')return startRun();if(a==='collapse'||a==='timeline'||a==='open-timeline')return navigateWorkspace('Timeline');if(a==='export')return downloadPDF();
 if(a==='reopen'){state.end=null;append('Run reopened');return;}if(!canRecord())return;if(a==='cycle')append('CPR cycle reset',{'Meaning':'Timing checkpoint only; no assessment inferred','Recorder initials':state.run['Recorder initials']});}

function tick(){if($('#algorithm-panel'))refreshAlgorithm();const now=Date.now(),c=activeCPR();const guideTimer=$('#cc-cpr-time');if(guideTimer)guideTimer.textContent=c.active?'CPR · '+duration(now-c.cycle)+' since cycle start':c.paused?'CPR paused · '+duration(now-c.paused):'';const compact=$('#compact-cpr-time');if(compact)compact.textContent=c.active?duration(now-c.cycle)+' since cycle start':c.paused?duration(now-c.paused)+' paused':'';if($('#run-time'))$('#run-time').textContent=duration(runTiming(effective(),state.end||now).elapsed);if($('#cpr-time')){$('#cpr-time').textContent=c.active?duration(Math.abs(120000-(now-c.cycle))):c.paused?duration(now-c.paused):'02:00';$('#cpr-caption').textContent=c.active?(now-c.cycle>=120000?'2 minutes reached · assess cycle':'Until 2-minute checkpoint'):c.paused?'Interruption in progress':'Start CPR to begin';$('#cpr-timer').classList.toggle('due',c.active&&now-c.cycle>=120000);}
 const epi=latestEpi();if($('#epi-time')){$('#epi-time').textContent=epi?duration((state.end||now)-epi.t):'—';$('#epi-caption').textContent=epi?(now-epi.t>=300000?'5 minutes elapsed · reassess':now-epi.t>=180000?'3–5 min reference window':'Since last recorded arrest bolus'):'No current arrest bolus recorded';$('#epi-timer').classList.toggle('due',!!epi&&now-epi.t>=180000&&!state.end);}
 if(Math.abs((now-wall)-(performance.now()-mono))>5000){clockAlert=true;if($('#clock-alert'))$('#clock-alert').hidden=false;}wall=now;mono=performance.now();}
async function requestWake(){try{if('wakeLock'in navigator&&!wake){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>{wake=null;if($('#wake-status'))$('#wake-status').textContent='Keep this page open and screen awake';});if($('#wake-status'))$('#wake-status').textContent='Screen wake lock active';}}catch{}}
async function downloadPDF(mode='clinical'){
 flushTreatmentDrafts();flushRecordDrafts();if(!state.events.length){toast('Record an encounter before exporting.');return;}
 if(modalContext?.dirty){toast('Finish the open dialog before exporting.');return;}
 if(!(await reviewUnfinished('export')))return;
 try{autosave();await saveChain;toast('Preparing '+(mode==='full'?'full audit':mode==='handoff'?'handoff':'clinical record')+' PDF…');const bytes=await exportPDF(structuredClone(state),structuredClone(effective()),{mode});if(lastPDF)URL.revokeObjectURL(lastPDF);lastPDF=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=lastPDF;a.download=`clinical-${mode}-${(state.run['Run name / number']||'encounter').replace(/[^a-z0-9_-]/gi,'_')}-${new Date().toISOString().slice(0,10)}.pdf`;a.click();toast('PDF prepared. Save the downloaded copy.');}catch(error){toast('PDF export failed: '+error.message);}
}
window.addEventListener('beforeunload',e=>{flushTreatmentDrafts();flushRecordDrafts();if(Object.keys(state.worksheetDrafts||{}).length||savePending||storageConflict||(!sessionStore&&hasEncounterContent(state))||modalContext?.dirty){e.preventDefault();e.returnValue='';}});
window.addEventListener('pagehide',()=>{flushTreatmentDrafts();flushRecordDrafts();autosave();});
window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change',()=>{if(!['light','dark'].includes(state.preferences?.theme)){applyTheme();refreshRail();}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){flushTreatmentDrafts();flushRecordDrafts();autosave();}if(document.visibilityState==='visible'){tick();if(state.start&&!state.end)requestWake();}});
window.addEventListener('pageshow',e=>{if(e.persisted){tick();storageStatus();}});
const openAgencyGuide=installAgencyGuide(effective,()=>{dictationMount?.stop();modalDictationMount?.stop();});
$('#app').innerHTML='<p class="notice">Opening saved run…</p>';initializeSession().then(()=>{if(location.hash==='#agency')openAgencyGuide?.();else if(location.hash==='#snhd')launchCountyGuide('county-guide').catch(err=>toast(err.message));});setInterval(tick,250);
async function checkOfflineAssets(){try{const cache=await caches.open('resus-shell-v59');const required=['./county-guide.mjs','./county-guide.css','./county-tools.mjs','./county-storage.mjs','./county-dose.mjs','./county-dose.css','./county-map.mjs','./county-map.css','./adaptive.css','./workspace-ui.mjs','./workspace-ui.css','./timeline-polish.css','./focused-workup.css','./body-workup.css','./agency-context.mjs','./agency-topics.mjs','./agency-guide.mjs','./agency-guide.css','./facilities.json','./protocols.json','./differential-engine.mjs','./differential-models.mjs','./differential-state.mjs','./differential-ui.mjs','./differential.css','./sheet-polish.css','./operations-catalogue.mjs','./policy-variance.mjs','./operations.css','./assessment-taps.css','./treatment-catalogue.mjs','./ecg-lead-picker.mjs','./ecg-lead-picker.css','./quick-treatment.css','./treatment-controls.mjs','./treatment-controls.css','./procedure-medications.mjs','./procedure-medications.css','./icd10-picker.mjs','./icd10-picker.css','./icd10-search.mjs','./data/icd10/manifest.json',...Array.from({length:19},(_,i)=>'./data/icd10/codes-'+String(i+1).padStart(2,'0')+'.json'),'./index.html','./app.mjs','./workstation.mjs','./workstation.css','./touch-flow.mjs','./touch-flow.css','./sheet-flow.css','./ux-theme.css','./treatment-sheet.mjs','./assessment-tools.mjs','./medication-entry.mjs','./record-editor.mjs','./encounter-workflow.mjs','./timeline-ui.mjs','./dictation.mjs','./reference-bundle.mjs',...Array.from({length:16},(_,i)=>'./reference-pack/part-'+String(i+1).padStart(2,'0')+'.json')];offlineReady=(await Promise.all(required.map(p=>cache.match(new URL(p,location.href))))).every(Boolean);const status=$('#offline-status');if(status){status.textContent=offlineReady?'Offline ready':'Preparing offline access…';status.setAttribute('data-ready',String(offlineReady));}}catch{const status=$('#offline-status');if(status)status.textContent='Offline setup unavailable · keep connected';}}
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(async registration=>{if(registration.waiting)showUpdateReady(registration.waiting);registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)showUpdateReady(registration.waiting||worker);});});await navigator.serviceWorker.ready;await checkOfflineAssets();}).catch(()=>{const status=$('#offline-status');if(status)status.textContent='Offline setup failed · keep connected';});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applyingUpdate){location.reload();return;}checkOfflineAssets();});
}else {const status=$('#offline-status');if(status)status.textContent='Offline reload unavailable in this browser';}
window.visualViewport?.addEventListener('resize',()=>{const viewport=window.visualViewport,inset=Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop);document.documentElement.style.setProperty('--keyboard-inset',inset+'px');const active=document.activeElement;if(inset>80&&active?.matches('input,textarea,select'))setTimeout(()=>active.scrollIntoView({block:'center',behavior:'auto'}),80);});
// The agent interface exposes only navigation, never clinical actions or doses.
if(document.modelContext?.registerTool){try{Promise.resolve(document.modelContext.registerTool({name:'open_record_section',title:'Open record section',description:'Navigate to an existing record section without recording a clinical event.',inputSchema:{type:'object',properties:{section:{type:'string',enum:workspaceNames}},required:['section'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){if(!input||Object.keys(input).some(k=>k!=='section')||!workspaceNames.includes(input.section))throw Error('Unknown section');if($('#dialog').open)throw Error('Complete or cancel the open entry first');navigateWorkspace(input.section);return{section:state.tab};}})).catch(()=>{});}catch{}}

