// C-CDA summarize, structural checks and C-CDA to FHIR R4 mapping. No dependencies.
// Template ids and section codes: HL7 C-CDA 5.0.0 (hl7.org/cda/us/ccda). Mappings and concept maps:
// HL7 C-CDA on FHIR 2.0.0 (hl7.org/fhir/us/ccda), CF-* pages and ConceptMap-CF-* resources.
import { randomUUID } from 'node:crypto';
import { parseXml, textContent, xsiType } from './xml.mjs';

export const V3 = 'urn:hl7-org:v3';
const US_REALM_HEADER = '2.16.840.1.113883.10.20.22.1.1';
const CCD = '2.16.840.1.113883.10.20.22.1.2';

// templateId/@extension on the header and document templates, by C-CDA release.
const RELEASES = { '': 'C-CDA R1.1 (no extension)', '2014-06-09': 'C-CDA R2.0', '2015-08-01': 'C-CDA R2.1', '2024-05-01': 'C-CDA R3.0 or later' };

export const DOCUMENTS = {
  [US_REALM_HEADER]: 'US Realm Header',
  [CCD]: 'Continuity of Care Document (CCD)',
  '2.16.840.1.113883.10.20.22.1.3': 'History and Physical',
  '2.16.840.1.113883.10.20.22.1.4': 'Consultation Note',
  '2.16.840.1.113883.10.20.22.1.6': 'Procedure Note',
  '2.16.840.1.113883.10.20.22.1.7': 'Operative Note',
  '2.16.840.1.113883.10.20.22.1.8': 'Discharge Summary',
  '2.16.840.1.113883.10.20.22.1.9': 'Progress Note',
  '2.16.840.1.113883.10.20.22.1.10': 'Unstructured Document',
  '2.16.840.1.113883.10.20.22.1.13': 'Transfer Summary',
  '2.16.840.1.113883.10.20.22.1.14': 'Referral Note',
  '2.16.840.1.113883.10.20.22.1.15': 'Care Plan',
};

// root: [name, LOINC section code, entries required (SHALL hold an entry unless section/@nullFlavor)]
export const SECTIONS = {
  '2.16.840.1.113883.10.20.22.2.6.1': ['Allergies and Intolerances', '48765-2', true],
  '2.16.840.1.113883.10.20.22.2.1.1': ['Medications', '10160-0', true],
  '2.16.840.1.113883.10.20.22.2.5.1': ['Problems', '11450-4', true],
  '2.16.840.1.113883.10.20.22.2.7.1': ['Procedures', '47519-4', true],
  '2.16.840.1.113883.10.20.22.2.3.1': ['Results', '30954-2', true],
  '2.16.840.1.113883.10.20.22.2.4.1': ['Vital Signs', '8716-3', true],
  '2.16.840.1.113883.10.20.22.2.2.1': ['Immunizations', '11369-6', true],
  '2.16.840.1.113883.10.20.22.2.22.1': ['Encounters', '46240-8', true],
  '2.16.840.1.113883.10.20.22.2.21.1': ['Advance Directives', '42348-3', true],
  '2.16.840.1.113883.10.20.22.2.11.1': ['Discharge Medications', '10183-2', true],
  '2.16.840.1.113883.10.20.22.2.60': ['Goals', '61146-7', true],
  '2.16.840.1.113883.10.20.22.2.58': ['Health Concerns', '75310-3', true],
  '2.16.840.1.113883.10.20.22.2.45': ['Instructions', '69730-0', true],
  '2.16.840.1.113883.10.20.22.2.65': ['Notes', null, true],
  '2.16.840.1.113883.10.20.22.2.17': ['Social History', '29762-2', false],
  '2.16.840.1.113883.10.20.22.2.15': ['Family History', '10157-6', false],
  '2.16.840.1.113883.10.20.22.2.14': ['Functional Status', '47420-5', false],
  '2.16.840.1.113883.10.20.22.2.56': ['Mental Status', '10190-7', false],
  '2.16.840.1.113883.10.20.22.2.57': ['Nutrition', '61144-2', false],
  '2.16.840.1.113883.10.20.22.2.23': ['Medical Equipment', '46264-8', false],
  '2.16.840.1.113883.10.20.22.2.18': ['Payers', '48768-6', false],
  '2.16.840.1.113883.10.20.22.2.10': ['Plan of Treatment', '18776-5', false],
  '2.16.840.1.113883.10.20.22.2.8': ['Assessment', '51848-0', false],
  '2.16.840.1.113883.10.20.22.2.9': ['Assessment and Plan', '51847-2', false],
  '2.16.840.1.113883.10.20.22.2.20': ['Past Medical History', '11348-0', false],
  '2.16.840.1.113883.10.20.22.2.12': ['Reason for Visit', '29299-5', false],
  '1.3.6.1.4.1.19376.1.5.3.1.3.1': ['Reason for Referral', '42349-1', false],
  '1.3.6.1.4.1.19376.1.5.3.1.1.13.2.1': ['Chief Complaint', '10154-3', false],
  '1.3.6.1.4.1.19376.1.5.3.1.3.4': ['History of Present Illness', '10164-2', false],
  '1.3.6.1.4.1.19376.1.5.3.1.3.5': ['Hospital Course', '8648-8', false],
};
const BY_CODE = Object.fromEntries(Object.entries(SECTIONS).filter(([, v]) => v[1]).map(([root, v]) => [v[1], root]));
const CCD_REQUIRED = ['48765-2', '10160-0', '11450-4', '30954-2', '29762-2', '8716-3'];

