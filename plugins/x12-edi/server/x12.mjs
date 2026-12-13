// X12 005010 parsing, loop grouping, plain-English explanation and envelope checks. No dependencies.
// Loop IDs, segment IDs, element positions and code values come from public CMS companion guides;
// every description here is our own wording, not implementation guide (TR3) text.

// ---------- tokenizing ----------

export function readDelimiters(text) {
  const start = text.indexOf('ISA');
  if (start < 0) throw new Error('no ISA segment found: an X12 interchange starts with ISA');
  const s = text.slice(start);
  const element = s[3];
  if (!element || /[A-Za-z0-9\s]/.test(element)) throw new Error('cannot read the element separator (the character right after "ISA")');
  // ISA has 16 elements; ISA16 is one character and the segment terminator follows it.
  let pos = 0;
  for (let n = 0; n < 16; n++) {
    pos = s.indexOf(element, pos + 1);
    if (pos < 0) throw new Error('ISA segment is cut short: fewer than 16 elements');
  }
  const component = s[pos + 1];
  const segment = s[pos + 2];
  if (!component || !segment) throw new Error('ISA segment is cut short: no ISA16 or segment terminator');
  const isa = s.slice(0, pos + 2).split(element);
  const version = isa[12] || '';
  // ISA11 is the repetition separator from 00501 on; before that it was the standards ID "U".
  const repetition = version >= '00501' && isa[11] && !/[A-Za-z0-9]/.test(isa[11]) ? isa[11] : null;
  return { element, component, repetition, segment, start, isaLength: pos + 3, isaVersion: version };
}

export function tokenize(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('empty input: pass the X12 text');
  const d = readDelimiters(text.replace(/^﻿/, ''));
  const body = text.replace(/^﻿/, '').slice(d.start);
  const segments = [];
  for (const chunk of body.split(d.segment)) {
    const raw = chunk.replace(/^[\r\n]+|[\r\n]+$/g, '');
    if (!raw.trim()) continue;
    const el = raw.split(d.element);
    segments.push({ id: el[0].trim(), el, raw, n: segments.length + 1 });
  }
  return { delimiters: d, segments };
}

// ---------- transaction types and loop rules ----------

const VERSIONS = {
  '270': '005010X279A1', '271': '005010X279A1', '276': '005010X212', '277': '005010X212',
  '278': '005010X217', '835': '005010X221A1', '837P': '005010X222A1', '837I': '005010X223A2',
};
const GS01 = { '270': 'HS', '271': 'HB', '276': 'HR', '277': 'HN', '278': 'HI', '835': 'HP', '837': 'HC' };
const TITLES = {
  '270': 'eligibility inquiry', '271': 'eligibility response', '276': 'claim status request',
  '277': 'claim status response', '278': 'services review (prior authorization / referral)',
  '835': 'claim payment and remittance advice', '837P': 'professional claim', '837I': 'institutional claim',
};

export function transactionType(st01, st03 = '', gs08 = '') {
  if (st01 !== '837') return st01;
  const ref = st03 || gs08;
  if (ref.includes('X222')) return '837P';
  if (ref.includes('X223')) return '837I';
  if (ref.includes('X224')) return '837D';
  return '837';
}

// HL03 level code -> [loop, label], per transaction family
const HL = {
  elig: { 20: ['2000A', 'information source'], 21: ['2000B', 'information receiver'], 22: ['2000C', 'subscriber'], 23: ['2000D', 'dependent'] },
  status: { 20: ['2000A', 'information source'], 21: ['2000B', 'information receiver'], 19: ['2000C', 'provider of service'], 22: ['2000D', 'subscriber'], 23: ['2000E', 'dependent'] },
  review: { 20: ['2000A', 'utilization management organization'], 21: ['2000B', 'requester'], 22: ['2000C', 'subscriber'], 23: ['2000D', 'dependent'], EV: ['2000E', 'patient event'], SS: ['2000F', 'service'] },
  claim: { 20: ['2000A', 'billing provider'], 22: ['2000B', 'subscriber'], 23: ['2000C', 'patient'] },
};

// [segment, qualifier (element 1) or null, loop (null = segment closes child loops), label, parent loops]
const R = (seg, q, loop, label, parents) => ({ seg, q, loop, label, parents: [].concat(parents) });

const eligRules = (resp) => [
  R('NM1', null, '2100A', 'information source name', '2000A'),
  R('NM1', null, '2100B', 'information receiver name', '2000B'),
  R('NM1', null, '2120C', 'benefit related entity', '2110C'),
  R('NM1', null, '2120D', 'benefit related entity', '2110D'),
  R('NM1', null, '2100C', 'subscriber name', '2000C'),
  R('NM1', null, '2100D', 'dependent name', '2000D'),
  R(resp ? 'EB' : 'EQ', null, '2110C', resp ? 'subscriber benefit' : 'subscriber inquiry', '2100C'),
  R(resp ? 'EB' : 'EQ', null, '2110D', resp ? 'dependent benefit' : 'dependent inquiry', '2100D'),
  ...(resp ? [
    R('III', null, '2115C', 'benefit additional information', '2110C'),
    R('III', null, '2115D', 'benefit additional information', '2110D'),
    R('LS', null, null, '', ['2110C', '2110D']),
    R('LE', null, null, '', ['2110C', '2110D']),
  ] : []),
];

