import {gates,byGate,titles} from './assessment-data.mjs';
import {effectiveEvents} from './encounter-workflow.mjs';
import {normalizeDifferentialAssessment} from './differential-state.mjs';
import {bayesianModels,evaluateBayesianModel} from './differential-models.mjs';

// The reference pack contains associations, not calibrated likelihood ratios.
// Its ordering is a review aid. Only differential-models supplies probabilities.
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const meaningful=value=>value!==undefined&&value!==null&&String(value).trim()!=='';
const decimal=value=>typeof value==='number'&&Number.isFinite(value)?value:typeof value==='string'&&/^\s*-?(?:\d+(?:\.\d*)?|\.\d+)\s*$/.test(value)?Number(value):null;
const findingMap=new Map();
for(const gate of gates)for(const finding of gate.findings){
 const previous=findingMap.get(finding.id);
 findingMap.set(finding.id,{id:finding.id,title:finding.title,label:finding.title,refs:[...new Set([...(previous?.refs||[]),...finding.refs])],gates:[...new Set([...(previous?.gates||[]),gate.id])]});
}
const findingDefinitions=[...findingMap.values()];
const snapshotKeys=['Supporting findings','Conflicting findings / important alternatives','Not assessed / examination limits'];
const timeKeys={'Vitals':'Measured at','Diagnostic assessment':'Assessment time','Primary survey':'Assessment time','Initial assessment':'Assessment time','Rhythm & pulse':'Assessment time','ROSC':'Assessment time','Rearrest':'Assessment time','Post-ROSC assessment':'Assessment time','RACE assessment':'Assessment time','NIHSS assessment':'Assessment time','Lab / investigation':'Result time'};
const explicitTime=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(value)?Date.parse(value):NaN;
const sourceFor=(event,label)=>{
 const raw=event.data?.[timeKeys[event.type]],time=meaningful(raw)?explicitTime(raw):NaN;
 return {eventId:event.id,eventType:event.type,eventTime:Number.isFinite(time)?time:event.t,label:label||event.type,draft:false,timeBasis:Number.isFinite(time)?event.type==='Vitals'?'measurement':event.type==='Lab / investigation'?'result':'assessment':'documentation',correctionId:event.correction||null};
};
const ordering=(a,b)=>sourceFor(a).eventTime-sourceFor(b).eventTime||a.t-b.t||(a.entered??a.t)-(b.entered??b.t);
function currentEvents(value){
 const input=Array.isArray(value)?value:[];
 const valid=input.filter(event=>plain(event)&&typeof event.id==='string'&&event.id.trim()&&Number.isFinite(event.t)&&(event.type==='Correction'?typeof event.target==='string':plain(event.data)));
 const unique=new Map();for(const event of valid)unique.set(event.id,event);
 return effectiveEvents([...unique.values()]).sort(ordering);
}
function snapshotScope(snapshot){
 if(snapshot.selection!=='gated')return new Set(findingMap.keys());
 return new Set((Array.isArray(snapshot.gates)?snapshot.gates:[]).flatMap(id=>byGate.get(id)?.findings.map(f=>f.id)||[]));
}
function coherentSnapshot(data,snapshot){
 const scope=snapshotScope(snapshot),state=normalizeDifferentialAssessment(snapshot);
 const format=status=>Object.entries(state.findings).filter(([id,value])=>scope.has(id)&&value===status).map(([id])=>id).join('; ');
 const expected=[format('present'),format('absent')?'Observed absent (not an exclusion): '+format('absent'):'',format('uncertain')?'Uncertain: '+format('uncertain'):''];
 return snapshotKeys.every((key,index)=>!Object.hasOwn(data,key)||String(data[key]??'').trim()===expected[index]);
}
function snapshotEvidence(events,limitations){
 const findings=new Map(),gateSources=new Map();let selectedGates=[],customNotes='',lastSource=null;
 for(const event of events){
  if(event.type!=='Diagnostic assessment')continue;
  const snapshot=event.data['Finding-state snapshot'];
  if(!plain(snapshot)||snapshot.schema!=='resus-record.findings.v1')continue;
  const scope=snapshotScope(snapshot),source=sourceFor(event),normalized=normalizeDifferentialAssessment(snapshot);
  for(const id of scope)findings.delete(id);
  if(snapshot.selection==='gated')selectedGates=[...new Set([...selectedGates,...normalized.gates])];else {selectedGates=[...normalized.gates];gateSources.clear();}
  for(const id of normalized.gates)gateSources.set(id,source);
  customNotes=normalized.customNotes;lastSource=source;
  if(snapshot.invalidated===true||!coherentSnapshot(event.data,snapshot)){
   limitations.push('Structured findings from an amended assessment were cleared after a text amendment; review and re-record the current finding selection.');
   selectedGates=snapshot.selection==='gated'?selectedGates.filter(id=>!normalized.gates.includes(id)):[];
   for(const id of normalized.gates)gateSources.delete(id);
   customNotes='';continue;
  }
  if(meaningful(event.data['Assessment time'])&&!Number.isFinite(explicitTime(event.data['Assessment time']))){limitations.push('A finding snapshot has an invalid assessment time and was withheld.');selectedGates=snapshot.selection==='gated'?selectedGates.filter(id=>!normalized.gates.includes(id)):[];for(const id of normalized.gates)gateSources.delete(id);continue;}
  for(const [id,state] of Object.entries(normalized.findings))if(scope.has(id))findings.set(id,{...findingMap.get(id),state,source:{...source,label:'Recorded finding'},group:id});
 }
 return {findings:[...findings.values()],assessment:normalizeDifferentialAssessment({gates:selectedGates,findings:Object.fromEntries([...findings].map(([id,item])=>[id,item.state])),customNotes}),source:lastSource,gateSources};
}

