// Public study prompts only. Local page numbers refer to the PDF scans, not
// the printed footer. Do not encode dated treatment rules or personal details.
const local=(pages,...lines)=>({source:'mwa',pages,lines});
const scan=(pages,...lines)=>({source:'amr',pages,lines});
const gmr=(pages,...lines)=>({source:'gmr',pages,lines});
const snhd=(page,section,...lines)=>({source:'snhd',page,pages:'§ '+section+' · p. '+page,lines});
const card=(id,title,tags,...blocks)=>({id,title,tags,blocks});
export const agencySources={
 gmr:{name:'GMR Code of Business Conduct & Ethics',label:'GMR',date:'Revised May 28, 2026',url:'https://www.globalmedicalresponse.com/docs/about/code-of-business-conduct-ethics'},
 snhd:{name:'SNHD EMS Regulations',label:'SNHD',date:'Jan 23, 2020 · listed by SNHD',url:'https://media.southernnevadahealthdistrict.org/download/ems/2020/20200123-EMS-Regulations-FINAL.pdf'},
 mwa:{name:'MedicWest Clinical Policy and Procedure Manual',label:'MedicWest',date:'Apr 6, 2015 · historical',review:true},
 amr:{name:'AMR / MedicWest controlled substances policy and procedure',label:'AMR / MedicWest',date:'Undated · verify locally',review:true}
};
export const agencyTopics=[
 card('controlled','Controlled drug transactions','narcotic fentanyl ketamine morphine versed benzodiazepine sedation paralytic inventory restock count discrepancy order medication access tracking custody',
  gmr('p. 10','Check the order, scope and local protocol. Each controlled substance transaction requires at least two employees and both signatures on the appropriate records.',
   'Report a count or record discrepancy immediately to the on-duty supervisor.'),
  snhd(66,'1200.100–200','In service, secure controlled stock in a locked cabinet inside the unit or under direct physical control of a licensed paramedic or EMS RN. Review the PCR for drug, dose, route, time, order, EMS number and applicable signatures.'),
  snhd(67,'1200.400','Check the separate controlled substance record for the administration and any waste.'),
  scan('pp. 1–2','Does the local list include this product, even if it is a sedative, paralytic or induction agent? Check the current crew assignment and credential rules for access, possession and administration.','Are provisional staff supervised as required? Check limits for AEMTs and supervisors separately. Do the official ePCR and tracking entries agree?')),
 card('waste','Waste & discrepancies','witness narcotic controlled diversion supervisor mismatch count signature vial fentanyl waste discrepancy',
  gmr('p. 10','Report any count or record mismatch immediately to the on-duty supervisor. Confirm the two-employee transaction and signature requirements.'),
  snhd(68,'1200.500','For a leftover controlled unit dose after administration, both the person wasting it and the separate witness must each be an RN, physician, registered pharmacist or licensed paramedic. Both must enter the waste in the controlled substance record.',
   'A supervisor title or AEMT credential alone does not establish eligibility. A hospital credential alone does not establish GMR employee participation. Verify both requirements before relying on a witness.'),
  scan('pp. 3–4','What is the current window between transfer of care and clearing? Was the transaction face-to-face with the vial present and volumes compared?',
   'Confirm the approved disposal method, witness signature in the official ePCR, tracking entry and escalation for a discrepancy. A typed name here cannot witness waste.')),
 card('medication','Medication error or reaction','drug safety allergy wrong dose reaction medication adverse event physician notification',
  snhd(66,'1200.200 II','Immediately report an administration error or unusual medication reaction to the receiving physician and document it in the official prehospital care record.'),
  gmr('p. 9','Immediately notify the supervisor of a safety concern. The safety reporting tool in Okta is also recommended.')),
 card('safety','Safety & escalation','supervisor reporting incident injury near miss error qa qi clinical concern event hotline okta',
  gmr('pp. 9, 16','Report safety concerns to a supervisor immediately, including near misses and events without harm. GMR also recommends its Okta safety reporting tool.',
   'Ethics & Compliance · 303-495-1265. Anonymous 24-hour hotline · 877-631-5722.'),
  local('pp. 8–9','Which incident report and clinical review process applies? Who has been notified, when and through which approved channel?')),
 card('privacy','Approved systems & privacy','app PHI HIPAA data export sharing records device lost breach privacy Okta GPS policy',
  gmr('pp. 14–16','Use GMR-approved systems for work. Limit personal information to what the task requires. Report suspected loss, theft, misuse or inappropriate access immediately to Ethics & Compliance.',
   'Ethics & Compliance · 303-495-1265. Privacy Office · privacy@gmr.net.')),
 card('chart','ePCR & narrative','patient care report documentation vitals chart addendum correction transmission MCI ECG billing',
  gmr('p. 11','Keep the official patient record accurate and complete so it supports clinical decisions and billing.'),
  local('pp. 20–23','Who provided continuous care? Does the narrative account for the timeline, assessment, serial vitals, response to each intervention and unavailable information?',
   'Check monitor attachments, one record per patient, submission status and the current addendum process. Saving here does not transmit an ePCR.')),
 card('signatures','Signatures & mileage','guardian ePCR miles signature refusal transport crew representative patient billing odometer',
  local('pp. 20–22','Check the appropriate patient, representative or guardian signature and any reason the patient could not sign. Did each crew member sign their own entry?',
   'Verify actual transport mileage from the odometer and the required precision. Identify missing information without guessing.')),
 card('transfer','Handoff & transfers','handover report four hours destination IFT transport CCT transfer preliminary accepting facility hospital 4 hours',
  snhd(76,'1300.410','On delivery, give the receiving facility electronic access or a completed PCR. If incomplete, make a preliminary copy available before returning to service and the completed record available within four hours.'),
  local('pp. 13–14, 20–22','Confirm the appropriate crew level, clinical consult path for a specialty transfer and the receiving clinician. What remains to be transmitted or signed?')),
 card('cancel','Cancellation & no contact','cancelled canceled wave off waved off fire dispatch unable locate no transport not found nontransport',
  local('pp. 15–19, 21','Was the unit en route or already on scene? Who cancelled, what was relayed, was there contact and who took over?',
   'If no one was found, what search or contact attempts occurred? Check the current disposition code, ePCR and submission rules even if there was no transport.')),
 card('refusal','Refusal & nontransport','AMA RMA decline refused release guardian signature risks evaluate refusal non transport',
  gmr('p. 8','Patients have a right to information about the consequences of refusing treatment.'),
  local('pp. 16–17, 22','Check the current refusal process. What was declined, why, and what risks, alternatives and follow-up were discussed?',
   'Review vitals, treatment response, consultation, decision maker, witness and who obtained the official form. A missing signature is not a documented refusal.')),
 card('scope','Crew level & scope','provider credential ALS BLS AEMT paramedic ride in attend upgrade deterioration',
  local('pp. 26–31, 37–38','Which credential and local privileges apply to this task? Who is attending, and when did responsibility change?',
   'Check the current escalation and staffing rules after deterioration or a change in care needs. The old provider-level criteria cannot determine today’s assignment.')),
 card('direction','Medical direction & variance','telemetry consult physician order deviation medical control unusual order unable OEMSTS supervisor CCT',
  local('pp. 13–14, 44','Is the concern clinical or operational? Check the current medical control, specialty consultation and supervisor paths.',
   'Review actual contact attempts, order, read-back, capability, what happened and why. Check separate agency and SNHD reporting requirements, including orders that could not be carried out.')),
 card('directive','DNR & conflicting instructions','POLST directive family conflict resuscitation orders death',
  local('pp. 45–46','Which directive was available? What was unclear or disputed, who was consulted and what direction was received?',
   'Check the current SNHD process and documentation for the directive, actual care and transfer of the document. This guide cannot establish validity or authorize withholding care.')),
 card('restraint','Restraint review','behavioral safety restraint monitoring agitation capacity reassess circulation',
  local('pp. 47–48','Review the specific safety concern, authority, less restrictive efforts, consultation and what was actually used.',
   'Check the current monitoring interval. Review airway, circulation, limb checks, vital signs, supervision, release and transfer.')),
 card('psych','Psychiatric transfer','behavioral mental health hold legal 2000 paperwork security psychiatric restraint IFT',
  local('pp. 54–56','What paperwork and signatures are required now? Confirm the transport basis, sending and receiving contacts, and any safety concerns.',
   'If paperwork or transport safety is disputed, review the discussion with the sending clinician and escalation to operations. This guide does not determine hold validity.')),
 card('airway','Airway & waveform records','ETCO2 ET tube ETT intubation capnography SGA supraglottic ventilator monitor Bluetooth fire ECG',
  local('pp. 20–22, 62','Review confirmation and monitoring documentation. Was the waveform saved and attached to the official record, including when another crew transported?',
   'Check the current receiving-clinician verification and monitor transfer failure procedures. Who was notified if the upload failed?')),
 card('exposure','Blood or sharps exposure','needle stick needlestick infection sharps occupational blood contamination supervisor',
  gmr('p. 9','Immediately report safety concerns to your supervisor.'),
  local('pp. 32–36','Use the current occupational exposure process urgently. Check incident reporting, supervisor notification and follow-up evaluation.')),
 card('equipment','Equipment & medication security','tamper theft stock ALS supply jump bag oxygen temperature heat storage equipment repair',
  snhd(66,'1200.100','Check manufacturer storage limits for controlled substances and dangerous drugs.'),
  local('pp. 13, 40, 50–52','Review security, possible tampering or loss, oxygen supply and temperature exposure. Which equipment was isolated, who was notified and what replacement or repair is pending?')),
 card('downtime','ePCR outage & corrections','offline equipment failure laptop server paper PCR Bluetooth downtime chart addendum IT incomplete',
  local('pp. 21–23','Was the problem with the device, monitor transfer or server? Check the current IT and supervisor escalation plan and authority for any alternate record.',
   'Confirm pending transmissions, addenda and responsibility before shift change. Approval of this workstation for downtime use is unverified.'))
];

const words=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const index=agencyTopics.map(({id,title,tags,blocks})=>[id,words([title,tags,...blocks.flatMap(b=>[agencySources[b.source].label,b.pages,...b.lines])].join(' '))]);
export function findAgencyTopics(query=''){
 const tokens=words(query).split(' ');
 return index.filter(([,text])=>tokens.every(token=>text.includes(token))).map(([id])=>id);
}