const ENTRY_TEMPLATES = {
  '2.16.840.1.113883.10.20.22.4.3': 'Problem Concern Act',
  '2.16.840.1.113883.10.20.22.4.4': 'Problem Observation',
  '2.16.840.1.113883.10.20.22.4.30': 'Allergy Concern Act',
  '2.16.840.1.113883.10.20.22.4.7': 'Allergy Intolerance Observation',
  '2.16.840.1.113883.10.20.22.4.16': 'Medication Activity',
  '2.16.840.1.113883.10.20.22.4.1': 'Result Organizer',
  '2.16.840.1.113883.10.20.22.4.2': 'Result Observation',
  '2.16.840.1.113883.10.20.22.4.26': 'Vital Signs Organizer',
  '2.16.840.1.113883.10.20.22.4.27': 'Vital Sign Observation',
};

// codeSystem OID -> FHIR URI (FHIR R4 terminologies page and terminology.hl7.org naming systems).
const SYSTEMS = {
  '2.16.840.1.113883.6.1': 'http://loinc.org',
  '2.16.840.1.113883.6.96': 'http://snomed.info/sct',
  '2.16.840.1.113883.6.88': 'http://www.nlm.nih.gov/research/umls/rxnorm',
  '2.16.840.1.113883.6.90': 'http://hl7.org/fhir/sid/icd-10-cm',
  '2.16.840.1.113883.6.8': 'http://unitsofmeasure.org',
  '2.16.840.1.113883.12.292': 'http://hl7.org/fhir/sid/cvx',
  '2.16.840.1.113883.6.69': 'http://hl7.org/fhir/sid/ndc',
  '2.16.840.1.113883.6.101': 'http://nucc.org/provider-taxonomy',
  '2.16.840.1.113883.3.26.1.1': 'http://ncicb.nci.nih.gov/xml/owl/EVS/Thesaurus.owl',
  '2.16.840.1.113883.5.4': 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
  '2.16.840.1.113883.5.83': 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation',
};
const ID_SYSTEMS = { '2.16.840.1.113883.4.6': 'http://hl7.org/fhir/sid/us-npi', '2.16.840.1.113883.4.1': 'http://hl7.org/fhir/sid/us-ssn' };

// ConceptMap-CF-* from C-CDA on FHIR 2.0.0 (codes only).
const MAP = {
  gender: { M: 'male', F: 'female', UN: 'other' },
  concernToClinical: { active: 'active', completed: 'inactive', aborted: 'inactive', suspended: 'inactive' },
  problemStatus: { 246455001: 'recurrence', 263855007: 'relapse', 277022003: 'remission', 413322009: 'resolved', 55561003: 'active', 73425007: 'inactive' },
  allergyStatus: { 413322009: 'resolved', 73425007: 'inactive', 55561003: 'active' },
  allergyCategory: { 235719002: 'food', 414285001: 'food', 418471000: 'food', 416098002: 'medication', 419511003: 'medication', 59037007: 'medication' },
  allergyType: { 235719002: 'intolerance', 414285001: 'allergy', 416098002: 'allergy', 419199007: 'allergy', 59037007: 'intolerance' },
  noKnownAllergy: { 414285001: '429625007', 416098002: '409137002', 419199007: '716186003' },
  severity: { 255604002: 'mild', 6736007: 'moderate', 24484000: 'severe' },
  criticality: { CRITH: 'high', CRITL: 'low', CRITU: 'unable-to-assess' },
  medStatus: { active: 'active', suspended: 'on-hold', aborted: 'stopped', completed: 'completed', nullified: 'entered-in-error' },
  medIntent: { INT: 'order', EVN: 'plan' },
  resultStatus: { aborted: 'cancelled', active: 'registered', cancelled: 'cancelled', completed: 'final', held: 'registered', suspended: 'registered' },
};

// ---------- tree helpers ----------
const kids = (n, local) => (n ? n.children.filter((c) => c.ns === V3 && (!local || c.local === local)) : []);
const kid = (n, local) => kids(n, local)[0];
const path = (n, ...locals) => locals.reduce((acc, l) => acc && kid(acc, l), n);
const attr = (n, a) => n?.attrs[a];
const templates = (n) => kids(n, 'templateId').map((t) => ({ root: attr(t, 'root') || '', extension: attr(t, 'extension') || '' }));
const clinicalStatement = (holder) => holder && holder.children.find((c) => c.ns === V3 && !['templateId', 'realmCode', 'typeId', 'sequenceNumber', 'seperatableInd', 'separatableInd'].includes(c.local));

export function loadDocument(xml) {
  const root = parseXml(xml);
  if (root.local !== 'ClinicalDocument' || root.ns !== V3) throw new Error(`root element is <${root.name}> in namespace "${root.ns}", expected ClinicalDocument in ${V3}`);
  return root;
}

function sectionsOf(doc) {
  const out = [];
  const walk = (holder, depth) => {
    for (const comp of kids(holder, 'component')) {
      const s = kid(comp, 'section');
      if (!s) continue;
      out.push({ node: s, depth });
      walk(s, depth + 1);
    }
  };
  walk(path(doc, 'component', 'structuredBody'), 0);
  return out;
}

function sectionInfo(s) {
  const tids = templates(s);
  const known = tids.find((t) => SECTIONS[t.root]);
  const code = attr(kid(s, 'code'), 'code') || null;
  const def = known ? SECTIONS[known.root] : BY_CODE[code] ? SECTIONS[BY_CODE[code]] : null;
  return { tids, known, code, name: def ? def[0] : null, def, title: textContent(kid(s, 'title')).trim() || null };
}

