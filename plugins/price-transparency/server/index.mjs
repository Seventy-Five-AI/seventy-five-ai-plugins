#!/usr/bin/env node
// Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0). No SDK, so nothing to install.
import { createInterface } from 'node:readline';
import { DEFAULT_MAX_MB, openSource, peek } from './common.mjs';
import { HPT_TEMPLATE_VERSION, validateHospitalCsv, validateHospitalJson } from './hpt.mjs';
import { TIC_SCHEMA_VERSION, validateTic } from './tic.mjs';

const INPUT = {
  path: { type: 'string', description: 'A local file to read (preferred: streamed, so large files stay out of the conversation). .gz is decompressed on the fly' },
  text: { type: 'string', description: 'Or the file content itself, for a small file' },
  maxMB: { type: 'number', minimum: 1, description: `Size cap in MB, counted after decompression (default ${DEFAULT_MAX_MB})` },
  maxIssues: { type: 'integer', minimum: 1, maximum: 5000, description: 'Issues listed in detail (default 200); every issue is still counted' },
};

const TOOLS = [
  {
    name: 'hpt_validate',
    description:
      `Validate a US hospital price transparency machine-readable file (45 CFR 180.50) against the CMS template v${HPT_TEMPLATE_VERSION}: JSON, CSV tall or CSV wide (detected). Checks required general data elements, the attestation statement and confirmation, declared template version, column headers and placeholders, enumerations (setting, code type, methodology, drug type, state), numeric values, count format and the CMS conditional requirements. Returns errors and warnings with row or JSON path, and summary counts (items, charges by type, payer/plan pairs, settings, methodologies, code types). Streams the file.`,
    inputSchema: { type: 'object', properties: { ...INPUT, format: { type: 'string', enum: ['json', 'csv'], description: 'Skip detection' } } },
  },
  {
    name: 'tic_validate',
    description:
      `Validate a Transparency in Coverage machine-readable file (health plans and issuers) against the CMS price-transparency-guide JSON schema v${TIC_SCHEMA_VERSION}: in-network rates, allowed amounts or table of contents (detected). Checks required fields, enumerations (negotiation arrangement, billing code type, negotiated type, billing class, setting, plan id and market type), dates, place of service codes, NPI and TIN formats, conditional rules and that every provider reference resolves. Returns errors with JSON path and summary counts. Streams the file, so multi-gigabyte files work within the size cap.`,
    inputSchema: { type: 'object', properties: INPUT },
  },
];

async function callTool(name, args = {}) {
  if (!TOOLS.some((t) => t.name === name)) throw Object.assign(new Error(`unknown tool ${name}`), { code: -32602 });
  const opts = { maxIssues: args.maxIssues ?? 200 };
  const { head, source } = await peek(openSource({ text: args.text, path: args.path, maxMB: args.maxMB ?? DEFAULT_MAX_MB }));
  const json = head.trimStart().startsWith('{');
  const ticLike = /"(reporting_entity_name|in_network|out_of_network|reporting_structure)"\s*:/.test(head);
  switch (name) {
    case 'hpt_validate': {
      const format = args.format || (json ? 'json' : 'csv');
      if (format === 'json' && ticLike && !/"hospital_name"\s*:/.test(head)) throw new Error('this looks like a Transparency in Coverage (health plan) file; use tic_validate');
      return format === 'json' ? validateHospitalJson(source, opts) : validateHospitalCsv(source, opts);
    }
    default: // tic_validate
      if (!json) throw new Error('Transparency in Coverage files are JSON; this does not start with {');
      if (/"hospital_name"\s*:/.test(head) && !ticLike) throw new Error('this looks like a hospital price transparency file; use hpt_validate');
      return validateTic(source, opts);
  }
}

const MAX = 100_000; // keep tool results within a sane context budget
const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);

async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return; // notifications need no reply
  try {
    if (method === 'initialize')
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'price-transparency', version: '0.1.0' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      try {
        const result = await callTool(params?.name, params?.arguments);
        let text = JSON.stringify(result, null, 1);
        if (text.length > MAX) text = `${text.slice(0, MAX)}\n... truncated (${text.length} chars); lower maxIssues`;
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