const thresholdSources={
 rate:{title:'American Heart Association · About arrhythmia',url:'https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia'},
 glucose:{title:'American Diabetes Association · Low blood glucose',url:'https://diabetes.org/living-with-diabetes/hypoglycemia-low-blood-glucose'},
 fever:{title:'NHS · High temperature in adults',url:'https://www.nhs.uk/symptoms/fever-in-adults/'},
 cold:{title:'NHS · Hypothermia',url:'https://www.nhs.uk/conditions/hypothermia/'},
 pressure:{title:'American Heart Association · Low blood pressure',url:'https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/low-blood-pressure-when-blood-pressure-is-too-low'}
};
const measurementFields={
 'Heart rate (beats/min)':'beats/min','Systolic BP (mm Hg)':'mm Hg','Diastolic BP (mm Hg)':'mm Hg','MAP (mm Hg)':'mm Hg','SpO2 (%)':'%','Respiratory rate (breaths/min)':'breaths/min','EtCO2 (mm Hg)':'mm Hg','ETCO2 (mm Hg)':'mm Hg','Temperature (°C)':'°C','Blood glucose':null
};
function measurementsAndFindings(events,run,limitations){
 const current=new Map();
 const allowed=new Set(['Vitals','Initial assessment','Rhythm & pulse','ROSC','Post-ROSC assessment']);
 for(const event of events){
  if(!allowed.has(event.type))continue;
  for(const [key,unit] of Object.entries(measurementFields))if(Object.hasOwn(event.data,key)){
   const canonical=key==='ETCO2 (mm Hg)'?'EtCO2 (mm Hg)':key;
   const time=event.data[timeKeys[event.type]];
   current.set(canonical,{id:'measurement:'+canonical,label:canonical,title:canonical,value:event.data[key],unit:unit??event.data['Glucose units']??'',source:sourceFor(event),mode:event.mode||'',measurementSource:event.data['Measurement source']||'',invalidTime:meaningful(time)&&!Number.isFinite(explicitTime(time))});
  }
 }
 const measurements=[...current.values()].filter(item=>meaningful(item.value)),findings=[];
 const allowAdult=run.Mode==='Adult'&&!['Neonatal','Obstetric / perinatal'].includes(run['Clinical scope']);
 for(const item of measurements){
  const value=decimal(item.value);
  if(!allowAdult||(item.mode&&item.mode!=='Adult')||value===null||item.invalidTime)continue;
  let findingId,definition,threshold;
  if(item.label==='Heart rate (beats/min)'&&value>0&&value<60){findingId='Slow measured heart rate';definition='Recorded heart rate '+value+' beats/min · below 60';threshold='rate';}
  if(item.label==='Heart rate (beats/min)'&&value>100){findingId='Fast measured heart rate';definition='Recorded heart rate '+value+' beats/min · above 100';threshold='rate';}
  if(item.label==='Systolic BP (mm Hg)'&&value>0&&value<90){findingId='Measured hypotension';definition='Recorded systolic BP '+value+' mm Hg · below 90';threshold='pressure';}
  if(item.label==='Temperature (°C)'&&value>=38){findingId='Fever';definition='Recorded temperature '+value+' °C · at least 38';threshold='fever';}
  if(item.label==='Temperature (°C)'&&value<35){findingId='Low measured temperature';definition='Recorded temperature '+value+' °C · below 35';threshold='cold';}
  if(item.label==='Blood glucose'&&((item.unit==='mg/dL'&&value<70)||(item.unit==='mmol/L'&&value<3.9))&&value>=0){findingId='Measured low glucose';definition='Recorded glucose '+value+' '+item.unit+' · below '+(item.unit==='mg/dL'?'70 mg/dL':'3.9 mmol/L');threshold='glucose';}
  if(findingId){
   if(item.measurementSource==='Clinical estimate')definition=definition.replace(/^Recorded /,'Clinically estimated ');
   else if(item.measurementSource)definition+=' · '+item.measurementSource;
   findings.push({...findingMap.get(findingId),id:item.id,findingId,title:definition,label:definition,state:'present',source:item.source,group:findingId,reference:thresholdSources[threshold],derived:true});
  }
 }
 if(measurements.some(item=>item.invalidTime))limitations.push('A measurement has an invalid populated time; it is displayed for review without a derived finding.');
 if(new Set(measurements.map(item=>item.source.eventTime)).size>1)limitations.push('The latest values may come from different measurement times; review each source before combining them.');
 return {measurements,findings};
}

