// FHIR R4 helpers: structural validation, HL7 v2 ADT/ORU to FHIR, synthetic patients, search.
// Zero dependencies so the plugin runs straight from the marketplace checkout (Node 18+).

export const DEFAULT_BASE_URL = 'https://hapi.fhir.org/baseR4';
export const SYNTHETIC_TAG = {
  system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason',
  code: 'HTEST',
  display: 'test health data',
};

// ---------------------------------------------------------------- validation

const ID_RE = /^[A-Za-z0-9\-.]{1,64}$/;
const DATE_RE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const DATETIME_RE =
  /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?(Z|[+-]((0\d|1[0-3]):[0-5]\d|14:00)))?)?)?$/;
const INSTANT_RE =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?(Z|[+-]((0\d|1[0-3]):[0-5]\d|14:00))$/;

// shortcut: common R4 resource types only (R4 has ~145); an unlisted type is a warning, not an error.
const KNOWN_TYPES = new Set(
  ('Account AllergyIntolerance Appointment AuditEvent Basic Binary Bundle CarePlan CareTeam Claim ' +
    'ClaimResponse Communication Composition Condition Consent Coverage Device DeviceRequest ' +
    'DiagnosticReport DocumentReference Encounter Endpoint EpisodeOfCare ExplanationOfBenefit ' +
    'FamilyMemberHistory Goal Group HealthcareService ImagingStudy Immunization List Location ' +
    'Medication MedicationAdministration MedicationDispense MedicationRequest MedicationStatement ' +
    'MessageHeader NutritionOrder Observation OperationOutcome Organization Parameters Patient ' +
    'Person Practitioner PractitionerRole Procedure Provenance Questionnaire QuestionnaireResponse ' +
    'RelatedPerson Schedule ServiceRequest Slot Specimen Subscription Task ValueSet CodeSystem')
    .split(' '),
);

const OBS_STATUS = 'registered preliminary final amended corrected cancelled entered-in-error unknown';
const RULES = {
  Patient: { enums: { gender: 'male female other unknown' } },
  Observation: { required: ['status', 'code'], enums: { status: OBS_STATUS } },
  DiagnosticReport: {
    required: ['status', 'code'],
    enums: { status: 'registered partial preliminary final amended corrected appended cancelled entered-in-error unknown' },
  },
  Encounter: {
    required: ['status', 'class'],
    enums: { status: 'planned arrived triaged in-progress onleave finished cancelled entered-in-error unknown' },
  },
  Condition: { required: ['subject'] },
  Procedure: {
    required: ['status', 'subject'],
    enums: { status: 'preparation in-progress not-done on-hold stopped completed entered-in-error unknown' },
  },
  MedicationRequest: {
    required: ['status', 'intent', 'subject'],
    enums: {
      status: 'active on-hold cancelled completed entered-in-error stopped draft unknown',
      intent: 'proposal plan order original-order reflex-order filler-order instance-order option',
    },
    oneOf: [['medicationCodeableConcept', 'medicationReference']],
  },
  AllergyIntolerance: { required: ['patient'] },
  Immunization: {
    required: ['status', 'vaccineCode', 'patient'],
    enums: { status: 'completed entered-in-error not-done' },
    oneOf: [['occurrenceDateTime', 'occurrenceString']],
  },
  Bundle: {
    required: ['type'],
    enums: { type: 'document message transaction transaction-response batch batch-response history searchset collection' },
  },
};

function formatFor(key, parentKey) {
  if (key === 'birthDate') return ['date', DATE_RE];
  if (key === 'issued' || key === 'lastUpdated' || key === 'recorded') return ['instant', INSTANT_RE];
  if (/DateTime$/.test(key) || ((key === 'start' || key === 'end') && parentKey === 'period')) return ['dateTime', DATETIME_RE];
  if (/Date$/.test(key)) return ['date or dateTime', DATETIME_RE]; // e.g. Condition.recordedDate is a dateTime
  return null;
}

