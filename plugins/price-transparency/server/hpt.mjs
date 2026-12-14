// Hospital price transparency machine-readable files (45 CFR 180.50), CMS template v3.0.0:
// JSON, CSV tall and CSV wide. One rule engine checks a "charge" built from a CSV row or a JSON
// standard_charges entry, so both formats get the same CMS conditional requirements (numbered as in
// the CMS CSV data dictionary).
import { Issues, bump, isIsoDate, isStr } from './common.mjs';
import { readJson } from './json-stream.mjs';

export const HPT_TEMPLATE_VERSION = '3.0.0';

// The CMS v3.0.0 attestation statement (regulation text, 45 CFR 180.50(a)(3)). JSON: the value of
// attestation.attestation. CSV: the column header in row 1.
export const ATTESTATION =
  'To the best of its knowledge and belief, this hospital has included all applicable standard charge information in accordance with the requirements of 45 CFR 180.50, and the information encoded is true, accurate, and complete as of the date in the file. This hospital has included all payer-specific negotiated charges in dollars that can be expressed as a dollar amount. For payer-specific negotiated charges that cannot be expressed as a dollar amount in the machine-readable file or not knowable in advance, the hospital attests that the payer-specific negotiated charge is based on a contractual algorithm, percentage or formula that precludes the provision of a dollar amount and has provided all necessary information available to the hospital for the public to be able to derive the dollar amount, including, but not limited to, the specific fee schedule or components referenced in such percentage, algorithm or formula.';

