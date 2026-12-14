// Run: node --test plugins/price-transparency/server/price-transparency.test.mjs   (offline; every sample is synthetic)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { openSource } from './common.mjs';
import { readJson } from './json-stream.mjs';
import { csvRecords, validateHospitalCsv, validateHospitalJson } from './hpt.mjs';
import { validateTic } from './tic.mjs';

const samplePath = (name) => fileURLToPath(new URL(`../samples/${name}`, import.meta.url));
// Normalize to LF: a Windows checkout with autocrlf gives CRLF, which the parsers accept but the edits below assume LF.
const sample = (name) => readFileSync(samplePath(name), 'utf8').replace(/\r\n/g, '\n');
async function* chunks(text, size) { for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size); }
const src = (text) => chunks(text, 4096);
const codes = (r) => Object.keys(r.countsByCode).sort();

// Edit one data row of a CSV sample: row is 1-based, col is a row-3 header name.
function editCsv(text, row, col, value) {
  const lines = text.split('\n');
  const header = [...csvRecordsSync(lines[2])][0];
  const idx = header.indexOf(col);
  assert.ok(idx >= 0, `no column ${col}`);
  const rec = [...csvRecordsSync(lines[row - 1])][0];
  rec[idx] = value;
  lines[row - 1] = rec.map((f) => (/[",\n]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f)).join(',');
  return lines.join('\n');
}
function csvRecordsSync(line) {
  // tiny sync wrapper over the streaming parser for test edits
  const out = [];
  let field = ''; let rec = []; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { field += '"'; i++; } else if (c === '"') q = false; else field += c; }
    else if (c === '"') q = true; else if (c === ',') { rec.push(field); field = ''; } else field += c;
  }
  rec.push(field); out.push(rec);
  return out;
}

test('hospital samples pass: CSV tall, CSV wide and JSON, with matching summaries', async () => {
  const tall = await validateHospitalCsv(src(sample('hpt-v3-tall.csv')));
  const wide = await validateHospitalCsv(src(sample('hpt-v3-wide.csv')));
  const json = await validateHospitalJson(src(sample('hpt-v3.json')));
  for (const r of [tall, wide, json]) {
    assert.deepEqual(r.issues, [], JSON.stringify(r.issues));
    assert.equal(r.valid, true);
    assert.equal(r.declaredVersion, '3.0.0');
    assert.equal(r.checkedAgainst, 'CMS template v3.0.0');
    assert.equal(r.attestation.confirmed, true);
    assert.equal(r.hospital.name, 'HTEST General Hospital');
    assert.equal(r.hospital.type2Npis, 2);
    assert.equal(r.summary.payerSpecificCharges, 6);
    assert.equal(r.summary.distinctPayerPlans, 2);
    assert.deepEqual(r.summary.byMethodology, { 'fee schedule': 3, 'percent of total billed charges': 1, 'case rate': 1, other: 1 });
    assert.deepEqual(r.summary.charges, { gross: r.format === 'csv-tall' ? 7 : 5, discountedCash: r.format === 'csv-tall' ? 6 : 4, negotiatedDollar: 3, negotiatedPercentage: 2, negotiatedAlgorithm: 1, withAllowedAmounts: 2 });
  }
  assert.deepEqual([tall.format, wide.format, json.format], ['csv-tall', 'csv-wide', 'json']);
  assert.equal(json.summary.modifierEntries, 1);
});

test('CSV general data elements: blanks, date, placeholder, attestation', async () => {
  let t = sample('hpt-v3-tall.csv');
  const lines = t.split('\n');
  lines[1] = lines[1].replace('HTEST General Hospital,2026-11-01', ',2026-13-01').replace(',true,', ',false,');
  lines[0] = lines[0].replace('license_number|CA', 'license_number|[state]').replace('as of the date in the file', 'as of the date indicated');
  const r = await validateHospitalCsv(src(lines.join('\n')));
  assert.deepEqual(codes(r), ['attestation-false', 'attestation-text', 'date', 'header-placeholder', 'required']);
  assert.equal(r.attestation.confirmed, false);
  // M/D/YYYY is accepted for CSV
  t = sample('hpt-v3-tall.csv').replace(',2026-11-01,', ',11/1/2026,');
  assert.equal((await validateHospitalCsv(src(t))).valid, true);
});

test('CSV conditional requirements 1 to 12 each fire', async () => {
  const base = sample('hpt-v3-tall.csv');
  const cases = [
    [4, 'standard_charge|methodology', '', 'CR1-payer-charge'],
    [11, 'payer_name', 'HTEST Mutual', 'CR1-payer-charge'], // payer with no charge
    [11, 'code|1', '', 'CR2-code'],
    [4, 'code|1|type', '', 'CR3-code-type'],
    [9, 'additional_generic_notes', '', 'CR4-other-notes'], // also CR9 (count 0)
    [4, 'standard_charge|min', '', 'CR6-min-max'],
    [6, 'count', '', 'CR7-count'],
    [8, 'median_amount', '', 'CR8-allowed-amounts'],
    [6, 'drug_unit_of_measurement', '', 'CR10-ndc-drug'],
    [10, 'additional_generic_notes', '', 'CR11-modifier'],
    [6, 'drug_type_of_measurement', '', 'CR12-drug-measurement'],
    [4, 'setting', 'clinic', 'enum'],
    [4, 'standard_charge|negotiated_dollar', '$28', 'numeric'],
    [4, 'standard_charge|gross', '0', 'numeric'],
    [8, 'count', '2,025', 'count-format'],
    [4, 'code|1|type', 'hcpcs', null], // enums are case-insensitive in CSV
  ];
  // Rule 5 needs both prices gone from the cash-only row.
  cases.push([11, 'standard_charge|gross', '', 'CR5-no-charge', 'standard_charge|discounted_cash']);
  for (const [row, col, value, code, alsoBlank] of cases) {
    const edited = editCsv(base, row, col, value);
    const r = await validateHospitalCsv(src(alsoBlank ? editCsv(edited, row, alsoBlank, '') : edited));
    if (code === null) assert.equal(r.valid, true, `${col}=${value}: ${JSON.stringify(r.issues)}`);
    else {
      assert.ok(r.countsByCode[code], `${col}=${JSON.stringify(value)} on row ${row} should raise ${code}; got ${JSON.stringify(r.countsByCode)}`);
      assert.match(r.issues.find((i) => i.code === code).where, new RegExp(`^row ${row}`));
    }
  }
});

test('CSV headers: missing, duplicate, code numbering, wide payer groups, mixed layout', async () => {
  const tall = sample('hpt-v3-tall.csv');
  let r = await validateHospitalCsv(src(tall.replace(',median_amount,', ',median_amt,')));
  assert.ok(r.issues.some((i) => i.code === 'header-missing' && /median_amount/.test(i.message)));
  r = await validateHospitalCsv(src(tall.replace('code|2,code|2|type', 'code|3,code|3|type')));
  assert.ok(r.countsByCode['header-code-number']);
  r = await validateHospitalCsv(src(tall.replace(',modifiers,', ',setting,')));
  assert.ok(r.countsByCode['header-duplicate']);
  const wide = sample('hpt-v3-wide.csv');
  r = await validateHospitalCsv(src(wide.replace('count|HTEST Mutual|HMO', 'count|HTEST Mutual|HMO2')));
  assert.equal(r.format, 'csv-wide');
  assert.ok(r.issues.some((i) => i.code === 'header-payer-group' && /HTEST Mutual/.test(i.message) && /count/.test(i.message)));
  r = await validateHospitalCsv(src(wide.replace('standard_charge|HTEST Mutual|HMO|methodology', 'standard_charge|[payer_name]|[plan_name]|methodology')));
  assert.ok(r.countsByCode['header-placeholder']);
  // Wide rows report the payer and plan in `where`
  r = await validateHospitalCsv(src(editCsv(wide, 4, 'standard_charge|HTEST Health Plan|PPO|methodology', '')));
  assert.equal(r.issues[0].where, 'row 4 (HTEST Health Plan | PPO)');
});

test('CSV: version declared, v2 columns, extra fields', async () => {
  const t = sample('hpt-v3-tall.csv').replace(',3.0.0,', ',2.2.0,').replace(',additional_generic_notes', ',additional_generic_notes,estimated_amount');
  const r = await validateHospitalCsv(src(t));
  assert.equal(r.declaredVersion, '2.2.0');
  assert.ok(r.countsByCode.version && r.countsByCode['v2-element']);
  assert.equal(r.errors, 0);
  const x = await validateHospitalCsv(src(sample('hpt-v3-tall.csv').replace('Cafeteria guest tray,HT-0001,LOCAL,,,,outpatient,,,15,12,,,,,,,,,,,,,', 'Cafeteria guest tray,HT-0001,LOCAL,,,,outpatient,,,15,12,,,,,,,,,,,,,,stray')));
  assert.ok(x.countsByCode['csv-columns']);
});

test('JSON: required elements, attestation, enums, count, NDC, v2 elements', async () => {
  const doc = JSON.parse(sample('hpt-v3.json'));
  delete doc.type_2_npi;
  doc.attestation.confirm_attestation = false;
  doc.attestation.attestation = 'We attest.';
  doc.last_updated_on = '11/01/2026'; // CSV accepts this, JSON does not
  doc.license_information.state = 'ZZ';
  const sc = doc.standard_charge_information;
  sc[0].standard_charges[0].setting = 'Outpatient'; // JSON enums are exact
  sc[1].standard_charges[0].payers_information[0].count = '1-10';
  delete sc[1].drug_information;
  sc[2].standard_charges[0].payers_information[0].estimated_amount = 31000;
  sc[4].standard_charges[0].gross_charge = '15';
  const r = await validateHospitalJson(src(JSON.stringify(doc)));
  assert.deepEqual(codes(r), ['CR10-ndc-drug', 'attestation-false', 'attestation-text', 'count-format', 'date', 'enum', 'numeric', 'required', 'v2-element']);
  assert.ok(r.issues.some((i) => i.code === 'enum' && i.where === 'standard_charge_information[0].standard_charges[0]'));
  assert.ok(r.issues.some((i) => i.code === 'required' && /type_2_npi/.test(i.message)));
});

test('Transparency in Coverage samples pass and are detected by kind', async () => {
  const kinds = {};
  for (const f of ['tic-in-network.json', 'tic-allowed-amounts.json', 'tic-table-of-contents.json']) {
    const r = await validateTic(src(sample(f)));
    assert.deepEqual(r.issues, [], `${f}: ${JSON.stringify(r.issues)}`);
    kinds[f] = r.kind;
    if (r.kind === 'in-network-rates') {
      assert.equal(r.summary.inNetworkItems, 2);
      assert.equal(r.summary.negotiatedPrices, 3);
      assert.equal(r.summary.providerGroups, 2);
      assert.equal(r.summary.providerReferencesUnresolved, 0);
    }
    if (r.kind === 'table-of-contents') assert.deepEqual([r.summary.reportingPlans, r.summary.inNetworkFileLinks, r.summary.allowedAmountFileLinks], [2, 2, 1]);
    if (r.kind === 'allowed-amounts') assert.equal(r.summary.payments, 2);
  }
  assert.deepEqual(Object.values(kinds), ['in-network-rates', 'allowed-amounts', 'table-of-contents']);
});

test('Transparency in Coverage errors: references, service codes, NPI, TIN, enums, TOC links', async () => {
  const inn = JSON.parse(sample('tic-in-network.json'));
  inn.in_network[0].negotiated_rates[0].provider_references = [2, 7];
  delete inn.in_network[0].negotiated_rates[0].negotiated_prices[0].service_code;
  inn.in_network[1].negotiated_rates[0].negotiated_prices[0].negotiated_type = 'case rate';
  inn.in_network[1].negotiated_rates[0].negotiated_prices[0].expiration_date = '2027-02-30';
  inn.provider_references[0].provider_groups[0].npi = ['9000000001'];
  delete inn.provider_references[1].provider_groups[0].tin.business_name;
  let r = await validateTic(src(JSON.stringify(inn)));
  assert.deepEqual(codes(r), ['conditional', 'date', 'enum', 'npi-format', 'provider-reference-unresolved', 'required']);
  assert.match(r.issues.find((i) => i.code === 'provider-reference-unresolved').message, /e\.g\. 7/);
  const toc = JSON.parse(sample('tic-table-of-contents.json'));
  delete toc.reporting_structure[1].in_network_files;
  delete toc.reporting_structure[1].reporting_plans[0].plan_sponsor_name;
  r = await validateTic(src(JSON.stringify(toc)));
  assert.equal(r.countsByCode.conditional, 2);
  r = await validateTic(src('{"hello": "world"}'));
  assert.equal(r.kind, 'unknown');
  assert.ok(r.countsByCode['file-type']);
});

test('streaming JSON reader: any chunk size gives the same result as JSON.parse', async () => {
  const text = `﻿${sample('tic-in-network.json')}`;
  const want = JSON.parse(text.slice(1));
  for (const size of [1, 2, 3, 7, 64, 1 << 20]) {
    const items = [];
    const { root, counts } = await readJson(chunks(text, size), { stream: ['in_network'], onItem: (k, v) => items.push(v) });
    assert.deepEqual(items, want.in_network, `chunk ${size}`);
    assert.deepEqual(root.provider_references, want.provider_references);
    assert.deepEqual(root.in_network, []);
    assert.equal(counts.in_network, 2);
  }
  const tricky = '{"a":"x\\"y\\\\","b":[1.5e3,-0,true,false,null,{}],"c":"\\u00e9"}';
  assert.deepEqual((await readJson(chunks(tricky, 1))).root, JSON.parse(tricky));
  await assert.rejects(readJson(chunks('{"a": 1,}', 3)), /property name.*character 8/);
  await assert.rejects(readJson(chunks('{"a": [1, 2}', 3)), /expected ',' or '\]'/);
  await assert.rejects(readJson(chunks('{"a": 1', 3)), /unexpected end of input/);
  await assert.rejects(readJson(chunks('{} {}', 3)), /after the end/);
});

test('CSV records: quotes, embedded newlines and CRLF split across chunks', async () => {
  const text = 'a,"b,1","say ""hi""\r\nthere"\r\n,,\r\nx';
  for (const size of [1, 2, 5, 100]) {
    const recs = [];
    for await (const r of csvRecords(chunks(text, size))) recs.push(r);
    assert.deepEqual(recs, [['a', 'b,1', 'say "hi"\r\nthere'], ['', '', ''], ['x']], `chunk ${size}`);
  }
  const crlf = sample('hpt-v3-wide.csv').replace(/\n/g, '\r\n');
  assert.equal((await validateHospitalCsv(chunks(crlf, 3))).valid, true);
});

test('a large generated in-network file streams item by item', async () => {
  const n = 20000;
  async function* big() {
    yield '{"reporting_entity_name":"HTEST Health Plan","reporting_entity_type":"health insurance issuer","last_updated_on":"2026-11-01","version":"2.0.0",';
    yield '"provider_references":[{"provider_group_id":1,"network_name":["HTEST"],"provider_groups":[{"npi":[9000000001],"tin":{"type":"ein","value":"99-0000001","business_name":"HTEST Group"}}]}],"in_network":[';
    for (let i = 0; i < n; i++)
      yield `${i ? ',' : ''}{"negotiation_arrangement":"ffs","name":"HTEST item ${i}","billing_code_type":"LOCAL","billing_code_type_version":"2026","billing_code":"HT${i}","description":"Synthetic","negotiated_rates":[{"provider_references":[1],"negotiated_prices":[{"negotiated_type":"negotiated","negotiated_rate":${(i % 500) + 1},"expiration_date":"9999-12-31","billing_class":"institutional","setting":"both"}]}]}`;
    yield ']}';
  }
  const r = await validateTic(big());
  assert.equal(r.valid, true, JSON.stringify(r.issues.slice(0, 3)));
  assert.equal(r.summary.inNetworkItems, n);
  assert.equal(r.summary.negotiatedPrices, n);
});

test('files: gzip is read, the size cap holds, issue detail is capped but counted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pt-test-'));
  try {
    const gz = join(dir, 'in-network.json.gz');
    writeFileSync(gz, gzipSync(sample('tic-in-network.json')));
    assert.equal((await validateTic(openSource({ path: gz }))).valid, true);
    const big = join(dir, 'big.json');
    writeFileSync(big, Buffer.alloc(2 * 1024 * 1024, 32));
    await assert.rejects(validateTic(openSource({ path: big, maxMB: 1 })), /over the 1 MB cap/);
    // a gzip bomb stops at the cap too
    const bomb = join(dir, 'bomb.gz');
    writeFileSync(bomb, gzipSync(Buffer.alloc(3 * 1024 * 1024, 32)));
    await assert.rejects(validateTic(openSource({ path: bomb, maxMB: 1 })), /decompressed content passed the 1 MB cap/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const lines = sample('hpt-v3-tall.csv').split('\n');
  const bad = lines.slice(0, 3).concat(Array.from({ length: 50 }, () => 'X,,,,,,clinic,,,,,,,,,,,,,,,,,')).join('\n');
  const r = await validateHospitalCsv(src(bad), { maxIssues: 10 });
  assert.equal(r.issuesShown, 10);
  assert.equal(r.countsByCode.enum, 50);
  assert.ok(r.issuesTotal >= 100);
});

