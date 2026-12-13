// Run: node --test plugins/x12-edi/server   (offline; every sample is synthetic)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readDelimiters, x12Check, x12Explain, x12Parse } from './x12.mjs';

// Normalize to LF: a Windows checkout with autocrlf gives CRLF, which the parser accepts but the edits below assume LF.
const sample = (name) => readFileSync(fileURLToPath(new URL(`../samples/${name}.x12`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const SAMPLES = ['270', '271', '276', '277', '278', '835', '837p', '837i'];

// Flatten a loop tree into "loop<NM1/N1 qualifier>" paths for compact assertions.
function loopIds(tree) {
  const out = [];
  const walk = (n, path) => {
    for (const c of n.loops) { const p = `${path}/${c.loop}`; out.push(p); walk(c, p); }
  };
  walk(tree, '');
  return out;
}
const firstTx = (text) => x12Parse(text).interchanges[0].groups[0].transactions[0];

test('every sample passes x12_check with no issues', () => {
  for (const s of SAMPLES) {
    const r = x12Check(sample(s));
    assert.deepEqual(r.issues, [], `${s}: ${JSON.stringify(r.issues)}`);
    assert.equal(r.valid, true);
    assert.equal(r.summary.transactions, 1);
  }
});

test('delimiters come from the ISA, not assumptions', () => {
  const d = readDelimiters(sample('837p'));
  assert.deepEqual([d.element, d.component, d.repetition, d.segment, d.isaLength], ['*', ':', '^', '~', 106]);
  // Same 270 with | elements, > components, ! repetition and newline terminators
  const alt = sample('270').replace(/~\n/g, '\n').replaceAll('*', '|').replace('|^|00501|', '|!|00501|').replace('|T|:', '|T|>');
  const r = x12Parse(alt);
  assert.deepEqual(r.delimiters, { element: '|', component: '>', repetition: '!', segment: '\\n' });
  assert.equal(r.interchanges[0].groups[0].transactions[0].type, '270');
  assert.equal(x12Check(alt).valid, true);
  // 00401 used ISA11 as a standards ID ("U"), so there is no repetition separator
  assert.equal(readDelimiters(sample('270').replace('*^*00501*', '*U*00401*')).repetition, null);
  assert.throws(() => readDelimiters('GS*HC*X'), /no ISA/);
  assert.throws(() => readDelimiters('ISA*00*'), /cut short/);
});

test('837P loops: submitter, billing provider, subscriber, claim, rendering, other payer, lines', () => {
  const tx = firstTx(sample('837p'));
  assert.equal(tx.type, '837P');
  assert.deepEqual(loopIds(tx.loops), [
    '/1000A', '/1000B', '/2000A', '/2000A/2010AA', '/2000A/2000B', '/2000A/2000B/2010BA', '/2000A/2000B/2010BB',
    '/2000A/2000B/2300', '/2000A/2000B/2300/2310B', '/2000A/2000B/2300/2320', '/2000A/2000B/2300/2320/2330A',
    '/2000A/2000B/2300/2320/2330B', '/2000A/2000B/2300/2400', '/2000A/2000B/2300/2400',
  ]);
  const claim = tx.loops.loops[2].loops[1].loops[2];
  assert.match(claim.segments[0], /^CLM\*HTESTCLM1/);
  assert.ok(claim.segments.includes('HI*ABK:Z23'));
  assert.equal(claim.loops.at(-1).segments.length, 3); // LX, SV1, DTP
});

test('837I loops: patient level under subscriber, attending provider', () => {
  const ids = loopIds(firstTx(sample('837i')).loops);
  assert.ok(ids.includes('/2000A/2000B/2000C/2010CA'));
  assert.ok(ids.includes('/2000A/2000B/2000C/2300/2310A'));
  assert.ok(ids.includes('/2000A/2000B/2000C/2300/2400'));
});

test('835 loops: payer, payee, header number, claim, service lines; PLB returns to the summary', () => {
  const tx = firstTx(sample('835'));
  assert.deepEqual(loopIds(tx.loops), ['/1000A', '/1000B', '/2000', '/2000/2100', '/2000/2100/2110', '/2000/2100/2110']);
  const withPlb = sample('835').replace('AMT*B6*50~', 'AMT*B6*50~\nPLB*9000000001*20261231*WO:HTEST1*-5~').replace('SE*27*', 'SE*28*');
  assert.equal(x12Check(withPlb).valid, true);
  const t2 = firstTx(withPlb);
  assert.ok(t2.loops.segments.some((s) => s.startsWith('PLB')));
});

test('270/271, 276/277 and 278 loops', () => {
  assert.ok(loopIds(firstTx(sample('270')).loops).includes('/2000A/2000B/2000C/2100C/2110C'));
  const l271 = loopIds(firstTx(sample('271')).loops);
  assert.equal(l271.filter((x) => x.endsWith('/2110C')).length, 4);
  assert.ok(l271.includes('/2000A/2000B/2000C/2100C/2110C/2120C'));
  assert.ok(loopIds(firstTx(sample('276')).loops).includes('/2000A/2000B/2000C/2000D/2200D/2210D'));
  assert.ok(loopIds(firstTx(sample('277')).loops).includes('/2000A/2000B/2000C/2000D/2200D/2220D'));
  const l278 = loopIds(firstTx(sample('278')).loops);
  assert.ok(l278.includes('/2000A/2000B/2000C/2000E/2010EA'));
  assert.ok(l278.includes('/2000A/2000B/2000C/2000E/2000F'));
});

test('x12_check catches count and control-number problems', () => {
  const codes = (t) => x12Check(t).issues.map((i) => i.code);
  const s = sample('837p');
  assert.deepEqual(codes(s.replace(/SE\*\d+\*0001/, 'SE*5*0001')), ['SE01_COUNT']);
  assert.deepEqual(codes(s.replace(/SE\*(\d+)\*0001/, 'SE*$1*0002')), ['SE02_MISMATCH']);
  assert.deepEqual(codes(s.replace('GE*1*7', 'GE*2*7')), ['GE01_COUNT']);
  assert.deepEqual(codes(s.replace('GE*1*7', 'GE*1*8')), ['GE02_MISMATCH']);
  assert.deepEqual(codes(s.replace('IEA*1*000000007', 'IEA*1*000000099')), ['IEA02_MISMATCH']);
  assert.deepEqual(codes(s.replace('IEA*1*', 'IEA*3*')), ['IEA01_COUNT']);
  assert.deepEqual(codes(s.replace(/SE\*\d+\*0001~\n/, '')), ['SE_MISSING']);
  assert.deepEqual(codes(s.replace(/IEA\*.*~\n/, '')), ['IEA_MISSING']);
  assert.deepEqual(codes(s.replace('HL*2*1*22*0', 'HL*2*9*22*0')), ['HL04_CHILD', 'HL02_PARENT']); // HL 1 also loses its child
  assert.deepEqual(codes(s.replace('HL*2*1*22*0', 'HL*3*1*22*0')), ['HL01_SEQUENCE']);
  assert.deepEqual(codes(s.replace('GS*HC*', 'GS*HP*')), ['GS01_MISMATCH']);
  assert.deepEqual(codes(s.replace('*T*:~', '*X*:~')), ['ISA15_USAGE']);
  assert.ok(codes(s.replace('HTESTSUBMIT    *', 'HTESTSUBMIT*')).includes('ISA_LENGTH'));
  assert.equal(x12Check(s.replace(/SE\*\d+\*0001/, 'SE*5*0001')).valid, false);
});

test('two transactions in one group: GE01 counts both, explain can pick one', () => {
  const s = sample('276');
  const st = s.slice(s.indexOf('ST*'), s.indexOf('GE*'));
  const two = s.replace('GE*1*', `${st.replaceAll('*0001', '*0002')}GE*2*`);
  assert.equal(x12Check(two).valid, true);
  assert.equal(x12Check(two.replace('GE*2*', 'GE*1*')).issues[0].code, 'GE01_COUNT');
  const one = x12Explain(two, { transaction: '0002' }).text;
  assert.match(one, /Transaction 0002/);
  assert.doesNotMatch(one, /Transaction 0001/);
});

test('x12_explain walks the transaction in plain words', () => {
  const r = x12Explain(sample('835'));
  assert.match(r.text, /Loop 2100: claim payment/);
  assert.match(r.text, /claim HTESTCLM1: processed as primary; charged \$150\.00, paid \$80\.00, patient owes \$15\.00/);
  assert.match(r.text, /contractual obligation .*reason 45 \$5\.00/);
  assert.equal(r.containsPersonData, true);
  assert.match(x12Explain(sample('837p')).text, /claim HTESTCLM1 for \$150\.00, place of service 11, original/);
  assert.match(x12Explain(sample('271')).text, /active coverage, service type\(s\) 30, plan HTEST GOLD PLAN/);
  assert.match(x12Explain(sample('277')).text, /finalized, paid \(status 65\)/);
  assert.match(x12Explain(sample('837p'), { maxSegments: 3 }).text, /more segment\(s\) not shown/);
});

test('unsupported transaction sets still get envelopes and a flat list', () => {
  const s = sample('270').replace('ST*270*', 'ST*999*');
  const tx = firstTx(s);
  assert.equal(tx.loops.loops.length, 0);
  assert.ok(x12Check(s).issues.some((i) => i.code === 'UNSUPPORTED'));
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
    assert.equal(init.result.serverInfo.name, 'x12-edi');
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const list = await call(2, 'tools/list', {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ['x12_parse', 'x12_explain', 'x12_check']);
    const chk = await call(3, 'tools/call', { name: 'x12_check', arguments: { path: fileURLToPath(new URL('../samples/835.x12', import.meta.url)) } });
    assert.equal(JSON.parse(chk.result.content[0].text).valid, true);
    const exp = await call(4, 'tools/call', { name: 'x12_explain', arguments: { text: sample('278') } });
    assert.match(exp.result.content[0].text, /Loop 2000F: service/);
    const bad = await call(5, 'tools/call', { name: 'x12_parse', arguments: { text: 'not x12' } });
    assert.equal(bad.result.isError, true);
    const unknown = await call(6, 'nope', {});
    assert.equal(unknown.error.code, -32601);
  } finally {
    child.kill();
  }
});
