// Transparency in Coverage machine-readable files (45 CFR 147.212 / 29 CFR 2590.715-2715A3 / 26 CFR 54.9815-2715A3),
// JSON schema from CMSgov/price-transparency-guide: in-network rates, allowed amounts and table of contents.
// The big arrays (in_network, provider_references, out_of_network, reporting_structure) are streamed item by item.
import { Issues, bump, isIsoDate, isStr } from './common.mjs';
import { readJson } from './json-stream.mjs';

export const TIC_SCHEMA_VERSION = '2.2.1';

export const BILLING_CODE_TYPES = ['CPT', 'HCPCS', 'ICD', 'MS-DRG', 'R-DRG', 'S-DRG', 'APS-DRG', 'AP-DRG', 'APR-DRG', 'APC', 'NDC', 'HIPPS', 'LOCAL', 'EAPG', 'CDT', 'RC'];
const IN_NETWORK_CODE_TYPES = [...BILLING_CODE_TYPES, 'CSTM-ALL'];
const ARRANGEMENTS = ['ffs', 'bundle', 'capitation'];
const NEGOTIATED_TYPES = ['negotiated', 'derived', 'fee schedule', 'percentage', 'per diem'];
const IN_BILLING_CLASSES = ['professional', 'institutional', 'both'];
const OON_BILLING_CLASSES = ['professional', 'institutional'];
const SETTINGS = ['inpatient', 'outpatient', 'both'];
const PLAN_ID_TYPES = ['ein', 'hios'];
const MARKET_TYPES = ['group', 'individual'];
const POS_IN = /^(0[1-9]|1[0-9]|2[0-7]|3[1-4]|4[1-2]|4[9]|5[0-8]|6[0-2]|6[5-6]|7[1-2]|81|99)$/; // in-network service_code
const POS_OON = /^([1-9][0-9]|[0-9][1-9])$/; // allowed-amounts service_code
const MAX_IDS = 2_000_000; // provider group ids tracked for the reference cross-check

const has = (v) => v !== undefined && v !== null && v !== '';
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nonEmptyArr = (v) => Array.isArray(v) && v.length > 0;

function newSummary() {
  return {
    inNetworkItems: 0, negotiatedRates: 0, negotiatedPrices: 0, providerGroups: 0, providerGroupEntries: 0,
    outOfNetworkItems: 0, allowedAmountEntries: 0, payments: 0,
    reportingStructures: 0, reportingPlans: 0, inNetworkFileLinks: 0, allowedAmountFileLinks: 0,
    byArrangement: {}, byBillingCodeType: {}, byNegotiatedType: {}, byBillingClass: {}, bySetting: {}, byPlanMarketType: {},
  };
}

