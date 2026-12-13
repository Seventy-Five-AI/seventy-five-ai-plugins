#!/usr/bin/env node
// Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0). No SDK, so nothing to install.
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { icd10cmSearch, licensedLookup, loincSearch, rxnormSearch } from './terminology.mjs';

const textSearch = (what, max) => ({
  type: 'object',
  properties: {
    query: { type: 'string', description: `${what}` },
    count: { type: 'integer', minimum: 1, maximum: max, default: 10 },
  },
  required: ['query'],
});

export const TOOLS = [
  { name: 'icd10cm_search', description: 'Find ICD-10-CM diagnosis codes by words or code prefix (NLM Clinical Tables, free and public). Returns code and display.', inputSchema: textSearch('Words or a code, e.g. "type 2 diabetes" or "E11.9"', 50) },
  { name: 'loinc_search', description: 'Find LOINC codes for lab tests, panels and observations by words or LOINC number (NLM Clinical Tables, free and public). Returns code and long common name.', inputSchema: textSearch('Words or a LOINC number, e.g. "hemoglobin blood" or "718-7"', 50) },
  {
    name: 'rxnorm_search',
    description: 'Find RxNorm concepts (ingredients, clinical and branded drugs) by approximate name, or read one by RxCUI (NLM RxNav, free and public). Returns RxCUI, name and term type (IN, SCD, SBD...).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Drug name, strength or form, e.g. "metformin 500 mg"' },
        rxcui: { type: 'string', description: 'Read this RxCUI instead of searching' },
        count: { type: 'integer', minimum: 1, maximum: 25, default: 10 },
      },
    },
  },
  {
    name: 'licensed_lookup',
    description: 'SNOMED CT or CPT lookup, only through the FHIR terminology server the user configured after confirming they hold the license. Nothing licensed is bundled; without that config this returns an error saying how to set it up.',
    inputSchema: {
      type: 'object',
      properties: {
        system: { type: 'string', enum: ['snomed', 'cpt'] },
        code: { type: 'string', description: 'Look up this code ($lookup)' },
        query: { type: 'string', description: 'Search by text (ValueSet $expand with filter)' },
        count: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
      required: ['system'],
    },
  },
];

const HANDLERS = { icd10cm_search: icd10cmSearch, loinc_search: loincSearch, rxnorm_search: rxnormSearch, licensed_lookup: licensedLookup };

export function createServer({ send, opts }) {
  return async function handle(msg) {
    const { id, method, params } = msg;
    if (id === undefined) return; // notifications need no reply
    if (method === 'initialize')
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'terminology', version: '0.1.0' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      const fn = HANDLERS[params?.name];
      if (!fn) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `unknown tool ${params?.name}` } });
      try {
        const text = JSON.stringify(await fn(params.arguments || {}, opts), null, 1);
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
      } catch (err) {
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true } });
      }
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const send = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
  const handle = createServer({ send });
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
    handle(msg);
  });
}