/** Structural R4 checks. Returns { valid, issues: [{severity, path, message}] }. */
export function validateResource(resource) {
  const issues = [];
  const add = (severity, path, message) => issues.push({ severity, path, message });

  function walkResource(res, path) {
    if (!res || typeof res !== 'object' || Array.isArray(res)) return add('error', path, 'a resource must be a JSON object');
    const type = res.resourceType;
    if (typeof type !== 'string' || !type) return add('error', path, 'resourceType is missing');
    if (!KNOWN_TYPES.has(type)) add('warning', `${path}resourceType`, `"${type}" is not a resource type this validator knows; only generic checks ran`);
    if (res.id !== undefined && (typeof res.id !== 'string' || !ID_RE.test(res.id)))
      add('error', `${path}id`, 'id must be 1-64 characters of A-Z, a-z, 0-9, "-" or "."');
    const rule = RULES[type] || {};
    for (const f of rule.required || []) if (res[f] === undefined) add('error', `${path}${f}`, `${type}.${f} is required`);
    for (const [f, values] of Object.entries(rule.enums || {}))
      if (res[f] !== undefined && !values.split(' ').includes(res[f]))
        add('error', `${path}${f}`, `${type}.${f} "${res[f]}" is not one of: ${values.replace(/ /g, ', ')}`);
    for (const group of rule.oneOf || []) {
      const n = group.filter((f) => res[f] !== undefined).length;
      if (n !== 1) add('error', path, `${type} needs exactly one of ${group.join(', ')} (found ${n})`);
    }
    walk(res, path, undefined);
    if (type === 'Bundle' && Array.isArray(res.entry))
      res.entry.forEach((e, i) => {
        if (e && e.resource) walkResource(e.resource, `${path}entry[${i}].resource.`);
        if (res.type === 'transaction' || res.type === 'batch')
          if (!e || !e.request || !e.request.method || !e.request.url)
            add('error', `${path}entry[${i}].request`, `${res.type} entries need request.method and request.url`);
      });
    if (Array.isArray(res.contained)) res.contained.forEach((c, i) => walkResource(c, `${path}contained[${i}].`));
  }

  function walk(node, path, parentKey) {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'entry' && node.resourceType === 'Bundle') continue;
      if (key === 'contained' || key === 'resource') continue;
      const p = `${path}${key}`;
      if (value === null) add('error', p, 'null is not allowed in FHIR JSON; leave the element out');
      else if (value === '') add('error', p, 'empty strings are not allowed; leave the element out');
      else if (Array.isArray(value)) {
        if (value.length === 0) add('error', p, 'empty arrays are not allowed; leave the element out');
        value.forEach((v, i) => {
          if (v && typeof v === 'object') walk(v, `${p}[${i}].`, key);
          else check(key, v, `${p}[${i}]`, parentKey);
        });
      } else if (typeof value === 'object') {
        if (Object.keys(value).length === 0) add('error', p, 'empty objects are not allowed; leave the element out');
        walk(value, `${p}.`, key);
      } else check(key, value, p, parentKey);
    }
  }

  function check(key, value, p, parentKey) {
    const fmt = formatFor(key, parentKey);
    if (fmt && typeof value === 'string' && !fmt[1].test(value)) add('error', p, `"${value}" is not a valid FHIR ${fmt[0]}`);
    if (key === 'reference' && typeof value === 'string' && !/^(#.*|urn:(uuid|oid):\S+|[A-Za-z]+\/[A-Za-z0-9\-.]{1,64}(\/_history\/\S+)?|https?:\/\/\S+)$/.test(value))
      add('warning', p, `reference "${value}" is not Type/id, a URL, urn:uuid: or #contained`);
    if (key === 'system' && parentKey !== 'telecom' && typeof value === 'string' && !/^(https?:\/\/|urn:|[a-z][a-z0-9+.-]*:)/i.test(value))
      add('warning', p, `system "${value}" should be an absolute URI`);
    if ((key === 'code' || key === 'value') && typeof value === 'string' && value !== value.trim())
      add('error', p, 'leading or trailing whitespace is not allowed');
  }

  walkResource(resource, '');
  return { valid: !issues.some((i) => i.severity === 'error'), issues };
}

// ------------------------------------------------------------- HL7 v2 parse

function unescape(s, enc) {
  const [comp, rep, esc, sub] = enc;
  return s.replace(new RegExp(`\\${esc}([FSTRE])\\${esc}`, 'g'), (_, c) => ({ F: '|', S: comp, T: sub, R: rep, E: esc })[c]);
}

/** Parses an HL7 v2 message into segments with field(n), comp(n, c) helpers (1-based, HL7 numbering). */
export function parseHl7(text) {
  const lines = String(text).split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length || !lines[0].startsWith('MSH')) throw new Error('an HL7 v2 message must start with an MSH segment');
  const fs = lines[0][3];
  const enc = lines[0].slice(4, 8).padEnd(4, '&');
  const segments = lines.map((line) => {
    const parts = line.split(fs);
    const name = parts[0];
    const field = (n) => {
      const raw = name === 'MSH' ? (n === 1 ? fs : parts[n - 1]) : parts[n];
      return raw === undefined ? '' : raw;
    };
    const reps = (n) => field(n).split(enc[1]).filter(Boolean);
    const comps = (raw) => raw.split(enc[0]).map((c) => unescape(c, enc));
    return { name, field: (n) => unescape(field(n), enc), reps: (n) => reps(n).map(comps), comp: (n, c) => comps(field(n).split(enc[1])[0] || '')[c - 1] || '' };
  });
  return { segments, get: (name) => segments.find((s) => s.name === name), all: (name) => segments.filter((s) => s.name === name) };
}