export async function validateTic(source, { maxIssues = 200 } = {}) {
  const I = new Issues(maxIssues);
  const S = newSummary();
  const defined = new Set();
  const referenced = new Set();
  let refsCapped = false;

  const req = (o, fields, w) => { for (const f of fields) if (!has(o?.[f])) I.error('required', w, `${f} is required`); };
  const str = (o, f, w) => { if (has(o?.[f]) && !isStr(o[f])) I.error('type', w, `${f} must be a non-empty string`); };
  const en = (v, list, w, f) => { if (has(v) && !list.includes(v)) { I.error('enum', w, `${f} ${JSON.stringify(v)} is not a valid value (${list.join(', ')})`); return false; } return has(v); };
  const date = (v, w, f) => { if (has(v) && !isIsoDate(v)) I.error('date', w, `${f} ${JSON.stringify(v)} must be a date in YYYY-MM-DD`); };
  const strArr = (v, w, f) => { if (has(v) && !(nonEmptyArr(v) && v.every(isStr))) I.error('type', w, `${f} must be a non-empty array of strings`); };
  const unique = (arr, w, f) => { if (Array.isArray(arr) && new Set(arr.map((x) => JSON.stringify(x))).size !== arr.length) I.error('unique', w, `${f} has duplicate entries`); };

  function serviceCode(sc, w, pattern, allowCustom) {
    if (!has(sc)) return;
    if (!Array.isArray(sc)) return I.error('type', w, 'service_code must be an array of place of service codes');
    unique(sc, w, 'service_code');
    if (allowCustom && sc.includes('CSTM-00')) { if (sc.length > 1) I.error('service-code', w, 'CSTM-00 (all places of service) must be the only service_code'); return; }
    for (const s of sc) if (typeof s !== 'string' || !pattern.test(s)) I.error('service-code', w, `service_code ${JSON.stringify(s)} is not a valid two-digit place of service code`);
  }

  function tin(t, w, types) {
    if (!isObj(t)) return I.error('required', w, 'tin is required (an object with type and value)');
    if (!en(t.type, types, w, 'tin.type')) { if (!has(t.type)) I.error('required', w, 'tin.type is required'); return; }
    if (!isStr(t.value)) return I.error('required', w, 'tin.value is required');
    return true;
  }

  function codeItem(o, w, types) {
    req(o, ['billing_code_type', 'billing_code_type_version', 'billing_code', 'description'], w);
    for (const f of ['billing_code_type_version', 'billing_code', 'description']) str(o, f, w);
    if (en(o.billing_code_type, types, w, 'billing_code_type')) return o.billing_code_type;
  }

  function inNetwork(o, w) {
    S.inNetworkItems++;
    req(o, ['negotiation_arrangement', 'name', 'negotiated_rates'], w);
    str(o, 'name', w);
    str(o, 'severity_of_illness', w);
    const t = codeItem(o, w, IN_NETWORK_CODE_TYPES);
    if (t) bump(S.byBillingCodeType, t);
    if (en(o.negotiation_arrangement, ARRANGEMENTS, w, 'negotiation_arrangement')) bump(S.byArrangement, o.negotiation_arrangement);
    for (const f of ['bundled_codes', 'covered_services']) {
      if (!has(o[f])) continue;
      if (!nonEmptyArr(o[f])) { I.error('type', w, `${f} must be a non-empty array`); continue; }
      o[f].forEach((c, j) => codeItem(c, `${w}.${f}[${j}]`, IN_NETWORK_CODE_TYPES));
    }
    if (has(o.negotiated_rates) && !nonEmptyArr(o.negotiated_rates)) return I.error('type', w, 'negotiated_rates must be a non-empty array');
    (o.negotiated_rates || []).forEach((nr, j) => {
      const rw = `${w}.negotiated_rates[${j}]`;
      S.negotiatedRates++;
      if (!isObj(nr)) return I.error('type', rw, 'must be an object');
      const refs = nr.provider_references;
      if (!nonEmptyArr(refs)) I.error('required', rw, 'provider_references is required (a non-empty array of provider_group_id numbers)');
      else {
        unique(refs, rw, 'provider_references');
        for (const id of refs) {
          if (typeof id !== 'number') I.error('type', rw, `provider_references entry ${JSON.stringify(id)} must be a number`);
          else if (referenced.size < MAX_IDS) referenced.add(id); else refsCapped = true;
        }
      }
      if (!nonEmptyArr(nr.negotiated_prices)) return I.error('required', rw, 'negotiated_prices is required (a non-empty array)');
      unique(nr.negotiated_prices, rw, 'negotiated_prices');
      nr.negotiated_prices.forEach((p, k) => {
        const pw = `${rw}.negotiated_prices[${k}]`;
        S.negotiatedPrices++;
        if (!isObj(p)) return I.error('type', pw, 'must be an object');
        req(p, ['negotiated_type', 'billing_class', 'negotiated_rate', 'expiration_date', 'setting'], pw);
        if (en(p.negotiated_type, NEGOTIATED_TYPES, pw, 'negotiated_type')) bump(S.byNegotiatedType, p.negotiated_type);
        if (en(p.billing_class, IN_BILLING_CLASSES, pw, 'billing_class')) bump(S.byBillingClass, p.billing_class);
        if (en(p.setting, SETTINGS, pw, 'setting')) bump(S.bySetting, p.setting);
        if (has(p.negotiated_rate) && (typeof p.negotiated_rate !== 'number' || !Number.isFinite(p.negotiated_rate))) I.error('type', pw, `negotiated_rate must be a number; got ${JSON.stringify(p.negotiated_rate)}`);
        date(p.expiration_date, pw, 'expiration_date');
        if (p.billing_class === 'professional' && !has(p.service_code)) I.error('conditional', pw, 'billing_class "professional" needs service_code');
        serviceCode(p.service_code, pw, POS_IN, true);
        if (has(p.billing_code_modifier)) { strArr(p.billing_code_modifier, pw, 'billing_code_modifier'); unique(p.billing_code_modifier, pw, 'billing_code_modifier'); }
        str(p, 'additional_information', pw);
      });
    });
  }

  function providerReference(o, w) {
    S.providerGroups++;
    req(o, ['provider_group_id', 'provider_groups', 'network_name'], w);
    if (has(o.provider_group_id)) {
      if (!Number.isInteger(o.provider_group_id)) I.error('type', w, 'provider_group_id must be an integer');
      else if (defined.has(o.provider_group_id)) I.error('unique', w, `provider_group_id ${o.provider_group_id} is defined more than once`);
      else if (defined.size < MAX_IDS) defined.add(o.provider_group_id); else refsCapped = true;
    }
    if (has(o.network_name)) strArr(o.network_name, w, 'network_name');
    if (has(o.provider_groups) && !nonEmptyArr(o.provider_groups)) return I.error('type', w, 'provider_groups must be a non-empty array');
    (o.provider_groups || []).forEach((g, j) => {
      const gw = `${w}.provider_groups[${j}]`;
      S.providerGroupEntries++;
      if (!isObj(g)) return I.error('type', gw, 'must be an object');
      const npi = g.npi;
      const zero = Array.isArray(npi) && npi.length === 1 && npi[0] === 0;
      if (!nonEmptyArr(npi)) I.error('required', gw, 'npi is required (an array of 10-digit numbers, or [0] when there is none)');
      else if (!zero) {
        unique(npi, gw, 'npi');
        for (const n of npi) if (!Number.isInteger(n) || n < 1000000000 || n > 9999999999) I.error('npi-format', gw, `npi ${JSON.stringify(n)} must be a 10-digit number (not a string)`);
      }
      if (tin(g.tin, gw, ['ein', 'npi'])) {
        if (g.tin.type === 'ein') {
          if (!/^[0-9]{2}-?[0-9]{7}$/.test(g.tin.value)) I.error('tin-format', gw, `EIN ${JSON.stringify(g.tin.value)} must be 9 digits (NN-NNNNNNN)`);
          if (!isStr(g.tin.business_name)) I.error('required', gw, 'tin.business_name is required when tin.type is "ein"');
        } else if (!/^[1-9][0-9]{9}$/.test(g.tin.value)) I.error('tin-format', gw, `NPI ${JSON.stringify(g.tin.value)} must be a 10-digit string`);
      }
    });
  }

  function outOfNetwork(o, w) {
    S.outOfNetworkItems++;
    req(o, ['name', 'allowed_amounts'], w);
    str(o, 'name', w);
    const t = codeItem(o, w, BILLING_CODE_TYPES);
    if (t) bump(S.byBillingCodeType, t);
    if (has(o.allowed_amounts) && !Array.isArray(o.allowed_amounts)) return I.error('type', w, 'allowed_amounts must be an array');
    (o.allowed_amounts || []).forEach((a, j) => {
      const aw = `${w}.allowed_amounts[${j}]`;
      S.allowedAmountEntries++;
      if (!isObj(a)) return I.error('type', aw, 'must be an object');
      req(a, ['billing_class', 'payments'], aw);
      tin(a.tin, aw, ['ein', 'npi']);
      if (en(a.billing_class, OON_BILLING_CLASSES, aw, 'billing_class')) bump(S.byBillingClass, a.billing_class);
      if (a.billing_class === 'professional' && !has(a.service_code)) I.error('conditional', aw, 'billing_class "professional" needs service_code');
      serviceCode(a.service_code, aw, POS_OON, false);
      if (has(a.payments) && !Array.isArray(a.payments)) return I.error('type', aw, 'payments must be an array');
      (a.payments || []).forEach((p, k) => {
        const pw = `${aw}.payments[${k}]`;
        S.payments++;
        if (!isObj(p)) return I.error('type', pw, 'must be an object');
        if (!has(p.allowed_amount)) I.error('required', pw, 'allowed_amount is required');
        else if (typeof p.allowed_amount !== 'number' || p.allowed_amount < 0) I.error('type', pw, 'allowed_amount must be a number, 0 or more');
        if (has(p.billing_code_modifier)) { strArr(p.billing_code_modifier, pw, 'billing_code_modifier'); unique(p.billing_code_modifier, pw, 'billing_code_modifier'); }
        if (!nonEmptyArr(p.providers)) return I.error('required', pw, 'providers is required (a non-empty array)');
        p.providers.forEach((pr, m) => {
          const vw = `${pw}.providers[${m}]`;
          if (!isObj(pr)) return I.error('type', vw, 'must be an object');
          if (!has(pr.billed_charge)) I.error('required', vw, 'billed_charge is required');
          else if (typeof pr.billed_charge !== 'number' || pr.billed_charge < 0) I.error('type', vw, 'billed_charge must be a number, 0 or more');
          if (!nonEmptyArr(pr.npi) || !pr.npi.every(Number.isInteger)) I.error('required', vw, 'npi is required (a non-empty array of integers)');
          else unique(pr.npi, vw, 'npi');
        });
      });
    });
  }

  function reportingStructure(o, w) {
    S.reportingStructures++;
    if (!nonEmptyArr(o.reporting_plans)) I.error('required', w, 'reporting_plans is required (a non-empty array)');
    else {
      unique(o.reporting_plans, w, 'reporting_plans');
      o.reporting_plans.forEach((p, j) => {
        const pw = `${w}.reporting_plans[${j}]`;
        S.reportingPlans++;
        if (!isObj(p)) return I.error('type', pw, 'must be an object');
        req(p, ['plan_name', 'plan_id_type', 'plan_id', 'plan_market_type', 'issuer_name'], pw);
        for (const f of ['plan_name', 'plan_id', 'issuer_name', 'plan_sponsor_name']) str(p, f, pw);
        en(p.plan_id_type, PLAN_ID_TYPES, pw, 'plan_id_type');
        if (en(p.plan_market_type, MARKET_TYPES, pw, 'plan_market_type')) bump(S.byPlanMarketType, p.plan_market_type);
        if (p.plan_id_type === 'ein' && !has(p.plan_sponsor_name)) I.error('conditional', pw, 'plan_id_type "ein" needs plan_sponsor_name');
      });
    }
    if (!has(o.in_network_files) && !has(o.allowed_amount_file)) I.error('conditional', w, 'needs in_network_files, allowed_amount_file, or both');
    const loc = (f, fw) => { if (!isObj(f)) return I.error('type', fw, 'must be an object with description and location'); req(f, ['description', 'location'], fw); str(f, 'location', fw); };
    if (has(o.in_network_files)) {
      if (!nonEmptyArr(o.in_network_files)) I.error('type', w, 'in_network_files must be a non-empty array');
      else { unique(o.in_network_files, w, 'in_network_files'); o.in_network_files.forEach((f, j) => { S.inNetworkFileLinks++; loc(f, `${w}.in_network_files[${j}]`); }); }
    }
    if (has(o.allowed_amount_file)) { S.allowedAmountFileLinks++; loc(o.allowed_amount_file, `${w}.allowed_amount_file`); }
  }

  const HANDLERS = { in_network: inNetwork, provider_references: providerReference, out_of_network: outOfNetwork, reporting_structure: reportingStructure };
  function onItem(key, item, i) {
    const w = `${key}[${i}]`;
    if (!isObj(item)) return I.error('type', w, 'must be an object');
    HANDLERS[key](item, w);
  }

  const { root, counts } = await readJson(source, { stream: Object.keys(HANDLERS), onItem });
  if (!isObj(root)) throw new Error('the JSON root is not an object');

  const kind = 'reporting_structure' in root ? 'table-of-contents' : 'in_network' in root ? 'in-network-rates' : 'out_of_network' in root ? 'allowed-amounts' : 'unknown';
  const w = 'root';
  const need = { 'table-of-contents': 'reporting_structure', 'in-network-rates': 'in_network', 'allowed-amounts': 'out_of_network' };
  if (kind === 'unknown') I.error('file-type', w, 'not a Transparency in Coverage file: no reporting_structure, in_network or out_of_network');
  req(root, ['reporting_entity_name', 'reporting_entity_type', 'last_updated_on', 'version'], w);
  for (const f of ['reporting_entity_name', 'reporting_entity_type', 'version', 'plan_name', 'issuer_name', 'plan_sponsor_name', 'plan_id']) str(root, f, w);
  date(root.last_updated_on, w, 'last_updated_on');
  if (kind !== 'table-of-contents') {
    en(root.plan_id_type, PLAN_ID_TYPES, w, 'plan_id_type');
    en(root.plan_market_type, MARKET_TYPES, w, 'plan_market_type');
    if (root.plan_id_type === 'ein' && !has(root.plan_sponsor_name)) I.error('conditional', w, 'plan_id_type "ein" needs plan_sponsor_name');
    if (kind !== 'unknown' && !has(root.plan_name)) I.info('plan-fields', w, 'no plan_name / plan_id: fine for a file shared by several plans through a table of contents, but a single-plan file without one must carry them');
  }
  const big = need[kind];
  if (big) {
    if (!Array.isArray(root[big])) I.error('type', w, `${big} must be an array`);
    else if (!counts[big] && kind !== 'allowed-amounts') I.error('required', w, `${big} must have at least one entry`);
  }
  if (kind === 'in-network-rates') {
    if (!('provider_references' in root)) I.warn('provider-references', w, 'no provider_references array; the CMS in-network README lists it as required');
    let unresolved = 0;
    const sample = [];
    for (const id of referenced) if (!defined.has(id)) { unresolved++; if (sample.length < 10) sample.push(id); }
    if (unresolved) I.error('provider-reference-unresolved', w, `${unresolved} provider_references id(s) used in negotiated_rates are not defined in provider_references (e.g. ${sample.join(', ')})`);
    S.providerReferencesUnresolved = unresolved;
    if (refsCapped) I.info('ids-capped', w, `more than ${MAX_IDS} provider group ids; the reference cross-check is partial`);
  }
  const declared = root.version;
  if (has(declared) && !/^2\./.test(String(declared))) I.warn('version', 'version', `file declares schema version ${JSON.stringify(declared)}; it was checked against the v${TIC_SCHEMA_VERSION} schema`);

  const r = I.report();
  return {
    fileType: 'transparency-in-coverage', kind, declaredVersion: declared ?? null, checkedAgainst: `price-transparency-guide schema v${TIC_SCHEMA_VERSION}`,
    valid: r.errors === 0, reportingEntity: { name: root.reporting_entity_name, type: root.reporting_entity_type, lastUpdatedOn: root.last_updated_on, planName: root.plan_name },
    summary: S, ...r,
  };
}
