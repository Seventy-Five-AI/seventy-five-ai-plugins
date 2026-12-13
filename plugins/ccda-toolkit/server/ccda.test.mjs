// Run: node --test plugins/ccda-toolkit/server   (offline; all fixtures are synthetic)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ccdaToFhir, check, fhirDateTime, summarize } from './ccda.mjs';
import { parseXml, textContent, xsiType } from './xml.mjs';

const SAMPLE_PATH = fileURLToPath(new URL('./samples/synthetic-ccd.xml', import.meta.url));
const CCD = readFileSync(SAMPLE_PATH, 'utf8');
const swap = (from, to) => { assert.ok(CCD.includes(from), `fixture has ${from}`); return CCD.replace(from, to); };
const byType = (bundle, type) => bundle.entry.map((e) => e.resource).filter((r) => r.resourceType === type);

// ---------- XML reader ----------
test('xml: namespaces, prefixes, entities, CDATA, comments, mixed content', () => {
  const root = parseXml('<?xml version="1.0"?><!-- c --><a xmlns="urn:x" xmlns:p="urn:p" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + '<p:b xsi:type="p:CD" k=\'v &amp; &#65;&#x42;\'>1 &lt; 2<![CDATA[ <raw> ]]></p:b><c>x<d>y</d>z</c></a>');
  assert.equal(root.local, 'a');
  assert.equal(root.ns, 'urn:x');
  const [b, c] = root.children;
  assert.equal(b.ns, 'urn:p');
  assert.equal(b.attrs.k, 'v & AB');
  assert.equal(xsiType(b), 'CD');
  assert.equal(b.text, '1 < 2 <raw> ');
  assert.equal(textContent(c), 'xyz');
});

test('xml: refuses DOCTYPE and entity declarations (XXE)', () => {
  const xxe = '<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r>&x;</r>';
  assert.throws(() => parseXml(xxe), /DOCTYPE/);
  assert.throws(() => parseXml('<r><!ENTITY y "z"></r>'), /DOCTYPE and entity/);
  assert.throws(() => parseXml('<r>&nbsp;</r>'), /undeclared entity/);
});

test('xml: rejects malformed input', () => {
  for (const bad of ['<a><b></a>', '<a>', '<a/><b/>', '<a x=1/>', '<p:a/>', 'text<a/>', '<a>&#0;</a>', '<a b="<"/>', '']) {
    assert.throws(() => parseXml(bad), undefined, bad);
  }
});

// ---------- summarize ----------
test('summarize: document type, release, sections, entry counts; no demographics', () => {
  const s = summarize(CCD);
  assert.equal(s.documentType, 'Continuity of Care Document (CCD)');
  assert.equal(s.release, 'C-CDA R3.0 or later');
  assert.equal(s.code.code, '34133-9');
  assert.equal(s.sectionCount, 6);
  const by = Object.fromEntries(s.sections.map((x) => [x.code, x]));
  assert.equal(by['48765-2'].name, 'Allergies and Intolerances');
  assert.equal(by['48765-2'].entries, 2);
  assert.deepEqual(by['11450-4'].entryTemplates, { 'Problem Concern Act': 2 });
  assert.deepEqual(by['8716-3'].entryKinds, { organizer: 1 });
  assert.equal(by['29762-2'].entries, 0);
  assert.doesNotMatch(JSON.stringify(s), /Testwell|19800215|HTEST000123/);
});

test('summarize: R2.1 header and unknown section template fall back to the LOINC code', () => {
  const doc = swap('root="2.16.840.1.113883.10.20.22.1.1" extension="2024-05-01"', 'root="2.16.840.1.113883.10.20.22.1.1" extension="2015-08-01"')
    .replace('root="2.16.840.1.113883.10.20.22.2.6.1" extension="2015-08-01"', 'root="2.16.840.1.113883.10.20.22.2.6"');
  const s = summarize(doc);
  assert.equal(s.release, 'C-CDA R2.1');
  assert.equal(s.sections[0].name, 'Allergies and Intolerances');
});

test('rejects a non-CDA root', () => {
  assert.throws(() => summarize('<ClinicalDocument/>'), /urn:hl7-org:v3/);
});

// ---------- check ----------
test('check: the synthetic CCD passes', () => {
  const r = check(CCD);
  assert.equal(r.valid, true, JSON.stringify(r.issues));
  assert.equal(r.counts.warning, 0);
});