const statusRules = (resp) => {
  const svc = resp ? '22' : '21';
  return [
    ...['A', 'B', 'C', 'D', 'E'].map((x) => R('NM1', null, `2100${x}`, { A: 'payer name', B: 'information receiver name', C: 'provider name', D: 'subscriber name', E: 'dependent name' }[x], `2000${x}`)),
    ...(resp ? [R('TRN', null, '2200B', 'information receiver trace', '2000B'), R('TRN', null, '2200C', 'provider trace', '2000C')] : []),
    R('TRN', null, '2200D', 'claim status tracking', '2000D'),
    R('TRN', null, '2200E', 'claim status tracking', '2000E'),
    R('SVC', null, `2${svc}0D`, 'service line', '2200D'),
    R('SVC', null, `2${svc}0E`, 'service line', '2200E'),
  ];
};

const reviewRules = [
  R('NM1', null, '2010A', 'UMO name', '2000A'),
  R('NM1', null, '2010B', 'requester name', '2000B'),
  R('NM1', null, '2010C', 'subscriber name', '2000C'),
  R('NM1', null, '2010D', 'dependent name', '2000D'),
  ...['45', 'FS', 'ND', 'PW', 'R3'].map((q) => R('NM1', q, '2010EB', 'patient event transport location', '2000E')),
  R('NM1', 'X3', '2010EC', 'other UMO', '2000E'),
  R('NM1', null, '2010EA', 'patient event provider', '2000E'),
  R('NM1', null, '2010F', 'service provider', '2000F'),
];

const remitRules = [
  R('N1', 'PR', '1000A', 'payer', 'header'),
  R('N1', 'PE', '1000B', 'payee', 'header'),
  R('LX', null, '2000', 'claim group (header number)', 'header'),
  R('CLP', null, '2100', 'claim payment', ['2000', 'header']),
  R('SVC', null, '2110', 'service line payment', '2100'),
  R('PLB', null, null, '', 'header'),
];

const nm1 = (codes, parent) => Object.entries(codes).map(([q, [loop, label]]) => R('NM1', q, loop, label, parent));
const claimCommon = [
  ...nm1({ 41: ['1000A', 'submitter'], 40: ['1000B', 'receiver'] }, 'header'),
  ...nm1({ 85: ['2010AA', 'billing provider'], 87: ['2010AB', 'pay-to address'], PE: ['2010AC', 'pay-to plan'] }, '2000A'),
  ...nm1({ IL: ['2010BA', 'subscriber'], PR: ['2010BB', 'payer'] }, '2000B'),
  ...nm1({ QC: ['2010CA', 'patient'] }, '2000C'),
  R('CLM', null, '2300', 'claim', ['2000C', '2000B']),
  R('SBR', null, '2320', 'other subscriber (other payer)', '2300'),
  R('LX', null, '2400', 'service line', '2300'),
  R('LIN', null, '2410', 'drug identification', '2400'),
  R('SVD', null, '2430', 'line adjudication by a prior payer', '2400'),
];
const profRules = [
  ...claimCommon,
  ...nm1({ DN: ['2310A', 'referring provider'], 82: ['2310B', 'rendering provider'], 77: ['2310C', 'service facility'], DQ: ['2310D', 'supervising provider'], PW: ['2310E', 'ambulance pick-up'], 45: ['2310F', 'ambulance drop-off'] }, '2300'),
  ...nm1({ IL: ['2330A', 'other subscriber'], PR: ['2330B', 'other payer'], DN: ['2330C', 'other payer referring provider'], 82: ['2330D', 'other payer rendering provider'], 77: ['2330E', 'other payer service facility'], DQ: ['2330F', 'other payer supervising provider'], 85: ['2330G', 'other payer billing provider'] }, '2320'),
  ...nm1({ 82: ['2420A', 'rendering provider'], QB: ['2420B', 'purchased service provider'], 77: ['2420C', 'service facility'], DQ: ['2420D', 'supervising provider'], DK: ['2420E', 'ordering provider'], DN: ['2420F', 'referring provider'], PW: ['2420G', 'ambulance pick-up'], 45: ['2420H', 'ambulance drop-off'] }, '2400'),
  R('LQ', null, '2440', 'form identification', '2400'),
];
const instRules = [
  ...claimCommon,
  ...nm1({ 71: ['2310A', 'attending provider'], 72: ['2310B', 'operating physician'], ZZ: ['2310C', 'other operating physician'], 82: ['2310D', 'rendering provider'], 77: ['2310E', 'service facility'], DN: ['2310F', 'referring provider'] }, '2300'),
  ...nm1({ IL: ['2330A', 'other subscriber'], PR: ['2330B', 'other payer'], 71: ['2330C', 'other payer attending provider'], 72: ['2330D', 'other payer operating physician'], ZZ: ['2330E', 'other payer other operating physician'], 77: ['2330F', 'other payer service facility'], 82: ['2330G', 'other payer rendering provider'], DN: ['2330H', 'other payer referring provider'], 85: ['2330I', 'other payer billing provider'] }, '2320'),
  ...nm1({ 72: ['2420A', 'operating physician'], ZZ: ['2420B', 'other operating physician'], 82: ['2420C', 'rendering provider'], DN: ['2420D', 'referring provider'] }, '2400'),
];

