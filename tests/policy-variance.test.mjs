import test from 'node:test';
import assert from 'node:assert/strict';
import {POLICY_VARIANCE,CONTROLLED_RECONCILIATION,policyQuickOptions,policySheetDefinitions,policySheetTypes,POLICY_SOURCE_LINKS,policyDocumentationGaps,controlledVolumeCheck,policyReviewHTML,policyGuidanceHTML,policyContextSeed} from '../policy-variance.mjs';

const variance={Situation:'Clinical / operational variance','Action status':'Not performed','Medical control status':'Not contacted','Brief factual account / rationale':'Equipment was unavailable; alternative care documented.','Policy / protocol and section':'Applicable agency policy, section 3'};
const extraordinary={...variance,Situation:'Physician-directed extraordinary care','Action status':'Proposed / not yet performed','Medical control status':'Specific order received','Ordering / consulting physician':'Dr Example','Order / advice time':'2026-12-01T10:00','Exact order / advice received':'Specific instruction documented.','Not addressed elsewhere in protocols':'Physician and provider agreed','Best interest of patient agreement':'Physician and provider agreed','Provider capability':'Provider confirmed capability','Scope / credential verification':'Within verified scope'};
const completedWaste={
 'Medication / product':'Example medication','Waste status':'Completed','Administering provider':'Clinician A',
 'Available vial volume (mL)':'10','Administered volume (mL)':'8','Remaining / waste volume (mL)':'2','Other accounted volume (mL)':'0',
 'Witness presence':'In person / face-to-face','Witness name':'Clinician B','Witness role':'Receiving hospital RN','Volume comparison result':'Both parties agree',
 'Vial presented to witness':'Confirmed','Remainder drawn or syringe volume compared in person':'Confirmed','Approved medication disposal container':'Used',
 'Actual waste time':'2026-12-01T10:10','Transfer of care time':'2026-12-01T10:05','Waste location / disposal device':'Receiving facility medication disposal container',
 'ePCR administration documentation':'Completed in official system','ePCR reference':'ePCR-1','Witness signature in ePCR':'Recorded in ePCR',
 'Approved controlled-substance tracking entry':'Completed in official system','Tracking transaction reference':'tracking-1'
};
const gaps=(kind,data)=>policyDocumentationGaps(kind,data).join('\n');
const volume=(available,administered,remainder,other)=>({'Available vial volume (mL)':available,'Administered volume (mL)':administered,'Remaining / waste volume (mL)':remainder,'Other accounted volume (mL)':other});

test('policy definitions expose compact optional entry without clinical or signature defaults',()=>{
 assert.deepEqual(policySheetTypes,[POLICY_VARIANCE,CONTROLLED_RECONCILIATION]);
 assert.deepEqual(policyQuickOptions.map(option=>option.kind),policySheetTypes);
 for(const kind of policySheetTypes){
  const def=policySheetDefinitions[kind],scalar=def.sections.flatMap(section=>section.fields),fields=[...scalar,...(def.rows||[]).flatMap(row=>row.fields)];
  assert.equal(new Set(scalar.map(field=>field.label)).size,scalar.length);
  assert.ok(def.quickFields.length>=3&&def.quickFields.length<=5);
  for(const label of def.quickFields)assert.ok(scalar.some(field=>field.label===label));
  for(const field of fields){
   assert.equal(field.required,undefined,field.label);
   assert.equal(field.defaultValue,undefined,field.label);
   assert.equal(field.value,undefined,field.label);
   if(field.type==='select')assert.equal(field.options[0],'');
  }
 }
});

test('empty and completed worksheets do not invent action, contact, waste, or approval',()=>{
 for(const kind of policySheetTypes){
  const data=Object.freeze({'Worksheet status':'Completed'}),before=JSON.stringify(data);
  const result=policyDocumentationGaps(kind,data);
  assert.ok(result.length>0);
  assert.equal(JSON.stringify(data),before);
  assert.doesNotMatch(policyReviewHTML(kind,data),/authorized|approved to|report submitted|waste completed/i);
 }
 assert.deepEqual(policyDocumentationGaps('Intubation',{'Supervisor notification':'Pending'}),[]);
 assert.equal(policyReviewHTML('Intubation',{}),'');
});

test('basic variance gaps describe missing documentation and permit saving',()=>{
 assert.deepEqual(policyDocumentationGaps(POLICY_VARIANCE,variance),[]);
 const html=policyReviewHTML(POLICY_VARIANCE,variance);
 assert.match(html,/documentation check, not authorization or submission/);
 assert.match(policyReviewHTML(POLICY_VARIANCE,{}),/Entries can be saved while information is pending/);
 const result=gaps(POLICY_VARIANCE,{});
 for(const label of ['Situation','Action status','Medical control status','Specific variance and rationale','Policy / protocol and section'])assert.ok(result.includes(label));
});