test('check: missing header elements are errors', () => {
  const doc = CCD.replace(/<realmCode[^>]*\/>/, '').replace(/<custodian>[\s\S]*?<\/custodian>/, '').replace(/<languageCode[^>]*\/>/, '')
    .replace('<effectiveTime value="20260101120000-0500"/>', '<effectiveTime value="2026-01-01"/>')
    .replace('<title>SYNTHETIC TEST CCD - not a real patient</title>', '<title> </title>');
  const r = check(doc);
  assert.equal(r.valid, false);
  const paths = r.issues.filter((i) => i.level === 'error').map((i) => i.path);
  for (const p of ['realmCode', 'custodian', 'languageCode', 'effectiveTime', 'title']) assert.ok(paths.includes(p), `${p} in ${paths}`);
});

test('check: missing required CCD section and wrong document code', () => {
  const doc = swap('<code code="34133-9"', '<code code="11488-4"').replace(/<component>\s*<section>\s*<templateId root="2.16.840.1.113883.10.20.22.2.4.1"[\s\S]*?<\/section>\s*<\/component>/, '');
  const msgs = check(doc).issues.map((i) => i.message).join('\n');
  assert.match(msgs, /Vital Signs section/);
  assert.match(msgs, /34133-9/);
});

test('check: templateId / section code disagreement', () => {
  const doc = swap('<code code="10160-0" codeSystem="2.16.840.1.113883.6.1"/>', '<code code="11450-4" codeSystem="2.16.840.1.113883.6.1"/>');
  const r = check(doc);
  assert.ok(r.issues.some((i) => i.level === 'error' && /needs LOINC 10160-0, but code is 11450-4/.test(i.message)));
});

test('check: entries-required section with no entries and no nullFlavor; nullFlavor makes it fine', () => {
  const emptied = CCD.replace(/(<title>Medications<\/title>[\s\S]*?<\/text>)[\s\S]*?(<\/section>)/, '$1$2');
  assert.ok(check(emptied).issues.some((i) => i.level === 'error' && /Medications requires at least one entry/.test(i.message)));
  const nulled = emptied.replace(/<section>(\s*<templateId root="2.16.840.1.113883.10.20.22.2.1.1")/, '<section nullFlavor="NI">$1');
  assert.equal(check(nulled).valid, true);
});

test('check: empty optional section without nullFlavor is a warning', () => {
  const doc = swap('<text>No social history recorded in this synthetic document.</text>', '<text/>');
  const r = check(doc);
  assert.equal(r.valid, true);
  assert.ok(r.issues.some((i) => i.level === 'warning' && /Social History/.test(i.path)));
});

// ---------- to FHIR ----------
test('fhirDateTime keeps precision and offsets', () => {
  const ctx = { tz: null, warnings: new Set() };
  assert.equal(fhirDateTime('2023', ctx), '2023');
  assert.equal(fhirDateTime('202305', ctx), '2023-05');
  assert.equal(fhirDateTime('20230531', ctx), '2023-05-31');
  assert.equal(fhirDateTime('202305312205-0500', ctx), '2023-05-31T22:05:00-05:00');
  assert.equal(fhirDateTime('20230531220512', ctx), '2023-05-31');
  assert.equal(ctx.warnings.size, 1);
  assert.equal(fhirDateTime('20230531220512', { tz: '+01:00', warnings: new Set() }), '2023-05-31T22:05:12+01:00');
});

