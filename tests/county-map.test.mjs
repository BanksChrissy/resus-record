import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {countyPoint, fitCountyPoints, separateLabels, toScreen} from '../county-map.mjs';

const { facilities } = JSON.parse(await readFile(new URL('../facilities.json',import.meta.url)));
const points = facilities.map(countyPoint).filter(Boolean);
test('only finite local coordinates have markers', () => {
  for (const pair of [null, {}, {lat:null, lng:null}, {lat:36,lng:'-115'}, {lat:0,lng:0},
    {lat:Infinity,lng:-115}, {lat:36,lng:NaN}, {lat:36,lng:115}]) assert.equal(countyPoint(pair),null);
  assert.equal(facilities.filter(f => f.type === 'hospital').every(countyPoint),true);
  assert.equal(fitCountyPoints([], 400, 300),null);
});

test('north is up with longitude corrected for the local latitude', () => {
  const p = countyPoint({lat:36.15,lng:-115.15});
  const north = countyPoint({lat:36.25,lng:-115.15});
  const east = countyPoint({lat:36.15,lng:-115.05});
  assert.ok(north.y < p.y && east.x > p.x);
  assert.ok(Math.abs((p.y-north.y) - 6.909) < .01);
  assert.ok(Math.abs((east.x-p.x) / (p.y-north.y) - 0.8075) < .001);
});

test('fit all retains outlying sites, supports a one-site filter and keeps equal axes', () => {
  for (const [w,h] of [[258,274],[720,310],[1000,380]]) {
    for (const data of [points,[points[0]],points.slice(3,5)]) {
      const view = fitCountyPoints(data,w,h);
      assert.ok(Number.isFinite(view.scale) && view.scale > 0);
      for (const point of data) {
        const pixel = toScreen(point,view,w,h);
        assert.ok(pixel.x >= 35 && pixel.x <= w-35 && pixel.y >= 35 && pixel.y <= h-35);
      }
      const shifted = toScreen({x:view.x+1,y:view.y-1},view,w,h);
      assert.ok(Math.abs((shifted.x-w/2) - (h/2-shifted.y)) < 1e-8);
    }
  }
});

test('co-located and edge labels separate without changing campus anchors', () => {
  const p = [{x:0,y:0},{x:0,y:0},{x:210,y:130},{x:210,y:130}];
  const copy = structuredClone(p);
  const labels = separateLabels(p,365,300);
  assert.deepEqual(p,copy);
  for (const a of labels) {
    assert.ok(a.x>=18 && a.y>=18 && a.x<=347 && a.y<=282);
    for (const b of labels) if (b!==a) assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>35);
  }
});

test('an on-campus position stays distinguishable from a numbered marker', () => {
  const gps = {x:130,y:175};
  const labels = separateLabels([gps,{x:160,y:175}],350,300,gps);
  assert.equal(gps.x,130);
  for (const p of labels) assert.ok(Math.hypot(p.x-gps.x,p.y-gps.y) >= 26.9);
});
