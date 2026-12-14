// Run: node --test plugins/fhir-toolkit/server   (offline; all fixtures are synthetic)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hl7DateTime, hl7ToFhir, resolveBase, syntheticPatients, validateResource, validateWithServer } from './fhir.mjs';

const ADT = [
  'MSH|^~\\&|SYNTH|TESTFAC|RCV|RCVFAC|20260101120000||ADT^A01|MSG0001|P|2.5',
  'PID|1||SYN000123^^^SYNTHHOSP^MR||Testwell^Avery^Q||19800215|F|||1 Example St^^Synthville^ZZ^00001^ZZ||555-0100',
  'PV1|1|I|WARD1^101^A||||||||||||||||VN0001|||||||||||||||||||||||||20260101113000',
].join('\r');

const ORU = [
  'MSH|^~\\&|LAB|TESTFAC|RCV|RCVFAC|20260102080000-0500||ORU^R01|MSG0002|P|2.5',
  'PID|1||SYN000123^^^SYNTHHOSP^MR||Testwell^Avery||19800215|F',
  'OBR|1|ORD1|FIL1|58410-2^CBC panel^LN|||20260102073000-0500||||||||||||||||||F',
  'OBX|1|NM|718-7^Hemoglobin^LN||10.1|g/dL^g/dL^UCUM|12.0-15.5|L|||F|||20260102073000-0500',
  'OBX|2|ST|8251-1^Comment^LN||Sample \\T\\ note||||||F',
].join('\n');

test('valid synthetic patient passes', () => {
  const [p] = syntheticPatients({ count: 1, seed: 42 });
  assert.deepEqual(validateResource(p), { valid: true, issues: [] });
});

test('catches nulls, empty arrays, bad enums, bad dates, missing required', () => {
  const r = validateResource({ resourceType: 'Observation', id: 'bad id!', status: 'done', code: { coding: [] }, effectiveDateTime: '2026-01-01T10:00', note: null });
  const msgs = r.issues.map((i) => `${i.path}: ${i.message}`).join('\n');
  assert.equal(r.valid, false);
  for (const s of ['id:', 'status:', 'code.coding:', 'effectiveDateTime:', 'note:']) assert.match(msgs, new RegExp(s.replace('.', '\\.')));
  assert.equal(validateResource({ resourceType: 'Patient', birthDate: '15/02/1980' }).valid, false);
  assert.equal(validateResource({ resourceType: 'Encounter' }).issues.length, 2);
});

test('validates bundle entries and transaction requests', () => {
  const r = validateResource({ resourceType: 'Bundle', type: 'transaction', entry: [{ resource: { resourceType: 'Patient', gender: 'F' } }] });
  assert.equal(r.valid, false);
  assert.ok(r.issues.some((i) => i.path === 'entry[0].resource.gender'));
  assert.ok(r.issues.some((i) => i.path === 'entry[0].request'));
});

test('HL7 DTM conversion', () => {
  assert.equal(hl7DateTime('19800215'), '1980-02-15');
  assert.equal(hl7DateTime('202601021230-0500'), '2026-01-02T12:30:00-05:00');
  assert.equal(hl7DateTime('20260102123045', '+01:00'), '2026-01-02T12:30:45+01:00');
});

test('ADT^A01 maps to Patient + in-progress inpatient Encounter', () => {
  const { bundle, messageType, warnings } = hl7ToFhir(ADT, { timezone: '-05:00' });
  assert.equal(messageType, 'ADT^A01');
  const [pat, enc] = bundle.entry.map((e) => e.resource);
  assert.equal(pat.name[0].family, 'Testwell');
  assert.deepEqual(pat.name[0].given, ['Avery', 'Q']);
  assert.equal(pat.birthDate, '1980-02-15');
  assert.equal(pat.gender, 'female');
  assert.equal(pat.identifier[0].value, 'SYN000123');
  assert.equal(pat.address[0].city, 'Synthville');
  assert.equal(enc.status, 'in-progress');
  assert.equal(enc.class.code, 'IMP');
  assert.equal(enc.period.start, '2026-01-01T11:30:00-05:00');
  assert.equal(enc.subject.reference, bundle.entry[0].fullUrl);
  assert.ok(warnings.some((w) => w.includes('-05:00')));
  assert.deepEqual(validateResource(bundle).issues.filter((i) => i.severity === 'error'), []);
});