// ---------- summarize ----------
export function summarize(xml) {
  const doc = loadDocument(xml);
  const tids = templates(doc);
  const header = tids.find((t) => t.root === US_REALM_HEADER);
  const docTypes = tids.filter((t) => DOCUMENTS[t.root] && t.root !== US_REALM_HEADER).map((t) => ({ ...t, name: DOCUMENTS[t.root] }));
  const code = kid(doc, 'code');
  const body = path(doc, 'component', 'structuredBody');
  const sections = sectionsOf(doc).map(({ node, depth }) => {
    const info = sectionInfo(node);
    const entries = kids(node, 'entry');
    const kinds = {};
    const entryTemplates = {};
    for (const e of entries) {
      const st = clinicalStatement(e);
      if (!st) continue;
      kinds[st.local] = (kinds[st.local] || 0) + 1;
      for (const t of templates(st)) if (ENTRY_TEMPLATES[t.root]) entryTemplates[ENTRY_TEMPLATES[t.root]] = (entryTemplates[ENTRY_TEMPLATES[t.root]] || 0) + 1;
    }
    return {
      name: info.name || '(unknown section)',
      title: info.title,
      code: info.code,
      templateIds: info.tids,
      ...(depth ? { nestedDepth: depth } : {}),
      ...(attr(node, 'nullFlavor') ? { nullFlavor: attr(node, 'nullFlavor') } : {}),
      entries: entries.length,
      ...(entries.length ? { entryKinds: kinds } : {}),
      ...(Object.keys(entryTemplates).length ? { entryTemplates } : {}),
    };
  });
  return {
    documentType: docTypes.map((d) => d.name).join(', ') || (header ? 'US Realm Header only (no known document template)' : 'unknown (no US Realm Header)'),
    release: header ? RELEASES[header.extension] || `unrecognised header extension ${header.extension}` : null,
    templateIds: tids.map((t) => ({ ...t, ...(DOCUMENTS[t.root] ? { name: DOCUMENTS[t.root] } : {}) })),
    code: code ? { code: attr(code, 'code'), codeSystem: attr(code, 'codeSystem'), displayName: attr(code, 'displayName') } : null,
    title: textContent(kid(doc, 'title')).trim() || null,
    effectiveTime: attr(kid(doc, 'effectiveTime'), 'value') || null,
    body: body ? 'structuredBody' : path(doc, 'component', 'nonXMLBody') ? 'nonXMLBody' : 'none',
    sectionCount: sections.length,
    sections,
    note: 'Patient demographics are not echoed. Section names come from templateId, or from the LOINC section code when the templateId is unknown.',
  };
}

// ---------- check ----------
const TS = /^\d{4}(\d{2}(\d{2}(\d{2}(\d{2}(\d{2}(\.\d+)?)?)?)?)?)?([+-]\d{4})?$/;