test('advice and unfulfilled orders retain who, what, and when',()=>{
 const advice={...variance,'Medical control status':'Advice received'};
 for(const label of ['Ordering / consulting physician','Exact order / advice received','Order / advice time'])assert.ok(gaps(POLICY_VARIANCE,advice).includes(label));
 const unfulfilled={...variance,Situation:'Order cannot be carried out','Ordering physician notified of unfulfilled order':'Notified'};
 const result=gaps(POLICY_VARIANCE,unfulfilled);
 for(const label of ['Ordering / consulting physician','Reason order could not be carried out','Unfulfilled order notification time','Provider OEMSTS notification','Care record made available to OEMSTS','QI referral status'])assert.ok(result.includes(label));
 assert.doesNotMatch(result,/Physician OEMSTS notification/,'separate physician OEMSTS reporting is the extraordinary-care branch');
});

test('proposed extraordinary care does not invent actual care or trigger completed-care reporting',()=>{
 const data=Object.freeze({...extraordinary});
 assert.deepEqual(policyDocumentationGaps(POLICY_VARIANCE,data),[]);
 assert.equal(data['Actual action time'],undefined);
 assert.equal(data['Provider OEMSTS notification'],undefined);
 const performed={...data,'Action status':'Performed'};
 for(const label of ['Actual action time','Acting clinician / role','Action actually taken','Patient response / observed findings','Provider OEMSTS notification','Physician OEMSTS notification','Care record made available to OEMSTS','QI referral status'])assert.ok(gaps(POLICY_VARIANCE,performed).includes(label));
});

test('explicit uncertainty or disagreement is preserved rather than counted as agreement',()=>{
 const data={...extraordinary,'Medical control status':'Unable to reach','Not addressed elsewhere in protocols':'Agreement not established','Best interest of patient agreement':'Uncertain','Provider capability':'Provider unable to perform','Scope / credential verification':'Scope concern raised'};
 const result=gaps(POLICY_VARIANCE,data);
 for(const phrase of ['specific extraordinary-care order is not documented','agreement not established','uncertain','provider unable to perform','scope concern raised'])assert.ok(result.includes(phrase));
 assert.equal(data['Medical control status'],'Unable to reach');
});

test('completed documentation keeps pending notifications and official-system follow-up visible',()=>{
 const data={...extraordinary,'Action status':'Performed','Actual action time':'2026-12-01T10:01','Acting clinician / role':'Clinician A','Action actually taken':'Actual care as documented.','Patient response / observed findings':'Observed response.','Provider OEMSTS notification':'Pending','Physician OEMSTS notification':'Attempted; not reached','Care record made available to OEMSTS':'In progress','QI referral status':'Unknown'};
 const result=policyDocumentationGaps(POLICY_VARIANCE,data);
 assert.deepEqual(policyDocumentationGaps(POLICY_VARIANCE,{...data,'Worksheet status':'Completed'}),result);
 for(const phrase of ['Provider OEMSTS notification: pending','Physician OEMSTS notification: attempted; not reached','Care record made available to OEMSTS: in progress','QI referral status: unknown'])assert.ok(result.includes(phrase));
});

test('recorded notification, record availability and referral need their factual times or references',()=>{
 const data={...variance,'Supervisor notification':'Notified','Provider OEMSTS notification':'Notified','Physician OEMSTS notification':'Notified','Care record made available to OEMSTS':'Completed in official system','QI referral status':'Completed in official system','Protocol deviation form status':'Completed in official system'};
 const result=gaps(POLICY_VARIANCE,data);
 for(const label of ['Supervisor notification time','Supervisor / contact','Provider OEMSTS notification time','Physician OEMSTS notification time','Care record availability time','QI referral / follow-up reference','Official report / submission reference'])assert.ok(result.includes(label));
});

test('not-required selections retain a policy basis and cannot erase an explicit pathway',()=>{
 const data={...extraordinary,'Action status':'Performed','Provider OEMSTS notification':'Not required per documented policy'};
 assert.match(gaps(POLICY_VARIANCE,data),/Follow-up exception \/ policy basis not documented/);
 const explained={...data,'Follow-up exception / policy basis':'Claimed exception to verify.'};
 assert.match(gaps(POLICY_VARIANCE,explained),/Provider OEMSTS notification marked not required; review the selected pathway/);
 assert.doesNotMatch(gaps(POLICY_VARIANCE,explained),/Follow-up exception \/ policy basis not documented/);
});

