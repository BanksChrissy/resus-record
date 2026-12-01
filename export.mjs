import {runTiming} from './timing.mjs';
import {VERSION,sources,causes,duration} from './clinical.mjs';
import {medicationName,medicationIdentity,medicationPending,medicationBolusEligible} from './medication-entry.mjs';
import {effectiveEvents,buildHandoffSummary,clinicalDataEntries,formatRecordValue,focusedAssessmentDraft} from './encounter-workflow.mjs';
import {differentialDraftPending} from './differential-state.mjs';

export async function exportPDF(state,events=effectiveEvents(state.events||[]),{mode='clinical'}={}){
 if(!['clinical','full','handoff'].includes(mode))throw Error('Choose clinical, full or handoff for the PDF export.');
 const full=mode==='full',handoffOnly=mode==='handoff';
 const {PDFDocument,StandardFonts,rgb}=window.PDFLib;
 const doc=await PDFDocument.create();
 doc.setTitle('Clinical Workstation - '+(state.run['Run name / number']||'Run'));
 doc.setSubject(handoffOnly?'Recorded handoff summary':full?'Clinical encounter record with full amendment audit':'Clinical encounter record');
 doc.setCreator('Clinical Workstation '+VERSION);
 const regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const W=595.28,H=841.89,M=44,line=14,ink=rgb(.09,.2,.24),muted=rgb(.35,.43,.47);let page,y,pages=[];
 const clean=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[–—]/g,'-').replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/↻/g,'').replace(/’/g,"'");
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 function width(s,font,size){try{return font.widthOfTextAtSize(s,size);}catch{ctx.font=`${font===bold?'bold ':''}${size}px Arial`;return ctx.measureText(s).width;}}
 function newPage(){
  page=doc.addPage([W,H]);pages.push(page);y=H-M;
  page.drawText('CLINICAL WORKSTATION',{x:M,y:y-12,size:11,font:bold,color:ink});
  page.drawText(handoffOnly?'HANDOFF SUMMARY':full?'RECORD + AUDIT':'CLINICAL RECORD',{x:W-165,y:y-12,size:9,font:regular,color:muted});y-=40;
 }
 function room(h=25){if(y-h<48)newPage();}
 async function draw(s,x,size,font,color){
  try{font.encodeText(s);page.drawText(s,{x,y,size,font,color});}
  catch{
   const scale=3;ctx.font=`${font===bold?'bold ':''}${size*scale}px Arial`;canvas.width=Math.ceil(Math.max(1,ctx.measureText(s).width))+8;canvas.height=size*scale*1.8;
   ctx.font=`${font===bold?'bold ':''}${size*scale}px Arial`;ctx.fillStyle='#17323b';ctx.textBaseline='alphabetic';ctx.fillText(s,0,size*scale*1.2);
   const img=await doc.embedPng(canvas.toDataURL('image/png'));page.drawImage(img,{x,y:y-size*.6,width:canvas.width/scale,height:canvas.height/scale});
  }
 }
 async function text(value,{size=10,font=regular,color=ink,indent=0,gap=4}={}){
  for(const paragraph of clean(value).split('\n')){
   let buffer='';
   for(let word of paragraph.split(/(\s+)/)){
    if(width(word,font,size)>W-2*M-indent){
     for(const character of word){if(width(buffer+character,font,size)>W-2*M-indent){room(line);await draw(buffer,M+indent,size,font,color);y-=line;buffer='';}buffer+=character;}continue;
    }
    if(width(buffer+word,font,size)>W-2*M-indent){room(line);await draw(buffer.trimEnd(),M+indent,size,font,color);y-=line;buffer=word.trimStart();}else buffer+=word;
   }
   room(line);await draw(buffer,M+indent,size,font,color);y-=line;
  }
  y-=gap;
 }
 async function heading(s){room(105);y-=10;await text(s,{size:15,font:bold,gap:10});}
 function teamColor(hex){if(!/^#[0-9a-f]{6}$/i.test(hex||''))return muted;return rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);}
 const stamp=value=>typeof value==='number'&&Number.isFinite(value)?new Date(value).toLocaleString('en-GB',{hour12:false})+' ('+Intl.DateTimeFormat().resolvedOptions().timeZone+')':'Not recorded';
 const title=event=>['Treatment worksheet','Operations worksheet'].includes(event.type)?(event.data.Worksheet||'Clinical')+' worksheet':event.type==='Medication'?(medicationName(event.data)||'Medication'):event.type==='Lab / investigation'?(event.data['Test / investigation']||'Investigation'):event.type;
 const rawOriginals=(state.events||[]).filter(event=>event.type!=='Correction'),originalsById=new Map(rawOriginals.map(event=>[event.id,event])),sourceNumbers=new Map(rawOriginals.map((event,index)=>[event.id,'E'+(index+1)]));
 for(const event of events)if(!sourceNumbers.has(event.id))sourceNumbers.set(event.id,'E'+(sourceNumbers.size+1));
 const eventLabels=new Map([...rawOriginals,...events].map(event=>[event.id,`[${sourceNumbers.get(event.id)}] ${title(event)} - ${stamp(event.t)}`]));
 async function dataRows(data,{includeInternal=full}={}){
  for(const [key,value] of clinicalDataEntries(data,{includeInternal})){
   // Attribution names remain readable; lossless JSON retains internal IDs.
   if(['Team member ID','Team color','Documenter ID'].includes(key))continue;
   if(key==='Performed by'){room(25);page.drawCircle({x:M+3,y:y+3,size:3.5,color:teamColor(data['Team color'])});}
   if(value&&typeof value==='object'){
    room(42);await text(key+':',{font:bold,indent:9,gap:1});
    await text(formatRecordValue(value,{eventLabels:key==='Linked records'?eventLabels:null}),{indent:18});
   }else await text(`${key}: ${value}`,{indent:key==='Performed by'?14:9});
  }
 }

 const handoff=buildHandoffSummary(state,events),timing=runTiming(events,state.end||Date.now());
 newPage();await text(state.run['Run name / number']||'Unnamed run',{size:23,font:bold,gap:10});
 await text(handoffOnly?'Handoff from explicitly recorded information':full?'Clinical record with complete amendment history':'Patient assessment, care and disposition',{size:12,color:muted});
 await text(`Exported: ${stamp(Date.now())}`);
 await text(`Encounter opened: ${stamp(state.start)} | ${state.end?'Closed: '+stamp(state.end):'In progress at export'}`);
 await text(`Manual run timer at export: ${duration(timing.elapsed)} (${timing.running?'running':timing.started?'stopped':'not started'}) | Effective events: ${events.length}${full?' | Audit entries: '+(state.events||[]).length:''}`);
 await text('Testing build - independent clinical validation pending. Local run data is saved when browser storage is available. Keep this export as a durable record.',{size:9,color:muted});
 await heading('Encounter context');await dataRows(state.run,{includeInternal:false});
 await text('Blank fields were not entered. Explicit Unknown, Not measured and Not applicable values are preserved. Times use the device clock unless otherwise documented.',{size:9,color:muted});

 const summarySections=handoffOnly?handoff.sections:handoff.sections.filter(section=>section.id==='reviewed-handoff');
 if(handoffOnly||summarySections.length)await heading(handoffOnly?'Factual handoff summary':'Reviewed handoff');
 if(handoffOnly)await text('Compiled from recorded entries only. Source references identify the originating records. Draft text and missing values do not establish clinical findings or performed care.',{size:9,color:muted});
 if(handoffOnly&&!summarySections.length)await text('No clinical information has been recorded for handoff.');
 for(const section of summarySections){
  room(65);await text(section.title,{size:12,font:bold,gap:7});
  for(const item of section.items){
   room(42);await text(`[${sourceNumbers.get(item.sourceId)||item.sourceId}] ${item.label} | ${item.timeLabel||'Recorded'} ${stamp(item.time)}`,{font:bold,size:9});
   await dataRows(Object.fromEntries(item.fields.map(field=>[field.label,field.value])),{includeInternal:false});y-=3;
  }
 }
 await heading('Unfinished documentation');
 if(!handoff.unfinished.length)await text('No unfinished documentation is listed.');
 for(const item of handoff.unfinished){
  room(55);await text(`${item.title}${item.eventId?' ['+sourceNumbers.get(item.eventId)+']':''}${item.draft?' - unrecorded draft':' - recorded, incomplete'}`,{font:bold});
  await text(item.reason,{indent:9});
  if(item.acknowledged)await text('Deliberately left incomplete: '+item.acknowledgementReason,{indent:9});
 }

 if(!handoffOnly){
  await heading('Team - names and colors');
  if(!state.team?.length)await text('No team members entered. Unassigned events have no selected performer.');
  for(const member of state.team||[]){room(25);page.drawCircle({x:M+3,y:y+3,size:4,color:teamColor(member.color)});await text(`${member.name}${member.role?' | '+member.role:''}${member.inactive?' | Removed from active team':''}`,{indent:14});}
  await text('Each event retains its performer name and color as recorded; later roster edits do not rewrite earlier attribution.',{size:9,color:muted});
  if(events.some(event=>['Reversible cause','CPR started','CPR resumed','ROSC','Rearrest','Electrical therapy'].includes(event.type))){
   await heading('Reversible cause status');
   for(const cause of causes){const event=events.filter(event=>event.type==='Reversible cause'&&event.data.Cause===cause[1]).at(-1);await text(`${cause[0]} - ${cause[1]}: ${event?.data.Status||'Not assessed'}`,{font:bold});if(event)await dataRows(Object.fromEntries(Object.entries(event.data).filter(([key])=>key!=='Cause'&&key!=='Status')));}
  }
  await heading('Medication administration totals');
  const medications=events.filter(event=>event.type==='Medication'),administered=medications.filter(event=>event.data.Status==='Administered'),pending=medications.filter(event=>medicationPending(event.data));
  if(!administered.length)await text('No administered medication recorded.');
  if(pending.length)await text(`${pending.length} medication record(s) have details pending. Unknown administration status does not establish that a dose was given.`,{font:bold});
  const incomplete=administered.filter(event=>medicationPending(event.data)||(event.data.Delivery==='Bolus'&&!medicationBolusEligible(event.data)));
  if(incomplete.length)await text(`${incomplete.length} administration(s) have incomplete details. Only sufficiently documented administered boluses contribute to totals below.`,{font:bold});
  const totals=Object.create(null);
  for(const event of administered){if(!medicationBolusEligible(event.data))continue;const key=`${medicationIdentity(event.data)} | ${event.data.Context||'Not entered'} | ${event.data['Dose units']}`;if(!totals[key])totals[key]={count:0,total:0};totals[key].count++;totals[key].total+=Number(event.data['Actual dose / rate']);}
  for(const [key,value] of Object.entries(totals))await text(`${key}: ${Number(value.total.toFixed(4))} total; ${value.count} administered bolus(es).`);
  await text('Different units are kept separate. Infusion rates and changes appear in the timeline; rate sums are not administered totals.',{size:9,color:muted});
  const worksheets=events.filter(event=>event.type==='Treatment worksheet');
  if(worksheets.length){
   await heading('Treatment documentation');await text(`${worksheets.length} worksheet(s); ${worksheets.filter(event=>event.data['Worksheet status']!=='Completed').length} still in progress.`);
   await text('Worksheet timestamps show when documentation was opened. Actual care status, procedure or care time, and operator are recorded separately. Completing documentation does not establish that care was performed.',{size:9,color:muted});
  }
  const operations=events.filter(event=>event.type==='Operations worksheet');
  if(operations.length){await heading('Operations documentation');await text(`${operations.length} worksheet(s); ${operations.filter(event=>event.data['Worksheet status']!=='Completed').length} still in progress.`);await text('Worksheet opening and completion record documentation only. Decisions, actual actions, consultation, witnessing and official submission are recorded separately.',{size:9,color:muted});}
  await heading('Clinical timeline - effective entries');
  for(const event of events.filter(event=>event.type!=='Debrief')){
   room(55);await text(`${stamp(event.t)} | ${['Treatment worksheet','Operations worksheet'].includes(event.type)?title(event):event.type}${event.correction?' [AMENDED]':''} [${sourceNumbers.get(event.id)}]`,{font:bold,gap:7});
   await text(`Recorded: ${stamp(event.entered??event.t)}${event.mode?' | '+event.mode:''}${event.weight?' | Weight snapshot '+event.weight+' kg ('+event.weightBasis+')':''}`,{size:8,color:muted});
   await dataRows(event.data);y-=7;
  }
  const review=events.filter(event=>event.type==='Debrief');
  if(review.length||full){
   await heading('Quality review - separate from clinical facts');if(!review.length)await text('No debrief recorded.');
   for(const event of review){await text(stamp(event.t),{font:bold});await dataRows(event.data);}
  }
 }

 if(full){
  const amendments=(state.events||[]).filter(event=>event.type==='Correction');
  await heading('Amendment audit trail');if(!amendments.length)await text('No corrections or voided entries.');
  for(const correction of amendments){
   const original=originalsById.get(correction.target);
   room(70);await text(`${stamp(correction.entered??correction.t)} | ${correction.voided?'VOID':'AMENDMENT'} | ${original?.type||correction.target} [${sourceNumbers.get(correction.target)||'Unknown source'}]`,{font:bold});
   await dataRows(correction.data);await text('Original event time: '+stamp(original?.t));await text('Original recorded fields:',{font:bold});await dataRows(original?.data||{});
   if(!correction.voided){await text('Corrected event time: '+stamp(correction.correctedTime??original?.t));await text('Replacement fields:',{font:bold});await dataRows(correction.replacement||{});}y-=10;
  }
  const drafts={};
  for(const key of ['flowDrafts','modalDrafts','vitalsDraft','vitalsAmendment','eventDrafts','medEntryDraft','doseDrafts','worksheetDrafts','narrativeDraft','handoffDraft']){
   const value=state[key];if(value!==undefined&&value!==null&&(typeof value==='string'?value.trim():Object.keys(value).length))drafts[key]=value;
  }
  const focused=focusedAssessmentDraft(state);if(focused)drafts['Focused assessment draft']={gates:focused.gates,findings:focused.findings};
  const differential=differentialDraftPending(state);if(differential)drafts['Findings & differential draft']=differential;
  if(Object.keys(drafts).length){await heading('Unrecorded drafts - not clinical facts');await text('These saved drafts were not submitted as clinical entries. They do not establish findings, administration or performed care.',{size:9,color:muted});await dataRows(drafts,{includeInternal:true});}
 }else if(!handoffOnly)await text('Choose Full record with audit to include all original records, amendment history and saved unrecorded drafts.',{size:9,color:muted});
 await heading('Reference version');await text(VERSION);
 if(full)for(const [name,url] of sources){await text(name,{font:bold});await text(url,{size:8,color:muted});}
 for(let index=0;index<pages.length;index++)pages[index].drawText(`CLINICAL WORKSTATION | ${state.end?'Closed encounter':'In progress snapshot'} | ${index+1} / ${pages.length}`,{x:M,y:26,size:8,font:regular,color:muted});
 return doc.save();
}