/** HL7 DTM to FHIR date or dateTime. Times without an offset get `tz` (FHIR requires one). */
export function hl7DateTime(v, tz = 'Z') {
  const m = /^(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:\.\d+)?([+-]\d{4})?$/.exec(String(v).trim());
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s, off] = m;
  if (!h) return [y, mo, d].filter(Boolean).join('-');
  const zone = off ? `${off.slice(0, 3)}:${off.slice(3)}` : tz;
  return `${y}-${mo}-${d}T${h}:${mi || '00'}:${s || '00'}${zone}`;
}

const SYSTEMS = { LN: 'http://loinc.org', UCUM: 'http://unitsofmeasure.org', I10: 'http://hl7.org/fhir/sid/icd-10-cm', RXNORM: 'http://www.nlm.nih.gov/research/umls/rxnorm' };
const codeable = (code, display, sys) => {
  if (!code && !display) return undefined;
  const coding = code ? [{ ...(SYSTEMS[sys] ? { system: SYSTEMS[sys] } : {}), code, ...(display ? { display } : {}) }] : undefined;
  return { ...(coding ? { coding } : {}), ...(display ? { text: display } : {}) };
};
const clean = (o) => JSON.parse(JSON.stringify(o, (_, v) => (v === '' || (Array.isArray(v) && !v.length) ? undefined : v)));
const uuid = () => `urn:uuid:${crypto.randomUUID()}`;
const GENDER = { M: 'male', F: 'female', O: 'other', A: 'other', U: 'unknown', N: 'unknown' };
const CLASS = { I: ['IMP', 'inpatient encounter'], O: ['AMB', 'ambulatory'], E: ['EMER', 'emergency'], P: ['PRENC', 'pre-admission'], R: ['AMB', 'ambulatory'], B: ['AMB', 'ambulatory'] };
const RESULT_STATUS = { F: 'final', P: 'preliminary', C: 'corrected', X: 'cancelled', R: 'registered', I: 'registered', D: 'entered-in-error', W: 'entered-in-error', A: 'amended' };
const INTERP = new Set(['H', 'L', 'HH', 'LL', 'N', 'A', 'AA', 'HU', 'LU', 'U', 'D', 'B', 'W', 'S', 'R', 'I']);