const PROFILES = {
  '270': { hl: HL.elig, rules: eligRules(false) },
  '271': { hl: HL.elig, rules: eligRules(true) },
  '276': { hl: HL.status, rules: statusRules(false) },
  '277': { hl: HL.status, rules: statusRules(true) },
  '278': { hl: HL.review, rules: reviewRules },
  '835': { hl: {}, rules: remitRules },
  '837P': { hl: HL.claim, rules: profRules },
  '837I': { hl: HL.claim, rules: instRules },
};
export const SUPPORTED = Object.keys(PROFILES);

// Group one transaction's segments (ST..SE) into a loop tree.
export function buildLoops(type, segs) {
  const prof = PROFILES[type];
  const root = { loop: 'header', label: 'transaction header', segments: [], loops: [] };
  const warnings = [];
  if (!prof) {
    warnings.push(`transaction ${type} is not one this tool groups into loops; segments are listed flat`);
    root.segments = segs.map((s) => s.raw);
    return { tree: root, warnings };
  }
  let stack = [root];
  const node = (loop, label, seg) => ({ loop, label, segments: [seg.raw], loops: [] });
  for (const seg of segs) {
    if (seg.id === 'SE') { root.trailer = seg.raw; stack = [root]; continue; }
    if (seg.id === 'HL') {
      const [loop, label] = prof.hl[seg.el[3]] || ['2000?', `HL level code ${seg.el[3] || '(missing)'}`];
      if (!prof.hl[seg.el[3]]) warnings.push(`segment ${seg.n}: HL level code "${seg.el[3] || ''}" is not expected in a ${type}`);
      const parentId = seg.el[2] || '';
      while (stack.length > 1 && !(parentId && stack.at(-1).hl === parentId)) stack.pop();
      if (parentId && stack.length === 1) warnings.push(`segment ${seg.n}: HL parent ${parentId} not found among open levels`);
      const n = { ...node(loop, label, seg), hl: seg.el[1] };
      stack.at(-1).loops.push(n);
      stack.push(n);
      continue;
    }
    let placed = false;
    for (let d = stack.length - 1; d >= 0 && !placed; d--) {
      const rule = prof.rules.find((r) => r.seg === seg.id && (r.q === null || r.q === seg.el[1]) && r.parents.includes(stack[d].loop));
      if (!rule) continue;
      stack.length = d + 1;
      if (rule.loop) {
        const n = node(rule.loop, rule.label, seg);
        stack[d].loops.push(n);
        stack.push(n);
      } else stack[d].segments.push(seg.raw);
      placed = true;
    }
    if (!placed) stack.at(-1).segments.push(seg.raw);
  }
  return { tree: root, warnings };
}

// ---------- envelopes ----------

