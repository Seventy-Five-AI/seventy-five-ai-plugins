// Read-only domain checks: DNS, mail authentication (SPF, DKIM, DMARC), TLS and HTTP security headers.
// Node 18+ standard library only. Every network call has a timeout.
import { promises as dnsp } from 'node:dns';
import { createPublicKey } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { domainToASCII } from 'node:url';

const SEV = ['high', 'medium', 'low', 'info'];
const sortFindings = (f) => f.sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity));
const finder = (list) => (severity, check, message) => list.push({ severity, check, message });

export function defaultResolver() {
  return new dnsp.Resolver({ timeout: 3000, tries: 2 });
}

// Trust boundary: only plain hostnames (no URLs, IP literals, ports or single labels).
export function normalizeDomain(input) {
  const raw = String(input ?? '').trim().replace(/\.$/, '');
  const d = domainToASCII(raw).toLowerCase();
  // domainToASCII parses like a URL host and drops anything after "/" or ":", so check the raw text too.
  const ok = !/[\s/\\:@?#[\]%]/.test(raw) && /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(d) && !/\.\d+$/.test(d);
  if (!ok) throw new Error(`"${raw}" is not a domain name. Give a hostname such as example.com (no scheme, path, port or IP address).`);
  return d;
}

const EMPTY = new Set(['ENODATA', 'ENOTFOUND']);
async function q(resolver, method, name) {
  try {
    return { records: await resolver[method](name) };
  } catch (e) {
    if (EMPTY.has(e.code)) return { records: [], code: e.code };
    return { records: [], error: e.code || e.message };
  }
}

const txt = (r) => r.records.map((chunks) => (Array.isArray(chunks) ? chunks.join('') : String(chunks)));

// shortcut: suffix list of hosted services where a left-behind CNAME is a known takeover pattern; not exhaustive.
const HOSTED = ['amazonaws.com', 'cloudfront.net', 'elasticbeanstalk.com', 'azurewebsites.net', 'cloudapp.net', 'cloudapp.azure.com',
  'trafficmanager.net', 'blob.core.windows.net', 'azureedge.net', 'herokuapp.com', 'herokudns.com', 'github.io', 'netlify.app',
  'vercel.app', 'pages.dev', 'fastly.net', 'pantheonsite.io', 'ghost.io', 'myshopify.com', 'surge.sh', 'readthedocs.io', 'zendesk.com'];

function fmtCaa(r) {
  const [tag] = Object.keys(r).filter((k) => k !== 'critical');
  return `${r.critical || 0} ${tag} "${r[tag]}"`;
}

export async function dnsCheck(input, { resolver = defaultResolver() } = {}) {
  const domain = normalizeDomain(input);
  const findings = [];
  const find = finder(findings);
  const [a, aaaa, cname, mx] = await Promise.all(['resolve4', 'resolve6', 'resolveCname', 'resolveMx'].map((m) => q(resolver, m, domain)));
  const errors = {};
  for (const [k, r] of Object.entries({ A: a, AAAA: aaaa, CNAME: cname, MX: mx })) if (r.error) errors[k] = r.error;
  for (const [k, e] of Object.entries(errors)) find('medium', 'dns', `${k} lookup failed: ${e}`);

  const exists = !(a.code === 'ENOTFOUND' && aaaa.code === 'ENOTFOUND' && mx.code === 'ENOTFOUND' && cname.code === 'ENOTFOUND');
  if (!exists) find('high', 'dns', `${domain} does not exist in DNS (NXDOMAIN).`);
  else if (!a.records.length && !aaaa.records.length && !errors.A && !errors.AAAA) find('info', 'dns', 'No A or AAAA records: the name does not resolve to an address.');
  if (a.records.length && !aaaa.records.length && !errors.AAAA) find('info', 'dns', 'No AAAA record (no IPv6).');

  let cnameInfo = null;
  if (cname.records.length) {
    const target = String(cname.records[0]).toLowerCase().replace(/\.$/, '');
    const [ta, taaaa] = await Promise.all([q(resolver, 'resolve4', target), q(resolver, 'resolve6', target)]);
    const provider = HOSTED.find((s) => target === s || target.endsWith(`.${s}`)) || null;
    const nx = ta.code === 'ENOTFOUND' && taaaa.code === 'ENOTFOUND';
    const noAddr = !ta.records.length && !taaaa.records.length && !ta.error && !taaaa.error;
    cnameInfo = { target, provider, targetResolves: !noAddr && !nx };
    if (nx) find('high', 'dangling-cname', `CNAME points to ${target}, which does not exist (NXDOMAIN).${provider ? ` It is on ${provider}: anyone who claims that name there can serve content as ${domain}.` : ''} Remove the record or reclaim the target.`);
    else if (noAddr) find('medium', 'dangling-cname', `CNAME target ${target} has no A or AAAA records.`);
    else if (provider) find('info', 'dangling-cname', `CNAME points to a hosted service (${provider}). Some services answer DNS even for unclaimed names, so confirm the resource is still yours (check the HTTP response for a "no such site" page).`);
  }

  const mxRecords = mx.records.map((r) => ({ priority: r.priority, exchange: r.exchange }));
  if (mxRecords.length === 1 && mxRecords[0].priority === 0 && ['', '.'].includes(mxRecords[0].exchange)) find('info', 'mx', 'Null MX (RFC 7505): the domain accepts no mail.');
  else if (!mxRecords.length && !errors.MX && exists) find('info', 'mx', 'No MX records: mail is delivered to the A/AAAA address, if any.');

  // CAA applies from the closest ancestor that has a CAA set (RFC 8659 section 3).
  const caa = { at: null, records: [] };
  const labels = domain.split('.');
  for (let i = 0; i < labels.length - 1; i++) {
    const name = labels.slice(i).join('.');
    const r = await q(resolver, 'resolveCaa', name);
    if (r.error) { caa.error = r.error; find('low', 'caa', `CAA lookup for ${name} failed: ${r.error}`); break; }
    if (r.records.length) { caa.at = name; caa.records = r.records.map(fmtCaa); break; }
  }
  if (!caa.error && !caa.at) find('low', 'caa', 'No CAA records: any certificate authority may issue for this name.');
  else if (caa.at && !caa.records.some((r) => / iodef /.test(r))) find('info', 'caa', `CAA set at ${caa.at}; no iodef contact for refused-issuance reports.`);

  return {
    domain,
    records: { A: a.records, AAAA: aaaa.records, CNAME: cname.records, MX: mxRecords, CAA: caa },
    cname: cnameInfo,
    findings: sortFindings(findings),
  };
}

// ---------- mail authentication ----------

const MECHS = new Set(['all', 'include', 'a', 'mx', 'ptr', 'ip4', 'ip6', 'exists']);
const LOOKUP_CAP = 20; // stop walking once well past the limit of 10, to bound queries

async function walkSpf(resolver, name, st, ancestors) {
  const node = { domain: name };
  const r = await q(resolver, 'resolveTxt', name);
  if (r.error) { node.error = r.error; st.find('medium', 'spf', `TXT lookup for ${name} failed: ${r.error}`); return node; }
  const recs = txt(r).filter((t) => /^v=spf1( |$)/i.test(t));
  if (!recs.length) { node.missing = true; node.void = !r.records.length; return node; }
  if (recs.length > 1) st.find('high', 'spf', `${name} publishes ${recs.length} SPF records; receivers return permerror (RFC 7208 section 4.5). Merge them into one.`);
  node.record = recs[0];
  node.children = [];
  const terms = recs[0].split(/ +/).slice(1).filter(Boolean);
  let allAt = -1;
  let redirect = null;

  const count = () => { st.lookups++; return st.lookups <= LOOKUP_CAP; };
  const voidIf = (empty) => { if (empty) st.voids++; };

  for (let i = 0; i < terms.length; i++) {
    const term = terms[i];
    const mod = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(term);
    if (mod) {
      const key = mod[1].toLowerCase();
      if (key === 'redirect') redirect = mod[2];
      continue; // exp= and unknown modifiers are allowed
    }
    const m = /^([+\-~?]?)([a-z0-9]+)(?::([^/]+))?(\/.*)?$/i.exec(term);
    const mech = m?.[2].toLowerCase();
    if (!m || !MECHS.has(mech)) { st.find('high', 'spf', `${name}: "${term}" is not a valid SPF term (permerror).`); continue; }
    const [, qual, , arg, cidr] = m;
    if (allAt >= 0) { st.find('low', 'spf', `${name}: "${term}" comes after "all" and is never evaluated.`); continue; }
    const target = arg || name;
    const macro = target.includes('%');
    switch (mech) {
      case 'all':
        allAt = i;
        if (qual === '' || qual === '+') st.find('high', 'spf', `${name}: "${term}" authorizes every server on the internet to send as this domain.`);
        else if (qual === '?') st.find('medium', 'spf', `${name}: "?all" is neutral; unlisted senders are not rejected.`);
        break;
      case 'ip4':
      case 'ip6': {
        const bits = cidr ? Number(cidr.slice(1)) : null;
        const okIp = mech === 'ip4' ? net.isIPv4(arg || '') : net.isIPv6(arg || '');
        const max = mech === 'ip4' ? 32 : 128;
        if (!okIp || (bits !== null && !(Number.isInteger(bits) && bits >= 0 && bits <= max))) st.find('high', 'spf', `${name}: "${term}" is not a valid ${mech} address or prefix (permerror).`);
        break;
      }
      case 'include': {
        if (!arg) { st.find('high', 'spf', `${name}: include needs a domain (permerror).`); break; }
        if (!count()) break;
        if (macro) { st.notes.push(`${name}: include:${arg} uses macros; counted but not followed.`); break; }
        if (ancestors.includes(arg.toLowerCase())) { st.find('high', 'spf', `${name}: include:${arg} loops back to itself (permerror).`); break; }
        const child = await walkSpf(resolver, arg.toLowerCase(), st, [...ancestors, name]);
        node.children.push(child);
        if (child.missing) { voidIf(child.void); st.find('high', 'spf', `${name}: include:${arg} has no SPF record (permerror).`); }
        break;
      }
      case 'ptr':
        st.find('medium', 'spf', `${name}: "ptr" is slow and unreliable; RFC 7208 section 5.5 says do not use it.`);
        count();
        break;
      case 'a':
      case 'mx':
      case 'exists': {
        if (!count() || macro) { if (macro) st.notes.push(`${name}: ${term} uses macros; counted but not resolved.`); break; }
        if (mech === 'mx') {
          const r2 = await q(resolver, 'resolveMx', target);
          voidIf(!r2.error && !r2.records.length);
          if (r2.records.length > 10) st.find('high', 'spf', `${name}: mx for ${target} has ${r2.records.length} MX hosts; more than 10 address lookups is a permerror (RFC 7208 section 4.6.4).`);
        } else {
          const [r4, r6] = await Promise.all([q(resolver, 'resolve4', target), mech === 'a' ? q(resolver, 'resolve6', target) : { records: [] }]);
          voidIf(!r4.error && !r6.error && !r4.records.length && !r6.records.length);
        }
        break;
      }
    }
  }
  if (redirect && allAt >= 0) st.find('low', 'spf', `${name}: redirect=${redirect} is ignored because the record has "all".`);
  else if (redirect) {
    if (count() && !redirect.includes('%')) {
      const child = await walkSpf(resolver, redirect.toLowerCase(), st, [...ancestors, name]);
      node.children.push(child);
      if (child.missing) { voidIf(child.void); st.find('high', 'spf', `${name}: redirect=${redirect} has no SPF record (permerror).`); }
    }
  } else if (allAt < 0 && ancestors.length === 0) st.find('medium', 'spf', `${name}: no "all" and no redirect, so unlisted senders get "neutral". End the record with "-all" or "~all".`);
  return node;
}

async function spfCheck(resolver, domain, find) {
  const st = { lookups: 0, voids: 0, notes: [], find };
  const tree = await walkSpf(resolver, domain, st, []);
  if (tree.missing) { find('high', 'spf', `No SPF record at ${domain}. Publish one, e.g. "v=spf1 -all" if the domain sends no mail.`); return { record: null }; }
  if (tree.error) return { record: null, error: tree.error };
  if (st.lookups > 10) find('high', 'spf', `SPF needs ${st.lookups > LOOKUP_CAP ? `more than ${LOOKUP_CAP}` : st.lookups} DNS-lookup terms; the limit is 10 (permerror, RFC 7208 section 4.6.4). Flatten or drop includes.`);
  else if (st.lookups >= 8) find('low', 'spf', `SPF uses ${st.lookups} of the 10 allowed DNS-lookup terms; one more provider include could break it.`);
  if (st.voids > 2) find('high', 'spf', `SPF hits ${st.voids} void lookups (names with no records); the limit is 2 (permerror).`);
  return { record: tree.record, dnsLookups: st.lookups, voidLookups: st.voids, tree, notes: st.notes };
}

function rsaBits(p) {
  const key = createPublicKey({ key: Buffer.from(p, 'base64'), format: 'der', type: 'spki' });
  return key.asymmetricKeyDetails?.modulusLength;
}

async function dkimCheck(resolver, domain, selector, find) {
  if (!/^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/i.test(selector)) { find('medium', 'dkim', `"${selector}" is not a valid DKIM selector.`); return { selector, error: 'invalid selector' }; }
  const name = `${selector}._domainkey.${domain}`;
  const r = await q(resolver, 'resolveTxt', name);
  if (r.error) { find('medium', 'dkim', `TXT lookup for ${name} failed: ${r.error}`); return { selector, name, error: r.error }; }
  const recs = txt(r).filter((t) => /^\s*v\s*=\s*DKIM1/i.test(t) || /(^|;)\s*p\s*=/.test(t));
  if (!recs.length) { find('high', 'dkim', `No DKIM key at ${name}. Check the selector (the s= tag of a DKIM-Signature header).`); return { selector, name, found: false }; }
  if (recs.length > 1) find('medium', 'dkim', `${name} has ${recs.length} DKIM records; verifiers may pick either.`);
  const parts = recs[0].split(';').map((s) => s.trim()).filter(Boolean);
  const tags = Object.fromEntries(parts.map((s) => { const i = s.indexOf('='); return [s.slice(0, i).trim().toLowerCase(), s.slice(i + 1).replace(/\s+/g, '')]; }));
  const out = { selector, name, found: true, keyType: tags.k || 'rsa', testing: /(^|:)y(:|$)/.test(tags.t || '') };
  if ('v' in tags && !/^\s*v\s*=/i.test(parts[0])) find('medium', 'dkim', `${name}: v= must be the first tag (RFC 6376 section 3.6.1).`);
  if ('v' in tags && tags.v !== 'DKIM1') find('high', 'dkim', `${name}: v=${tags.v} is not DKIM1.`);
  if (!('p' in tags)) find('high', 'dkim', `${name}: no p= (public key) tag.`);
  else if (tags.p === '') { out.revoked = true; find('info', 'dkim', `${name}: empty p= means this key is revoked.`); }
  else if (out.keyType === 'rsa') {
    try {
      out.bits = rsaBits(tags.p);
      if (out.bits < 1024) find('high', 'dkim', `${name}: ${out.bits}-bit RSA key; RFC 8301 requires at least 1024 bits.`);
      else if (out.bits < 2048) find('low', 'dkim', `${name}: ${out.bits}-bit RSA key; RFC 8301 recommends 2048 bits.`);
    } catch { find('high', 'dkim', `${name}: p= is not a valid RSA public key.`); }
  }
  if (out.testing) find('low', 'dkim', `${name}: t=y (testing mode); verifiers may treat signatures as unsigned.`);
  return out;
}

const parseTags = (rec) => Object.fromEntries(rec.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
  const i = s.indexOf('=');
  return i < 0 ? [s.toLowerCase(), ''] : [s.slice(0, i).trim().toLowerCase(), s.slice(i + 1).trim()];
}));