export function check(xml) {
  const doc = loadDocument(xml);
  const issues = [];
  const add = (level, where, message) => issues.push({ level, path: where, message });

  // Header (US Realm Header, required elements)
  if (attr(kid(doc, 'realmCode'), 'code') !== 'US') add('error', 'realmCode', 'SHALL be present with @code="US"');
  const typeId = kid(doc, 'typeId');
  if (attr(typeId, 'root') !== '2.16.840.1.113883.1.3' || attr(typeId, 'extension') !== 'POCD_HD000040') add('error', 'typeId', 'SHALL be root 2.16.840.1.113883.1.3, extension POCD_HD000040');
  const tids = templates(doc);
  const header = tids.find((t) => t.root === US_REALM_HEADER);
  if (!header) add('error', 'templateId', `US Realm Header templateId ${US_REALM_HEADER} is missing`);
  else if (!RELEASES[header.extension]) add('warning', 'templateId', `US Realm Header extension "${header.extension}" is not a known C-CDA release`);
  else if (!header.extension) add('warning', 'templateId', 'US Realm Header has no extension (C-CDA R1.1); current releases use 2015-08-01 (R2.1) or 2024-05-01 (R3.0+)');
  const docType = tids.find((t) => DOCUMENTS[t.root] && t.root !== US_REALM_HEADER);
  if (!docType) add('warning', 'templateId', 'no known C-CDA document templateId (CCD, Discharge Summary, Referral Note, ...)');
  else if (header && docType.extension !== header.extension) add('warning', 'templateId', `document template extension "${docType.extension}" differs from the header's "${header.extension}"`);
  const idEl = kid(doc, 'id');
  if (!idEl || (!attr(idEl, 'root') && !attr(idEl, 'nullFlavor'))) add('error', 'id', 'SHALL be present with @root');
  const code = kid(doc, 'code');
  if (!attr(code, 'code')) add('error', 'code', 'SHALL be present with a LOINC document type @code');
  if (!textContent(kid(doc, 'title')).trim()) add('error', 'title', 'SHALL be present and not empty');
  const eff = attr(kid(doc, 'effectiveTime'), 'value');
  if (!eff) add('error', 'effectiveTime', 'SHALL be present with @value');
  else if (!TS.test(eff)) add('error', 'effectiveTime', `"${eff}" is not a valid HL7 timestamp (YYYYMMDDHHMMSS+ZZZZ)`);
  else if (eff.length < 8) add('warning', 'effectiveTime', 'SHOULD be precise to the day');
  if (!attr(kid(doc, 'confidentialityCode'), 'code')) add('error', 'confidentialityCode', 'SHALL be present');
  if (!attr(kid(doc, 'languageCode'), 'code')) add('error', 'languageCode', 'SHALL be present');
  const rts = kids(doc, 'recordTarget');
  if (!rts.length) add('error', 'recordTarget', 'SHALL be present (at least one)');
  rts.forEach((rt, i) => {
    const pr = kid(rt, 'patientRole');
    if (!pr) return add('error', `recordTarget[${i}]`, 'SHALL contain patientRole');
    if (!kids(pr, 'id').length) add('error', `recordTarget[${i}].patientRole.id`, 'SHALL be present');
    const pat = kid(pr, 'patient');
    if (!pat) return add('error', `recordTarget[${i}].patientRole.patient`, 'SHALL be present');
    if (!kid(pat, 'name')) add('error', `recordTarget[${i}].patientRole.patient.name`, 'SHALL be present');
    if (!kid(pat, 'administrativeGenderCode')) add('error', `recordTarget[${i}].patientRole.patient.administrativeGenderCode`, 'SHALL be present');
    if (!kid(pat, 'birthTime')) add('error', `recordTarget[${i}].patientRole.patient.birthTime`, 'SHALL be present');
  });
  const authors = kids(doc, 'author');
  if (!authors.length) add('error', 'author', 'SHALL be present (at least one)');
  authors.forEach((a, i) => {
    if (!kid(a, 'time')) add('error', `author[${i}].time`, 'SHALL be present');
    if (!kid(a, 'assignedAuthor')) add('error', `author[${i}].assignedAuthor`, 'SHALL be present');
  });
  if (!path(doc, 'custodian', 'assignedCustodian', 'representedCustodianOrganization')) add('error', 'custodian', 'SHALL contain assignedCustodian/representedCustodianOrganization');
  if (!kid(doc, 'legalAuthenticator')) add('info', 'legalAuthenticator', 'not present (SHOULD for a signed document)');

  const isCcd = tids.some((t) => t.root === CCD);
  if (isCcd) {
    if (attr(code, 'code') && attr(code, 'code') !== '34133-9') add('error', 'code', `CCD document code SHALL be LOINC 34133-9, found ${attr(code, 'code')}`);
    if (!path(doc, 'documentationOf', 'serviceEvent')) add('error', 'documentationOf', 'CCD SHALL contain documentationOf/serviceEvent');
  }

  // Body and sections
  const body = path(doc, 'component', 'structuredBody');
  if (!body) {
    if (!path(doc, 'component', 'nonXMLBody')) add('error', 'component', 'SHALL contain structuredBody or nonXMLBody');
    else if (isCcd) add('error', 'component', 'CCD SHALL have a structuredBody');
  }
  const present = new Set();
  sectionsOf(doc).forEach(({ node }, i) => {
    const info = sectionInfo(node);
    const where = `section[${i}]${info.name ? ` (${info.name})` : info.title ? ` ("${info.title}")` : ''}`;
    if (info.code) present.add(info.code);
    if (info.known) present.add(SECTIONS[info.known.root][1]);
    const nf = attr(node, 'nullFlavor');
    const entries = kids(node, 'entry');
    if (!info.code) add('error', `${where}.code`, 'section SHALL have a code');
    if (!info.tids.length) add('warning', `${where}.templateId`, 'section has no templateId');
    if (info.known) {
      const expect = SECTIONS[info.known.root][1];
      if (expect && info.code && info.code !== expect) add('error', `${where}.code`, `templateId ${info.known.root} is ${SECTIONS[info.known.root][0]}, which needs LOINC ${expect}, but code is ${info.code}`);
      if (expect && info.code && attr(kid(node, 'code'), 'codeSystem') !== '2.16.840.1.113883.6.1') add('error', `${where}.code`, 'section code SHALL use LOINC (codeSystem 2.16.840.1.113883.6.1)');
    } else if (info.tids.length && BY_CODE[info.code]) {
      add('warning', `${where}.templateId`, `templateId ${info.tids.map((t) => t.root).join(', ')} is not a current C-CDA section template; code ${info.code} is ${SECTIONS[BY_CODE[info.code]][0]} (${BY_CODE[info.code]}). Entries-optional templates were removed in C-CDA 3.0`);
    } else if (info.tids.length) add('info', `${where}.templateId`, `templateId ${info.tids.map((t) => t.root).join(', ')} is not in this tool's table; agreement with the code was not checked`);
    if (!info.title) add('error', `${where}.title`, 'section SHALL have a title');
    const narrative = textContent(kid(node, 'text')).trim();
    if (!kid(node, 'text')) add('error', `${where}.text`, 'section SHALL have a narrative text block');
    if (nf) {
      if (entries.length) add('warning', where, `section has nullFlavor="${nf}" but also ${entries.length} entries`);
    } else if (info.def && info.def[2] && !entries.length) {
      add('error', where, `${info.name} requires at least one entry, or section/@nullFlavor="NI" when there is no information`);
    } else if (!entries.length && !narrative && !kids(node, 'component').length) {
      add('warning', where, 'section is empty (no entries, no narrative) and has no nullFlavor');
    }
  });
  if (isCcd && body) {
    for (const c of CCD_REQUIRED) if (!present.has(c)) {
      const [root, def] = Object.entries(SECTIONS).find(([, v]) => v[1] === c);
      add('error', 'structuredBody', `CCD SHALL contain the ${def[0]} section (templateId ${root}, LOINC ${c})`);
    }
  }

  const counts = { error: 0, warning: 0, info: 0 };
  for (const x of issues) counts[x.level]++;
  return { valid: counts.error === 0, counts, issues, scope: 'Structural checks only: header elements, section templateId/code agreement, required CCD sections and empty sections. Not schema or Schematron validation; entry-level templates and vocabulary bindings are not checked.' };
}