test('completed waste needs documented in-person comparison and official record details',()=>{
 assert.deepEqual(policyDocumentationGaps(CONTROLLED_RECONCILIATION,completedWaste),[]);
 const partial={'Medication / product':'Example medication','Waste status':'Completed'};
 const result=gaps(CONTROLLED_RECONCILIATION,partial);
 for(const label of ['Administering provider','Witness presence','Witness name','Witness role','Vial presented to witness','Remainder drawn or syringe volume compared in person','Available vial volume (mL)','Other accounted volume (mL)','Transfer of care time','Actual waste time','Witness signature in ePCR','ePCR administration documentation','Approved controlled-substance tracking entry'])assert.ok(result.includes(label));
 const html=policyReviewHTML(CONTROLLED_RECONCILIATION,completedWaste);
 assert.match(html,/does not confirm witnessed reconciliation/);
});

test('a typed witness name cannot satisfy physical witnessing, signature or disposal',()=>{
 const data={...completedWaste,'Witness name':'Present name','Witness presence':'Not in person','Witness role':'Other / requires verification','Vial presented to witness':'Not confirmed','Remainder drawn or syringe volume compared in person':'Unable to verify','Approved medication disposal container':'Unavailable','Witness signature in ePCR':'Pending'};
 const result=gaps(CONTROLLED_RECONCILIATION,data);
 for(const phrase of ['not in person','Witness role requires verification','Vial presented to witness: not confirmed','Remainder drawn or syringe volume compared in person: unable to verify','Approved medication disposal container: unavailable','Witness signature in ePCR: pending'])assert.ok(result.includes(phrase));
 assert.equal(data['Witness signature in ePCR'],'Pending');
});

test('controlled discrepancies retain supervisor, coordinated review and leadership notification follow-up',()=>{
 const data={...completedWaste,'Volume comparison result':'Discrepancy identified','Waste status':'Stopped because of concern','Worksheet status':'Completed'};
 const result=gaps(CONTROLLED_RECONCILIATION,data);
 for(const label of ['Brief factual account / concern','Transaction response','Operations supervisor notification','Clinical department review','Operations department review','Medical Director notification','Clinical Manager notification','Operations Manager notification'])assert.ok(result.includes(label));
 const reported={...data,'Operations supervisor notification':'Notified','Clinical department review':'Completed in official system','Operations department review':'In progress'};
 for(const label of ['Operations supervisor notification time','Operations supervisor / contact','Official incident report reference','Operations department review: in progress'])assert.ok(gaps(CONTROLLED_RECONCILIATION,reported).includes(label));
});

test('pending waste and incomplete official records remain visible regardless of worksheet completion',()=>{
 const data={'Medication / product':'Example medication','Waste status':'Pending','Worksheet status':'Completed','ePCR administration documentation':'Pending','Approved controlled-substance tracking entry':'In progress','Witness signature in ePCR':'Not obtained'};
 const result=gaps(CONTROLLED_RECONCILIATION,data);
 for(const phrase of ['Waste status: pending','ePCR administration documentation: pending','Approved controlled-substance tracking entry: in progress','Witness signature in ePCR: not obtained'])assert.ok(result.includes(phrase));
});

test('no-remainder documentation does not require a fabricated waste witness and checks contradicting volume',()=>{
 const data={...completedWaste,'Waste status':'No remainder to waste',...volume('10','10','0','0')};
 for(const key of ['Witness presence','Witness name','Witness role','Volume comparison result','Vial presented to witness','Remainder drawn or syringe volume compared in person','Actual waste time','Witness signature in ePCR','Transfer of care time','Waste location / disposal device','Approved medication disposal container'])delete data[key];
 assert.deepEqual(policyDocumentationGaps(CONTROLLED_RECONCILIATION,data),[]);
 assert.match(gaps(CONTROLLED_RECONCILIATION,{...data,...volume('10','8','2','0')}),/No remainder is selected but a nonzero remaining/);
});

test('recorded waste timing conflicts prompt a factual explanation without rewriting times',()=>{
 const beforeTransfer={...completedWaste,'Actual waste time':'2026-12-01T10:04'};
 assert.match(gaps(CONTROLLED_RECONCILIATION,beforeTransfer),/outside transfer-of-care \/ facility-clear times/);
 assert.match(gaps(CONTROLLED_RECONCILIATION,beforeTransfer),/Timing \/ transaction exceptions not documented/);
 assert.equal(beforeTransfer['Actual waste time'],'2026-12-01T10:04');
 assert.match(gaps(CONTROLLED_RECONCILIATION,{...completedWaste,'Facility clear time':'2026-12-01T10:09'}),/outside transfer-of-care/);
 assert.doesNotMatch(gaps(CONTROLLED_RECONCILIATION,{...completedWaste,'Facility clear time':'2026-12-01T10:11'}),/outside transfer-of-care/);
});