async function fetchDmarc(resolver, name) {
  const r = await q(resolver, 'resolveTxt', name);
  return { error: r.error, recs: txt(r).filter((t) => /^v\s*=\s*DMARC1\s*(;|$)/.test(t)) };
}

async function dmarcCheck(resolver, domain, find) {
  let at = domain;
  let got = await fetchDmarc(resolver, `_dmarc.${domain}`);
  const labels = domain.split('.');
  // shortcut: falls back to the last two labels; no Public Suffix List or RFC 9989 tree walk, so co.uk-style suffixes are not handled.
  if (!got.error && !got.recs.length && labels.length > 2) {
    const org = labels.slice(-2).join('.');
    const parent = await fetchDmarc(resolver, `_dmarc.${org}`);
    if (parent.recs.length) { got = parent; at = org; }
  }
  if (got.error) { find('medium', 'dmarc', `DMARC lookup failed: ${got.error}`); return { error: got.error }; }
  if (!got.recs.length) { find('high', 'dmarc', `No DMARC record at _dmarc.${domain}. Start with "v=DMARC1; p=none; rua=mailto:dmarc-reports@${domain}" and move to quarantine or reject.`); return { record: null }; }
  if (got.recs.length > 1) { find('high', 'dmarc', `_dmarc.${at} has ${got.recs.length} DMARC records; receivers apply no DMARC policy at all.`); }
  const record = got.recs[0];
  const t = parseTags(record);
  const out = { record, foundAt: `_dmarc.${at}`, inherited: at !== domain, policy: t.p ?? null, subdomainPolicy: t.sp ?? null };
  const POL = ['none', 'quarantine', 'reject'];
  const rua = (t.rua || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ruf = (t.ruf || '').split(',').map((s) => s.trim()).filter(Boolean);

  if (out.inherited) find('info', 'dmarc', `No record at _dmarc.${domain}; the organizational domain's record applies (sp= if set, else p=).`);
  if (!('p' in t)) find('medium', 'dmarc', `No p= tag. Receivers treat the record as p=none only if rua= has a valid address; otherwise DMARC is not applied.`);
  else if (!POL.includes(t.p.toLowerCase())) find('high', 'dmarc', `p=${t.p} is not none, quarantine or reject.`);
  else if (t.p.toLowerCase() === 'none') find('medium', 'dmarc', 'p=none: monitoring only. Spoofed mail is still delivered; move to quarantine, then reject, once reports look clean.');
  for (const k of ['sp', 'np']) if (k in t && !POL.includes(t[k].toLowerCase())) find('medium', 'dmarc', `${k}=${t[k]} is not none, quarantine or reject.`);
  if (t.sp?.toLowerCase() === 'none' && ['quarantine', 'reject'].includes(t.p?.toLowerCase())) find('low', 'dmarc', 'sp=none leaves subdomains unprotected while the domain itself enforces.');
  for (const k of ['adkim', 'aspf']) if (k in t && !['r', 's'].includes(t[k].toLowerCase())) find('medium', 'dmarc', `${k}=${t[k]} must be r or s.`);
  if ('pct' in t) {
    const n = Number(t.pct);
    if (!/^\d+$/.test(t.pct) || n > 100) find('medium', 'dmarc', `pct=${t.pct} must be an integer 0-100.`);
    else if (n < 100) find('low', 'dmarc', `pct=${n}: the policy applies to only part of failing mail. RFC 9989 removed pct, so newer receivers ignore it.`);
  }
  if ('fo' in t && !t.fo.split(':').every((v) => ['0', '1', 'd', 's'].includes(v.trim()))) find('low', 'dmarc', `fo=${t.fo} must be 0, 1, d or s, colon-separated.`);
  if (!rua.length) find(t.p?.toLowerCase() === 'reject' ? 'low' : 'medium', 'dmarc', 'No rua=: you get no aggregate reports, so you cannot see who sends as this domain.');

  out.reportDestinations = [];
  for (const [tag, list] of [['rua', rua], ['ruf', ruf]]) {
    for (const uri of list) {
      const m = /^mailto:[^@\s]+@([^!\s]+)/i.exec(uri);
      if (!m) { find('low', 'dmarc', `${tag} entry "${uri}" is not a mailto: URI; receivers must support only mailto.`); continue; }
      const host = m[1].toLowerCase();
      const dest = { tag, uri, host, external: host !== at && !host.endsWith(`.${at}`) };
      if (dest.external) {
        // RFC 7489 section 7.1: the report receiver must publish <policy-domain>._report._dmarc.<host>.
        const auth = await fetchDmarc(resolver, `${at}._report._dmarc.${host}`);
        dest.authorized = auth.error ? null : auth.recs.length > 0;
        if (dest.authorized === false) find('medium', 'dmarc', `${tag} sends reports to ${host}, which publishes no ${at}._report._dmarc.${host} record; receivers will drop those reports.`);
      }
      out.reportDestinations.push(dest);
    }
  }
  return out;
}

export async function mailAuthCheck(input, { dkimSelectors = [], resolver = defaultResolver() } = {}) {
  const domain = normalizeDomain(input);
  const findings = [];
  const find = finder(findings);
  const selectors = [...new Set((dkimSelectors || []).map((s) => String(s).trim()).filter(Boolean))].slice(0, 20);
  const [spf, dmarc, ...dkim] = await Promise.all([
    spfCheck(resolver, domain, find),
    dmarcCheck(resolver, domain, find),
    ...selectors.map((s) => dkimCheck(resolver, domain, s, find)),
  ]);
  if (!selectors.length) find('info', 'dkim', 'No DKIM selectors given. Selectors cannot be listed from DNS; take them from the s= tag of a DKIM-Signature header in a sent message.');
  return { domain, spf, dkim, dmarc, findings: sortFindings(findings) };
}

// ---------- TLS ----------

const cn = (name) => (name && (name.CN || name.O)) || null;

export function tlsCheck(input, { port = 443, timeoutMs = 8000, lookup, ca, now = Date.now() } = {}) {
  const domain = normalizeDomain(input);
  port = Number(port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`port ${port} is not 1-65535`);
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host: domain, port, servername: domain, rejectUnauthorized: false, lookup, ca, ALPNProtocols: ['h2', 'http/1.1'] });
    sock.setTimeout(timeoutMs, () => sock.destroy(new Error(`TLS connection to ${domain}:${port} timed out after ${timeoutMs} ms`)));
    sock.once('error', (e) => reject(new Error(`TLS handshake with ${domain}:${port} failed: ${e.message}. The server may be down, or offer only protocols or ciphers Node refuses (TLS below 1.2).`)));
    sock.once('secureConnect', () => {
      const findings = [];
      const find = finder(findings);
      const leaf = sock.getPeerCertificate(true);
      const chain = [];
      for (let c = leaf, seen = new Set(); c && c.fingerprint256 && !seen.has(c.fingerprint256); c = c.issuerCertificate) {
        seen.add(c.fingerprint256);
        chain.push({ subject: cn(c.subject), issuer: cn(c.issuer), validFrom: c.valid_from, validTo: c.valid_to, selfSigned: c.issuerCertificate === c || c.fingerprint256 === c.issuerCertificate?.fingerprint256 });
      }
      const daysLeft = Math.floor((Date.parse(leaf.valid_to) - now) / 86_400_000);
      const sanError = tls.checkServerIdentity(domain, leaf);
      const protocol = sock.getProtocol();
      const cipher = sock.getCipher();
      const result = {
        domain, port,
        trusted: sock.authorized,
        trustError: sock.authorized ? null : String(sock.authorizationError),
        protocol, cipher: cipher?.standardName || cipher?.name, alpn: sock.alpnProtocol || null,
        certificate: {
          subject: cn(leaf.subject), issuer: cn(leaf.issuer), san: leaf.subjectaltname || null,
          validFrom: leaf.valid_from, validTo: leaf.valid_to, daysLeft,
          key: leaf.asn1Curve ? `EC ${leaf.asn1Curve}` : leaf.bits ? `RSA ${leaf.bits}` : null,
          coversHost: !sanError,
        },
        chain,
        findings,
      };
      sock.end();
      if (!sock.authorized) {
        const hint = /UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT/.test(result.trustError) ? ' The server is probably not sending its intermediate certificate.' : '';
        find('high', 'tls', `Certificate is not trusted: ${result.trustError}.${hint}`);
      }
      if (daysLeft < 0) find('high', 'tls', `Certificate expired ${-daysLeft} days ago (${leaf.valid_to}).`);
      else if (daysLeft < 14) find('high', 'tls', `Certificate expires in ${daysLeft} days (${leaf.valid_to}).`);
      else if (daysLeft < 30) find('medium', 'tls', `Certificate expires in ${daysLeft} days (${leaf.valid_to}); check that renewal is automated.`);
      if (sanError) find('high', 'tls', `Certificate does not cover ${domain}: ${sanError.message}`);
      if (/^(SSLv3|TLSv1|TLSv1\.1)$/.test(protocol)) find('high', 'tls', `Negotiated ${protocol}; use TLS 1.2 or 1.3.`);
      if (cipher && !/GCM|CHACHA20|CCM/i.test(cipher.name)) find('low', 'tls', `Negotiated cipher ${cipher.name} is not an AEAD cipher.`);
      if (leaf.bits && !leaf.asn1Curve && leaf.bits < 2048) find('medium', 'tls', `RSA key is ${leaf.bits} bits; use 2048 or more.`);
      sortFindings(findings);
      resolve(result);
    });
  });
}

