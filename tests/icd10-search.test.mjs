import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  ICD10_CATALOGUE_ID, createICD10Index, formatICD10Code,
  lookupICD10Code, normalizeICD10Code, searchICD10,
} from '../icd10-search.mjs';

const manifestUrl = new URL('../data/icd10/manifest.json', import.meta.url);
const metadata = JSON.parse(await readFile(manifestUrl, 'utf8'));
const shardBytes = await Promise.all(metadata.shards.map(shard => readFile(new URL(shard.file, manifestUrl))));
const records = shardBytes.flatMap(bytes => JSON.parse(bytes));
const index = createICD10Index({ id: metadata.id, records });

test('supplied catalogue preserves every selectable active-sheet row and shard integrity', () => {
  assert.equal(metadata.id, ICD10_CATALOGUE_ID);
  assert.equal(metadata.count, 74114);
  assert.equal(records.length, metadata.count);
  assert.equal(new Set(records.map(row => row[0])).size, records.length);
  assert.equal(metadata.audit.sourceDataRows, 74115);
  assert.deepEqual(metadata.audit.excludedRows.map(row => row.code), ['NOINJ']);
  assert.equal(metadata.audit.nfExcludedRows, 4848);
  assert.equal(records.filter(row => row[3] === 'Y').length, 4848);
  assert.equal(metadata.audit.longDescriptionFallbackCodes.length, 7);
  for (const code of metadata.audit.longDescriptionFallbackCodes) assert.ok(lookupICD10Code(index, code)?.description);
  for (const [i, shard] of metadata.shards.entries()) {
    assert.equal(JSON.parse(shardBytes[i]).length, shard.count);
    assert.equal(shardBytes[i].length, shard.bytes);
    assert.equal(createHash('sha256').update(shardBytes[i]).digest('hex'), shard.sha256);
  }
});

test('exact code selection accepts case, decimal and whitespace without changing the source description', () => {
  const expected = { code: 'I219', displayCode: 'I21.9', description: 'Acute myocardial infarction, unspecified',
    shortDescription: 'Acute myocardial infarction, unspecified', catalogue: ICD10_CATALOGUE_ID };
  assert.deepEqual(lookupICD10Code(index, ' i21.9 '), expected);
  assert.deepEqual(searchICD10(index, 'i21.9').matches[0], expected);
  assert.deepEqual(searchICD10(index, 'I21 9').matches[0], expected);
  assert.equal(normalizeICD10Code(' r06.02 '), 'R0602');
  assert.equal(formatICD10Code('R0602'), 'R06.02');
  assert.equal(formatICD10Code('QA1'), 'QA1');
  assert.equal(formatICD10Code('QA00101'), 'QA0.0101');
});

test('literal description matching supports word order, punctuation, case and short descriptions', () => {
  assert.equal(searchICD10(index, 'CHEST, PAIN').matches[0].code, 'R079');
  assert.ok(searchICD10(index, 'breath shortness').matches.some(row => row.code === 'R0602'));
  assert.ok(searchICD10(index, 'sepsis unspecified organism').matches.some(row => row.code === 'A419'));
  const row = records.find(record => record[2] && record[2] !== record[1] && record[2].length < 45);
  assert.ok(row);
  assert.ok(searchICD10(index, row[2], { limit: 50 }).matches.some(match => match.code === row[0]));
});

test('code prefixes are ranked before description-only matches and total is independent of limit', () => {
  const small = searchICD10(index, 'I21', { limit: 2 });
  const larger = searchICD10(index, 'I21', { limit: 50 });
  assert.equal(small.matches.length, 2);
  assert.ok(small.total > 2);
  assert.equal(small.total, larger.total);
  assert.deepEqual(small.matches, larger.matches.slice(0, 2));
  assert.ok(larger.matches.every(row => row.code.startsWith('I21')));
});

test('free text, absent codes, empty queries and one-character queries need no match', () => {
  for (const query of ['', ' ', 'a', '....', 'synthetic uncertain mechanism awaiting assessment']) {
    assert.deepEqual(searchICD10(index, query), { matches: [], total: 0 });
  }
  assert.equal(lookupICD10Code(index, 'NOINJ'), null);
  assert.equal(lookupICD10Code(index, 'DOESNOTEXIST'), null);
  assert.equal(lookupICD10Code(index, 'Z91011'), null);
});

test('supplied QA-prefix codes remain available and NF EXCL flags never exclude suggestions', () => {
  assert.equal(lookupICD10Code(index, 'QA0.0101').description, 'SCN2A-related neurodevelopmental disorder');
  const flagged = records.find(row => row[3] === 'Y');
  assert.ok(flagged);
  assert.equal(searchICD10(index, flagged[0]).matches[0].code, flagged[0]);
  assert.equal(searchICD10(index, 'QA0.0101').matches[0].code, 'QA00101');
});

test('duplicate, sentinel, empty and malformed imported records are rejected', () => {
  for (const entries of [
    [['A000', 'One'], ['A00.0', 'Duplicate']],
    [['NOINJ', 'NO INJURY']],
    [['A000', '']],
    [['<script>', 'Invalid']],
  ]) assert.throws(() => createICD10Index({ records: entries }), TypeError);
});

test('literal matching does not infer common abbreviations or auto-select a diagnosis', () => {
  const sample = createICD10Index({ records: [['I509', 'Heart failure, unspecified'], ['R079', 'Chest pain, unspecified']] });
  assert.deepEqual(searchICD10(sample, 'CHF'), { matches: [], total: 0 });
  assert.deepEqual(searchICD10(sample, 'MI'), { matches: [], total: 0 });
  assert.equal(searchICD10(sample, 'heart').matches.length, 1);
  assert.deepEqual(Object.keys(searchICD10(sample, 'heart')).sort(), ['matches', 'total']);
});

test('lazy loader stays local, memoizes a complete catalogue and retries after failed optional load', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  let fail = true;
  const tinyMetadata = { ...metadata, count: 2, shards: [{ file: 'codes-01.json', count: 2 }] };
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (fail) return { ok: false };
    return { ok: true, json: async () => String(url).endsWith('manifest.json') ? tinyMetadata : records.slice(0, 2) };
  };
  try {
    const module = await import('../icd10-search.mjs?loader-test');
    assert.equal(calls.length, 0, 'importing must not load the catalogue');
    await assert.rejects(module.loadICD10Catalogue(), /could not be loaded/);
    fail = false;
    const firstPromise = module.loadICD10Catalogue();
    assert.equal(module.loadICD10Catalogue(), firstPromise);
    const loaded = await firstPromise;
    assert.equal(loaded.index.count, 2);
    assert.equal(loaded.catalogue, ICD10_CATALOGUE_ID);
    assert.equal(loaded.shortLabel, 'Supplied FY2027 list');
    assert.equal(await module.loadICD10Catalogue(), loaded);
    assert.equal(calls.length, 3);
    assert.ok(calls.every(call => /\/data\/icd10\/(manifest|codes-01)\.json$/.test(call.url)));
    assert.ok(calls.every(call => call.options.credentials === 'same-origin'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('lazy loader rejects incomplete data instead of exposing a partial catalogue', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => ({ ok: true, json: async () => String(url).endsWith('manifest.json')
    ? { ...metadata, count: 2, shards: [{ file: 'codes-01.json', count: 2 }] }
    : records.slice(0, 1) });
  try {
    const module = await import('../icd10-search.mjs?incomplete-test');
    await assert.rejects(module.loadICD10Catalogue(), /incomplete/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
