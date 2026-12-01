// Optional local code lookup. Text matching never assigns a diagnosis or code.
export const ICD10_CATALOGUE_ID = 'supplied-fy2027-section111-oct2026';
export const ICD10_CATALOGUE_LABEL = 'Supplied FY2027 list';
const MANIFEST_URL = new URL('./data/icd10/manifest.json', import.meta.url);
let cataloguePromise;

export function normalizeICD10Code(value) {
  return String(value ?? '').trim().toUpperCase().replace(/[.\s]/g, '');
}

export function formatICD10Code(value) {
  const code = normalizeICD10Code(value);
  return code.length > 3 ? `${code.slice(0, 3)}.${code.slice(3)}` : code;
}

function searchText(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function createICD10Index(dataset) {
  const records = Array.isArray(dataset) ? dataset : dataset?.records;
  if (!Array.isArray(records)) throw new TypeError('ICD-10 records must be an array');
  const catalogue = dataset?.id || ICD10_CATALOGUE_ID;
  const byCode = new Map();
  const entries = records.map(row => {
    if (!Array.isArray(row)) throw new TypeError('Unexpected ICD-10 record');
    const code = normalizeICD10Code(row[0]);
    const description = String(row[1] ?? '').trim();
    const shortDescription = String(row[2] || description).trim();
    if (!/^[A-Z][A-Z0-9]{2,6}$/.test(code) || code === 'NOINJ' || !description) {
      throw new TypeError('Invalid ICD-10 catalogue entry');
    }
    if (byCode.has(code)) throw new TypeError(`Duplicate ICD-10 catalogue code: ${code}`);
    const match = Object.freeze({ code, displayCode: formatICD10Code(code), description,
      shortDescription, catalogue });
    byCode.set(code, match);
    const longText = searchText(description);
    const shortText = shortDescription === description ? longText : searchText(shortDescription);
    return { match, longText, shortText, text: `${longText} ${shortText}` };
  });
  return { entries, byCode, catalogue, count: entries.length };
}

export function lookupICD10Code(index, code) {
  return index?.byCode?.get(normalizeICD10Code(code)) || null;
}

// Literal description words may appear in any order. Exact codes rank first,
// followed by code prefixes and description matches. Ties are deterministic.
export function searchICD10(index, query, { limit = 8 } = {}) {
  const text = searchText(String(query ?? '').slice(0, 200));
  if (!index?.entries || text.replace(/\s/g, '').length < 2) return { matches: [], total: 0 };
  const codeQuery = normalizeICD10Code(query);
  const canMatchCode = /^[A-Z][A-Z0-9]{1,6}$/.test(codeQuery);
  const tokens = [...new Set(text.split(' '))];
  const max = Number.isFinite(Number(limit)) ? Math.min(50, Math.max(1, Math.floor(Number(limit)))) : 8;
  const best = [];
  let total = 0;
  for (const entry of index.entries) {
    const { match, longText, shortText } = entry;
    let score = -1;
    if (canMatchCode && match.code === codeQuery) score = 100000;
    else if (canMatchCode && match.code.startsWith(codeQuery)) score = 80000 - (match.code.length - codeQuery.length) * 100;
    else if (tokens.every(token => entry.text.includes(token))) {
      score = 10000;
      if (longText === text || shortText === text) score += 50000;
      else if (longText.startsWith(text) || shortText.startsWith(text)) score += 30000;
      else if (longText.includes(text) || shortText.includes(text)) score += 15000;
      for (const token of tokens) {
        if (longText === token || shortText === token || longText.startsWith(`${token} `) || shortText.startsWith(`${token} `)
          || ` ${longText} `.includes(` ${token} `) || ` ${shortText} `.includes(` ${token} `)) score += 500;
      }
      score -= Math.min(longText.length, 400);
    }
    if (score < 0) continue;
    total += 1;
    let position = 0;
    while (position < best.length && (best[position].score > score
      || (best[position].score === score && best[position].match.code < match.code))) position += 1;
    if (position < max) {
      best.splice(position, 0, { score, match });
      if (best.length > max) best.pop();
    }
  }
  return { matches: best.map(item => item.match), total };
}

async function readJson(url) {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) throw new Error('The optional ICD-10 list could not be loaded');
  return response.json();
}

export function loadICD10Catalogue() {
  if (!cataloguePromise) {
    cataloguePromise = (async () => {
      const metadata = await readJson(MANIFEST_URL);
      if (metadata?.schema !== 'resus-record.icd10-catalogue.v1' || metadata.id !== ICD10_CATALOGUE_ID
        || !Array.isArray(metadata.shards) || !Number.isInteger(metadata.count) || metadata.count < 1) {
        throw new Error('The optional ICD-10 list is not in the expected format');
      }
      const chunks = await Promise.all(metadata.shards.map(async shard => {
        if (!/^codes-\d{2}\.json$/.test(shard.file) || !Number.isInteger(shard.count) || shard.count < 1) {
          throw new Error('The optional ICD-10 list has an invalid part');
        }
        const rows = await readJson(new URL(shard.file, MANIFEST_URL));
        if (!Array.isArray(rows) || rows.length !== shard.count) throw new Error('The optional ICD-10 list is incomplete');
        return rows;
      }));
      const records = chunks.flat();
      if (records.length !== metadata.count) throw new Error('The optional ICD-10 list is incomplete');
      const index = createICD10Index({ id: metadata.id, records });
      return { index, metadata, catalogue: metadata.id, shortLabel: metadata.shortLabel || ICD10_CATALOGUE_LABEL };
    })().catch(error => {
      cataloguePromise = undefined;
      throw error;
    });
  }
  return cataloguePromise;
}