// ---------- HTTP headers ----------

const UA = 'domain-health/0.1 (read-only header check)';

function getOnce(url, { lookup, ca, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(url, { method: 'GET', lookup, ca, agent: false, headers: { 'user-agent': UA, accept: 'text/html,*/*' } }, (res) => {
      res.destroy(); // headers are all we need
      resolve({ status: res.statusCode, headers: res.headers });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`timed out after ${timeoutMs} ms`)));
    req.once('error', reject);
    req.end();
  });
}

async function follow(start, opts, maxHops = 5) {
  const hops = [];
  let url = new URL(start);
  for (let i = 0; i <= maxHops; i++) {
    let res;
    try { res = await getOnce(url, opts); } catch (e) { return { hops, error: `${url.href}: ${e.code || e.message}` }; }
    const loc = res.headers.location;
    hops.push({ url: url.href, status: res.status, location: loc || undefined });
    if (res.status >= 300 && res.status < 400 && loc) {
      const next = new URL(loc, url);
      if (!/^https?:$/.test(next.protocol)) return { hops, final: { ...res, url: url.href } };
      url = next;
      continue;
    }
    return { hops, final: { ...res, url: url.href } };
  }
  return { hops, error: `more than ${maxHops} redirects` };
}

const csp = (v) => Object.fromEntries(String(v || '').split(';').map((s) => s.trim()).filter(Boolean).map((d) => {
  const [name, ...vals] = d.split(/\s+/);
  return [name.toLowerCase(), vals];
}));