function mapPatient(pid, dt) {
  const ids = pid.reps(3).map(([value, , , auth, type]) => clean({
    value,
    system: auth ? `urn:hl7v2:assigning-authority:${auth.replace(/\s+/g, '-')}` : undefined,
    type: type ? { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: type }] } : undefined,
  }));
  const names = pid.reps(5).map(([family, given, middle, suffix, prefix]) => clean({
    family, given: [given, middle].filter(Boolean), suffix: suffix ? [suffix] : undefined, prefix: prefix ? [prefix] : undefined,
  }));
  const addresses = pid.reps(11).map(([line1, line2, city, state, postalCode, country]) => clean({
    line: [line1, line2].filter(Boolean), city, state, postalCode, country,
  }));
  const phones = pid.reps(13).map((c) => c[0] && { system: 'phone', value: c[0] }).filter(Boolean);
  return clean({
    resourceType: 'Patient',
    identifier: ids, name: names,
    birthDate: (dt(pid.field(7)) || '').slice(0, 10),
    gender: GENDER[pid.field(8)],
    address: addresses, telecom: phones,
  });
}

// XCN to Practitioner (v2-to-FHIR XCN[Practitioner]): 1 id, 2 family, 3 given, 4 middle, 5 suffix, 6 prefix, 9 authority, 13 id type.
function mapPractitioner([id, family, given, middle, suffix, prefix, , , auth, , , , type]) {
  return clean({
    resourceType: 'Practitioner',
    identifier: id ? [{
      value: id,
      system: auth ? `urn:hl7v2:assigning-authority:${auth.replace(/\s+/g, '-')}` : undefined,
      type: type ? { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: type }] } : undefined,
    }] : undefined,
    name: family || given ? [{ family, given: [given, middle].filter(Boolean), suffix: suffix ? [suffix] : undefined, prefix: prefix ? [prefix] : undefined }] : undefined,
  });
}

// PV1 fields mapEncounter reads; any other field with a value is named in a warning. PV1-1 is only a set ID.
const PV1_MAPPED = new Set([1, 2, 3, 7, 10, 19, 44, 45]);
const PV1_NAMES = { 4: 'admission type', 5: 'preadmit number', 6: 'prior location', 8: 'referring doctor', 9: 'consulting doctor', 11: 'temporary location', 14: 'admit source', 17: 'admitting doctor', 18: 'patient type', 20: 'financial class', 36: 'discharge disposition', 37: 'discharged to', 39: 'servicing facility', 41: 'account status', 42: 'pending location', 43: 'prior temporary location' };

function mapEncounter(pv1, event, patientRef, dt, practitionerRefs = []) {
  const cls = CLASS[pv1.field(2)] || ['AMB', 'ambulatory'];
  const start = dt(pv1.field(44));
  const end = dt(pv1.field(45));
  const status = event === 'A11' ? 'cancelled' : event === 'A03' || end ? 'finished' : event === 'A05' || event === 'A14' ? 'planned' : 'in-progress';
  const loc = [pv1.comp(3, 1), pv1.comp(3, 2), pv1.comp(3, 3)].filter(Boolean).join(' ');
  return clean({
    resourceType: 'Encounter',
    status,
    class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: cls[0], display: cls[1] },
    identifier: pv1.field(19) ? [{ value: pv1.comp(19, 1) }] : undefined,
    subject: { reference: patientRef },
    period: start || end ? { start, end } : undefined,
    location: loc ? [{ location: { display: loc } }] : undefined,
    participant: practitionerRefs.map((reference) => ({
      type: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: 'ATND', display: 'attender' }] }],
      individual: { reference },
    })),
    // PV1-10 hospital service, HL7 table 0069; a CWE.3 naming another table gets no system.
    serviceType: pv1.comp(10, 1) ? clean({
      coding: [{ system: !pv1.comp(10, 3) || /^HL70069$/i.test(pv1.comp(10, 3)) ? 'http://terminology.hl7.org/CodeSystem/v2-0069' : undefined, code: pv1.comp(10, 1), display: pv1.comp(10, 2) }],
      text: pv1.comp(10, 2),
    }) : undefined,
  });
}

