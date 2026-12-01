// Bounded, source-specific Bayesian updates. Broad differential associations
// are intentionally not converted into numerical probabilities here.
import {assessmentToolSummary} from './assessment-tools.mjs';
import {effectiveEvents} from './encounter-workflow.mjs';

const commonLimits=[
 'The pretest estimate must exclude the selected test; including it again would count the same evidence twice.',
 'Uses one current test result. Serial tests, component findings and related clinical signs are not multiplied.',
 'Study performance may differ in this patient and setting. The estimate is conditional, not a confirmed diagnosis or an exclusion decision.'
];

export const bayesianModels=[
 {
  id:'race-lvo',chapterId:'078',label:'Large-vessel occlusion · RACE',
  expectedContext:'Adult with suspected acute stroke assessed using the complete RACE examination by a trained examiner; this estimates large-vessel occlusion within that presentation, not whether any stroke is present.',
  source:{title:'Pérez de la Ossa et al. · RACE prospective validation · Stroke 2014',url:'https://pubmed.ncbi.nlm.nih.gov/24281224/',detail:'357 patients transferred by EMS to a comprehensive stroke centre. RACE ≥5: sensitivity 0.85, specificity 0.68. LR+ = 0.85 / 0.32; LR− = 0.15 / 0.68, derived from the rounded published values.'},
  limitations:[...commonLimits,'A low RACE score does not exclude stroke or every LVO. NIHSS, focal signs and RACE components are not additional independent updates.','No pediatric, neonatal or pregnancy-specific numerical validation is supplied. The study prevalence is not used as a default prior.']
 },
 {
  id:'bnp-heart-failure',chapterId:'003',label:'Acute heart failure · BNP',
  expectedContext:'Adult with acute dyspnea as the main symptom and uncertain acute heart failure, without acute myocardial infarction, renal failure or an already clear non-HF cause; the recorded BNP assay and clinical context are suitable for the cited study.',
  source:{title:'Maisel et al. · Breathing Not Properly study · NEJM 2002',url:'https://www.nejm.org/doi/abs/10.1056/NEJMoa020233',detail:'1,586 ED patients with predominant dyspnea. BNP ≥100 pg/mL: sensitivity 0.90, specificity 0.76. LR+ = 0.90 / 0.24; LR− = 0.10 / 0.76, derived from the rounded published values.'},
  limitations:[...commonLimits,'The study excluded people under 18, acute MI, renal failure, clearly non-HF dyspnea (such as trauma or tamponade), and unstable angina without predominant dyspnea.','This uses the study’s single 100 pg/mL BNP threshold, not an interval model or NT-proBNP. Assay, obesity and clinical context can affect interpretation; no pediatric, neonatal or pregnancy-specific estimate is supplied.']
 }
];

