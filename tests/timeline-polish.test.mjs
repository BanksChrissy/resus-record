import test from 'node:test';
import assert from 'node:assert/strict';
import {timelineControlsHTML,wireTimelineControls} from '../timeline-ui.mjs';
import {sheetDestination} from '../touch-flow.mjs';
import {workspaceNames} from '../workstation.mjs';

test('empty timeline shortcuts only navigate to existing tools and omit clinical actions on closed encounters',()=>{
 const empty=timelineControlsHTML({events:[{type:'Correction'},{type:'Note',voided:true}]});
 const buttons=[...empty.matchAll(/data-tab="([^"]+)"/g)];
 assert.equal(buttons.length,6);
 for(const [,tab] of buttons)assert.ok(workspaceNames.includes(sheetDestination(tab).tab));
 assert.match(empty,/data-tab="Vitals" data-sheet-section="sheet-vitals"/);
 assert.doesNotMatch(empty,/data-action=|data-timeline-search/);
 const closed=timelineControlsHTML({closed:true});
 assert.match(closed,/Encounter closed/);
 assert.doesNotMatch(closed,/Start charting|data-tab="Vitals"/);
});

test('phone picker and wide filters reflect the same active category even on zero matches',()=>{
 const html=timelineControlsHTML({events:[{type:'Note',data:{Note:'Hello'}}],filter:'notes',query:'absent'});
 assert.match(html,/value="notes" selected>Notes \(1\)/);
 assert.match(html,/data-timeline-filter="notes" aria-pressed="true"/);
 assert.match(html,/0 of 1 events/);
 assert.match(html,/data-timeline-clear[^>]+>Reset/);
 assert.doesNotMatch(html,/data-timeline-clear[^>]*hidden/);
 assert.match(timelineControlsHTML({events:[],filter:'meds'}),/data-timeline-clear/);
});

test('changing presentation preserves the query, and reset clears search and filter in a single action',()=>{
 const handlers={},changes=[];
 const buttons=['all','notes'].map(id=>({dataset:{timelineFilter:id},hasAttribute:key=>key==='data-timeline-filter',setAttribute(k,v){this[k]=v;}}));
 const input={value:'history'},picker={value:'all',offsetWidth:150,focus(){this.focused=true}},reset={hidden:false,hasAttribute:()=>false};
 const root={
  addEventListener:(type,fn)=>handlers[type]=fn,removeEventListener:type=>delete handlers[type],contains:()=>true,
  querySelector:key=>key.includes('search')?input:key.includes('select')?picker:key.includes('clear')?reset:buttons[0],
  querySelectorAll:()=>buttons
 };
 const stop=wireTimelineControls(root,{onChange:v=>changes.push(v)});
 picker.value='notes';
 handlers.change({type:'change',target:picker});
 assert.equal(buttons[1]['aria-pressed'],'true');
 assert.deepEqual(changes.at(-1),{filter:'notes',query:'history'});
 handlers.click({target:{closest:()=>buttons[0]}});
 assert.equal(picker.value,'all');
 handlers.click({target:{closest:()=>reset}});
 assert.deepEqual(changes.at(-1),{filter:'all',query:''});
 assert.equal(reset.hidden,true);
 assert.equal(picker.focused,true);
 stop();assert.deepEqual(handlers,{});
});