const primaryMappings=[
 ['Circulation','Poor perfusion / suspected shock','Weak pulses / poor perfusion'],
 ['Circulation','Major bleeding','Known or suspected bleeding'],
 ['Circulation','Pulseless','Pulseless on arrest assessment'],
 ['Breathing','Inadequate ventilation','Hypoventilation']
];
const primaryContexts=[
 ['Airway',['Threatened / compromised','Obstructed'],'upper'],
 ['Breathing',['Increased effort','Apnea / gasping'],'lower'],
 ['Disability',['Altered mental status','Unresponsive'],'global'],
 ['Disability',['Focal deficit'],'focal'],
 ['Exposure / environment',['Injury or exposure identified'],'injury']
];
function contextualEvidence(events,run){
 const findings=[],contexts=[],primary=events.filter(event=>event.type==='Primary survey').at(-1);
 if(primary&&(!meaningful(primary.data['Assessment time'])||Number.isFinite(explicitTime(primary.data['Assessment time'])))){
  const pulseTypes=new Set(['Initial assessment','Rhythm & pulse','ROSC','Rearrest','Post-ROSC assessment']);
  const newerPulse=events.filter(event=>pulseTypes.has(event.type)&&ordering(event,primary)>0&&(Object.hasOwn(event.data,'Pulse')||['ROSC','Rearrest'].includes(event.type))).at(-1);
  for(const [field,value,findingId] of primaryMappings)if(primary.data[field]===value){
   let source=sourceFor(primary),label=field+': '+value;
   if(findingId==='Pulseless on arrest assessment'&&newerPulse){
    const invalid=meaningful(newerPulse.data['Assessment time'])&&!Number.isFinite(explicitTime(newerPulse.data['Assessment time']));
    // A later explicit pulse or circulation checkpoint supersedes the older
    // survey. Unknown/contradictory data withholds the old assertion.
    if(invalid||newerPulse.type==='ROSC'||newerPulse.data.Pulse!=='Absent')continue;
    source=sourceFor(newerPulse);label='Pulse: Absent';
   }
   findings.push({...findingMap.get(findingId),id:'survey:'+field,findingId,title:label,label,state:'present',source,group:findingId});
  }
  for(const [field,values,id] of primaryContexts)if(values.includes(primary.data[field])){const gate=byGate.get(id);contexts.push({id:'survey-context:'+field,gateId:id,title:field+': '+primary.data[field],label:field+': '+primary.data[field],refs:gate.refs,source:sourceFor(primary)});}
 }
 const scopeMap={'Trauma':'injury','Obstetric / perinatal':'ob','Neonatal':'child','Respiratory failure':'lower','Shock':'low-flow','Unstable arrhythmia':'rhythm','Cardiac arrest':'rhythm'};
 const scope=scopeMap[run['Clinical scope']];
 if(scope){const gate=byGate.get(scope);contexts.push({id:'encounter-scope',gateId:scope,title:'Documented encounter scope: '+run['Clinical scope'],label:'Documented encounter scope: '+run['Clinical scope'],refs:gate.refs,source:{eventId:null,eventType:'Encounter details',eventTime:null,label:'Encounter details',draft:false}});}
 return {findings,contexts};
}
function contextualNotes(events){
 const types=new Set(['Patient history','Initial assessment','Primary survey','Clinical reassessment','Lab / investigation']);
 const latest=new Map();for(const event of events)if(types.has(event.type)){
  const key=event.type==='Lab / investigation'?event.type+':'+String(event.data['Test / investigation']||event.id).trim().toLowerCase():event.type;
  latest.set(key,event);
 }
 const keys=['Presenting concern','History of present illness','Associated symptoms and pertinent negatives','Relevant medical / surgical history','Medications','Allergies / reactions','Baseline function / context','History limitations','Immediate threats / observations','Examination limitations','Current findings / measurements','Clinical change since last assessment','Ongoing concerns / next step','Mental status / last known baseline'];
 const notes=[];
 for(const event of latest.values()){
  for(const key of keys)if(typeof event.data[key]==='string'&&event.data[key].trim())notes.push({label:key,text:event.data[key],source:sourceFor(event)});
  if(event.type==='Lab / investigation')notes.push({label:'Investigation',text:[event.data['Test / investigation'],event.data['Investigation status'],meaningful(event.data.Result)?'Result: '+event.data.Result+(event.data.Units?' '+event.data.Units:''):''].filter(Boolean).join(' · '),source:sourceFor(event)});
 }
 return notes;
}