export function analyzeHeaders(headers, find) {
  const h = headers || {};
  const out = {};
  const sts = h['strict-transport-security'];
  if (!sts) find('medium', 'hsts', 'No Strict-Transport-Security header: browsers can be downgraded to HTTP on first visit.');
  else {
    const dirs = sts.split(';').map((s) => s.trim().toLowerCase());
    const maxAge = Number(/^max-age="?(\d+)"?$/.exec(dirs.find((d) => d.startsWith('max-age')) || '')?.[1]);
    out.hsts = { value: sts, maxAge: Number.isFinite(maxAge) ? maxAge : null, includeSubDomains: dirs.includes('includesubdomains'), preload: dirs.includes('preload') };
    if (!Number.isFinite(maxAge)) find('medium', 'hsts', 'Strict-Transport-Security has no valid max-age, so browsers ignore it (RFC 6797).');
    else if (maxAge === 0) find('medium', 'hsts', 'max-age=0 tells browsers to forget HSTS for this host.');
    else if (maxAge < 31_536_000) find('low', 'hsts', `HSTS max-age is ${maxAge} s (under one year).`);
    if (out.hsts.preload && (!out.hsts.includeSubDomains || !(maxAge >= 31_536_000))) find('low', 'hsts', 'preload is set but the preload list also needs includeSubDomains and max-age of at least 31536000.');
  }
  const enforced = h['content-security-policy'];
  const reportOnly = h['content-security-policy-report-only'];
  const pol = csp(enforced);
  out.csp = { enforced: enforced || null, reportOnly: reportOnly || null };
  if (!enforced && reportOnly) find('low', 'csp', 'Content-Security-Policy is report-only: violations are logged, not blocked.');
  else if (!enforced) find('medium', 'csp', 'No Content-Security-Policy header.');
  else {
    const scripts = pol['script-src'] || pol['default-src'] || [];
    const hasNonce = scripts.some((s) => /^'(nonce-|sha(256|384|512)-)/.test(s));
    if (scripts.includes("'unsafe-inline'") && !hasNonce) find('low', 'csp', "CSP allows 'unsafe-inline' scripts, which removes most XSS protection.");
    if (scripts.includes("'unsafe-eval'")) find('low', 'csp', "CSP allows 'unsafe-eval'.");
  }
  const xfo = h['x-frame-options'];
  out.framing = { xFrameOptions: xfo || null, frameAncestors: pol['frame-ancestors']?.join(' ') ?? null };
  if (xfo && /allow-from/i.test(xfo)) find('low', 'framing', 'X-Frame-Options ALLOW-FROM is obsolete and ignored by current browsers; use CSP frame-ancestors.');
  if (!out.framing.frameAncestors && !/^(deny|sameorigin)$/i.test(String(xfo || '').trim())) find('medium', 'framing', 'Neither CSP frame-ancestors nor X-Frame-Options DENY/SAMEORIGIN: pages can be framed (clickjacking).');
  out.xContentTypeOptions = h['x-content-type-options'] || null;
  if (String(out.xContentTypeOptions || '').trim().toLowerCase() !== 'nosniff') find('low', 'xcto', 'X-Content-Type-Options is not "nosniff".');
  return out;
}

export async function httpHeadersCheck(input, { lookup, ca, timeoutMs = 8000, httpPort, httpsPort } = {}) {
  const domain = normalizeDomain(input);
  const findings = [];
  const find = finder(findings);
  const opts = { lookup, ca, timeoutMs };
  const [plain, secure] = await Promise.all([
    follow(`http://${domain}${httpPort ? `:${httpPort}` : ''}/`, opts),
    follow(`https://${domain}${httpsPort ? `:${httpsPort}` : ''}/`, opts),
  ]);

  const first = plain.hops[0];
  const redirect = { chain: plain.hops, error: plain.error || null };
  if (!first) find('info', 'redirect', `Nothing answered on HTTP (${plain.error}).`);
  else {
    const firstTarget = first.location ? new URL(first.location, first.url) : null;
    redirect.toHttps = !!plain.final?.url?.startsWith('https:') || (!!firstTarget && firstTarget.protocol === 'https:');
    if (!redirect.toHttps) find('high', 'redirect', `http://${domain}/ answers ${first.status} without redirecting to HTTPS.`);
    else if (firstTarget && (firstTarget.protocol !== 'https:' || firstTarget.hostname !== domain)) find('low', 'redirect', `The first HTTP redirect goes to ${firstTarget.href}, not https://${domain}/; HSTS preload wants the same host first.`);
  }

  const result = { domain, redirect, https: { chain: secure.hops, error: secure.error || null } };
  if (!secure.final) find('high', 'https', `HTTPS request failed: ${secure.error}`);
  else {
    result.https.finalUrl = secure.final.url;
    result.https.status = secure.final.status;
    Object.assign(result, analyzeHeaders(secure.final.headers, find));
  }
  result.findings = sortFindings(findings);
  return result;
}