const byId=new Map(bayesianModels.map(model=>[model.id,model]));
const decimal=value=>{
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value!=='string'||!/^\s*(?:\d+(?:\.\d*)?|\.\d+)\s*$/.test(value))return null;
 const number=Number(value);return Number.isFinite(number)?number:null;
};
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
function currentEvents(events){
 const usable=Array.isArray(events)?events.filter(event=>object(event)&&typeof event.id==='string'&&event.id.trim()&&Number.isFinite(event.t)&&(event.type==='Correction'?typeof event.target==='string':object(event.data))):[];
 return effectiveEvents(usable);
}
function observedTime(raw){
 if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(raw))return null;
 const parsed=new Date(raw).getTime();return Number.isFinite(parsed)?parsed:null;
}
function measureTime(event,key){return observedTime(event.data[key])??event.t;}
function latest(events,key){
 return events.slice().sort((a,b)=>measureTime(a,key)-measureTime(b,key)||a.t-b.t||(a.entered??a.t)-(b.entered??b.t)).at(-1);
}
const provenance=(event,label,key)=>{
 const at=observedTime(event.data[key]);
 return {label,eventId:event.id,eventTime:measureTime(event,key),documentedAt:event.t,observedAt:at,timeBasis:at!==null?(key==='Assessment time'?'assessment':'result'):'documentation'};
};
const invalidTime=(event,key)=>{
 const raw=event.data[key];
 if(raw===undefined||raw===null||(typeof raw==='string'&&!raw.trim()))return false;
 return observedTime(raw)===null;
};
function raceEvidence(events){
 const event=latest(events.filter(event=>event.type==='RACE assessment'),'Assessment time');
 if(!event)return {reason:'Record a complete RACE assessment to use this model.',evidence:[]};
 if(event.mode&&event.mode!=='Adult')return {reason:'The source RACE record was documented in a non-adult patient mode.',evidence:[provenance(event,'RACE source population needs review','Assessment time')]};
 if(invalidTime(event,'Assessment time'))return {reason:'The latest RACE assessment has an invalid assessment time.',evidence:[provenance(event,'RACE assessment time needs review','Assessment time')]};
 const summary=assessmentToolSummary('race',event.data);
 if(!summary.complete)return {reason:'The latest RACE assessment is incomplete or has an unresolved motor-side branch. No earlier score is substituted.',evidence:[provenance(event,'Latest RACE assessment is incomplete','Assessment time')]};
 // Recompute from all required component choices; never trust an imported total.
 const positive=summary.score>=5;
 return {likelihoodRatio:positive?0.85/(1-0.68):(1-0.85)/0.68,direction:positive?'increases':'decreases',evidence:[provenance(event,'RACE '+summary.score+' / 9 · '+(positive?'at or above 5':'below 5'),'Assessment time')]};
}
function bnpEvidence(events){
 const event=latest(events.filter(event=>event.type==='Lab / investigation'&&typeof event.data['Test / investigation']==='string'&&event.data['Test / investigation'].trim().toUpperCase()==='BNP'),'Result time');
 if(!event)return {reason:'Record a BNP investigation with a numeric result, pg/mL units and Result available or Reviewed status.',evidence:[]};
 if(event.mode&&event.mode!=='Adult')return {reason:'The source BNP record was documented in a non-adult patient mode.',evidence:[provenance(event,'BNP source population needs review','Result time')]};
 if(invalidTime(event,'Result time'))return {reason:'The latest BNP investigation has an invalid result time.',evidence:[provenance(event,'BNP result time needs review','Result time')]};
 const data=event.data,value=decimal(data.Result),units=typeof data.Units==='string'?data.Units.trim():'';
 if(!['Result available','Reviewed'].includes(data['Investigation status']))return {reason:'The latest BNP investigation has no available or reviewed result. No earlier result is substituted.',evidence:[provenance(event,'Latest BNP result is not available','Result time')]};
 if(value===null||value<0||!/^pg\s*\/\s*ml$/i.test(units))return {reason:'BNP requires a plain nonnegative numeric Result and separate pg/mL Units. Prose, inequalities, NT-proBNP and other units are not inferred.',evidence:[provenance(event,'Latest BNP result or units need review','Result time')]};
 const positive=value>=100;
 return {likelihoodRatio:positive?0.90/(1-0.76):(1-0.90)/0.76,direction:positive?'increases':'decreases',evidence:[provenance(event,'BNP '+value+' pg/mL · '+(positive?'at or above 100':'below 100'),'Result time')]};
}

export function evaluateBayesianModel(modelId,{priorPercent,confirmedContext,mode,events=[]}={}){
 const model=byId.get(modelId),prior=decimal(priorPercent);
 const result={id:String(modelId??''),label:model?.label||'Unknown model',applicable:false,reason:'',priorPercent:prior!==null&&prior>0&&prior<100?prior:null,posteriorPercent:null,likelihoodRatio:null,direction:null,evidence:[],source:model?.source||{title:'',url:'',detail:''},limitations:model?[...model.limitations]:[]};
 if(!model)return {...result,reason:'Choose a supported Bayesian model.'};
 const observation=model.id==='race-lvo'?raceEvidence(currentEvents(events)):bnpEvidence(currentEvents(events));
 result.evidence=observation.evidence;
 if(mode!=='Adult')return {...result,reason:'This numerical model is restricted to the adult study population. Pediatric, neonatal and unspecified modes have no estimate.'};
 if(confirmedContext!==true)return {...result,reason:'Confirm the specific study population and test context before using this estimate.'};
 if(result.priorPercent===null)return {...result,reason:'Enter a pretest probability greater than 0% and less than 100%, before considering this test. No default prevalence is assumed.'};
 if(observation.reason)return {...result,reason:observation.reason};
 const priorProbability=result.priorPercent/100,odds=priorProbability/(1-priorProbability)*observation.likelihoodRatio;
 return {...result,applicable:true,reason:'One source-specific test updates the entered pretest estimate.',posteriorPercent:100*odds/(1+odds),likelihoodRatio:observation.likelihoodRatio,direction:observation.direction};
}
