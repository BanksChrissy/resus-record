import test from 'node:test';
import assert from 'node:assert/strict';
import {operationsSheetDefinitions,operationsSheetTypes,operationsQuickOptions,operationsQuickFieldLabels,operationsSourcePages,OPERATIONS_PROTOCOL_URL,OPERATIONS_CURRENT_INDEX_URL,operationsHubHTML} from '../operations-catalogue.mjs';

test('operations catalogue includes all supplied topics with blank, optional decisions',()=>{
 const kinds=['Communications','DNR / POLST','Documentation','Hostile mass casualty incident','Inter-facility transfer','Pediatric destination','Prehospital death determination','Public intoxication / mental health crisis','Quality improvement review','Termination of resuscitation','Transport destinations','Trauma field triage','Waiting room criteria'];
 assert.deepEqual(operationsSheetTypes,kinds);
 assert.equal(operationsQuickOptions.length,13);
 for(const kind of kinds){
  const definition=operationsSheetDefinitions[kind],fields=definition.sections.flatMap(section=>section.fields),labels=fields.map(field=>field.label);
  assert.equal(new Set(labels).size,labels.length,'Duplicate scalar field: '+kind);
  assert.ok(operationsQuickOptions.some(option=>option.kind===kind));
  assert.ok(labels.includes('Policy / protocol reference'),kind);
  for(const field of fields){
   assert.equal(field.required,undefined,kind+' / '+field.label);
   assert.equal(field.defaultValue,undefined,kind+' / '+field.label);
   if(field.type==='select')assert.equal(field.options[0],'');
  }
  assert.deepEqual(definition.quickFields,operationsQuickFieldLabels[kind]);
  assert.ok(definition.quickFields.length>=3&&definition.quickFields.length<=5);
  for(const label of definition.quickFields)assert.ok(labels.includes(label),kind+' / '+label);
 }
});

test('actual operational decisions and times remain distinct from documentation completion',()=>{
 const fields=kind=>operationsSheetDefinitions[kind].sections.flatMap(section=>section.fields).map(field=>field.label);
 for(const kind of operationsSheetTypes)assert.ok(!fields(kind).includes('Worksheet status'));
 assert.ok(fields('DNR / POLST').includes('Care decision'));
 assert.ok(fields('Prehospital death determination').includes('Determination time'));
 assert.ok(fields('Termination of resuscitation').includes('Actual resuscitation stop time'));
 assert.ok(fields('Waiting room criteria').includes('Actual transfer-of-care time'));
 assert.ok(fields('Documentation').includes('Actual event time'));
 const tor=operationsSheetDefinitions['Termination of resuscitation'].sections.flatMap(section=>section.fields);
 assert.ok(tor.some(field=>field.label==='Consulted clinician / service'));
 assert.ok(tor.some(field=>field.label==='Advice / order received'));
});

test('every operations sheet links its verified July 2026 protocol page and current index without embedding criteria',()=>{
 const expected=[122,124,126,127,128,129,130,131,132,133,134,135,138];
 assert.deepEqual(operationsSheetTypes.map(kind=>operationsSourcePages[kind]),expected);
 for(const kind of operationsSheetTypes){
  const sheet=operationsSheetDefinitions[kind],source=sheet.source;
  assert.equal(source.edition,'July 1, 2026');
  assert.equal(source.url,OPERATIONS_PROTOCOL_URL+'#page='+operationsSourcePages[kind]);
  assert.equal(source.indexURL,OPERATIONS_CURRENT_INDEX_URL);
  assert.ok(sheet.sourceHTML.includes('href="'+source.url+'"'));
  assert.ok(sheet.sourceHTML.includes('href="'+OPERATIONS_CURRENT_INDEX_URL+'"'));
  assert.match(sheet.sourceHTML,/sheet does not determine eligibility/);
  assert.doesNotMatch(sheet.sourceHTML,/<details[^>]*\bopen\b|Heart rate 60|Systolic BP 100|valid DNR Order/);
 }
});

test('operations hub keeps resume and new actions separate and admits a sourced extra workflow',()=>{
 const worksheets=[
  {id:'comm-1',type:'Operations worksheet',t:1000,data:{Worksheet:'Communications','Worksheet status':'In progress'}},
  {id:'tor-done',type:'Operations worksheet',t:2000,data:{Worksheet:'Termination of resuscitation','Worksheet status':'Completed'}},
  {id:'hidden',type:'Treatment worksheet',t:3000,data:{Worksheet:'Intubation'}},
  {id:'voided',type:'Operations worksheet',t:4000,voided:true,data:{Worksheet:'Communications'}},
  {id:'exception',type:'Operations worksheet',t:5000,data:{Worksheet:'Policy exception / deviation'}}
 ];
 const html=operationsHubHTML({worksheets,clock:time=>'T'+time,extraOptions:[{kind:'Policy exception / deviation',label:'Policy exception / deviation',description:'Decision & follow-up'}]});
 assert.match(html,/<h1>Operations<\/h1>/);
 assert.match(html,/data-action="open-treatment-sheet" data-kind="comm-1"/);
 assert.match(html,/data-action="new-treatment-sheet" data-kind="Communications"/);
 assert.match(html,/data-action="start-treatment-sheet" data-kind="DNR \/ POLST"/);
 assert.match(html,/data-action="open-treatment-sheet" data-kind="exception"/);
 assert.match(html,/Decision &amp; follow-up/);
 assert.match(html,/Completed documentation/);
 assert.match(html,/data-kind="tor-done"/);
 assert.doesNotMatch(html,/data-kind="hidden"|data-kind="voided"|Care: Not recorded/);
 assert.equal((html.match(/aria-label="Start a new /g)||[]).length,14);
});

test('closed encounter disables new operations but preserves existing review and escapes record text',()=>{
 const html=operationsHubHTML({closed:true,clock:()=>'<clock>',worksheets:[{id:'<record>',t:10,data:{Worksheet:'Communications'}}],extraOptions:[{kind:'<extra>',label:'<Unsafe>',description:'A & B'}]});
 assert.match(html,/data-kind="&lt;record&gt;"/);
 assert.match(html,/Started &lt;clock&gt;/);
 assert.match(html,/&lt;Unsafe&gt;/);
 assert.doesNotMatch(html,/<Unsafe>|<record>|<clock>/);
 const starters=[...html.matchAll(/<button[^>]*aria-label="Start a new [^>]*>/g)];
 assert.equal(starters.length,14);
 for(const [button] of starters)assert.match(button,/ disabled/);
 const resume=html.match(/<button[^>]*data-action="open-treatment-sheet"[^>]*>/)[0];
 assert.doesNotMatch(resume,/disabled/);
});