test('to_fhir: transaction bundle with urn:uuid references that resolve', () => {
  const { bundle, counts } = ccdaToFhir(CCD);
  assert.equal(bundle.type, 'transaction');
  assert.deepEqual(counts, { Patient: 1, Condition: 2, AllergyIntolerance: 2, MedicationRequest: 1, Observation: 6, DiagnosticReport: 1 });
  const urls = new Set(bundle.entry.map((e) => e.fullUrl));
  for (const e of bundle.entry) {
    assert.match(e.fullUrl, /^urn:uuid:[0-9a-f-]{36}$/);
    assert.deepEqual(e.request, { method: 'POST', url: e.resource.resourceType });
  }
  for (const ref of JSON.stringify(bundle).match(/"reference":"[^"]+"/g)) assert.ok(urls.has(ref.slice(13, -1)), ref);
});

test('to_fhir: patient and problems', () => {
  const { bundle } = ccdaToFhir(CCD);
  const [pat] = byType(bundle, 'Patient');
  assert.equal(pat.gender, 'female');
  assert.equal(pat.birthDate, '1980-02-15');
  const [htn, dm] = byType(bundle, 'Condition');
  assert.equal(htn.clinicalStatus.coding[0].code, 'active');
  assert.equal(htn.code.coding[0].system, 'http://hl7.org/fhir/sid/icd-10-cm');
  assert.equal(htn.code.text, 'Essential hypertension, active');
  assert.equal(htn.onsetDateTime, '2021-03-10');
  assert.equal(htn.category[0].coding[0].code, 'problem-list-item');
  assert.equal(dm.clinicalStatus.coding[0].code, 'inactive');
  assert.equal(dm._abatementDateTime.extension[0].valueCode, 'unknown');
});

test('to_fhir: allergies, reactions, severity and no-known-allergy', () => {
  const [asa, nka] = byType(ccdaToFhir(CCD).bundle, 'AllergyIntolerance');
  assert.equal(asa.code.coding[0].code, '1191');
  assert.equal(asa.type, 'allergy');
  assert.deepEqual(asa.category, ['medication']);
  assert.equal(asa.reaction[0].severity, 'moderate');
  assert.equal(asa.reaction[0].manifestation[0].text, 'Wheal');
  assert.equal(nka.code.coding[0].code, '429625007');
  assert.ok(asa.patient.reference.startsWith('urn:uuid:'));
});

test('to_fhir: medication request with timing, route and dose', () => {
  const [mr] = byType(ccdaToFhir(CCD).bundle, 'MedicationRequest');
  assert.equal(mr.status, 'active');
  assert.equal(mr.intent, 'order');
  const d = mr.dosageInstruction[0];
  assert.deepEqual(d.timing.repeat, { boundsPeriod: { start: '2025-06-01' }, frequency: 1, period: 24, periodUnit: 'h' });
  assert.equal(d.route.coding[0].system, 'http://ncicb.nci.nih.gov/xml/owl/EVS/Thesaurus.owl');
  assert.equal(d.doseAndRate[0].doseQuantity.value, 81);
  assert.equal(mr.authoredOn, '2025-06-01T09:30:00-05:00');
});

test('to_fhir: results and vital signs', () => {
  const { bundle, warnings } = ccdaToFhir(CCD);
  const [report] = byType(bundle, 'DiagnosticReport');
  assert.equal(report.status, 'final');
  assert.equal(report.result.length, 2);
  assert.equal(report.effectiveDateTime, '2025-12-15T08:30:00-05:00');
  const obs = byType(bundle, 'Observation');
  const hgb = obs.find((o) => o.code?.coding?.[0].code === '718-7');
  assert.equal(hgb.valueQuantity.value, 13.2);
  assert.equal(hgb.referenceRange[0].high.value, 15.5);
  const wbc = obs.find((o) => o.code?.coding?.[0].code === '6690-2');
  assert.equal(wbc.effectiveDateTime, '2025-12-15T08:30:00-05:00'); // offset borrowed from the document
  assert.ok(warnings.some((w) => /document effectiveTime/.test(w)));
  const bp = obs.find((o) => o.code?.coding?.[0].code === '85354-9');
  assert.deepEqual(bp.component.map((c) => c.valueQuantity.value), [120, 80]);
  assert.equal(bp.valueQuantity, undefined);
  const panel = obs.find((o) => o.code?.coding?.[0].code === '85353-1');
  assert.equal(panel.hasMember.length, 3);
  assert.equal(panel.category[0].coding[0].code, 'vital-signs');
});

test('to_fhir: timezone argument is validated and used', () => {
  assert.throws(() => ccdaToFhir(CCD, { timezone: 'EST' }), /timezone/);
  const doc = CCD.replace(/(\d{14})-0500/g, '$1');
  const wbc = byType(ccdaToFhir(doc, { timezone: '+02:00' }).bundle, 'Observation').find((o) => o.code?.coding?.[0].code === '6690-2');
  assert.equal(wbc.effectiveDateTime, '2025-12-15T08:30:00+02:00');
  const cut = byType(ccdaToFhir(doc).bundle, 'Observation').find((o) => o.code?.coding?.[0].code === '6690-2');
  assert.equal(cut.effectiveDateTime, '2025-12-15');
});

// ---------- MCP stdio ----------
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
    assert.equal(init.result.serverInfo.name, 'ccda-toolkit');
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const list = await call(2, 'tools/list', {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ['ccda_summarize', 'ccda_check', 'ccda_to_fhir']);
    const sum = await call(3, 'tools/call', { name: 'ccda_summarize', arguments: { path: SAMPLE_PATH } });
    assert.equal(JSON.parse(sum.result.content[0].text).sectionCount, 6);
    const chk = await call(4, 'tools/call', { name: 'ccda_check', arguments: { document: CCD } });
    assert.equal(JSON.parse(chk.result.content[0].text).valid, true);
    const map = await call(5, 'tools/call', { name: 'ccda_to_fhir', arguments: { document: CCD } });
    assert.equal(JSON.parse(map.result.content[0].text).bundle.type, 'transaction');
    const xxe = await call(6, 'tools/call', { name: 'ccda_check', arguments: { document: '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>' } });
    assert.equal(xxe.result.isError, true);
    const none = await call(7, 'tools/call', { name: 'ccda_check', arguments: {} });
    assert.equal(none.result.isError, true);
    const unknown = await call(8, 'nope', {});
    assert.equal(unknown.error.code, -32601);
  } finally {
    child.kill();
  }
});