// ---------- to FHIR ----------
function makeCtx(doc, tz) {
  const ids = new Map();
  const index = (n) => { if (n.attrs.ID) ids.set(n.attrs.ID, n); n.children.forEach(index); };
  index(doc);
  const docEff = attr(kid(doc, 'effectiveTime'), 'value') || '';
  const docTz = (docEff.match(/[+-]\d{4}$/) || [])[0];
  return { ids, tz: tz || (docTz ? `${docTz.slice(0, 3)}:${docTz.slice(3)}` : null), warnings: new Set() };
}

export function fhirDateTime(v, ctx) {
  if (!v) return undefined;
  const m = /^(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\.\d+)?([+-]\d{2})?(\d{2})?$/.exec(v);
  if (!m) { ctx.warnings.add(`dropped unparseable timestamp "${v}"`); return undefined; }
  const [, y, mo, d, h, mi, s, frac, zh, zm] = m;
  let out = y + (mo ? `-${mo}` : '') + (d ? `-${d}` : '');
  if (!h) return out;
  const zone = zh ? `${zh}:${zm || '00'}` : ctx.tz;
  if (!zone) { ctx.warnings.add('times without a UTC offset were cut to the date (no offset in the document effectiveTime and no timezone given)'); return out; }
  if (!zh) ctx.warnings.add(`times without a UTC offset were given ${zone === 'Z' ? 'Z' : zone}, from ${ctx.tzFromArg ? 'the timezone argument' : 'the document effectiveTime'}`);
  return `${out}T${h}:${mi || '00'}:${s || '00'}${frac || ''}${zone}`;
}

const tsOf = (n, ctx) => fhirDateTime(attr(n, 'value'), ctx);
const uri = (oid) => SYSTEMS[oid] || (oid ? `urn:oid:${oid}` : undefined);
const clean = (o) => {
  if (Array.isArray(o)) { const a = o.map(clean).filter((x) => x !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const r = {};
    for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined) r[k] = c; }
    return Object.keys(r).length ? r : undefined;
  }
  return o === '' || o === null ? undefined : o;
};

function identifier(n) {
  const root = attr(n, 'root');
  if (!root) return undefined;
  const ext = attr(n, 'extension');
  if (ext) return { system: ID_SYSTEMS[root] || `urn:oid:${root}`, value: ext };
  return { system: 'urn:ietf:rfc:3986', value: /^[0-9a-f]{8}-/i.test(root) ? `urn:uuid:${root.toLowerCase()}` : `urn:oid:${root}` };
}
const identifiers = (n) => kids(n, 'id').map(identifier).filter(Boolean);

function originalText(n, ctx) {
  const ot = kid(n, 'originalText');
  if (!ot) return undefined;
  const ref = attr(kid(ot, 'reference'), 'value');
  const t = ref?.startsWith('#') && ctx.ids.has(ref.slice(1)) ? textContent(ctx.ids.get(ref.slice(1))) : textContent(ot);
  return t.replace(/\s+/g, ' ').trim() || undefined;
}

function concept(n, ctx) {
  if (!n) return undefined;
  const coding = [n, ...kids(n, 'translation')]
    .filter((c) => attr(c, 'code'))
    .map((c) => ({ system: uri(attr(c, 'codeSystem')), code: attr(c, 'code'), display: attr(c, 'displayName') }));
  return clean({ coding, text: originalText(n, ctx) });
}

function quantity(n) {
  if (!n || attr(n, 'value') === undefined) return undefined;
  const value = Number(attr(n, 'value'));
  if (!Number.isFinite(value)) return undefined;
  const unit = attr(n, 'unit');
  return unit && unit !== '1' ? { value, unit, system: 'http://unitsofmeasure.org', code: unit } : { value };
}

function effective(n, ctx) {
  if (!n) return {};
  if (attr(n, 'value')) return { effectiveDateTime: tsOf(n, ctx) };
  const lo = tsOf(kid(n, 'low'), ctx);
  const hi = tsOf(kid(n, 'high'), ctx);
  if (lo && (!hi || hi === lo)) return { effectiveDateTime: lo };
  return lo || hi ? { effectivePeriod: clean({ start: lo, end: hi }) } : {};
}

const earliestAuthorTime = (n, ctx) => kids(n, 'author').map((a) => attr(kid(a, 'time'), 'value')).filter(Boolean).sort()[0];
const cc = (system, code) => ({ coding: [{ system, code }] });
const isCode = (obs, code) => attr(kid(obs, 'code'), 'code') === code;
const rels = (n, typeCode) => kids(n, 'entryRelationship').filter((r) => !typeCode || attr(r, 'typeCode') === typeCode);

function sectionsByCode(doc, code) {
  return sectionsOf(doc).map((s) => s.node).filter((s) => {
    const info = sectionInfo(s);
    return info.code === code || (info.known && SECTIONS[info.known.root][1] === code);
  });
}