test('PV1-7 attending becomes an ATND participant, PV1-10 a serviceType, other PV1 fields a warning', () => {
  const pv1 = 'PV1|1|I|WARD1^101^A||||SYN0042^Placeholt^Briar^J^^Dr^^^SYNTHHOSP^^^^NPI~SYN0043^Mockridge^Hale|SYN0050^Fauxley^Corvin||MED^Medical Service^HL70069||||||||VN0001|||||||||||||||||||||||||20260101113000';
  const { bundle, warnings } = hl7ToFhir(ADT.replace(/PV1\|[^\r]*/, pv1), { timezone: '-05:00' });
  const byType = (t) => bundle.entry.filter((e) => e.resource.resourceType === t);
  const docs = byType('Practitioner');
  assert.equal(docs.length, 2);
  assert.deepEqual(docs[0].resource.name, [{ family: 'Placeholt', given: ['Briar', 'J'], prefix: ['Dr'] }]);
  assert.equal(docs[0].resource.identifier[0].value, 'SYN0042');
  assert.equal(docs[0].resource.identifier[0].system, 'urn:hl7v2:assigning-authority:SYNTHHOSP');
  assert.equal(docs[0].resource.identifier[0].type.coding[0].code, 'NPI');
  const enc = byType('Encounter')[0].resource;
  assert.deepEqual(enc.participant.map((p) => p.individual.reference), docs.map((d) => d.fullUrl));
  assert.deepEqual(enc.participant[0].type[0].coding[0], { system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: 'ATND', display: 'attender' });
  assert.deepEqual(enc.serviceType, { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0069', code: 'MED', display: 'Medical Service' }], text: 'Medical Service' });
  const w = warnings.find((x) => x.startsWith('PV1 fields not mapped'));
  assert.match(w, /PV1-8 \(referring doctor\)/);
  assert.doesNotMatch(w, /PV1-(1|2|3|7|10|19|44)\b/);
  assert.doesNotMatch(w, /Fauxley/); // names fields, never values
  assert.deepEqual(validateResource(bundle).issues.filter((i) => i.severity === 'error'), []);
  assert.ok(!hl7ToFhir(ADT).warnings.some((x) => x.startsWith('PV1 fields')));
});

test('ORU^R01 maps to DiagnosticReport + Observations', () => {
  const { bundle, warnings } = hl7ToFhir(ORU);
  const types = bundle.entry.map((e) => e.resource.resourceType);
  assert.deepEqual(types, ['Patient', 'DiagnosticReport', 'Observation', 'Observation']);
  const [, report, hgb, note] = bundle.entry.map((e) => e.resource);
  assert.equal(report.status, 'final');
  assert.equal(report.code.coding[0].system, 'http://loinc.org');
  assert.equal(report.result.length, 2);
  assert.deepEqual(hgb.valueQuantity, { value: 10.1, unit: 'g/dL', system: 'http://unitsofmeasure.org', code: 'g/dL' });
  assert.equal(hgb.interpretation[0].coding[0].code, 'L');
  assert.deepEqual(hgb.referenceRange[0].low, { value: 12 });
  assert.equal(hgb.effectiveDateTime, '2026-01-02T07:30:00-05:00');
  assert.equal(note.valueString, 'Sample & note');
  assert.deepEqual(warnings, []);
  assert.equal(validateResource(bundle).valid, true);
});

test('rejects unsupported messages', () => {
  assert.throws(() => hl7ToFhir('PID|1'), /MSH/);
  assert.throws(() => hl7ToFhir('MSH|^~\\&|A|B|C|D|20260101||SIU^S12|1|P|2.5\rPID|1'), /not supported/);
});

test('synthetic patients are repeatable and clearly fictional', () => {
  const a = syntheticPatients({ count: 5, seed: 7, today: new Date('2026-06-01') });
  const b = syntheticPatients({ count: 5, seed: 7, today: new Date('2026-06-01') });
  assert.deepEqual(a, b);
  for (const p of a) {
    assert.equal(p.meta.tag[0].code, 'HTEST');
    assert.match(p.telecom[0].value, /^555-01\d\d$/);
    assert.match(p.address[0].postalCode, /^000\d\d$/);
  }
  assert.equal(syntheticPatients({ count: 2, seed: 1, asBundle: true }).entry.length, 2);
});

test('base URL: default, env, placeholder, and https rule', () => {
  assert.equal(resolveBase(undefined, {}), 'https://hapi.fhir.org/baseR4');
  assert.equal(resolveBase(undefined, { FHIR_BASE_URL: '${user_config.fhirBaseUrl}' }), 'https://hapi.fhir.org/baseR4');
  assert.equal(resolveBase(undefined, { FHIR_BASE_URL: 'http://localhost:8080/fhir/' }), 'http://localhost:8080/fhir');
  assert.throws(() => resolveBase('http://example.org/fhir', {}), /https/);
});

test('remote $validate refuses untagged resources on a public sandbox (no network)', async () => {
  const r = await validateWithServer({ resourceType: 'Patient', gender: 'female' }, { remote: true, baseUrl: 'https://hapi.fhir.org/baseR4' });
  assert.match(r.remote.skipped, /HTEST/);
});

test('MCP stdio: initialize, tools/list, tools/call', async () => {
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
    assert.equal(init.result.serverInfo.name, 'fhir-toolkit');
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const list = await call(2, 'tools/list', {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ['fhir_validate', 'hl7v2_to_fhir', 'synthetic_patients', 'fhir_search']);
    const gen = await call(3, 'tools/call', { name: 'synthetic_patients', arguments: { count: 2, seed: 3 } });
    assert.equal(JSON.parse(gen.result.content[0].text).length, 2);
    const map = await call(4, 'tools/call', { name: 'hl7v2_to_fhir', arguments: { message: ORU } });
    assert.equal(JSON.parse(map.result.content[0].text).bundle.type, 'transaction');
    const bad = await call(5, 'tools/call', { name: 'fhir_validate', arguments: { resource: '{not json' } });
    assert.equal(bad.result.isError, true);
    const unknown = await call(6, 'nope', {});
    assert.equal(unknown.error.code, -32601);
  } finally {
    child.kill();
  }
});