function mapObx(obx, patientRef, dt) {
  const type = obx.field(2);
  const [unitCode, unitText, unitSys] = [obx.comp(6, 1), obx.comp(6, 2), obx.comp(6, 3)];
  const raw = obx.field(5);
  let value = {};
  if (type === 'NM' && raw !== '' && !Number.isNaN(Number(raw))) {
    value = { valueQuantity: clean({ value: Number(raw), unit: unitText || unitCode, system: unitSys === 'UCUM' || /^UCUM$/i.test(unitSys) ? SYSTEMS.UCUM : undefined, code: unitSys ? unitCode : undefined }) };
  } else if (type === 'CE' || type === 'CWE' || type === 'CNE') {
    value = { valueCodeableConcept: codeable(obx.comp(5, 1), obx.comp(5, 2), obx.comp(5, 3)) };
  } else if (raw !== '') value = { valueString: obx.reps(5).map((c) => c.join(' ').trim()).join('\n') || raw };
  const range = /^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/.exec(obx.field(7));
  const flag = obx.comp(8, 1);
  return clean({
    resourceType: 'Observation',
    status: RESULT_STATUS[obx.field(11)] || 'unknown',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
    code: codeable(obx.comp(3, 1), obx.comp(3, 2), obx.comp(3, 3)) || { text: 'unknown' },
    subject: { reference: patientRef },
    effectiveDateTime: dt(obx.field(14)),
    ...value,
    referenceRange: range ? [{ low: { value: Number(range[1]) }, high: { value: Number(range[2]) } }] : obx.field(7) ? [{ text: obx.field(7) }] : undefined,
    interpretation: INTERP.has(flag) ? [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation', code: flag }] }] : undefined,
  });
}

/**
 * Maps ADT^A01/A03/A04/A05/A08/A11/A14 and ORU^R01 to a FHIR transaction Bundle.
 * Returns { bundle, messageType, warnings }.
 */
export function hl7ToFhir(text, { timezone = 'Z' } = {}) {
  if (!/^(Z|[+-](0\d|1[0-4]):[0-5]\d)$/.test(timezone)) throw new Error('timezone must be Z or an offset like -05:00');
  const msg = parseHl7(text);
  const msh = msg.get('MSH');
  const [type, event] = [msh.comp(9, 1), msh.comp(9, 2)];
  const warnings = [];
  if (!['ADT', 'ORU'].includes(type)) throw new Error(`message type ${type}^${event} is not supported; use ADT or ORU^R01`);
  let tzApplied = false;
  const dt = (v) => {
    const out = hl7DateTime(v, timezone);
    if (out && out.includes('T') && !/[+-]\d{4}$/.test(String(v).trim())) tzApplied = true;
    return out;
  };
  const pid = msg.get('PID');
  if (!pid) throw new Error('the message has no PID segment');
  const entries = [];
  const push = (resource) => {
    const fullUrl = uuid();
    entries.push({ fullUrl, resource, request: { method: 'POST', url: resource.resourceType } });
    return fullUrl;
  };
  const patientRef = push(mapPatient(pid, dt));
  const pv1 = msg.get('PV1');
  let encounterRef;
  if (pv1) {
    const practitionerRefs = pv1.reps(7).filter((x) => x[0] || x[1]).map((x) => push(mapPractitioner(x)));
    encounterRef = push(mapEncounter(pv1, type === 'ADT' ? event : '', patientRef, dt, practitionerRefs));
    const skipped = [];
    for (let n = 1; n <= 52; n++) if (!PV1_MAPPED.has(n) && pv1.field(n) !== '') skipped.push(PV1_NAMES[n] ? `PV1-${n} (${PV1_NAMES[n]})` : `PV1-${n}`);
    if (skipped.length) warnings.push(`PV1 fields not mapped, so not in the Encounter: ${skipped.join(', ')}`);
  }
  else if (type === 'ADT') warnings.push('no PV1 segment, so no Encounter was made');

  if (type === 'ORU') {
    // Each OBR starts a report; the OBX segments after it belong to it.
    let report = null;
    for (const seg of msg.segments) {
      if (seg.name === 'OBR') {
        report = clean({
          resourceType: 'DiagnosticReport',
          status: RESULT_STATUS[seg.field(25)] || 'unknown',
          code: codeable(seg.comp(4, 1), seg.comp(4, 2), seg.comp(4, 3)) || { text: 'unknown' },
          subject: { reference: patientRef },
          encounter: encounterRef ? { reference: encounterRef } : undefined,
          effectiveDateTime: dt(seg.field(7)),
          identifier: seg.field(3) ? [{ value: seg.comp(3, 1) }] : undefined,
        });
        report.result = [];
        entries.push({ fullUrl: uuid(), resource: report, request: { method: 'POST', url: 'DiagnosticReport' } });
      } else if (seg.name === 'OBX') {
        const obs = mapObx(seg, patientRef, dt);
        if (encounterRef) obs.encounter = { reference: encounterRef };
        const ref = push(obs);
        if (report) report.result.push({ reference: ref });
        else warnings.push('an OBX came before any OBR; it was mapped without a report');
      }
    }
    for (const e of entries) if (e.resource.result && !e.resource.result.length) delete e.resource.result;
  }
  if (tzApplied) warnings.push(`times without a UTC offset were given ${timezone}; pass timezone if the sender is in another zone`);
  const bundle = { resourceType: 'Bundle', type: 'transaction', entry: entries };
  return { bundle, messageType: `${type}^${event}`, controlId: msh.field(10), warnings };
}

// ------------------------------------------------------ synthetic patients

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const GIVEN_F = ['Avery', 'Briar', 'Calla', 'Delphine', 'Elowen', 'Fenna', 'Galia', 'Hollis', 'Isolde', 'Juniper'];
const GIVEN_M = ['Anson', 'Bram', 'Corvin', 'Dashiell', 'Emrys', 'Fitch', 'Gideon', 'Hale', 'Ignatius', 'Jasper'];
const FAMILY = ['Testwell', 'Samplesby', 'Mockridge', 'Fauxley', 'Synthorne', 'Placeholt', 'Demoreau', 'Fictann', 'Stubbington', 'Dummerfield'];
const CITIES = [['Synthville', 'ZZ'], ['Mockford', 'ZZ'], ['Testburg', 'ZZ'], ['Fixture Falls', 'ZZ']];
const STREETS = ['Example St', 'Sample Ave', 'Placeholder Rd', 'Fixture Ln'];

/**
 * Makes `count` obviously fictional Patient resources, tagged HTEST. The same seed gives the same patients.
 * Names are invented, state is "ZZ", ZIPs start 000 (unassigned) and phones are 555-01xx (reserved for fiction).
 */
export function syntheticPatients({ count = 1, seed = Date.now(), asBundle = false, today = new Date() } = {}) {
  const n = Math.max(1, Math.min(100, Math.floor(count)));
  const r = rng(seed);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const pad = (v, w) => String(v).padStart(w, '0');
  const patients = Array.from({ length: n }, (_, i) => {
    const gender = r() < 0.5 ? 'female' : 'male';
    const birth = new Date(today.getTime() - Math.floor(r() * 95 * 365.25 * 864e5));
    const [city, state] = pick(CITIES);
    const mrn = `SYN${pad(Math.floor(r() * 1e6), 6)}`;
    return {
      resourceType: 'Patient',
      id: `synthetic-${pad(seed % 1e6, 6)}-${i + 1}`,
      meta: { tag: [SYNTHETIC_TAG] },
      identifier: [{
        type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'MR' }] },
        system: 'urn:example:synthetic-mrn', value: mrn,
      }],
      active: true,
      name: [{ use: 'official', family: pick(FAMILY), given: [pick(gender === 'female' ? GIVEN_F : GIVEN_M)] }],
      gender,
      birthDate: birth.toISOString().slice(0, 10),
      telecom: [{ system: 'phone', value: `555-01${pad(Math.floor(r() * 100), 2)}`, use: 'home' }],
      address: [{ line: [`${1 + Math.floor(r() * 9999)} ${pick(STREETS)}`], city, state, postalCode: `000${pad(Math.floor(r() * 100), 2)}`, country: 'ZZ' }],
    };
  });
  if (!asBundle) return patients;
  return { resourceType: 'Bundle', type: 'transaction', entry: patients.map((p) => ({ fullUrl: `urn:uuid:${crypto.randomUUID()}`, resource: p, request: { method: 'PUT', url: `Patient/${p.id}` } })) };
}

