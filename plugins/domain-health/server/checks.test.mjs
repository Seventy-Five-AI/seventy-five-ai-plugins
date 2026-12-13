// Run: node --test plugins/domain-health/server/checks.test.mjs
// Offline: DNS answers come from an in-memory fake resolver; TLS and HTTP run against local servers on 127.0.0.1
// with a throwaway self-signed certificate generated at test time (no key material is stored in the repo).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { spawn } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { dnsCheck, httpHeadersCheck, mailAuthCheck, normalizeDomain, tlsCheck } from './checks.mjs';

// ---------- fake resolver ----------
function fakeResolver(zone) {
  const err = (code) => Object.assign(new Error(code), { code });
  const get = (type) => async (name) => {
    const z = zone[name.toLowerCase()];
    if (z === 'TIMEOUT') throw err('ETIMEOUT');
    if (!z) throw err('ENOTFOUND');
    if (!z[type]) throw err('ENODATA');
    return z[type];
  };
  return { resolve4: get('A'), resolve6: get('AAAA'), resolveCname: get('CNAME'), resolveMx: get('MX'), resolveCaa: get('CAA'), resolveTxt: get('TXT') };
}
const sev = (r, s, check) => r.findings.filter((f) => f.severity === s && (!check || f.check === check)).map((f) => f.message);

test('normalizeDomain accepts hostnames and rejects URLs, IPs, ports and single labels', () => {
  assert.equal(normalizeDomain(' Example.COM. '), 'example.com');
  assert.equal(normalizeDomain('bücher.example'), 'xn--bcher-kva.example');
  for (const bad of ['https://example.com', 'example.com/path', 'example.com:443', '192.0.2.1', 'localhost', '', '-bad.example'])
    assert.throws(() => normalizeDomain(bad), /not a domain name/, bad);
});

// ---------- DNS ----------
test('dns_check: dangling CNAME into a hosted service, CAA from parent, null MX', async () => {
  const resolver = fakeResolver({
    'old.dh-test.example': { CNAME: ['gone-app.herokuapp.com'] },
    'dh-test.example': { A: ['192.0.2.10'], CAA: [{ critical: 0, issue: 'ca.example' }], MX: [{ priority: 0, exchange: '' }] },
  });
  const r = await dnsCheck('old.dh-test.example', { resolver });
  assert.equal(r.cname.target, 'gone-app.herokuapp.com');
  assert.equal(r.cname.provider, 'herokuapp.com');
  assert.equal(r.cname.targetResolves, false);
  assert.match(sev(r, 'high', 'dangling-cname')[0], /does not exist \(NXDOMAIN\).*herokuapp\.com/);
  assert.equal(r.records.CAA.at, 'dh-test.example');
  assert.deepEqual(r.records.CAA.records, ['0 issue "ca.example"']);

  const apex = await dnsCheck('dh-test.example', { resolver });
  assert.ok(sev(apex, 'info', 'mx').some((m) => /Null MX/.test(m)));
  assert.ok(sev(apex, 'info', 'dns').some((m) => /No AAAA/.test(m)));
});

test('dns_check: NXDOMAIN, missing CAA and resolver errors', async () => {
  const r = await dnsCheck('nothing.dh-test.example', { resolver: fakeResolver({}) });
  assert.ok(sev(r, 'high', 'dns').some((m) => /NXDOMAIN/.test(m)));
  assert.ok(sev(r, 'low', 'caa').some((m) => /any certificate authority/.test(m)));
  const t = await dnsCheck('slow.dh-test.example', { resolver: fakeResolver({ 'slow.dh-test.example': 'TIMEOUT' }) });
  assert.ok(sev(t, 'medium', 'dns').some((m) => /ETIMEOUT/.test(m)));
});

test('dns_check: CNAME to a live hosted target is info only', async () => {
  const r = await dnsCheck('docs.dh-test.example', { resolver: fakeResolver({
    'docs.dh-test.example': { CNAME: ['dh-test.github.io'], A: ['192.0.2.20'] },
    'dh-test.github.io': { A: ['192.0.2.20'] },
  }) });
  assert.equal(sev(r, 'high').length, 0);
  assert.ok(sev(r, 'info', 'dangling-cname').some((m) => /github\.io/.test(m)));
});

// ---------- SPF ----------
const spfZone = (rec, extra = {}) => ({ 'mail.dh-test.example': { TXT: [[rec]], A: ['192.0.2.30'] }, ...extra });