function patient(doc, ctx) {
  const pr = path(doc, 'recordTarget', 'patientRole');
  const p = kid(pr, 'patient');
  if (!pr) { ctx.warnings.add('no recordTarget/patientRole; resources have no subject'); return undefined; }
  const name = kids(p, 'name').map((nm) => ({ family: textContent(kid(nm, 'family')).trim(), given: kids(nm, 'given').map((g) => textContent(g).trim()) }));
  const g = attr(kid(p, 'administrativeGenderCode'), 'code');
  return clean({
    resourceType: 'Patient',
    identifier: identifiers(pr),
    name,
    gender: MAP.gender[g] || (g ? 'unknown' : undefined),
    birthDate: (fhirDateTime(attr(kid(p, 'birthTime'), 'value'), ctx) || '').slice(0, 10) || undefined,
  });
}

function problems(doc, ctx, subject) {
  const out = [];
  for (const s of sectionsByCode(doc, '11450-4')) for (const e of kids(s, 'entry')) {
    const act = kid(e, 'act');
    if (!act) continue;
    const concernStatus = MAP.concernToClinical[attr(kid(act, 'statusCode'), 'code')];
    for (const r of rels(act, 'SUBJ')) {
      const obs = kid(r, 'observation');
      if (!obs) continue;
      const statusObs = rels(obs).map((x) => kid(x, 'observation')).find((o) => o && isCode(o, '33999-4'));
      let clinical = MAP.problemStatus[attr(kid(statusObs, 'value'), 'code')] || concernStatus;
      const et = kid(obs, 'effectiveTime');
      const high = kid(et, 'high');
      const abated = high && (attr(high, 'value') || attr(high, 'nullFlavor') === 'UNK');
      if (abated && ['active', 'recurrence', 'relapse'].includes(clinical)) {
        clinical = 'inactive';
        ctx.warnings.add('a problem with effectiveTime/high but an active status was set to clinicalStatus inactive (FHIR con-4)');
      }
      const negated = attr(obs, 'negationInd') === 'true';
      out.push(clean({
        resourceType: 'Condition',
        identifier: identifiers(obs),
        clinicalStatus: clinical && cc('http://terminology.hl7.org/CodeSystem/condition-clinical', clinical),
        verificationStatus: negated ? cc('http://terminology.hl7.org/CodeSystem/condition-ver-status', 'refuted') : undefined,
        category: [cc('http://terminology.hl7.org/CodeSystem/condition-category', 'problem-list-item')],
        code: concept(kid(obs, 'value'), ctx),
        subject,
        onsetDateTime: tsOf(kid(et, 'low'), ctx),
        abatementDateTime: attr(high, 'value') ? tsOf(high, ctx) : undefined,
        _abatementDateTime: attr(high, 'nullFlavor') === 'UNK' ? { extension: [{ url: 'http://hl7.org/fhir/StructureDefinition/data-absent-reason', valueCode: 'unknown' }] } : undefined,
        recordedDate: fhirDateTime(earliestAuthorTime(obs, ctx) || earliestAuthorTime(act, ctx), ctx),
      }));
    }
  }
  return out;
}

function allergies(doc, ctx, patientRef) {
  const out = [];
  for (const s of sectionsByCode(doc, '48765-2')) for (const e of kids(s, 'entry')) {
    const act = kid(e, 'act');
    if (!act) continue;
    // No separate concern-status map for allergies in the IG; the Condition concern map is reused.
    const concernStatus = MAP.concernToClinical[attr(kid(act, 'statusCode'), 'code')];
    for (const r of rels(act, 'SUBJ')) {
      const obs = kid(r, 'observation');
      if (!obs) continue;
      const valueCode = attr(kid(obs, 'value'), 'code');
      const sub = rels(obs).map((x) => kid(x, 'observation')).filter(Boolean);
      const statusObs = sub.find((o) => isCode(o, '33999-4'));
      const clinical = MAP.allergyStatus[attr(kid(statusObs, 'value'), 'code')] || concernStatus;
      const critObs = sub.find((o) => isCode(o, '82606-5'));
      const topSeverity = MAP.severity[attr(kid(sub.find((o) => isCode(o, 'SEV')), 'value'), 'code')];
      const reaction = rels(obs, 'MFST').map((x) => kid(x, 'observation')).filter(Boolean).map((ro) => {
        const sev = MAP.severity[attr(kid(rels(ro).map((x) => kid(x, 'observation')).find((o) => o && isCode(o, 'SEV')), 'value'), 'code')] || topSeverity;
        return clean({ manifestation: [concept(kid(ro, 'value'), ctx)], severity: sev, onset: tsOf(path(ro, 'effectiveTime', 'low'), ctx) });
      }).filter((x) => x?.manifestation);
      const substance = path(obs, 'participant', 'participantRole', 'playingEntity', 'code');
      let code = concept(substance, ctx);
      if (attr(obs, 'negationInd') === 'true') {
        const nka = MAP.noKnownAllergy[valueCode];
        if (!code && nka) code = { coding: [{ system: 'http://snomed.info/sct', code: nka }] };
        else { ctx.warnings.add('a negated allergy with a named substance was skipped (needs a negated concept or the substanceExposureRisk extension)'); continue; }
      }
      if (!code) ctx.warnings.add('an allergy has no substance code (participant/participantRole/playingEntity/code)');
      if (!clinical) ctx.warnings.add('an allergy has no mappable status; FHIR ait-1 needs clinicalStatus');
      out.push(clean({
        resourceType: 'AllergyIntolerance',
        identifier: identifiers(obs),
        clinicalStatus: clinical && cc('http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', clinical),
        type: MAP.allergyType[valueCode],
        category: MAP.allergyCategory[valueCode] ? [MAP.allergyCategory[valueCode]] : undefined,
        criticality: MAP.criticality[attr(kid(critObs, 'value'), 'code')],
        code,
        patient: patientRef,
        onsetDateTime: tsOf(path(obs, 'effectiveTime', 'low'), ctx),
        recordedDate: fhirDateTime(earliestAuthorTime(obs, ctx) || earliestAuthorTime(act, ctx), ctx),
        reaction,
      }));
    }
  }
  return out;
}