// ------------------------------------------------------------------- server

export function resolveBase(override, env = process.env) {
  // Plugin option first, then plain env; an unexpanded ${...} placeholder counts as unset.
  const candidates = [override, env.FHIR_BASE_URL].map((v) => (v || '').trim()).filter((v) => v && !v.startsWith('${'));
  const base = (candidates[0] || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const u = new URL(base);
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new Error(`FHIR base URL must be https (http only for localhost): ${base}`);
  return base;
}

export const isPublicSandbox = (base) => /(^|\.)hapi\.fhir\.org$|(^|\.)fhir\.org$|server\.fire\.ly$|launch\.smarthealthit\.org$/.test(new URL(base).hostname);

async function request(url, { method = 'GET', body, token } = {}) {
  const res = await fetch(url, {
    method,
    headers: { Accept: 'application/fhir+json', ...(body ? { 'Content-Type': 'application/fhir+json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  if (!res.ok && !json) throw new Error(`${method} ${url} returned HTTP ${res.status}: ${text.slice(0, 300)}`);
  return { status: res.status, json };
}

/** GET [base]/[type]?params, or [base]/[type]/[id] when id is given. */
export async function fhirSearch({ resourceType, id, params, count = 20, baseUrl, token = process.env.FHIR_TOKEN }) {
  if (!/^[A-Z][A-Za-z]+$/.test(resourceType || '')) throw new Error('resourceType must be a FHIR type such as Patient');
  const base = resolveBase(baseUrl);
  const tok = token && !token.startsWith('${') ? token : undefined;
  if (id) {
    if (!ID_RE.test(id)) throw new Error('id must be a FHIR id');
    const { status, json } = await request(`${base}/${resourceType}/${id}`, { token: tok });
    return { base, status, resource: json };
  }
  const qs = new URLSearchParams(typeof params === 'string' ? params.replace(/^\?/, '') : Object.entries(params || {}).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, String(x)]) : [[k, String(v)]])));
  qs.set('_count', String(Math.max(1, Math.min(100, count))));
  const url = `${base}/${resourceType}?${qs}`;
  const { status, json } = await request(url, { token: tok });
  if (!json || json.resourceType !== 'Bundle') return { base, url, status, response: json };
  return {
    base, url, status,
    total: json.total,
    returned: (json.entry || []).length,
    next: (json.link || []).find((l) => l.relation === 'next')?.url,
    resources: (json.entry || []).map((e) => e.resource),
  };
}

/** Local checks, plus the server's $validate when remote is true. Remote is refused on public sandboxes unless the resource is tagged HTEST. */
export async function validateWithServer(resource, { remote = false, baseUrl, token = process.env.FHIR_TOKEN } = {}) {
  const local = validateResource(resource);
  if (!remote) return { local };
  const base = resolveBase(baseUrl);
  const tagged = JSON.stringify(resource?.meta?.tag || []).includes('"HTEST"');
  if (isPublicSandbox(base) && !tagged)
    return { local, remote: { skipped: `refused to send an untagged resource to the public sandbox ${base}. Only send synthetic data there: add meta.tag ${JSON.stringify(SYNTHETIC_TAG)} or point FHIR base URL at your own server.` } };
  const tok = token && !token.startsWith('${') ? token : undefined;
  const { status, json } = await request(`${base}/${resource.resourceType}/$validate`, { method: 'POST', body: resource, token: tok });
  return { local, remote: { base, status, outcome: json } };
}