test('SPF: a clean record counts lookups and raises nothing high', async () => {
  const resolver = fakeResolver(spfZone('v=spf1 ip4:192.0.2.0/24 include:_spf.esp.example mx -all', {
    '_spf.esp.example': { TXT: [['v=spf1 ip6:2001:db8::/32 ', '-all']] },
  }));
  resolver.resolveMx = async () => [{ priority: 10, exchange: 'mx.dh-test.example' }];
  const r = await mailAuthCheck('mail.dh-test.example', { resolver });
  assert.equal(r.spf.dnsLookups, 2);
  assert.equal(r.spf.voidLookups, 0);
  assert.equal(sev(r, 'high', 'spf').length, 0);
});

test('SPF: more than 10 lookups is a permerror', async () => {
  const zone = spfZone('v=spf1 include:i1.esp.example include:i2.esp.example include:i3.esp.example -all');
  for (let i = 1; i <= 3; i++) zone[`i${i}.esp.example`] = { TXT: [['v=spf1 a:h1.esp.example a:h2.esp.example a:h3.esp.example ~all']] };
  for (let i = 1; i <= 3; i++) zone[`h${i}.esp.example`] = { A: ['192.0.2.40'] };
  const r = await mailAuthCheck('mail.dh-test.example', { resolver: fakeResolver(zone) });
  assert.equal(r.spf.dnsLookups, 12);
  assert.ok(sev(r, 'high', 'spf').some((m) => /12 DNS-lookup terms; the limit is 10/.test(m)));
});

test('SPF: +all, bad terms, missing include, ptr, void lookups, terms after all, two records', async () => {
  const zone = spfZone('v=spf1 ptr ip4:300.1.1.1 bogus:x include:missing.esp.example a:void1.example a:void2.example +all mx', {
    'mail.dh-test.example': { TXT: [['v=spf1 ptr ip4:300.1.1.1 bogus:x include:missing.esp.example a:void1.example a:void2.example +all mx'], ['v=spf1 -all']] },
  });
  const r = await mailAuthCheck('mail.dh-test.example', { resolver: fakeResolver(zone) });
  const high = sev(r, 'high', 'spf').join('\n');
  for (const re of [/2 SPF records/, /every server/, /300\.1\.1\.1/, /bogus:x/, /include:missing\.esp\.example has no SPF/, /3 void lookups/]) assert.match(high, re);
  assert.ok(sev(r, 'medium', 'spf').some((m) => /ptr/.test(m)));
  assert.ok(sev(r, 'low', 'spf').some((m) => /"mx" comes after "all"/.test(m)));
});

test('SPF: no record, and a record with no all', async () => {
  const none = await mailAuthCheck('mail.dh-test.example', { resolver: fakeResolver({ 'mail.dh-test.example': { TXT: [['some-verification=abc']] } }) });
  assert.ok(sev(none, 'high', 'spf').some((m) => /No SPF record/.test(m)));
  const noAll = await mailAuthCheck('mail.dh-test.example', { resolver: fakeResolver(spfZone('v=spf1 ip4:192.0.2.1')) });
  assert.ok(sev(noAll, 'medium', 'spf').some((m) => /neutral/.test(m)));
});

// ---------- DKIM ----------
test('DKIM: key size, revoked key, missing selector, v= not first', async () => {
  const p1024 = generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const p2048 = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const resolver = fakeResolver({
    'small._domainkey.mail.dh-test.example': { TXT: [[`v=DKIM1; k=rsa; p=${p1024.slice(0, 100)}`, p1024.slice(100)]] },
    'big._domainkey.mail.dh-test.example': { TXT: [[`v=DKIM1; k=rsa; t=y; p=${p2048}`]] },
    'old._domainkey.mail.dh-test.example': { TXT: [['v=DKIM1; p=']] },
    'order._domainkey.mail.dh-test.example': { TXT: [[`k=rsa; v=DKIM1; p=${p2048}`]] },
  });
  const r = await mailAuthCheck('mail.dh-test.example', { resolver, dkimSelectors: ['small', 'big', 'old', 'order', 'nope'] });
  const by = Object.fromEntries(r.dkim.map((d) => [d.selector, d]));
  assert.equal(by.small.bits, 1024);
  assert.equal(by.big.bits, 2048);
  assert.equal(by.big.testing, true);
  assert.equal(by.old.revoked, true);
  assert.equal(by.nope.found, false);
  assert.ok(sev(r, 'low', 'dkim').some((m) => /1024-bit/.test(m)));
  assert.ok(sev(r, 'medium', 'dkim').some((m) => /order\._domainkey.*first tag/.test(m)));
  assert.ok(sev(r, 'high', 'dkim').some((m) => /No DKIM key at nope\._domainkey/.test(m)));
});