export function buildDifferentialEvidence({events=[],run={},draftAssessment=null}={}){
 const current=currentEvents(events),limitations=[];
 const recorded=snapshotEvidence(current,limitations),hasDraft=plain(draftAssessment);
 const assessment=hasDraft?normalizeDifferentialAssessment(draftAssessment):recorded.assessment;
 const source={eventId:null,eventType:'Diagnostic assessment draft',eventTime:null,label:'Unrecorded finding draft',draft:true};
 const direct=hasDraft?Object.entries(assessment.findings).map(([id,state])=>({...findingMap.get(id),state,source,group:id})):recorded.findings;
 const measured=measurementsAndFindings(current,run,limitations),contextual=contextualEvidence(current,run);
 const contexts=[...contextual.contexts,...assessment.gates.map(id=>{const gate=byGate.get(id);return {id:'presentation:'+id,gateId:id,title:gate.title,label:'Selected presentation: '+gate.title,refs:gate.refs,source:hasDraft?source:recorded.gateSources.get(id)||recorded.source||{eventId:null,eventType:'Diagnostic assessment',eventTime:null,label:'Selected presentation',draft:false}};})];
 const notes=contextualNotes(current);
 if(assessment.customNotes.trim())notes.push({label:'Additional observations',text:assessment.customNotes,source:hasDraft?source:recorded.source||source});
 return {findings:[...direct,...measured.findings,...contextual.findings],assessment,recordedAssessment:recorded.assessment,hasDraft,measurements:measured.measurements,contexts,notes,limitations,eventCount:current.length};
}