// Walk ISA/GS/ST envelopes. Returns the structure plus envelope problems found on the way.
export function readEnvelopes(text) {
  const { delimiters, segments } = tokenize(text);
  const interchanges = [];
  const issues = [];
  const issue = (level, seg, code, message) => issues.push({ level, segment: seg?.n ?? null, code, message });
  let ic = null; let gp = null; let tx = null;
  for (const seg of segments) {
    const e = seg.el;
    switch (seg.id) {
      case 'ISA':
        if (ic) issue('error', seg, 'ISA_NOT_CLOSED', `ISA ${ic.control} has no IEA before the next ISA`);
        ic = { control: e[13], seg, sender: `${e[5]}:${(e[6] || '').trim()}`, receiver: `${e[7]}:${(e[8] || '').trim()}`, date: e[9], time: e[10], version: e[12], usage: e[15], groups: [] };
        interchanges.push(ic); gp = null; tx = null;
        break;
      case 'GS':
        if (!ic) { issue('error', seg, 'GS_OUTSIDE_ISA', 'GS appears outside an interchange (no open ISA)'); break; }
        if (gp) issue('error', seg, 'GS_NOT_CLOSED', `group ${gp.control} has no GE before the next GS`);
        gp = { functionalId: e[1], sender: e[2], receiver: e[3], date: e[4], control: e[6], version: e[8], seg, transactions: [] };
        ic.groups.push(gp); tx = null;
        break;
      case 'ST':
        if (!gp) { issue('error', seg, 'ST_OUTSIDE_GS', 'ST appears outside a functional group (no open GS)'); break; }
        if (tx) issue('error', seg, 'ST_NOT_CLOSED', `transaction ${tx.control} has no SE before the next ST`);
        tx = { id: e[1], control: e[2], reference: e[3] || '', seg, segs: [seg] };
        tx.type = transactionType(tx.id, tx.reference, gp.version);
        gp.transactions.push(tx);
        break;
      case 'SE':
        if (!tx) { issue('error', seg, 'SE_WITHOUT_ST', 'SE appears without an open ST'); break; }
        tx.segs.push(seg); tx.se = seg; tx = null;
        break;
      case 'GE':
        if (!gp) { issue('error', seg, 'GE_WITHOUT_GS', 'GE appears without an open GS'); break; }
        if (tx) { issue('error', tx.seg, 'SE_MISSING', `transaction ${tx.control} has no SE`); tx = null; }
        gp.ge = seg; gp = null;
        break;
      case 'IEA':
        if (!ic) { issue('error', seg, 'IEA_WITHOUT_ISA', 'IEA appears without an open ISA'); break; }
        if (gp) { issue('error', gp.seg, 'GE_MISSING', `group ${gp.control} has no GE`); gp = null; }
        ic.iea = seg; ic = null;
        break;
      default:
        if (tx) tx.segs.push(seg);
        else issue('error', seg, 'OUTSIDE_TRANSACTION', `${seg.id} sits outside any ST/SE transaction`);
    }
  }
  if (tx) issue('error', tx.seg, 'SE_MISSING', `transaction ${tx.control} has no SE`);
  if (gp) issue('error', gp.seg, 'GE_MISSING', `group ${gp.control} has no GE`);
  if (ic) issue('error', ic.seg, 'IEA_MISSING', `interchange ${ic.control} has no IEA`);
  return { delimiters, segments, interchanges, issues };
}

// ---------- tools ----------

export function x12Parse(text, { includeLoops = true } = {}) {
  const env = readEnvelopes(text);
  const warnings = env.issues.map((i) => `${i.segment ? `segment ${i.segment}: ` : ''}${i.message}`);
  const d = env.delimiters;
  return {
    delimiters: { element: d.element, component: d.component, repetition: d.repetition, segment: JSON.stringify(d.segment).slice(1, -1) },
    segmentCount: env.segments.length,
    interchanges: env.interchanges.map((ic) => ({
      control: ic.control, sender: ic.sender, receiver: ic.receiver, date: ic.date, time: ic.time, version: ic.version,
      usage: ic.usage === 'P' ? 'P (production)' : ic.usage === 'T' ? 'T (test)' : ic.usage,
      groups: ic.groups.map((g) => ({
        functionalId: g.functionalId, control: g.control, version: g.version, sender: g.sender, receiver: g.receiver,
        transactions: g.transactions.map((t) => {
          const out = { type: t.type, title: TITLES[t.type] || 'not a supported transaction', control: t.control, reference: t.reference, segments: t.segs.length };
          if (includeLoops) {
            const { tree, warnings: w } = buildLoops(t.type, t.segs);
            out.loops = tree;
            for (const x of w) warnings.push(`transaction ${t.control}: ${x}`);
          }
          return out;
        }),
      })),
    })),
    warnings,
  };
}