// ---------- DMARC ----------
test('DMARC: p=none, pct, unauthorized external rua, authorized external rua', async () => {
  const resolver = fakeResolver({
    '_dmarc.mail.dh-test.example': { TXT: [['v=DMARC1; p=none; pct=50; rua=mailto:agg@reports.example,mailto:dm@ok-reports.example; adkim=x']] },
    'mail.dh-test.example._report._dmarc.ok-reports.example': { TXT: [['v=DMARC1']] },
  });
  const r = await mailAuthCheck('mail.dh-test.example', { resolver });
  assert.equal(r.dmarc.policy, 'none');
  assert.ok(sev(r, 'medium', 'dmarc').some((m) => /monitoring only/.test(m)));
  assert.ok(sev(r, 'medium', 'dmarc').some((m) => /adkim=x/.test(m)));
  assert.ok(sev(r, 'low', 'dmarc').some((m) => /pct=50.*RFC 9989/.test(m)));
  const dests = Object.fromEntries(r.dmarc.reportDestinations.map((d) => [d.host, d]));
  assert.equal(dests['reports.example'].authorized, false);
  assert.equal(dests['ok-reports.example'].authorized, true);
  assert.ok(sev(r, 'medium', 'dmarc').some((m) => /reports\.example, which publishes no/.test(m)));
});

test('DMARC: inherited from the organizational domain, missing, and duplicate records', async () => {
  const inh = await mailAuthCheck('sub.dh-test.example', { resolver: fakeResolver({ '_dmarc.dh-test.example': { TXT: [['v=DMARC1; p=reject; rua=mailto:d@dh-test.example']] } }) });
  assert.equal(inh.dmarc.inherited, true);
  assert.equal(inh.dmarc.policy, 'reject');
  assert.equal(sev(inh, 'high', 'dmarc').length, 0);
  const none = await mailAuthCheck('dh-test.example', { resolver: fakeResolver({}) });
  assert.ok(sev(none, 'high', 'dmarc').some((m) => /No DMARC record/.test(m)));
  const dup = await mailAuthCheck('dh-test.example', { resolver: fakeResolver({ '_dmarc.dh-test.example': { TXT: [['v=DMARC1; p=reject'], ['v=DMARC1; p=none']] } }) });
  assert.ok(sev(dup, 'high', 'dmarc').some((m) => /2 DMARC records/.test(m)));
});

// ---------- local TLS / HTTP servers ----------
function der(tag, ...parts) {
  const body = Buffer.concat(parts);
  const n = body.length;
  const len = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  return Buffer.concat([Buffer.from([tag, ...len]), body]);
}
function oid(s) {
  const [a, b, ...rest] = s.split('.').map(Number);
  const out = [40 * a + b];
  for (let v of rest) { const st = [v & 127]; while ((v >>= 7)) st.unshift((v & 127) | 128); out.push(...st); }
  return der(0x06, Buffer.from(out));
}
const seq = (...p) => der(0x30, ...p);
const dn = (cn) => seq(der(0x31, seq(oid('2.5.4.3'), der(0x0c, Buffer.from(cn)))));
const utc = (ms) => der(0x17, Buffer.from(`${new Date(ms).toISOString().replace(/[-:T]/g, '').slice(2, 14)}Z`));

// Self-signed ECDSA P-256 certificate built with node:crypto only.
function makeCert(cn, sans, days) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const alg = seq(oid('1.2.840.10045.4.3.2'));
  const now = Date.now();
  const tbs = seq(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, Buffer.concat([Buffer.from([1]), randomBytes(8)])),
    alg, dn(cn), seq(utc(now - 86_400_000), utc(now + days * 86_400_000)), dn(cn),
    publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, seq(seq(oid('2.5.29.17'), der(0x04, seq(...sans.map((s) => der(0x82, Buffer.from(s)))))))),
  );
  const cert = seq(tbs, alg, der(0x03, Buffer.concat([Buffer.from([0]), sign('sha256', tbs, privateKey)])));
  return {
    cert: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`,
    key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
}

const lookup = (hostname, opts, cb) => (opts?.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4));
const listen = (srv) => new Promise((res) => srv.listen(0, '127.0.0.1', () => res(srv.address().port)));
let pki, tlsSrv, httpSrv, httpsPort, httpPort;

before(async () => {
  pki = makeCert('dh.test', ['dh.test', 'good.test', 'bad.test'], 20);
  tlsSrv = https.createServer({ key: pki.key, cert: pki.cert }, (req, res) => {
    if (req.headers.host.startsWith('good.test')) {
      res.writeHead(200, {
        'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
        'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
        'x-content-type-options': 'nosniff',
      });
    } else {
      res.writeHead(200, { 'strict-transport-security': 'max-age=300; preload', 'content-security-policy-report-only': "default-src 'self'", 'x-frame-options': 'ALLOW-FROM https://other.example' });
    }
    res.end('ok');
  });
  httpsPort = await listen(tlsSrv);
  httpSrv = http.createServer((req, res) => {
    if (req.headers.host.startsWith('good.test')) res.writeHead(301, { location: `https://good.test:${httpsPort}/` }).end();
    else res.writeHead(200).end('plain');
  });
  httpPort = await listen(httpSrv);
});
after(() => { tlsSrv?.close(); httpSrv?.close(); });

