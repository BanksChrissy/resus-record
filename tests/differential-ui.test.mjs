import test from 'node:test';
import assert from 'node:assert/strict';
import {differentialWorkspaceHTML,differentialSummaryHTML,wireDifferentialWorkspace,filterDifferentialFindings,updateDifferentialFinding} from '../differential-ui.mjs';
import {normalizeDifferentialAssessment} from '../differential-state.mjs';

// Reuse the repository's deliberately limited DOM-adapter pattern. These tests
// check state, event routing and input identity, not visual/browser behavior.
const decode = value => String(value).replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"}[name]));
const voidElements = new Set(['input','br','hr','img','meta','link','source','wbr']);

function matchesSimple(element, selector) {
  const tag = selector.match(/^[a-z][\w-]*/i)?.[0];
  if (tag && element.tag !== tag.toLowerCase()) return false;
  for (const [, name] of selector.matchAll(/\.([\w-]+)/g)) {
    if (!(element.getAttribute('class') || '').split(/\s+/).includes(name)) return false;
  }
  for (const [, name, value] of selector.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
    if (!element.hasAttribute(name) || (value !== undefined && element.getAttribute(name) !== value)) return false;
  }
  return true;
}

class Element {
  constructor(tag, attributes, document) {
    this.tag = tag;
    this.attributes = attributes;
    this.ownerDocument = document;
    this.children = [];
    this.parentElement = null;
    this._open = Object.hasOwn(attributes, 'open');
    this._value = attributes.value;
    if (tag === 'input') this.selectionStart = this.selectionEnd = 0;
  }
  get dataset() { return Object.fromEntries(Object.entries(this.attributes).filter(([key]) => key.startsWith('data-')).map(([key,value]) => [key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()),value])); }
  get isConnected() { return this === this.ownerDocument.body || !!this.parentElement?.isConnected; }
  get value() {
    if (this._value !== undefined) return this._value;
    if (this.tag === 'select') return (this.children.find(el => el.hasAttribute('selected')) || this.children[0])?.getAttribute('value') || '';
    return '';
  }
  set value(value) { this._value = String(value); }
  get open() { return this._open; }
  set open(value) {
    const changed = this._open !== !!value;
    this._open = !!value;
    if (changed) queueMicrotask(() => this.ontoggle?.({target:this}));
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  hasAttribute(name) { return Object.hasOwn(this.attributes, name); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  contains(element) { return this === element || this.children.some(child => child.contains(element)); }
  matches(selector) {
    const parts = selector.trim().split(/\s+(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    if (!matchesSimple(this, parts.pop())) return false;
    let ancestor = this.parentElement;
    while (parts.length) {
      const part = parts.pop();
      while (ancestor && !matchesSimple(ancestor, part)) ancestor = ancestor.parentElement;
      if (!ancestor) return false;
      ancestor = ancestor.parentElement;
    }
    return true;
  }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null; }
  querySelectorAll(selector) { return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  focus() { this.ownerDocument.activeElement = this; }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  scrollIntoView() { this.scrollCount = (this.scrollCount || 0) + 1; }
  set innerHTML(html) {
    if (this.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    this.children.forEach(child => { child.parentElement = null; });
    this.children = parseHTML(html, this.ownerDocument);
    this.children.forEach(child => { child.parentElement = this; });
  }
  set outerHTML(html) {
    const parent = this.parentElement;
    if (this.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    const replacements = parseHTML(html, this.ownerDocument);
    replacements.forEach(child => { child.parentElement = parent; });
    parent.children.splice(parent.children.indexOf(this), 1, ...replacements);
    this.parentElement = null;
  }
  emit(type) { for (let element = this; element; element = element.parentElement) element[`on${type}`]?.({target:this}); }
}

function parseHTML(html, document) {
  const fragment = new Element('fragment', {}, document);
  const stack = [fragment];
  for (const [token] of html.matchAll(/<\/?[a-z][^>]*>/gi)) {
    const closing = token.startsWith('</');
    const tag = token.match(/^<\/?([\w-]+)/)[1].toLowerCase();
    if (closing) {
      while (stack.length > 1) if (stack.pop().tag === tag) break;
      continue;
    }
    const raw = token.slice(tag.length + 1, -1);
    const attributes = {};
    for (const [, key, double, single, bare] of raw.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attributes[key] = decode(double ?? single ?? bare ?? '');
    const element = new Element(tag, attributes, document);
    element.parentElement = stack.at(-1);
    stack.at(-1).children.push(element);
    if (!voidElements.has(tag) && !token.endsWith('/>')) stack.push(element);
  }
  fragment.children.forEach(element => { element.parentElement = null; });
  return fragment.children;
}

function mount(initial={}){
 const document={activeElement:null};document.body=new Element('body',{},document);document.activeElement=document.body;
 const host=new Element('div',{},document);host.parentElement=document.body;document.body.children=[host];
 const calls={assessment:[],settings:[],record:0,add:[],source:[]};
 let state={assessment:normalizeDifferentialAssessment(initial.assessment),settings:{priors:{},contexts:{}},closed:false,result:{evidence:{findings:[],hasDraft:false,limitations:[]},candidates:[],models:[]},...initial};
 const reflect=()=>{
  const support=Object.entries(state.assessment.findings).filter(([,value])=>value==='present').map(([id])=>({id,title:id,source:{draft:true}}));
  state.result={...state.result,candidates:support.length?[{id:'026',title:'Pulmonary edema',supporting:support,opposing:[],missing:[{id:'Orthopnea',title:'Orthopnea'}]}]:[]};
 };
 reflect();host.innerHTML=differentialWorkspaceHTML(state);
 const controller=wireDifferentialWorkspace(host,{
  getState:()=>state,
  onAssessmentChange(value){calls.assessment.push(value);state.assessment=value;state.result.evidence.hasDraft=true;reflect();},
  onSettingsChange(value){calls.settings.push(value);state.settings=value;},
  onRecord(){calls.record++;state.result.evidence.hasDraft=false;state.result.evidence.findings=Object.entries(state.assessment.findings).map(([id,value])=>({id,state:value}));},
  onAdd(value){calls.add.push(value);},onOpenSource(value){calls.source.push(value);}
 });
 return {document,host,calls,controller,get state(){return state;},set state(value){state=value;}};
}
const find=(host,attr,value)=>host.querySelectorAll('['+attr+']').find(element=>element.getAttribute(attr)===value);
const choice=(host,id,state)=>host.querySelectorAll('[data-diff-finding]').find(button=>button.dataset.diffFinding===id&&button.dataset.diffState===state);

test('global finding catalogue is unique, searchable and never converts unknown to absent',()=>{
 const all=filterDifferentialFindings();assert.equal(all.length,98);assert.equal(new Set(all.map(item=>item.id)).size,98);
 const original=normalizeDifferentialAssessment();const selected=updateDifferentialFinding(original,'Bilateral crackles','present');
 assert.equal(original.findings['Bilateral crackles'],undefined);assert.equal(selected.findings['Bilateral crackles'],'present');
 const matches=filterDifferentialFindings({query:'crackles',assessment:selected});
 assert.equal(matches[0].id,'Bilateral crackles');
 assert.equal(matches.some(item=>item.id==='Abrupt dyspnea'),true);
 assert.equal(filterDifferentialFindings({group:'selected',assessment:selected}).length,1);
 assert.deepEqual(updateDifferentialFinding(selected,'Bilateral crackles','clear').findings,{});
 assert.equal(updateDifferentialFinding(selected,'not a real finding','absent').findings['not a real finding'],undefined);
});

test('initial view communicates an empty assessment, with no assumed score or probability',()=>{
 const html=differentialWorkspaceHTML();assert.match(html,/No findings recorded yet/);assert.match(html,/Not entered/);
 assert.match(html,/Unselected findings stay unknown/);assert.match(html,/data-diff-record disabled/);
 assert.doesNotMatch(html,/class="diff-probability"/);assert.doesNotMatch(html,/data-diff-state="present" aria-pressed="true"/);
});

test('finding choices update live suggestions without replacing search, notes or the tapped row',()=>{
 const app=mount(),search=app.host.querySelector('[data-diff-search]'),notes=app.host.querySelector('[data-diff-notes]');
 search.value='crackles';search.focus();search.setSelectionRange(4,4);search.emit('input');
 assert.equal(app.calls.assessment.length,0);assert.equal(app.host.querySelector('[data-diff-search]'),search);assert.equal(app.document.activeElement,search);assert.equal(search.selectionStart,4);
 const present=choice(app.host,'Bilateral crackles','present');present.focus();present.emit('click');
 assert.equal(app.state.assessment.findings['Bilateral crackles'],'present');assert.equal(choice(app.host,'Bilateral crackles','present'),present);assert.equal(app.document.activeElement,present);
 assert.equal(app.host.querySelector('[data-diff-search]'),search);assert.equal(app.host.querySelector('[data-diff-notes]'),notes);
 assert.equal(app.host.querySelector('[data-diff-candidate]').dataset.diffCandidate,'026');
 app.host.querySelector('[data-diff-add]').emit('click');assert.deepEqual(app.calls.add,['026']);
 choice(app.host,'Bilateral crackles','absent').emit('click');assert.equal(app.state.assessment.findings['Bilateral crackles'],'absent');assert.equal(app.host.querySelector('[data-diff-candidate]'),null);
 choice(app.host,'Bilateral crackles','uncertain').emit('click');assert.equal(app.state.assessment.findings['Bilateral crackles'],'uncertain');
 choice(app.host,'Bilateral crackles','clear').emit('click');assert.equal(app.state.assessment.findings['Bilateral crackles'],undefined);
});

test('category filters are presentation only and clearing a selected row removes it without inventing absence',()=>{
 const app=mount({assessment:{findings:{'Bilateral crackles':'present'},gates:['lower'],customNotes:''}});
 find(app.host,'data-diff-filter','selected').emit('click');assert.equal(app.calls.assessment.length,0);assert.equal(app.host.querySelectorAll('[data-diff-row]').length,1);
 const clear=choice(app.host,'Bilateral crackles','clear');clear.focus();clear.emit('click');
 assert.deepEqual(app.state.assessment.findings,{});assert.deepEqual(app.state.assessment.gates,['lower']);assert.equal(app.host.querySelectorAll('[data-diff-row]').length,0);
 assert.equal(app.document.activeElement,app.host.querySelector('[data-diff-search]'));
});

test('notes and pretest entry retain focus and selection while results refresh; only Record submits findings',()=>{
 const app=mount(),notes=app.host.querySelector('[data-diff-notes]'),prior=app.host.querySelector('[data-diff-prior]');
 notes.value='Uncertain duration';notes.focus();notes.selectionStart=9;notes.emit('input');assert.equal(app.state.assessment.customNotes,'Uncertain duration');assert.equal(app.document.activeElement,notes);assert.equal(notes.selectionStart,9);assert.equal(app.calls.record,0);
 prior.value='25.5';prior.focus();prior.setSelectionRange(2,2);prior.emit('input');assert.equal(app.state.settings.priors[prior.dataset.diffPrior],'25.5');assert.equal(app.host.querySelector('[data-diff-prior]'),prior);assert.equal(app.document.activeElement,prior);assert.equal(prior.selectionStart,2);
 const context=app.host.querySelector('[data-diff-context]');context.checked=true;context.emit('change');assert.equal(app.state.settings.contexts[context.dataset.diffContext],true);assert.equal(app.calls.assessment.length,1);
 app.host.querySelector('[data-diff-record]').emit('click');assert.equal(app.calls.record,1);assert.equal(app.state.result.evidence.hasDraft,false);
});

test('closed and storage-locked encounters remain reviewable and reject clinical mutations',()=>{
 for(const flag of ['closed','locked']){
  const app=mount({[flag]:true});choice(app.host,'Bilateral crackles','present').emit('click');
  app.host.querySelector('[data-diff-notes]').emit('input');app.host.querySelector('[data-diff-prior]').emit('input');app.host.querySelector('[data-diff-record]').emit('click');
  assert.equal(app.calls.assessment.length,0);assert.equal(app.calls.settings.length,0);assert.equal(app.calls.record,0);
  find(app.host,'data-diff-filter','Breathing / chest pain').emit('click');assert.ok(app.host.querySelectorAll('[data-diff-row]').length>0);
 }
});

test('evidence displays explicit absence, source links, missing observations and data notices safely',()=>{
 const html=differentialWorkspaceHTML({assessment:{customNotes:'<script>alert(1)</script>'},result:{evidence:{hasDraft:true,limitations:['Source wording changed; choose findings again.']},candidates:[{id:'003',title:'<b>Heart failure</b>',supporting:[{title:'Crackles',source:{eventId:'ev"bad',eventTime:100}}],opposing:[{title:'Orthopnea'}],missing:[{title:'JVP'}]}]}});
 assert.doesNotMatch(html,/<script>|<b>Heart failure<\/b>/);assert.match(html,/&lt;script&gt;/);assert.match(html,/Not observed · does not exclude/);assert.match(html,/Information still missing/);assert.match(html,/Source wording changed/);assert.match(html,/data-diff-source="ev&quot;bad"/);
 const summary=differentialSummaryHTML({result:{evidence:{hasDraft:true},candidates:[{title:'<img onerror=bad>'}]}});assert.match(summary,/&lt;img/);assert.match(summary,/Includes draft findings/);assert.match(summary,/data-kind="differential"/);
});

test('extreme conditional probabilities display bounds rather than rounded certainty',()=>{
 const html=differentialWorkspaceHTML({result:{models:[{id:'race-lvo',applicable:true,priorPercent:.01,posteriorPercent:99.999,likelihoodRatio:2.6,evidence:[]}]}});
 assert.match(html,/&lt;0\.1%/);assert.match(html,/&gt;99\.9%/);assert.doesNotMatch(html,/>100\.0%<|>0\.0%</);
});