export function x12Check(text) {
  const env = readEnvelopes(text);
  const issues = [...env.issues];
  const add = (level, seg, code, message) => issues.push({ level, segment: seg?.n ?? null, code, message });
  const d = env.delimiters;
  if (d.isaLength !== 106) add('warning', env.segments[0], 'ISA_LENGTH', `ISA is ${d.isaLength} characters including its terminator; the fixed length is 106 (check padding of ISA fields)`);
  let txCount = 0;
  for (const ic of env.interchanges) {
    const e = ic.seg.el;
    if (e.length !== 17) add('error', ic.seg, 'ISA_ELEMENTS', `ISA has ${e.length - 1} elements; it needs exactly 16`);
    if (!/^\d{9}$/.test(ic.control || '')) add('error', ic.seg, 'ISA13_FORMAT', `ISA13 control number "${ic.control}" must be 9 digits`);
    if (ic.version !== '00501') add('warning', ic.seg, 'ISA12_VERSION', `ISA12 is "${ic.version}"; this tool is written for 00501`);
    if (!['T', 'P'].includes(ic.usage)) add('error', ic.seg, 'ISA15_USAGE', `ISA15 usage indicator "${ic.usage}" must be T or P`);
    if (ic.iea) {
      const [, n, ctl] = ic.iea.el;
      if (ctl !== ic.control) add('error', ic.iea, 'IEA02_MISMATCH', `IEA02 "${ctl}" does not match ISA13 "${ic.control}"`);
      if (Number(n) !== ic.groups.length) add('error', ic.iea, 'IEA01_COUNT', `IEA01 says ${n} functional group(s); found ${ic.groups.length}`);
    }
    const gsSeen = new Set();
    for (const g of ic.groups) {
      if (gsSeen.has(g.control)) add('warning', g.seg, 'GS06_DUPLICATE', `group control number ${g.control} repeats within interchange ${ic.control}`);
      gsSeen.add(g.control);
      if (!/^\d{1,9}$/.test(g.control || '')) add('error', g.seg, 'GS06_FORMAT', `GS06 "${g.control}" must be 1 to 9 digits`);
      if (g.ge) {
        const [, n, ctl] = g.ge.el;
        if (ctl !== g.control) add('error', g.ge, 'GE02_MISMATCH', `GE02 "${ctl}" does not match GS06 "${g.control}"`);
        if (Number(n) !== g.transactions.length) add('error', g.ge, 'GE01_COUNT', `GE01 says ${n} transaction set(s); found ${g.transactions.length}`);
      }
      const stSeen = new Set();
      for (const t of g.transactions) {
        txCount++;
        if (stSeen.has(t.control)) add('warning', t.seg, 'ST02_DUPLICATE', `transaction control number ${t.control} repeats within group ${g.control}`);
        stSeen.add(t.control);
        if (!/^\d{4,9}$/.test(t.control || '')) add('error', t.seg, 'ST02_FORMAT', `ST02 "${t.control}" must be 4 to 9 digits`);
        const fam = t.id;
        if (GS01[fam] && g.functionalId !== GS01[fam]) add('error', g.seg, 'GS01_MISMATCH', `GS01 "${g.functionalId}" does not fit a ${fam}; expected ${GS01[fam]}`);
        if (t.reference && g.version && t.reference !== g.version) add('warning', t.seg, 'ST03_GS08', `ST03 "${t.reference}" differs from GS08 "${g.version}"`);
        const expected = VERSIONS[t.type];
        if (expected && (t.reference || g.version) !== expected) add('warning', t.seg, 'VERSION', `${t.type} is expected with ${expected}; found "${t.reference || g.version}"`);
        if (!PROFILES[t.type]) add('warning', t.seg, 'UNSUPPORTED', `${t.type} is not one of ${SUPPORTED.join(', ')}; only envelope checks ran`);
        if (t.se) {
          const [, n, ctl] = t.se.el;
          if (ctl !== t.control) add('error', t.se, 'SE02_MISMATCH', `SE02 "${ctl}" does not match ST02 "${t.control}"`);
          if (Number(n) !== t.segs.length) add('error', t.se, 'SE01_COUNT', `SE01 says ${n} segments; ST through SE holds ${t.segs.length}`);
        }
        checkHl(t, add);
      }
    }
  }
  const errors = issues.filter((i) => i.level === 'error');
  return {
    valid: errors.length === 0,
    summary: { interchanges: env.interchanges.length, groups: env.interchanges.reduce((a, i) => a + i.groups.length, 0), transactions: txCount, segments: env.segments.length, errors: errors.length, warnings: issues.length - errors.length },
    issues: issues.sort((a, b) => (a.segment ?? 0) - (b.segment ?? 0)),
  };
}

function checkHl(t, add) {
  const hls = t.segs.filter((s) => s.id === 'HL');
  const ids = new Set();
  hls.forEach((s, i) => {
    const [, id, parent, , child] = s.el;
    if (Number(id) !== i + 1) add('error', s, 'HL01_SEQUENCE', `HL01 is "${id}"; HL IDs run 1, 2, 3... so this should be ${i + 1}`);
    if (parent && !ids.has(parent)) add('error', s, 'HL02_PARENT', `HL02 parent "${parent}" is not an earlier HL01`);
    ids.add(id);
    if (child !== undefined && child !== '') {
      const hasChild = hls.some((h) => h.el[2] === id);
      if (child === '1' && !hasChild) add('warning', s, 'HL04_CHILD', `HL ${id} says it has child levels (HL04=1) but none follow`);
      if (child === '0' && hasChild) add('error', s, 'HL04_CHILD', `HL ${id} says it has no child levels (HL04=0) but HL ${hls.find((h) => h.el[2] === id).el[1]} names it as parent`);
    }
  });
}

// ---------- plain-English explanation ----------