test('tls_check: untrusted self-signed cert, expiry window, SAN coverage, protocol', async () => {
  const r = await tlsCheck('dh.test', { port: httpsPort, lookup });
  assert.equal(r.trusted, false);
  assert.match(r.trustError, /SELF_SIGNED/);
  assert.equal(r.certificate.coversHost, true);
  assert.ok(r.certificate.daysLeft >= 19 && r.certificate.daysLeft <= 20, String(r.certificate.daysLeft));
  assert.equal(r.certificate.key, 'EC prime256v1');
  assert.equal(r.protocol, 'TLSv1.3');
  assert.equal(r.chain.length, 1);
  assert.ok(sev(r, 'medium', 'tls').some((m) => /expires in (19|20) days/.test(m)));

  const trusted = await tlsCheck('dh.test', { port: httpsPort, lookup, ca: pki.cert });
  assert.equal(trusted.trusted, true);
  assert.equal(sev(trusted, 'high').length, 0);

  const wrong = await tlsCheck('other.test', { port: httpsPort, lookup, ca: pki.cert });
  assert.equal(wrong.certificate.coversHost, false);
  assert.ok(sev(wrong, 'high', 'tls').some((m) => /does not cover other\.test/.test(m)));
});

test('tls_check: connection refused and bad port are errors', async () => {
  const closed = http.createServer();
  const port = await listen(closed);
  closed.close();
  await assert.rejects(tlsCheck('dh.test', { port, lookup, timeoutMs: 2000 }), /handshake with dh\.test/);
  assert.throws(() => tlsCheck('dh.test', { port: 70000 }), /1-65535/);
});

test('http_headers_check: good host redirects and sends every header', async () => {
  const r = await httpHeadersCheck('good.test', { lookup, ca: pki.cert, httpPort, httpsPort });
  assert.equal(r.redirect.toHttps, true);
  assert.equal(r.https.status, 200);
  assert.deepEqual(r.hsts, { value: 'max-age=31536000; includeSubDomains; preload', maxAge: 31536000, includeSubDomains: true, preload: true });
  assert.equal(r.framing.frameAncestors, "'none'");
  assert.deepEqual(r.findings, []);
});

test('http_headers_check: weak host gets each gap reported', async () => {
  const r = await httpHeadersCheck('bad.test', { lookup, ca: pki.cert, httpPort, httpsPort });
  const all = r.findings.map((f) => `${f.severity} ${f.check}: ${f.message}`).join('\n');
  for (const re of [/high redirect: .*without redirecting/, /low hsts: HSTS max-age is 300/, /low hsts: preload is set/, /low csp: .*report-only/,
    /low framing: .*ALLOW-FROM/, /medium framing: Neither/, /low xcto/]) assert.match(all, re);
});

test('http_headers_check: untrusted certificate fails the HTTPS request', async () => {
  const r = await httpHeadersCheck('good.test', { lookup, httpPort, httpsPort, timeoutMs: 3000 });
  assert.ok(sev(r, 'high', 'https').some((m) => /SELF_SIGNED|self.signed/i.test(m)));
});

// ---------- MCP stdio ----------
test('MCP stdio round trip: initialize, tools/list, a refused input', async () => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
  const replies = [];
  let buf = '';
  const done = new Promise((resolve) => child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { replies.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); }
    if (replies.length === 4) resolve();
  }));
  const msgs = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'dns_check', arguments: { domain: 'http://192.0.2.1/' } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope', arguments: {} } },
  ];
  for (const m of msgs) child.stdin.write(`${JSON.stringify(m)}\n`);
  await done;
  child.kill();
  const byId = Object.fromEntries(replies.map((r) => [r.id, r]));
  assert.equal(byId[1].result.serverInfo.name, 'domain-health');
  assert.deepEqual(byId[2].result.tools.map((t) => t.name), ['dns_check', 'mail_auth_check', 'tls_check', 'http_headers_check']);
  assert.equal(byId[3].result.isError, true);
  assert.match(byId[3].result.content[0].text, /not a domain name/);
  assert.equal(byId[4].error.code, -32602);
});
