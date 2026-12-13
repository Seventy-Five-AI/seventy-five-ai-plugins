// Code lookups: ICD-10-CM and LOINC via NLM Clinical Tables, RxNorm via NLM RxNav (all free, public).
// CPT and SNOMED CT go only to a FHIR terminology server the user configures, after they confirm a license.
export const CLINICAL_TABLES = 'https://clinicaltables.nlm.nih.gov/api';
export const RXNAV = 'https://rxnav.nlm.nih.gov/REST';

export const SYSTEMS = {
  icd10cm: 'http://hl7.org/fhir/sid/icd-10-cm',
  loinc: 'http://loinc.org',
  rxnorm: 'http://www.nlm.nih.gov/research/umls/rxnorm',
  snomed: 'http://snomed.info/sct',
  cpt: 'http://www.ama-assn.org/go/cpt',
};

const clampCount = (n, max = 50) => Math.min(Math.max(Number.parseInt(n ?? 10, 10) || 10, 1), max);

function needText(v, name) {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`${name} is required`);
  if (v.length > 200) throw new Error(`${name} is longer than 200 characters`);
  return v.trim();
}

async function getJson(url, { fetchImpl = fetch, headers = {} } = {}) {
  const res = await fetchImpl(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered HTTP ${res.status}`);
  return res.json();
}

// Clinical Tables returns [total, codes, extra, [[code, display], ...]].
async function clinicalTables(table, df, query, count, opts) {
  const url = `${CLINICAL_TABLES}/${table}/v3/search?${new URLSearchParams({ terms: query, df, maxList: String(count), ...(table === 'icd10cm' ? { sf: 'code,name' } : {}) })}`;
  const [total, , , rows] = await getJson(url, opts);
  return { total, rows: rows || [] };
}

export async function icd10cmSearch({ query, count }, opts) {
  const q = needText(query, 'query');
  const { total, rows } = await clinicalTables('icd10cm', 'code,name', q, clampCount(count), opts);
  return { system: SYSTEMS.icd10cm, total, results: rows.map(([code, display]) => ({ code, display })) };
}

export async function loincSearch({ query, count }, opts) {
  const q = needText(query, 'query');
  const { total, rows } = await clinicalTables('loinc_items', 'LOINC_NUM,LONG_COMMON_NAME', q, clampCount(count), opts);
  return { system: SYSTEMS.loinc, total, results: rows.map(([code, display]) => ({ code, display })) };
}

async function rxProperties(rxcui, opts) {
  const { properties: p } = await getJson(`${RXNAV}/rxcui/${encodeURIComponent(rxcui)}/properties.json`, opts);
  return p ? { code: p.rxcui, display: p.name, tty: p.tty, ...(p.synonym ? { synonym: p.synonym } : {}) } : null;
}

export async function rxnormSearch({ query, rxcui, count }, opts) {
  if (rxcui !== undefined && rxcui !== '') {
    if (!/^\d{1,10}$/.test(String(rxcui))) throw new Error('rxcui must be digits');
    const hit = await rxProperties(String(rxcui), opts);
    return { system: SYSTEMS.rxnorm, total: hit ? 1 : 0, results: hit ? [hit] : [] };
  }
  const q = needText(query, 'query (or rxcui)');
  const n = clampCount(count, 25);
  // approximateTerm returns one candidate per source atom, so ask for more and keep unique RxCUIs.
  const url = `${RXNAV}/approximateTerm.json?${new URLSearchParams({ term: q, maxEntries: String(n * 6), option: '1' })}`;
  const cands = (await getJson(url, opts)).approximateGroup?.candidate || [];
  const ids = [...new Set(cands.map((c) => c.rxcui))].slice(0, n);
  const results = (await Promise.all(ids.map((id) => rxProperties(id, opts)))).filter(Boolean);
  return { system: SYSTEMS.rxnorm, total: results.length, results };
}

// Licensed vocabularies: only via the user's own FHIR terminology server, only for systems they listed.
export function licensedConfig(env = process.env) {
  const base = (env.TERMINOLOGY_FHIR_URL || '').trim().replace(/\/+$/, '');
  const systems = (env.TERMINOLOGY_LICENSED_SYSTEMS || '').toLowerCase().split(/[\s,]+/).filter((s) => s === 'snomed' || s === 'cpt');
  return { base, systems, token: (env.TERMINOLOGY_FHIR_TOKEN || '').trim() };
}

export async function licensedLookup({ system, code, query, count }, { env = process.env, ...opts } = {}) {
  if (system !== 'snomed' && system !== 'cpt') throw new Error('system must be "snomed" or "cpt"');
  const { base, systems, token } = licensedConfig(env);
  if (!systems.includes(system) || !base)
    throw new Error(`${system.toUpperCase()} is licensed content and is not bundled. To use it, set the plugin options "Licensed FHIR terminology server" and "Licensed systems" (include "${system}") to confirm you hold a license and have a server that serves it.`);
  const u = new URL(base);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new Error('terminology server URL must be https (http only on localhost)');
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const url = SYSTEMS[system];
  if (code) {
    const c = needText(code, 'code');
    const params = await getJson(`${base}/CodeSystem/$lookup?${new URLSearchParams({ system: url, code: c })}`, { ...opts, headers });
    const display = params.parameter?.find((p) => p.name === 'display')?.valueString;
    return { system: url, total: display ? 1 : 0, results: display ? [{ code: c, display }] : [] };
  }
  const q = needText(query, 'query (or code)');
  const vs = await getJson(`${base}/ValueSet/$expand?${new URLSearchParams({ url: `${url}?fhir_vs`, filter: q, count: String(clampCount(count)) })}`, { ...opts, headers });
  const contains = vs.expansion?.contains || [];
  return { system: url, total: vs.expansion?.total ?? contains.length, results: contains.map((c) => ({ code: c.code, display: c.display })) };
}