function medications(doc, ctx, subject) {
  const out = [];
  for (const s of sectionsByCode(doc, '10160-0')) for (const e of kids(s, 'entry')) {
    const sa = kid(e, 'substanceAdministration');
    if (!sa) continue;
    const mood = attr(sa, 'moodCode');
    if (mood === 'EVN') ctx.warnings.add('medications with moodCode EVN were mapped to MedicationRequest intent "plan" (the IG has no consensus mapping for medication history)');
    const ets = kids(sa, 'effectiveTime');
    const bounds = ets.find((t) => !['PIVL_TS', 'EIVL_TS'].includes(xsiType(t)) && attr(t, 'operator') !== 'A');
    const pivl = ets.find((t) => xsiType(t) === 'PIVL_TS');
    const period = kid(pivl, 'period');
    const repeat = clean({
      boundsPeriod: bounds && !attr(bounds, 'value') ? clean({ start: tsOf(kid(bounds, 'low'), ctx), end: tsOf(kid(bounds, 'high'), ctx) }) : undefined,
      ...(period && attr(period, 'value') ? { frequency: 1, period: Number(attr(period, 'value')), periodUnit: attr(period, 'unit') } : {}),
    });
    if (ets.some((t) => xsiType(t) === 'EIVL_TS')) ctx.warnings.add('event-based medication timing (EIVL_TS) was not mapped');
    const status = MAP.medStatus[attr(kid(sa, 'statusCode'), 'code')];
    if (!status) ctx.warnings.add('a medication statusCode had no map; status set to "unknown"');
    const med = concept(path(sa, 'consumable', 'manufacturedProduct', 'manufacturedMaterial', 'code'), ctx);
    if (!med) ctx.warnings.add('a medication has no manufacturedMaterial/code; medicationCodeableConcept holds only a data-absent text');
    const author = earliestAuthorTime(sa, ctx);
    out.push(clean({
      resourceType: 'MedicationRequest',
      identifier: identifiers(sa),
      status: status || 'unknown',
      intent: MAP.medIntent[mood] || 'order',
      doNotPerform: attr(sa, 'negationInd') === 'true' ? true : undefined,
      medicationCodeableConcept: med || { text: 'medication not coded in source' },
      subject,
      authoredOn: fhirDateTime(author, ctx),
      dosageInstruction: [clean({
        timing: clean({ event: bounds && attr(bounds, 'value') ? [tsOf(bounds, ctx)] : undefined, repeat }),
        asNeededBoolean: kid(sa, 'precondition') ? true : undefined,
        route: concept(kid(sa, 'routeCode'), ctx),
        site: concept(kid(sa, 'approachSiteCode'), ctx),
        doseAndRate: [clean({ doseQuantity: quantity(kid(sa, 'doseQuantity')), rateQuantity: quantity(kid(sa, 'rateQuantity')) })],
      })],
    }));
  }
  return out;
}

function observationValue(v, ctx) {
  const t = xsiType(v);
  if (!v || attr(v, 'nullFlavor')) return {};
  if (t === 'PQ') return { valueQuantity: quantity(v) };
  if (t === 'IVL_PQ') return { valueRange: clean({ low: quantity(kid(v, 'low')), high: quantity(kid(v, 'high')) }) };
  if (['CD', 'CE', 'CV', 'CO', 'CS'].includes(t)) return { valueCodeableConcept: concept(v, ctx) };
  if (t === 'INT') return { valueInteger: parseInt(attr(v, 'value'), 10) };
  if (t === 'REAL') return { valueQuantity: { value: Number(attr(v, 'value')) } };
  if (t === 'ST') return { valueString: textContent(v).trim() };
  ctx.warnings.add(`an observation value of type ${t || '(none)'} was not mapped`);
  return {};
}

function referenceRange(obs, ctx) {
  const ranges = kids(obs, 'referenceRange').map((r) => kid(r, 'observationRange')).filter(Boolean)
    .filter((r) => !kid(r, 'interpretationCode') || attr(kid(r, 'interpretationCode'), 'code') === 'N');
  return ranges.map((r) => {
    const v = kid(r, 'value');
    if (xsiType(v) === 'IVL_PQ') return clean({ low: quantity(kid(v, 'low')), high: quantity(kid(v, 'high')) });
    const text = (v ? textContent(v) : textContent(kid(r, 'text'))).trim();
    return text ? { text } : undefined;
  });
}

const LAB = cc('http://terminology.hl7.org/CodeSystem/observation-category', 'laboratory');
const VITALS = cc('http://terminology.hl7.org/CodeSystem/observation-category', 'vital-signs');

