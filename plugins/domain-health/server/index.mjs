#!/usr/bin/env node
// Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0). No SDK, so nothing to install.
import { createInterface } from 'node:readline';
import { dnsCheck, httpHeadersCheck, mailAuthCheck, tlsCheck } from './checks.mjs';

const domain = { type: 'string', description: 'A hostname the user named, e.g. example.com or www.example.com (no scheme, path or IP address)' };

const TOOLS = [
  {
    name: 'dns_check',
    description:
      'Read-only DNS check of one hostname: A, AAAA, CNAME, MX (including null MX) and the CAA set that applies (closest ancestor). Flags dangling CNAMEs (target NXDOMAIN or no address) and CNAMEs into hosted services where a left-behind record is a takeover risk.',
    inputSchema: { type: 'object', properties: { domain }, required: ['domain'] },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'mail_auth_check',
    description:
      'Read-only mail authentication check: SPF syntax, DNS-lookup count against the RFC 7208 limit of 10 and void lookups; DKIM keys for the selectors given (selectors cannot be listed from DNS); DMARC record at _dmarc (RFC 7489, noting RFC 9989 changes), policy, alignment and whether external report addresses authorize the domain.',
    inputSchema: {
      type: 'object',
      properties: {
        domain,
        dkimSelectors: { type: 'array', items: { type: 'string' }, maxItems: 20, description: 'DKIM selectors to look up, e.g. ["selector1","google"]. Take them from the s= tag of a DKIM-Signature header.' },
      },
      required: ['domain'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'tls_check',
    description:
      'Read-only TLS handshake with the host: trust result, certificate chain as sent, days until expiry, whether the certificate covers the host name, key type, negotiated protocol, cipher and ALPN. Sends no application data.',
    inputSchema: {
      type: 'object',
      properties: { domain, port: { type: 'integer', minimum: 1, maximum: 65535, default: 443 } },
      required: ['domain'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'http_headers_check',
    description:
      'Read-only GET of http:// and https:// on the host (headers only, up to 5 redirects): HTTP-to-HTTPS redirect, Strict-Transport-Security, Content-Security-Policy, X-Frame-Options or CSP frame-ancestors, and X-Content-Type-Options.',
    inputSchema: { type: 'object', properties: { domain }, required: ['domain'] },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

async function callTool(name, args = {}, opts = {}) {
  switch (name) {
    case 'dns_check': return dnsCheck(args.domain, opts);
    case 'mail_auth_check': return mailAuthCheck(args.domain, { ...opts, dkimSelectors: args.dkimSelectors });
    case 'tls_check': return tlsCheck(args.domain, { ...opts, port: args.port ?? 443 });
    case 'http_headers_check': return httpHeadersCheck(args.domain, opts);
    default: throw Object.assign(new Error(`unknown tool ${name}`), { code: -32602 });
  }
}

const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);

async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return; // notifications need no reply
  try {
    if (method === 'initialize')
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'domain-health', version: '0.1.0' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      try {
        const text = JSON.stringify(await callTool(params?.name, params?.arguments), null, 1);
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
      } catch (err) {
        if (err.code === -32602) throw err;
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true } });
      }
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
  } catch (err) {
    send({ jsonrpc: '2.0', id, error: { code: err.code || -32603, message: err.message } });
  }
}

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
  handle(msg);
});