export function deriveDifferentials({events=[],run={},draftAssessment=null,priors={},contexts={}}={}){
 const evidence=buildDifferentialEvidence({events,run,draftAssessment});
 const modelMode=['Neonatal','Obstetric / perinatal'].includes(run['Clinical scope'])?run['Clinical scope']:run.Mode;
 const models=bayesianModels.map(model=>({...evaluateBayesianModel(model.id,{priorPercent:priors?.[model.id],confirmedContext:contexts?.[model.id],mode:modelMode,events}),chapterId:model.chapterId,expectedContext:model.expectedContext}));
 const ids=new Set();
 for(const finding of evidence.findings)if(finding.state==='present')for(const id of finding.refs)ids.add(id);
 for(const context of evidence.contexts)if(!['disposition','response','mimic'].includes(context.gateId))for(const id of context.refs)ids.add(id);
 for(const model of models)if(model.applicable)ids.add(model.chapterId);
 // Several reference chapters are workflows or comparison frameworks, not
 // diagnoses. They stay in Workup but cannot be promoted to a clinical problem.
 const referenceOnly=new Set(['130','131','149','199','200','202','204','207','210','211','212','213','219']);
 const adultExcluded=new Set(['045','077']);
 const candidates=[...ids].filter(id=>titles[id]&&!referenceOnly.has(id)&&!(run.Mode==='Adult'&&adultExcluded.has(id))).map(id=>{
  const relevant=evidence.findings.filter(item=>item.refs.includes(id));
  const supporting=relevant.filter(item=>item.state==='present');
  const opposing=relevant.filter(item=>item.state==='absent');
  const uncertain=relevant.filter(item=>item.state==='uncertain');
  const assessed=new Set(relevant.map(item=>item.findingId||item.id));
  const missing=findingDefinitions.filter(item=>item.refs.includes(id)&&!assessed.has(item.id)).map(({id,title,label})=>({id,title,label}));
  const supportCount=new Set(supporting.map(item=>item.group||item.id)).size;
  return {id,title:titles[id],supporting,opposing,conflicting:opposing,uncertain,missing,missingCount:missing.length,context:evidence.contexts.filter(item=>item.refs.includes(id)),supportCount,rankingLabel:supportCount?`${supportCount} distinct related ${supportCount===1?'observation':'observations'}`:'Presentation / test context only',models:models.filter(model=>model.chapterId===id),probability:null};
 }).sort((a,b)=>b.supportCount-a.supportCount||a.title.localeCompare(b.title));
 return {evidence,candidates,models,method:'Related findings organize this review list. Published likelihood ratios update a clinician-entered prior only in the supported numerical models.',limitations:[...evidence.limitations,'Reference associations are qualitative; the list is not a calibrated probability ranking, a complete differential or a diagnosis.','Missing observations remain unknown. Not observing an associated sign does not exclude a condition.','Repeated observations are not multiplied, and correlated signs do not become independent likelihood ratios.','Free-text history and notes remain visible as context; their wording is not automatically interpreted as present or absent findings.','Automatic vital-sign associations use limited adult thresholds. Pediatric, neonatal and obstetric interpretation requires explicit clinical findings.']};
}

export function differentialProblemSeed(candidate,result){
 const percent=value=>value>0&&value<0.1?'<0.1%':value>99.9&&value<100?'>99.9%':Number(value).toFixed(1)+'%';
 const evidenceLabel=item=>{
  const source=item.source,time=Number.isFinite(source?.eventTime)?new Date(source.eventTime).toISOString().replace('T',' ').replace('.000Z',' UTC'):'';
  const basis={assessment:'assessed',measurement:'measured',result:'result time',documentation:'recorded'}[source?.timeBasis]||'recorded';
  const origin=source?.draft?'unrecorded draft':source?.eventId?[source.eventType,basis,time].filter(Boolean).join(' · '):'encounter context';
  return (item.label||item.title||item.id)+' ['+origin+']';
 };
 const linked=[...new Set([...(candidate.supporting||[]),...(candidate.opposing||[]),...(candidate.uncertain||[]),...(candidate.context||[])].map(item=>item.source?.eventId).filter(Boolean))];
 const estimates=(candidate.models||[]).filter(model=>model.applicable);
 for(const model of estimates)for(const item of model.evidence)if(item.eventId&&!linked.includes(item.eventId))linked.push(item.eventId);
 const numeric=estimates.map(model=>model.label+': prior '+percent(model.priorPercent)+'; LR '+model.likelihoodRatio.toFixed(3)+'; conditional posterior '+percent(model.posteriorPercent)+'. '+model.source.title+' ('+model.source.url+').');
 return {'Problem / working differential':candidate.title,Status:'Under evaluation','Supporting findings':(candidate.supporting||[]).map(evidenceLabel).join('; '),'Conflicting findings / alternatives':(candidate.opposing||[]).map(item=>'Not observed (does not exclude): '+evidenceLabel(item)).concat((candidate.uncertain||[]).map(item=>'Uncertain: '+evidenceLabel(item))).join('; '),'Missing information / discriminating assessment':(candidate.missing||[]).map(item=>'Not recorded: '+item.title).join('; '),'Clinician interpretation / rationale':['Added for clinician review from qualitative reference associations.',...(candidate.context||[]).map(item=>'Context: '+evidenceLabel(item)),...numeric,result?.evidence?.hasDraft?'Includes unrecorded finding selections; verify and record those observations.':'','Ordering is not diagnostic probability. No diagnosis or exclusion is assigned.'].filter(Boolean).join(' '),'Linked records':linked,'Entry method':'Clinician-selected possible differential; not automatically diagnosed','Reference version':'Findings & differential v1; chapter '+candidate.id};
}