const ENTITY = {
  '03': 'dependent', 36: 'employer', 40: 'receiver', 41: 'submitter', 45: 'drop-off location', 71: 'attending provider',
  72: 'operating physician', 74: 'corrected insured', 77: 'service facility', 80: 'hospital', 82: 'rendering provider',
  85: 'billing provider', 87: 'pay-to provider', '1P': 'provider', '2B': 'third-party administrator', DK: 'ordering provider',
  DN: 'referring provider', DQ: 'supervising provider', FA: 'facility', FS: 'final scheduled destination', GP: 'gateway provider',
  IL: 'subscriber (insured)', ND: 'next destination', P3: 'primary care provider', PE: 'payee', PR: 'payer', PW: 'pick-up location',
  QB: 'purchased service provider', QC: 'patient', R3: 'next scheduled destination', SJ: 'service provider', TT: 'crossover payer',
  X3: 'utilization management organization', ZZ: 'other operating physician',
};
const ID_QUAL = { XX: 'NPI', MI: 'member ID', PI: 'payer ID', FI: 'tax ID', '24': 'EIN', '34': 'SSN', '46': 'ETIN', SV: 'provider number', II: 'health ID' };
const DATE_QUAL = {
  '096': 'discharge', '009': 'processed', '036': 'expiration', '050': 'received', 150: 'service period start', 151: 'service period end',
  232: 'statement period start', 233: 'statement period end', 291: 'plan', 307: 'eligibility', 346: 'plan begin', 347: 'plan end',
  356: 'eligibility begin', 357: 'eligibility end', 431: 'onset', 434: 'statement dates', 435: 'admission', 454: 'initial treatment',
  405: 'production', 472: 'service', 573: 'date claim paid',
};
const CLP_STATUS = { 1: 'processed as primary', 2: 'processed as secondary', 3: 'processed as tertiary', 4: 'denied', 19: 'processed as primary, forwarded to another payer', 20: 'processed as secondary, forwarded', 21: 'processed as tertiary, forwarded', 22: 'reversal of an earlier payment', 23: 'not our claim, forwarded', 25: 'predetermination pricing only, no payment' };
const CAS_GROUP = { CO: 'contractual obligation (provider write-off)', PR: 'patient responsibility', OA: 'other adjustment', PI: 'payer-initiated reduction' };
const EB_INFO = { 1: 'active coverage', 6: 'inactive', A: 'co-insurance', B: 'co-payment', C: 'deductible', F: 'limitation', G: 'out-of-pocket (stop loss)', I: 'non-covered', R: 'other or additional payer', L: 'primary care provider', X: 'health care facility', V: 'cannot process', W: 'other source of data', N: 'services restricted to this provider', D: 'benefit description', E: 'exclusions', '2': 'active, full risk capitation', '3': 'active, services capitated', '4': 'active, services capitated to a PCP', '5': 'active, pending investigation', '7': 'inactive, pending eligibility update', '8': 'inactive, pending investigation', '9': 'active, partial risk' };
const STC_CAT = { A0: 'forwarded', A1: 'received (acknowledged)', A2: 'accepted into adjudication', A3: 'returned as unprocessable', A4: 'not found', A6: 'rejected for missing information', A7: 'rejected for invalid information', A8: 'rejected for relational field errors', E0: 'response not possible, system status', F0: 'finalized', F1: 'finalized, paid', F2: 'finalized, denied', F3: 'finalized, revised', F4: 'finalized, adjudication complete with no payment', P0: 'pending, adjudication or details', P1: 'pending, in process', P2: 'pending, payer review', P3: 'pending, provider requested information', P4: 'pending, patient requested information', P5: 'pending, payer administrative hold', R0: 'request for additional information, general', R1: 'request for additional information, entity', R3: 'request for additional information, claim or line' };
const FREQ = { 1: 'original', 7: 'replacement', 8: 'void' };

const SEG = {
  ST: 'Transaction start', SE: 'Transaction end', BHT: 'Transaction purpose and reference', HL: 'Hierarchy level', NM1: 'Party name',
  N3: 'Street address', N4: 'City, state, ZIP', REF: 'Reference number', PER: 'Contact', DMG: 'Demographics (birth date, sex)',
  DTP: 'Date', SBR: 'Subscriber and plan', PAT: 'Patient relationship', CLM: 'Claim', HI: 'Diagnosis or code list', LX: 'Line number',
  SV1: 'Professional service', SV2: 'Institutional service line', PRV: 'Provider specialty (taxonomy)', BPR: 'Payment',
  TRN: 'Trace number', CLP: 'Claim payment', CAS: 'Adjustment', SVC: 'Service line', AMT: 'Amount', QTY: 'Quantity',
  PLB: 'Provider-level adjustment', N1: 'Party', EQ: 'Eligibility question', EB: 'Benefit', STC: 'Status', UM: 'Review request',
  HCR: 'Review decision', AAA: 'Request rejected', MSG: 'Free-text message', INS: 'Insured relationship', CUR: 'Currency',
  DTM: 'Date/time', LIN: 'Drug ID', CTP: 'Drug quantity and price', SVD: 'Prior payer line payment', LQ: 'Form', FRM: 'Form answer',
  III: 'Additional benefit information', LS: 'Loop start', LE: 'Loop end', HSD: 'Delivery pattern', CL1: 'Institutional claim codes',
  OI: 'Other insurance', MOA: 'Outpatient adjudication', MIA: 'Inpatient adjudication', NTE: 'Note', K3: 'File information', PWK: 'Attachment',
  CR6: 'Home health information', CN1: 'Contract', PS1: 'Purchased service', MEA: 'Measurement', CRC: 'Condition indicator', TOO: 'Tooth',
};