test('volume arithmetic requires four explicit finite nonnegative values, including zero other volume',()=>{
 assert.equal(controlledVolumeCheck(volume('10','8','2','')),null);
 assert.equal(controlledVolumeCheck(volume('10','8','2',undefined)),null);
 for(const bad of [null,true,false,{},[],NaN,Infinity,-1,'-1','NaN','Infinity','0x10','1e2','1,000','1e','-',' '])assert.equal(controlledVolumeCheck(volume(bad,'0','0','0')),null,String(bad));
 assert.deepEqual(controlledVolumeCheck(volume('0',0,'0.0','0')),{difference:0,differenceText:'0',balanced:true,unit:'mL'});
 assert.deepEqual(controlledVolumeCheck(volume('1.','.25','.75','0')),{difference:0,differenceText:'0',balanced:true,unit:'mL'});
 assert.equal(controlledVolumeCheck(volume('9'.repeat(400),'0','0','0')),null);
 assert.equal(controlledVolumeCheck(volume('0.'+'0'.repeat(400)+'1','0','0','0')),null);
});

test('decimal comparison does not hide a small difference or manufacture floating-point noise',()=>{
 assert.equal(controlledVolumeCheck(volume('0.3','0.1','0.2','0')).balanced,true);
 assert.deepEqual(controlledVolumeCheck(volume('0.3','0.1','0.1999999','0')),{difference:0.0000001,differenceText:'0.0000001',balanced:false,unit:'mL'});
 assert.deepEqual(controlledVolumeCheck(volume(1e-7,0,0,0)),{difference:1e-7,differenceText:'0.0000001',balanced:false,unit:'mL'});
 assert.deepEqual(controlledVolumeCheck(volume('1','2','0','0')),{difference:-1,differenceText:'-1',balanced:false,unit:'mL'});
 assert.equal(controlledVolumeCheck(volume('100.0','0','0','0')).differenceText,'100');
});

test('arithmetic differences and additional accounted volume remain reviewable without changing facts',()=>{
 const data=Object.freeze({...completedWaste,...volume('10','7','2','0')});
 assert.match(gaps(CONTROLLED_RECONCILIATION,data),/Entered volume difference: 1 mL/);
 assert.match(gaps(CONTROLLED_RECONCILIATION,data),/Operations supervisor notification not documented/);
 assert.equal(data['Volume comparison result'],'Both parties agree');
 const other={...completedWaste,...volume('10','7','2','1')};
 assert.match(gaps(CONTROLLED_RECONCILIATION,other),/Other volume \/ reconciliation explanation not documented/);
 assert.doesNotMatch(gaps(CONTROLLED_RECONCILIATION,{...other,'Other volume / reconciliation explanation':'Spillage recorded separately.'}),/Other volume \/ reconciliation explanation not documented/);
});

test('source guidance distinguishes policy versions, documentation, and actual authorization',()=>{
 const varianceGuidance=policyGuidanceHTML(POLICY_VARIANCE),controlledGuidance=policyGuidanceHTML(CONTROLLED_RECONCILIATION);
 for(const phrase of ['July 1, 2026','p. 5','April 6, 2015','does not expand scope','does not contact a physician or submit a report'])assert.ok(varianceGuidance.includes(phrase));
 for(const phrase of ['pp. 1–4','face-to-face','typed witness name','No effective date is visible','does not replace the official ePCR'])assert.ok(controlledGuidance.includes(phrase));
 assert.ok(varianceGuidance.includes(POLICY_SOURCE_LINKS.protocols));
 assert.ok(varianceGuidance.includes(POLICY_SOURCE_LINKS.current));
 assert.ok(varianceGuidance.includes(POLICY_SOURCE_LINKS.deviation));
 assert.doesNotMatch(varianceGuidance+controlledGuidance,/<details[^>]*\bopen\b|signature has been verified|override approved/);
 assert.equal(policyGuidanceHTML('Intubation'),'');
});

test('review output escapes imported wording and context links copy no care or witness facts',()=>{
 const html=policyReviewHTML(CONTROLLED_RECONCILIATION,{...completedWaste,'Witness presence':'<img src=x onerror=alert(1)>'});
 assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img/);
 const original=Object.freeze({id:'med-1',type:'Medication',data:Object.freeze({Drug:'Other','Other drug / fluid':'Example medication',Dose:'5',Status:'Given','Weight (kg)':'80','Administered at':'2026-12-01T10:00'})});
 assert.deepEqual(policyContextSeed(original,{'Run name / number':'Synthetic run'}),{'Agency / incident reference':'Synthetic run','Linked records':['med-1'],Context:'Medication','Medication / product':'Example medication'});
 assert.deepEqual(policyContextSeed({id:'procedure-1',type:'Treatment worksheet',data:{Worksheet:'Intubation','Care status':'Performed'}}),{'Linked records':['procedure-1'],Context:'Procedure'});
 assert.deepEqual(policyContextSeed(null),{});
});
