// Run: node --test plugins/terminology/server/terminology.test.mjs   (offline: fetch is faked; LIVE=1 also hits the NLM APIs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { icd10cmSearch, licensedLookup, loincSearch, rxnormSearch } from './terminology.mjs';

function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    const hit = Object.entries(routes).find(([k]) => url.includes(k));
    if (!hit) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => hit[1] };
  };
  return { impl, calls };
}

test('icd10cm search maps Clinical Tables rows and sends code+name search fields', async () => {
  const f = fakeFetch({ '/icd10cm/v3/search': [1, ['E11.9'], null, [['E11.9', 'Type 2 diabetes mellitus without complications']]] });
  const r = await icd10cmSearch({ query: 'E11.9', count: 500 }, { fetchImpl: f.impl });
  assert.deepEqual(r.results, [{ code: 'E11.9', display: 'Type 2 diabetes mellitus without complications' }]);
  assert.equal(r.system, 'http://hl7.org/fhir/sid/icd-10-cm');
  const u = new URL(f.calls[0].url);
  assert.equal(u.searchParams.get('sf'), 'code,name');
  assert.equal(u.searchParams.get('maxList'), '50'); // clamped
});

test('loinc search uses long common name', async () => {
  const f = fakeFetch({ '/loinc_items/v3/search': [1, ['718-7'], null, [['718-7', 'Hemoglobin [Mass/volume] in Blood']]] });
  const r = await loincSearch({ query: 'hemoglobin' }, { fetchImpl: f.impl });
  assert.equal(r.results[0].code, '718-7');
  assert.equal(new URL(f.calls[0].url).searchParams.get('df'), 'LOINC_NUM,LONG_COMMON_NAME');
});

test('rxnorm search dedupes atoms by RxCUI and reads properties', async () => {
  const f = fakeFetch({
    approximateTerm: { approximateGroup: { candidate: [{ rxcui: '29046' }, { rxcui: '29046' }, { rxcui: '314076' }] } },
    '/rxcui/29046/': { properties: { rxcui: '29046', name: 'lisinopril', tty: 'IN' } },
    '/rxcui/314076/': { properties: { rxcui: '314076', name: 'lisinopril 10 MG Oral Tablet', tty: 'SCD' } },
  });
  const r = await rxnormSearch({ query: 'lisinopril', count: 5 }, { fetchImpl: f.impl });
  assert.deepEqual(r.results.map((x) => [x.code, x.tty]), [['29046', 'IN'], ['314076', 'SCD']]);
  assert.equal(f.calls.length, 3);
});

test('rxnorm read by rxcui validates input and handles unknown ids', async () => {
  const f = fakeFetch({ '/rxcui/': {} });
  assert.deepEqual((await rxnormSearch({ rxcui: '99999999' }, { fetchImpl: f.impl })).results, []);
  await assert.rejects(rxnormSearch({ rxcui: '1/../x' }, { fetchImpl: f.impl }), /digits/);
  await assert.rejects(rxnormSearch({}, { fetchImpl: f.impl }), /required/);
});

test('licensed lookup refuses without license config and never calls out', async () => {
  const f = fakeFetch({});
  await assert.rejects(licensedLookup({ system: 'snomed', code: '44054006' }, { env: {}, fetchImpl: f.impl }), /licensed content and is not bundled/);
  // a URL alone is not enough: the system must be listed too
  await assert.rejects(licensedLookup({ system: 'cpt', query: 'office visit' }, { env: { TERMINOLOGY_FHIR_URL: 'https://tx.example.test/fhir', TERMINOLOGY_LICENSED_SYSTEMS: 'snomed' }, fetchImpl: f.impl }), /CPT is licensed/);
  await assert.rejects(licensedLookup({ system: 'snomed', code: '1' }, { env: { TERMINOLOGY_FHIR_URL: 'http://tx.example.test', TERMINOLOGY_LICENSED_SYSTEMS: 'snomed' }, fetchImpl: f.impl }), /https/);
  assert.equal(f.calls.length, 0);
});

test('licensed lookup uses FHIR $lookup and $expand with the bearer token', async () => {
  const env = { TERMINOLOGY_FHIR_URL: 'https://tx.example.test/fhir/', TERMINOLOGY_LICENSED_SYSTEMS: 'snomed, cpt', TERMINOLOGY_FHIR_TOKEN: 'test-token' };
  const f = fakeFetch({
    'CodeSystem/$lookup': { resourceType: 'Parameters', parameter: [{ name: 'display', valueString: 'Diabetes mellitus type 2' }] },
    'ValueSet/$expand': { resourceType: 'ValueSet', expansion: { total: 1, contains: [{ code: '44054006', display: 'Diabetes mellitus type 2' }] } },
  });
  const a = await licensedLookup({ system: 'snomed', code: '44054006' }, { env, fetchImpl: f.impl });
  assert.equal(a.results[0].display, 'Diabetes mellitus type 2');
  const b = await licensedLookup({ system: 'snomed', query: 'diabetes' }, { env, fetchImpl: f.impl });
  assert.equal(b.total, 1);
  assert.equal(f.calls[0].init.headers.authorization, 'Bearer test-token');
  assert.ok(f.calls[0].url.startsWith('https://tx.example.test/fhir/CodeSystem/$lookup?'));
  assert.equal(new URL(f.calls[1].url).searchParams.get('url'), 'http://snomed.info/sct?fhir_vs');
});

test('MCP stdio round trip: initialize, tools/list, licensed_lookup error', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url))], { env: { PATH: process.env.PATH }, stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = [];
  const done = new Promise((resolve) => child.stdout.on('data', (d) => { lines.push(...d.toString().split('\n').filter(Boolean)); if (lines.length >= 3) resolve(); }));
  for (const m of [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'licensed_lookup', arguments: { system: 'cpt', code: '99213' } } },
  ]) child.stdin.write(`${JSON.stringify(m)}\n`);
  await done;
  child.kill();
  const byId = Object.fromEntries(lines.map((l) => JSON.parse(l)).map((m) => [m.id, m]));
  assert.equal(byId[1].result.serverInfo.name, 'terminology');
  assert.deepEqual(byId[2].result.tools.map((t) => t.name), ['icd10cm_search', 'loinc_search', 'rxnorm_search', 'licensed_lookup']);
  assert.equal(byId[3].result.isError, true);
  assert.match(byId[3].result.content[0].text, /not bundled/);
});

test('live NLM APIs', { skip: !process.env.LIVE }, async () => {
  assert.equal((await icd10cmSearch({ query: 'E11.9' })).results[0].code, 'E11.9');
  assert.equal((await loincSearch({ query: '718-7' })).results[0].code, '718-7');
  assert.equal((await rxnormSearch({ rxcui: '860975' })).results[0].tty, 'SCD');
  assert.ok((await rxnormSearch({ query: 'lisinopril', count: 3 })).results.some((r) => r.code === '29046'));
});