const money = (v) => (v === undefined || v === '' ? '' : `$${Number(v).toFixed(2)}`);
const date8 = (v) => (/^\d{8}$/.test(v || '') ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : v);
const fmtDate = (fmt, v) => (fmt === 'RD8' && v?.includes('-') ? v.split('-').map(date8).join(' to ') : date8(v));

function describe(seg, d) {
  const e = seg.el;
  const c = (v) => (v || '').split(d.component);
  const named = (code) => ENTITY[code] ? `${ENTITY[code]} (${code})` : code;
  switch (seg.id) {
    case 'ST': return `${TITLES[transactionType(e[1], e[3])] || e[1]} ${e[1]}, control ${e[2]}${e[3] ? `, guide ${e[3]}` : ''}`;
    case 'SE': return `${e[1]} segments, control ${e[2]}`;
    case 'BHT': return `reference ${e[3]}, created ${date8(e[4])}${e[2] ? `, purpose code ${e[2]}` : ''}`;
    case 'HL': return `level ${e[1]}${e[2] ? ` under level ${e[2]}` : ''}, code ${e[3]}${e[4] === '1' ? ', has child levels' : ''}`;
    case 'NM1': {
      const name = e[2] === '1' ? [e[4], e[3]].filter(Boolean).join(' ') : e[3];
      return `${named(e[1])}: ${name || '(no name)'}${e[9] ? `, ${ID_QUAL[e[8]] || e[8]} ${e[9]}` : ''}`;
    }
    case 'N1': return `${named(e[1])}: ${e[2] || ''}${e[4] ? `, ${ID_QUAL[e[3]] || e[3]} ${e[4]}` : ''}`;
    case 'N3': return [e[1], e[2]].filter(Boolean).join(', ');
    case 'N4': return [e[1], e[2], e[3]].filter(Boolean).join(' ');
    case 'DMG': return `born ${date8(e[2])}${e[3] ? `, sex ${e[3]}` : ''}`;
    case 'DTP': return `${DATE_QUAL[e[1]] || `qualifier ${e[1]}`} date: ${fmtDate(e[2], e[3])}`;
    case 'DTM': return `${DATE_QUAL[e[1]] || `qualifier ${e[1]}`} date: ${date8(e[2])}`;
    case 'REF': return `${e[1]} ${e[2]}`;
    case 'SBR': return `payer responsibility ${({ P: 'primary', S: 'secondary', T: 'tertiary' })[e[1]] || e[1]}${e[2] === '18' ? ', subscriber is the patient' : ''}${e[3] ? `, group ${e[3]}` : ''}${e[9] ? `, claim filing indicator ${e[9]}` : ''}`;
    case 'CLM': {
      const pos = c(e[5]);
      return `claim ${e[1]} for ${money(e[2])}${pos[0] ? `, ${pos[1] === 'A' ? 'facility type' : 'place of service'} ${pos[0]}` : ''}${pos[2] ? `, ${FREQ[pos[2]] || `frequency ${pos[2]}`}` : ''}`;
    }
    case 'HI': return e.slice(1).filter(Boolean).map((x) => { const [q, code] = c(x); return `${q} ${code}`; }).join('; ');
    case 'LX': return `line ${e[1]}`;
    case 'SV1': { const p = c(e[1]); return `procedure ${p[1]}${p.slice(2).filter(Boolean).length ? ` modifiers ${p.slice(2).filter(Boolean).join(',')}` : ''}, ${money(e[2])}, ${e[4]} ${e[3] === 'UN' ? 'unit(s)' : e[3] || ''}`; }
    case 'SV2': { const p = c(e[2]); return `revenue code ${e[1]}${p[1] ? `, procedure ${p[1]}` : ''}, ${money(e[3])}, ${e[5]} ${e[4] === 'UN' ? 'unit(s)' : e[4] || ''}`; }
    case 'BPR': return `${money(e[2])} by ${e[4] || '?'} (${e[1] === 'I' ? 'remittance with payment' : e[1] === 'H' ? 'notification only' : `handling ${e[1]}`}), effective ${date8(e[16])}`;
    case 'TRN': return `trace ${e[2]}${e[3] ? ` from ${e[3]}` : ''}`;
    case 'CLP': return `claim ${e[1]}: ${CLP_STATUS[e[2]] || `status ${e[2]}`}; charged ${money(e[3])}, paid ${money(e[4])}${e[5] ? `, patient owes ${money(e[5])}` : ''}${e[7] ? `, payer claim number ${e[7]}` : ''}`;
    case 'CAS': {
      const parts = [];
      for (let i = 2; i < e.length; i += 3) if (e[i]) parts.push(`reason ${e[i]} ${money(e[i + 1])}`);
      return `${CAS_GROUP[e[1]] || e[1]}: ${parts.join('; ')}`;
    }
    case 'SVC': { const p = c(e[1]); return `procedure ${p[1]}${e[2] ? `, charged ${money(e[2])}` : ''}${e[3] ? `, paid ${money(e[3])}` : ''}`; }
    case 'PLB': return `provider ${e[1]}, period ending ${date8(e[2])}: ${c(e[3])[0]} ${money(e[4])}`;
    case 'AMT': return `${e[1]} ${money(e[2])}`;
    case 'EQ': return `asks about service type(s) ${(e[1] || '').split(d.repetition || '^').join(', ')}`;
    case 'EB': return `${EB_INFO[e[1]] || `code ${e[1]}`}${e[3] ? `, service type(s) ${(e[3] || '').split(d.repetition || '^').join(', ')}` : ''}${e[5] ? `, plan ${e[5]}` : ''}${e[7] ? `, ${money(e[7])}` : ''}${e[8] ? `, ${Number(e[8]) * 100}%` : ''}`;
    case 'STC': { const s = c(e[1]); return `${STC_CAT[s[0]] || s[0]} (status ${s[1] || '?'}) as of ${date8(e[2])}${e[4] ? `, charge ${money(e[4])}` : ''}${e[5] ? `, paid ${money(e[5])}` : ''}`; }
    case 'UM': return `request category ${e[1]}, certification type ${e[2]}${e[3] ? `, service type ${e[3]}` : ''}`;
    case 'HCR': return `action code ${e[1]}${e[2] ? `, authorization ${e[2]}` : ''}`;
    case 'AAA': return `valid request ${e[1]}, reject reason ${e[3]}, follow-up ${e[4]}`;
    case 'PRV': return `${e[1]} taxonomy ${e[3]}`;
    case 'PAT': return `relationship code ${e[1]}`;
    case 'PER': return `${e[2] || ''} ${[e[3], e[4]].filter(Boolean).join(' ')}`.trim();
    default: return e.slice(1).filter(Boolean).join(' | ');
  }
}