export const CODE_TYPES = ['CPT', 'HCPCS', 'ICD', 'DRG', 'MS-DRG', 'R-DRG', 'S-DRG', 'APS-DRG', 'AP-DRG', 'APR-DRG', 'TRIS-DRG', 'APC', 'NDC', 'HIPPS', 'LOCAL', 'EAPG', 'CDT', 'RC', 'CDM', 'CMG', 'MS-LTC-DRG'];
export const DRUG_TYPES = ['GR', 'ML', 'ME', 'UN', 'F2', 'GM', 'EA'];
export const SETTINGS = ['inpatient', 'outpatient', 'both'];
export const METHODOLOGIES = ['case rate', 'fee schedule', 'percent of total billed charges', 'per diem', 'other'];
export const STATES = ['AL', 'AK', 'AS', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FM', 'FL', 'GA', 'GU', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MH', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'MP', 'OH', 'OK', 'OR', 'PW', 'PA', 'PR', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VI', 'VA', 'WA', 'WV', 'WI', 'WY'];
const COUNT = /^(0|1 through 10|1[1-9]|[2-9]\d+|[1-9]\d{2,})$/;
const MAX_PAYER_PLANS = 100_000; // distinct payer|plan names kept for the summary

const has = (v) => v !== undefined && v !== null && v !== '';
const squash = (s) => String(s).replace(/\s+/g, ' ').trim().toLowerCase();

function newSummary() {
  return {
    items: 0, standardCharges: 0, payerSpecificCharges: 0, distinctPayerPlans: 0, modifierEntries: 0, drugs: 0,
    charges: { gross: 0, discountedCash: 0, negotiatedDollar: 0, negotiatedPercentage: 0, negotiatedAlgorithm: 0, withAllowedAmounts: 0 },
    bySetting: {}, byMethodology: {}, byCodeType: {},
  };
}

// ---------- the shared rule engine ----------

class Engine {
  constructor(issues, ci) {
    this.I = issues;
    this.ci = ci; // CSV: values are strings and enums are case-insensitive; JSON: typed and exact
    this.S = newSummary();
    this.payerPlans = new Set();
  }

  num(v, where, field) {
    if (!has(v)) return;
    const ok = this.ci ? /^\s*\+?(\d+(\.\d*)?|\.\d+)\s*$/.test(v) && Number(v) > 0 : typeof v === 'number' && Number.isFinite(v) && v > 0;
    if (!ok) this.I.error('numeric', where, `${field} must be a positive number${this.ci ? ' (no $, commas or text)' : ''}; got ${JSON.stringify(v)}`);
  }

  str(v, where, field) {
    if (has(v) && !this.ci && typeof v !== 'string') this.I.error('type', where, `${field} must be a string`);
  }

  enumOf(v, list, where, field) {
    if (!has(v)) return undefined;
    const hit = this.ci ? list.find((x) => x.toLowerCase() === String(v).trim().toLowerCase()) : list.find((x) => x === v);
    if (!hit) this.I.error('enum', where, `${field} ${JSON.stringify(v)} is not a valid value (${list.join(', ')})`);
    return hit;
  }

  // c: { where, description, codes: [{ code, type, where }], drugUnit, drugType, setting, gross, cash, min, max,
  //      modifiers, genericNotes, modifierOnly, payers: [{ where, payer, plan, dollar, pct, alg, median, p10, p90,
  //      count, methodology, notes, fromHeader }] }
  check(c) {
    const { I, S } = this;
    const w = c.where;
    S.standardCharges++;
    if (!has(c.description)) I.error('required', w, 'description is required');
    else this.str(c.description, w, 'description');

    // Rule 3: code and code type come in pairs.
    let codePairs = 0;
    for (const k of c.codes) {
      if (has(k.code) && !has(k.type)) I.error('CR3-code-type', w, `${k.where} has a code but no code type`);
      else if (!has(k.code) && has(k.type)) I.error('CR3-code-type', w, `${k.where} has a code type but no code`);
      else if (has(k.code)) {
        codePairs++;
        this.str(k.code, w, `${k.where} code`);
        const t = this.enumOf(k.type, CODE_TYPES, w, `${k.where} type`);
        if (t) bump(S.byCodeType, t);
      }
    }

    if (!has(c.setting)) { if (!c.modifierOnly) I.error('required', w, 'setting is required (inpatient, outpatient or both)'); }
    else { const s = this.enumOf(c.setting, SETTINGS, w, 'setting'); if (s) bump(S.bySetting, s); }

    // Rules 10 and 12: drug unit and type go together, and NDC needs both.
    this.num(c.drugUnit, w, 'drug unit of measurement');
    this.enumOf(c.drugType, DRUG_TYPES, w, 'drug type of measurement');
    if (has(c.drugUnit) !== has(c.drugType)) I.error('CR12-drug-measurement', w, 'drug unit of measurement and drug type of measurement must both be encoded, or neither');
    const ndc = c.codes.some((k) => has(k.code) && String(k.type).trim().toUpperCase() === 'NDC');
    if (ndc && !(has(c.drugUnit) && has(c.drugType))) I.error('CR10-ndc-drug', w, 'code type NDC needs drug unit of measurement and drug type of measurement');
    if (has(c.drugUnit) || has(c.drugType)) S.drugs++;

    for (const [f, label] of [['gross', 'gross charge'], ['cash', 'discounted cash price'], ['min', 'de-identified minimum'], ['max', 'de-identified maximum']]) this.num(c[f], w, label);
    if (has(c.gross)) S.charges.gross++;
    if (has(c.cash)) S.charges.discountedCash++;

    let anyPayerCharge = false;
    let anyDollar = false;
    let anyPayerNotes = false;
    for (const p of c.payers) {
      const pw = p.where || w;
      const charge = has(p.dollar) || has(p.pct) || has(p.alg);
      if (has(p.notes)) anyPayerNotes = true;
      this.str(p.payer, pw, 'payer_name');
      this.str(p.plan, pw, 'plan_name');
      this.num(p.dollar, pw, 'negotiated dollar');
      this.num(p.pct, pw, 'negotiated percentage');
      this.str(p.alg, pw, 'negotiated algorithm');
      this.num(p.median, pw, 'median allowed amount');
      this.num(p.p10, pw, '10th percentile allowed amount');
      this.num(p.p90, pw, '90th percentile allowed amount');
      this.str(p.notes, pw, 'additional payer notes');
      if (has(p.count) && !(typeof p.count === 'string' && (this.ci ? new RegExp(COUNT.source, 'i') : COUNT).test(p.count.trim())))
        I.error('count-format', pw, `count of allowed amounts ${JSON.stringify(p.count)} must be "0", "1 through 10" or a whole number 11 or more with no thousands separator`);
      const m = this.enumOf(p.methodology, METHODOLOGIES, pw, 'standard charge methodology');
      const notes = has(p.notes) || has(c.genericNotes);

      // Rules 1 (both ways), 4, 7, 8 and 9. A modifier row without an item needs only rule 11 (as in the CMS examples).
      if (!c.modifierOnly) {
        if (charge) {
          for (const [f, label] of [['payer', 'payer name'], ['plan', 'plan name'], ['methodology', 'standard charge methodology']])
            if (!has(p[f])) I.error('CR1-payer-charge', pw, `a payer-specific negotiated charge needs a ${label}`);
        } else if (!p.fromHeader && (has(p.payer) || has(p.plan))) {
          I.error('CR1-payer-charge', pw, 'payer or plan name given with no negotiated dollar, percentage or algorithm');
        }
        if (m === 'other' && !notes) I.error('CR4-other-notes', pw, 'methodology "other" needs an explanation in the additional notes');
        if (has(p.pct) || has(p.alg)) {
          if (!has(p.count)) I.error('CR7-count', pw, 'a negotiated percentage or algorithm needs the count of allowed amounts');
          else if (String(p.count).trim() !== '0')
            for (const [f, label] of [['median', 'median'], ['p10', '10th percentile'], ['p90', '90th percentile']])
              if (!has(p[f])) I.error('CR8-allowed-amounts', pw, `a negotiated percentage or algorithm needs the ${label} allowed amount (count is not "0")`);
        }
        if (has(p.count) && String(p.count).trim() === '0' && !notes) I.error('CR9-count-zero-notes', pw, 'count "0" needs an explanation in the additional notes');
      }

      if (charge) {
        anyPayerCharge = true;
        S.payerSpecificCharges++;
        if (m) bump(S.byMethodology, m);
        if (has(p.payer) && has(p.plan) && this.payerPlans.size < MAX_PAYER_PLANS) this.payerPlans.add(`${squash(p.payer)}|${squash(p.plan)}`);
      }
      if (has(p.dollar)) { anyDollar = true; S.charges.negotiatedDollar++; }
      if (has(p.pct)) S.charges.negotiatedPercentage++;
      if (has(p.alg)) S.charges.negotiatedAlgorithm++;
      if (has(p.median)) S.charges.withAllowedAmounts++;
    }

    // Rule 6: a dollar amount needs the de-identified min and max.
    if (anyDollar && !c.modifierOnly) for (const [f, label] of [['min', 'minimum'], ['max', 'maximum']])
      if (!has(c[f])) I.error('CR6-min-max', w, `a negotiated dollar amount needs the de-identified ${label} negotiated charge`);

    if (c.modifierOnly) {
      // Rule 11: a modifier row without an item or service needs a description and a charge or a note.
      if (!(anyPayerCharge || has(c.genericNotes) || anyPayerNotes)) I.error('CR11-modifier', w, 'a modifier row needs a negotiated charge or an additional note');
      return;
    }
    // Rule 5: something to show for the item.
    const anyCharge = has(c.gross) || has(c.cash) || anyPayerCharge;
    if (!anyCharge) I.error('CR5-no-charge', w, 'no gross charge, discounted cash price or payer-specific negotiated charge');
    // Rule 2: a charge needs a code and code type.
    else if (codePairs === 0) I.error('CR2-code', w, 'a standard charge needs at least one code and code type pair');
  }

  finish() {
    this.S.distinctPayerPlans = this.payerPlans.size;
    return this.S;
  }
}

function versionNote(declared, I, where) {
  if (!has(declared)) return;
  if (!/^3\./.test(String(declared).trim()))
    I.warn('version', where, `file declares template version ${JSON.stringify(declared)}; it was checked against v${HPT_TEMPLATE_VERSION} rules. v3.0 elements (attestation, attester name, Type 2 NPIs, allowed amounts and count) were required from January 1, 2026, with CMS enforcement from April 1, 2026`);
}

function npiList(list, I, where) {
  for (const n of list) if (!/^\d{10}$/.test(String(n).trim())) I.warn('npi-format', where, `type 2 NPI ${JSON.stringify(n)} is not 10 digits`);
}

function attestationText(text, I, where) {
  if (squash(text) === squash(ATTESTATION)) return true;
  const v2 = !/payer-specific negotiated charges in dollars/i.test(text);
  I.error('attestation-text', where, `the attestation statement does not match the CMS v3.0.0 text${v2 ? ' (it looks like the v2 affirmation statement, which v3 replaced)' : ''}`);
  return false;
}

// ---------- JSON ----------

export async function validateHospitalJson(source, { maxIssues = 200 } = {}) {
  const I = new Issues(maxIssues);
  const E = new Engine(I, false);
  const S = E.S;
  let v2Elements = 0;

  function onItem(key, item, i) {
    const w = `${key}[${i}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) return I.error('type', w, 'must be an object');
    if (key === 'modifier_information') {
      S.modifierEntries++;
      for (const f of ['description', 'code']) if (!isStr(item[f])) I.error('required', w, `${f} is required (non-empty string)`);
      if (has(item.setting)) E.enumOf(item.setting, SETTINGS, w, 'setting');
      const mp = item.modifier_payer_information;
      if (!Array.isArray(mp) || !mp.length) I.error('required', w, 'modifier_payer_information is required (at least one entry)');
      else mp.forEach((p, j) => {
        for (const f of ['payer_name', 'plan_name', 'description']) if (!isStr(p?.[f])) I.error('required', `${w}.modifier_payer_information[${j}]`, `${f} is required (non-empty string)`);
      });
      return;
    }
    S.items++;
    const codes = Array.isArray(item.code_information) ? item.code_information.map((k, j) => ({ code: k?.code, type: k?.type, where: `code_information[${j}]` })) : [];
    if (!codes.length) I.error('required', w, 'code_information is required (at least one code and type)');
    const di = item.drug_information;
    if (has(di) && (typeof di !== 'object' || !has(di.unit) || !has(di.type))) I.error('CR12-drug-measurement', w, 'drug_information needs both unit and type');
    const scs = item.standard_charges;
    if (!Array.isArray(scs) || !scs.length) { I.error('required', w, 'standard_charges is required (at least one entry)'); return; }
    scs.forEach((sc, j) => {
      const sw = `${w}.standard_charges[${j}]`;
      if (!sc || typeof sc !== 'object') return I.error('type', sw, 'must be an object');
      if (has(sc.modifier_code) && !(Array.isArray(sc.modifier_code) && sc.modifier_code.length && sc.modifier_code.every(isStr)))
        I.error('type', sw, 'modifier_code must be a non-empty array of strings');
      const pis = sc.payers_information;
      if (has(pis) && !(Array.isArray(pis) && pis.length)) I.error('type', sw, 'payers_information must be a non-empty array');
      const payers = (Array.isArray(pis) ? pis : []).map((p, k) => {
        if (p && 'estimated_amount' in p) v2Elements++;
        return {
          where: `${sw}.payers_information[${k}]`, payer: p?.payer_name, plan: p?.plan_name, dollar: p?.standard_charge_dollar,
          pct: p?.standard_charge_percentage, alg: p?.standard_charge_algorithm, median: p?.median_amount, p10: p?.['10th_percentile'],
          p90: p?.['90th_percentile'], count: p?.count, methodology: p?.methodology, notes: p?.additional_payer_notes,
        };
      });
      // JSON requires payer_name, plan_name and methodology on every payers_information entry (schema), not only priced ones.
      payers.forEach((p) => { for (const f of ['payer', 'plan', 'methodology']) if (!has(p[f])) I.error('required', p.where, `${{ payer: 'payer_name', plan: 'plan_name', methodology: 'methodology' }[f]} is required`); });
      E.check({
        where: sw, description: item.description, codes, drugUnit: di?.unit, drugType: di?.type, setting: sc.setting,
        gross: sc.gross_charge, cash: sc.discounted_cash, min: sc.minimum, max: sc.maximum, modifiers: sc.modifier_code,
        genericNotes: sc.additional_generic_notes, payers, modifierOnly: false,
      });
    });
  }

  const { root, counts } = await readJson(source, { stream: ['standard_charge_information', 'modifier_information'], onItem });
  if (!root || typeof root !== 'object' || Array.isArray(root)) throw new Error('the JSON root is not an object');

  const top = 'root';
  for (const f of ['hospital_name', 'last_updated_on', 'version', 'location_name', 'hospital_address', 'type_2_npi', 'license_information', 'attestation', 'standard_charge_information'])
    if (!(f in root)) I.error('required', top, `${f} is required`);
  if ('hospital_name' in root && !isStr(root.hospital_name)) I.error('type', top, 'hospital_name must be a non-empty string');
  if ('version' in root && !isStr(root.version)) I.error('type', top, 'version must be a non-empty string');
  if ('last_updated_on' in root && !isIsoDate(root.last_updated_on)) I.error('date', top, `last_updated_on ${JSON.stringify(root.last_updated_on)} must be a date in YYYY-MM-DD`);
  for (const f of ['location_name', 'hospital_address', 'type_2_npi'])
    if (f in root && !(Array.isArray(root[f]) && root[f].length && root[f].every(isStr))) I.error('type', top, `${f} must be a non-empty array of non-empty strings`);
  if (Array.isArray(root.type_2_npi)) npiList(root.type_2_npi, I, 'type_2_npi');
  const li = root.license_information;
  if (has(li)) {
    if (typeof li !== 'object') I.error('type', 'license_information', 'must be an object');
    else {
      if (!has(li.state)) I.error('required', 'license_information', 'state is required');
      else E.enumOf(li.state, STATES, 'license_information', 'state');
      if (has(li.license_number) && !isStr(li.license_number)) I.error('type', 'license_information', 'license_number must be a non-empty string');
    }
  }
  const at = root.attestation;
  let confirmed;
  if (has(at)) {
    if (typeof at !== 'object') I.error('type', 'attestation', 'must be an object');
    else {
      if (!has(at.attestation)) I.error('required', 'attestation', 'attestation (the statement text) is required');
      else attestationText(at.attestation, I, 'attestation.attestation');
      if (typeof at.confirm_attestation !== 'boolean') I.error('required', 'attestation', 'confirm_attestation must be true or false');
      else if (!at.confirm_attestation) I.warn('attestation-false', 'attestation', 'confirm_attestation is false; true is needed to meet the attestation requirement');
      confirmed = at.confirm_attestation;
      if (!isStr(at.attester_name)) I.error('required', 'attestation', 'attester_name is required');
    }
  }
  if ('affirmation' in root) { v2Elements++; I.info('v2-element', top, 'affirmation is a v2 element; v3.0.0 replaced it with attestation'); }
  if (v2Elements && !('affirmation' in root)) I.info('v2-element', top, `${v2Elements} payers_information entries carry estimated_amount, a v2 element removed in v3.0.0`);
  if ('standard_charge_information' in root && (!Array.isArray(root.standard_charge_information) || !counts.standard_charge_information))
    I.error('required', top, 'standard_charge_information must be a non-empty array');
  if ('modifier_information' in root && (!Array.isArray(root.modifier_information) || !counts.modifier_information))
    I.error('type', top, 'modifier_information, when present, must be a non-empty array');
  versionNote(root.version, I, 'version');

  return result('json', root.version, {
    name: root.hospital_name, lastUpdatedOn: root.last_updated_on,
    locations: Array.isArray(root.location_name) ? root.location_name.length : 0,
    addresses: Array.isArray(root.hospital_address) ? root.hospital_address.length : 0,
    type2Npis: Array.isArray(root.type_2_npi) ? root.type_2_npi.length : 0, licenseState: li?.state,
  }, { present: has(at), confirmed, attesterNamePresent: isStr(at?.attester_name) }, E.finish(), I);
}

// ---------- CSV ----------

// Streaming RFC 4180 record parser: yields arrays of fields; quoted fields may hold commas, quotes and newlines.
export async function* csvRecords(source) {
  let field = '';
  let rec = [];
  let q = false; // inside quotes
  let afterQuote = false; // just read a quote while inside quotes
  let first = true;
  let skipLF = false;
  for await (let chunk of source) {
    if (first) { chunk = chunk.replace(/^\uFEFF/, ''); first = false; }
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (skipLF) { skipLF = false; if (c === '\n') continue; } // CRLF, possibly split across chunks
      if (q) {
        if (afterQuote) {
          afterQuote = false;
          if (c === '"') { field += '"'; continue; }
          q = false; // closing quote; fall through to handle c as unquoted
        } else if (c === '"') { afterQuote = true; continue; }
        else { field += c; continue; }
      }
      if (c === '"' && field === '') { q = true; continue; }
      if (c === ',') { rec.push(field); field = ''; continue; }
      if (c === '\n' || c === '\r') {
        skipLF = c === '\r';
        rec.push(field); field = '';
        yield rec; rec = [];
        continue;
      }
      field += c;
    }
  }
  if (q && !afterQuote) throw new Error('unterminated quoted field at end of file');
  if (field !== '' || rec.length) { rec.push(field); yield rec; }
}

const normHeader = (h) => String(h).split('|').map((s) => s.trim()).join('|');
const STD = {
  description: 'description', setting: 'setting', drug_unit_of_measurement: 'drugUnit', drug_type_of_measurement: 'drugType',
  'standard_charge|gross': 'gross', 'standard_charge|discounted_cash': 'cash', 'standard_charge|min': 'min', 'standard_charge|max': 'max',
  modifiers: 'modifiers', additional_generic_notes: 'genericNotes',
};
const TALL = {
  payer_name: 'payer', plan_name: 'plan', 'standard_charge|negotiated_dollar': 'dollar', 'standard_charge|negotiated_percentage': 'pct',
  'standard_charge|negotiated_algorithm': 'alg', 'standard_charge|methodology': 'methodology', median_amount: 'median',
  '10th_percentile': 'p10', '90th_percentile': 'p90', count: 'count',
};
const WIDE4 = { negotiated_dollar: 'dollar', negotiated_percentage: 'pct', negotiated_algorithm: 'alg', methodology: 'methodology' };
const WIDE3 = { median_amount: 'median', '10th_percentile': 'p10', '90th_percentile': 'p90', count: 'count', additional_payer_notes: 'notes' };
const WIDE_FIELDS = ['dollar', 'pct', 'alg', 'median', 'p10', 'p90', 'count', 'methodology', 'notes'];
const ROW1 = ['hospital_name', 'last_updated_on', 'version', 'location_name', 'hospital_address', 'type_2_npi', 'attester_name'];

function mapRow3(headers, I) {
  const cols = { std: {}, tall: {}, codes: new Map(), payers: new Map(), extra: 0, v2: 0 };
  const seen = new Set();
  headers.forEach((raw, idx) => {
    const h = normHeader(raw);
    const k = h.toLowerCase();
    if (!k) return;
    if (seen.has(k)) I.error('header-duplicate', 'row 3', `column header ${JSON.stringify(h)} appears more than once`);
    seen.add(k);
    if (k.includes('[')) I.error('header-placeholder', 'row 3', `column header ${JSON.stringify(h)} still has a template placeholder in [ ]`);
    const parts = h.split('|');
    const p0 = parts[0].toLowerCase();
    if (STD[k]) cols.std[STD[k]] = idx;
    else if (TALL[k]) cols.tall[TALL[k]] = idx;
    else if (p0 === 'code' && (parts.length === 2 || (parts.length === 3 && parts[2].toLowerCase() === 'type'))) {
      const n = parts[1];
      const e = cols.codes.get(n) || {};
      e[parts.length === 2 ? 'code' : 'type'] = idx;
      cols.codes.set(n, e);
    } else if ((parts.length === 4 && p0 === 'standard_charge' && WIDE4[parts[3].toLowerCase()]) || (parts.length === 3 && WIDE3[p0])) {
      const [payer, plan] = [parts[1], parts[2]];
      const key = `${payer.toLowerCase()}|${plan.toLowerCase()}`;
      const g = cols.payers.get(key) || { payer, plan, f: {} };
      g.f[parts.length === 4 ? WIDE4[parts[3].toLowerCase()] : WIDE3[p0]] = idx;
      cols.payers.set(key, g);
    } else {
      if (p0 === 'estimated_amount' || k === 'standard_charge|estimated_amount') cols.v2++;
      cols.extra++;
    }
  });
  return cols;
}

function checkRow3(cols, I) {
  const layout = Object.keys(cols.tall).length ? 'csv-tall' : 'csv-wide';
  if (layout === 'csv-tall' && cols.payers.size) I.error('layout-mixed', 'row 3', 'the file mixes tall (payer_name / plan_name) and wide (payer and plan in the header) columns');
  const need = Object.keys(STD).concat(layout === 'csv-tall' ? Object.keys(TALL) : []);
  const byField = { ...cols.std, ...cols.tall };
  for (const h of need) {
    const f = STD[h] || TALL[h];
    if (byField[f] === undefined) I.error('header-missing', 'row 3', `required column ${h} is missing`);
  }
  // code|1..code|n with a matching code|i|type each.
  const nums = [...cols.codes.keys()];
  if (!nums.length) I.error('header-missing', 'row 3', 'no code|1 and code|1|type columns');
  nums.forEach((n) => {
    const e = cols.codes.get(n);
    if (!/^[1-9]\d*$/.test(n)) I.error('header-code-number', 'row 3', `code column number ${JSON.stringify(n)} must be a whole number starting at 1`);
    if (e.code === undefined) I.error('header-missing', 'row 3', `code|${n}|type has no matching code|${n}`);
    if (e.type === undefined) I.error('header-missing', 'row 3', `code|${n} has no matching code|${n}|type`);
  });
  const ints = nums.filter((n) => /^\d+$/.test(n)).map(Number).sort((a, b) => a - b);
  ints.forEach((n, i) => { if (n !== i + 1) I.error('header-code-number', 'row 3', `code columns must number 1, 2, 3 ... with no gaps; found ${ints.join(', ')}`); });
  if (layout === 'csv-wide') {
    if (!cols.payers.size) I.warn('no-payer-columns', 'row 3', 'no payer-specific columns (standard_charge|[payer_name]|[plan_name]|...) were found');
    for (const g of cols.payers.values()) {
      const missing = WIDE_FIELDS.filter((f) => g.f[f] === undefined);
      if (missing.length) I.error('header-payer-group', 'row 3', `payer ${JSON.stringify(g.payer)} plan ${JSON.stringify(g.plan)} is missing ${missing.length} of its 9 columns (${missing.join(', ')})`);
    }
  }
  if (cols.v2) I.info('v2-element', 'row 3', `${cols.v2} estimated_amount column(s): a v2 element removed in v3.0.0`);
  return layout;
}

export async function validateHospitalCsv(source, { maxIssues = 200 } = {}) {
  const I = new Issues(maxIssues);
  const E = new Engine(I, true);
  const S = E.S;
  let r1; let r2; let cols; let layout = 'csv';
  const hospital = {};
  const attestation = { present: false, confirmed: undefined, attesterNamePresent: false };
  let version;
  let line = 0;
  let width = 0;

  for await (const rec of csvRecords(source)) {
    line++;
    if (line === 1) { r1 = rec.map(normHeader); continue; }
    if (line === 2) {
      r2 = rec;
      const idx = (name) => r1.findIndex((h) => h.toLowerCase() === name);
      const val = (name) => { const i = idx(name); return i < 0 ? undefined : (r2[i] ?? '').trim(); };
      for (const h of ROW1) {
        if (idx(h) < 0) I.error('header-missing', 'row 1', `required column ${h} is missing`);
        else if (!val(h)) I.error('required', 'row 2', `${h} is blank`);
      }
      const lic = r1.findIndex((h) => /^license_number\|/i.test(h));
      if (lic < 0) I.error('header-missing', 'row 1', 'required column license_number|[state] is missing');
      else {
        const st = r1[lic].split('|')[1];
        hospital.licenseState = st;
        if (st.includes('[')) I.error('header-placeholder', 'row 1', 'license_number|[state] still has the [state] placeholder');
        else E.enumOf(st, STATES, 'row 1', 'license state in license_number|[state]');
      }
      const at = r1.findIndex((h) => /^to the best of its knowledge and belief/i.test(h));
      if (at < 0) I.error('header-missing', 'row 1', 'the attestation statement column is missing (its header is the CMS attestation text)');
      else {
        attestation.present = true;
        attestationText(r1[at], I, 'row 1');
        const v = (r2[at] ?? '').trim().toLowerCase();
        if (v !== 'true' && v !== 'false') I.error('attestation-value', 'row 2', `the attestation value must be true or false; got ${JSON.stringify(r2[at] ?? '')}`);
        else { attestation.confirmed = v === 'true'; if (v === 'false') I.warn('attestation-false', 'row 2', 'the attestation is false; true is needed to meet the attestation requirement'); }
      }
      attestation.attesterNamePresent = !!val('attester_name');
      const date = val('last_updated_on');
      if (date && !isIsoDate(date) && !usDate(date)) I.error('date', 'row 2', `last_updated_on ${JSON.stringify(date)} must be YYYY-MM-DD (M/D/YYYY and MM/DD/YYYY are also accepted)`);
      version = val('version');
      versionNote(version, I, 'row 2');
      const npis = (val('type_2_npi') || '').split('|').map((s) => s.trim()).filter(Boolean);
      npiList(npis, I, 'row 2');
      Object.assign(hospital, {
        name: val('hospital_name'), lastUpdatedOn: date,
        locations: (val('location_name') || '').split('|').filter((s) => s.trim()).length,
        addresses: (val('hospital_address') || '').split('|').filter((s) => s.trim()).length, type2Npis: npis.length,
      });
      continue;
    }
    if (line === 3) {
      cols = mapRow3(rec, I);
      layout = checkRow3(cols, I);
      width = rec.length;
      continue;
    }
    if (rec.every((f) => f.trim() === '')) continue;
    const w = `row ${line}`;
    if (rec.length > width && rec.slice(width).some((f) => f.trim() !== '')) I.error('csv-columns', w, `${rec.length} fields but row 3 has ${width} headers`);
    S.items++;
    const g = (i) => (i === undefined ? '' : (rec[i] ?? '').trim());
    const codes = [];
    for (const [n, e] of cols.codes) if (g(e.code) || g(e.type)) codes.push({ code: g(e.code), type: g(e.type), where: `code|${n}` });
    const std = Object.fromEntries(Object.entries(cols.std).map(([f, i]) => [f, g(i)]));
    let payers = [];
    if (layout === 'csv-tall') {
      const p = Object.fromEntries(Object.entries(cols.tall).map(([f, i]) => [f, g(i)]));
      if (Object.values(p).some(Boolean)) payers = [{ ...p, where: w }];
    } else {
      for (const grp of cols.payers.values()) {
        const p = Object.fromEntries(Object.entries(grp.f).map(([f, i]) => [f, g(i)]));
        if (Object.values(p).some(Boolean)) payers.push({ ...p, payer: grp.payer, plan: grp.plan, fromHeader: true, where: `${w} (${grp.payer} | ${grp.plan})` });
      }
    }
    E.check({ where: w, ...std, codes, payers, modifierOnly: !!std.modifiers && codes.length === 0 });
  }
  if (line < 3) I.error('csv-structure', 'file', 'a CMS CSV needs row 1 (general headers), row 2 (their values) and row 3 (charge headers)');
  else if (S.items === 0) I.error('required', 'file', 'no standard charge rows after row 3');
  return result(layout, version, hospital, attestation, E.finish(), I);
}

function usDate(v) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  return !!m && isIsoDate(`${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`);
}

function result(format, declaredVersion, hospital, attestation, summary, I) {
  const r = I.report();
  return {
    fileType: 'hospital-price-transparency', format, declaredVersion: declaredVersion ?? null, checkedAgainst: `CMS template v${HPT_TEMPLATE_VERSION}`,
    valid: r.errors === 0, hospital, attestation, summary, ...r,
  };
}
