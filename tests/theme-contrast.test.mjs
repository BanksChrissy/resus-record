import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Palette contract. Component application and responsive layout are checked in
// the browser; these checks keep later palette changes from losing legibility.
const css=readFileSync(new URL('../ux-theme.css',import.meta.url),'utf8');
const dark=css.match(/html\[data-theme="dark"\]\s*\{([^}]+)\}/)?.[1];
assert.ok(dark,'The night palette is available');
const colors=Object.fromEntries([...dark.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(match=>[match[1],match[2]]));
function luminance(token){
 const hex=colors[token];assert.ok(hex,'The palette defines '+token);
 const rgb=hex.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
 return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function contrast(foreground,background,minimum=4.5){
 const a=luminance(foreground),b=luminance(background),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 assert.ok(ratio>=minimum,`${foreground} on ${background}: ${ratio.toFixed(2)}:1, expected at least ${minimum}:1`);
}

test('night narrative, saved record and resuscitation text remain readable on all interactive surfaces',()=>{
 for(const background of ['canvas','surface','raised','input','hover','selected']){
  contrast('--ui-text','--ui-'+background);
  contrast('--ui-muted','--ui-'+background);
 }
});

test('night CPR, due timer and stopped states retain readable semantic colors',()=>{
 for(const state of ['success','warning','danger']){
  contrast('--ui-'+state,'--ui-'+state+'-bg');
  contrast('--ui-text','--ui-'+state+'-bg');
  contrast('--ui-muted','--ui-'+state+'-bg');
 }
});

test('night action accents and disabled controls remain visible',()=>{
 for(const tool of ['workup','assessment','meds','treatment','record','resus'])contrast('--tool-'+tool,'--ui-surface');
 contrast('--ui-disabled-text','--ui-disabled',3);
});