function results(doc, ctx, subject, add) {
  for (const s of sectionsByCode(doc, '30954-2')) for (const e of kids(s, 'entry')) {
    const org = kid(e, 'organizer');
    if (!org) continue;
    ctx.warnings.add('result categories were set to laboratory; the IG infers category from the LOINC CLASSTYPE, which needs a terminology lookup');
    const obsRefs = [];
    const times = [];
    for (const comp of kids(org, 'component')) {
      const obs = kid(comp, 'observation');
      if (!obs) continue;
      const eff = effective(kid(obs, 'effectiveTime'), ctx);
      if (eff.effectiveDateTime) times.push(eff.effectiveDateTime);
      obsRefs.push({ reference: add(clean({
        resourceType: 'Observation',
        identifier: identifiers(obs),
        status: MAP.resultStatus[attr(kid(obs, 'statusCode'), 'code')] || 'unknown',
        category: [LAB],
        code: concept(kid(obs, 'code'), ctx),
        subject,
        ...eff,
        ...observationValue(kid(obs, 'value'), ctx),
        interpretation: kids(obs, 'interpretationCode').map((c) => concept(c, ctx)),
        method: concept(kid(obs, 'methodCode'), ctx),
        bodySite: concept(kid(obs, 'targetSiteCode'), ctx),
        referenceRange: referenceRange(obs, ctx),
      })) });
    }
    let eff = effective(kid(org, 'effectiveTime'), ctx);
    if (!eff.effectiveDateTime && !eff.effectivePeriod && times.length) {
      times.sort();
      eff = times[0] === times[times.length - 1] ? { effectiveDateTime: times[0] } : { effectivePeriod: { start: times[0], end: times[times.length - 1] } };
    }
    add(clean({
      resourceType: 'DiagnosticReport',
      identifier: identifiers(org),
      status: MAP.resultStatus[attr(kid(org, 'statusCode'), 'code')] || 'unknown',
      category: [cc('http://terminology.hl7.org/CodeSystem/v2-0074', 'LAB')],
      code: concept(kid(org, 'code'), ctx),
      subject,
      ...eff,
      result: obsRefs,
    }));
  }
}

function vitals(doc, ctx, subject, add) {
  const loinc = (code) => ({ coding: [{ system: 'http://loinc.org', code }] });
  for (const s of sectionsByCode(doc, '8716-3')) for (const e of kids(s, 'entry')) {
    const org = kid(e, 'organizer');
    if (!org) continue;
    const members = [];
    const comps = kids(org, 'component').map((c) => kid(c, 'observation')).filter(Boolean);
    const bp = { sys: comps.find((o) => isCode(o, '8480-6')), dia: comps.find((o) => isCode(o, '8462-4')) };
    const base = (obs) => ({
      resourceType: 'Observation',
      identifier: identifiers(obs),
      status: 'final',
      category: [VITALS],
      subject,
      ...effective(kid(obs, 'effectiveTime'), ctx),
    });
    for (const obs of comps) {
      if (bp.sys && bp.dia && obs === bp.dia) continue;
      if (bp.sys && bp.dia && obs === bp.sys) {
        members.push({ reference: add(clean({
          ...base(obs),
          code: loinc('85354-9'),
          component: [bp.sys, bp.dia].map((o) => clean({ code: concept(kid(o, 'code'), ctx), valueQuantity: quantity(kid(o, 'value')), interpretation: kids(o, 'interpretationCode').map((c) => concept(c, ctx)) })),
        })) });
        continue;
      }
      if (['3150-0', '3151-8', '59408-5', '2708-6'].some((c) => isCode(obs, c))) ctx.warnings.add('pulse oximetry vitals were mapped one-to-one, without the US Core two-coding and component layout');
      members.push({ reference: add(clean({
        ...base(obs),
        code: concept(kid(obs, 'code'), ctx),
        valueQuantity: quantity(kid(obs, 'value')),
        interpretation: kids(obs, 'interpretationCode').map((c) => concept(c, ctx)),
        referenceRange: referenceRange(obs, ctx),
      })) });
    }
    const eff = effective(kid(org, 'effectiveTime'), ctx);
    add(clean({
      resourceType: 'Observation',
      identifier: identifiers(org),
      status: 'final',
      category: [VITALS],
      code: loinc('85353-1'),
      subject,
      ...eff,
      hasMember: members,
    }));
  }
}

export function ccdaToFhir(xml, { timezone } = {}) {
  if (timezone && !/^(Z|[+-]\d{2}:\d{2})$/.test(timezone)) throw new Error('timezone must be Z or an offset like -05:00');
  const doc = loadDocument(xml);
  const ctx = makeCtx(doc, timezone);
  ctx.tzFromArg = !!timezone;
  const entries = [];
  const add = (resource) => {
    const fullUrl = `urn:uuid:${randomUUID()}`;
    entries.push({ fullUrl, resource, request: { method: 'POST', url: resource.resourceType } });
    return fullUrl;
  };
  const pat = patient(doc, ctx);
  const subject = pat ? { reference: add(pat) } : undefined;
  for (const r of problems(doc, ctx, subject)) add(r);
  for (const r of allergies(doc, ctx, subject)) add(r);
  for (const r of medications(doc, ctx, subject)) add(r);
  results(doc, ctx, subject, add);
  vitals(doc, ctx, subject, add);
  const counts = {};
  for (const e of entries) counts[e.resource.resourceType] = (counts[e.resource.resourceType] || 0) + 1;
  return {
    bundle: { resourceType: 'Bundle', type: 'transaction', entry: entries },
    counts,
    warnings: [...ctx.warnings],
    scope: 'Maps the Problems, Allergies, Medications, Results and Vital Signs sections (plus the Patient) following HL7 C-CDA on FHIR 2.0.0. Other sections, authors/Provenance, encounters and narrative are not mapped.',
  };
}