const PII = new Set(['NM1', 'N3', 'DMG']);

export function x12Explain(text, { transaction, maxSegments = 400 } = {}) {
  const env = readEnvelopes(text);
  const d = env.delimiters;
  const lines = [];
  let shown = 0; let index = 0;
  for (const ic of env.interchanges) {
    lines.push(`Interchange ${ic.control} from ${ic.sender} to ${ic.receiver}, ${date8(`20${ic.date}`)} ${ic.time}, ${ic.usage === 'P' ? 'PRODUCTION data' : ic.usage === 'T' ? 'test data' : `usage ${ic.usage}`}, version ${ic.version}`);
    for (const g of ic.groups) {
      lines.push(`  Group ${g.control} (${g.functionalId}), guide ${g.version}, ${g.transactions.length} transaction(s)`);
      for (const t of g.transactions) {
        index++;
        if (transaction && transaction !== t.control && transaction !== index) continue;
        lines.push(`  Transaction ${t.control}: ${t.type} ${TITLES[t.type] || ''}`.trimEnd());
        const { tree } = buildLoops(t.type, t.segs);
        const byRaw = new Map(t.segs.map((s) => [s.raw, s]));
        const walk = (node, depth) => {
          const pad = '  '.repeat(depth + 2);
          if (node.loop !== 'header') lines.push(`${pad}Loop ${node.loop}: ${node.label}`);
          for (const raw of node.segments) {
            if (shown++ >= maxSegments) continue;
            const s = byRaw.get(raw) || tokenizeOne(raw, d);
            lines.push(`${pad}  ${s.id}  ${SEG[s.id] || 'Segment'}: ${describe(s, d)}`);
          }
          for (const child of node.loops) walk(child, depth + 1);
        };
        walk(tree, 0);
        if (tree.trailer) lines.push(`      SE  ${SEG.SE}: ${describe(byRaw.get(tree.trailer) || tokenizeOne(tree.trailer, d), d)}`);
      }
    }
  }
  if (shown > maxSegments) lines.push(`... ${shown - maxSegments} more segment(s) not shown; pass maxSegments or a transaction control number`);
  const hasPii = env.segments.some((s) => PII.has(s.id));
  return { text: lines.join('\n'), containsPersonData: hasPii, note: 'Descriptions are this tool\'s own summaries. For the authoritative rules, see the X12 implementation guide and your trading partner\'s companion guide.' };
}

function tokenizeOne(raw, d) {
  const el = raw.split(d.element);
  return { id: el[0], el, raw };
}