test('MCP server: initialize, tools/list, both tools, wrong-tool hint, errors', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
  const replies = new Map();
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const m = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      replies.get(m.id)?.(m);
    }
  });
  const call = (id, method, params) => new Promise((res) => { replies.set(id, res); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  try {
    const init = await call(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } });
    assert.equal(init.result.serverInfo.name, 'price-transparency');
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const list = await call(2, 'tools/list', {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ['hpt_validate', 'tic_validate']);
    const wide = await call(3, 'tools/call', { name: 'hpt_validate', arguments: { path: samplePath('hpt-v3-wide.csv') } });
    const wr = JSON.parse(wide.result.content[0].text);
    assert.deepEqual([wr.format, wr.valid], ['csv-wide', true]);
    const json = await call(4, 'tools/call', { name: 'hpt_validate', arguments: { text: sample('hpt-v3.json') } });
    assert.equal(JSON.parse(json.result.content[0].text).format, 'json');
    const toc = await call(5, 'tools/call', { name: 'tic_validate', arguments: { path: samplePath('tic-table-of-contents.json') } });
    assert.equal(JSON.parse(toc.result.content[0].text).kind, 'table-of-contents');
    const wrong = await call(6, 'tools/call', { name: 'hpt_validate', arguments: { path: samplePath('tic-in-network.json') } });
    assert.equal(wrong.result.isError, true);
    assert.match(wrong.result.content[0].text, /use tic_validate/);
    const missing = await call(7, 'tools/call', { name: 'tic_validate', arguments: {} });
    assert.equal(missing.result.isError, true);
    const unknownTool = await call(8, 'tools/call', { name: 'nope', arguments: {} });
    assert.equal(unknownTool.error.code, -32602);
    const unknown = await call(9, 'nope', {});
    assert.equal(unknown.error.code, -32601);
  } finally {
    child.kill();
  }
});
