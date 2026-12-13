#!/usr/bin/env node
// Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0). No SDK, so nothing to install.
import { readFileSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { ccdaToFhir, check, summarize } from './ccda.mjs';

const MAX_FILE = 20 * 1024 * 1024;
const source = {
  document: { type: 'string', description: 'The C-CDA XML as a string' },
  path: { type: 'string', description: 'Or a path to a local .xml file (read-only; up to 20 MB)' },
};

const TOOLS = [
  {
    name: 'ccda_summarize',
    description:
      'Summarise a C-CDA document: document type and C-CDA release from the header templateIds, document code, title, and every section with its templateId, LOINC section code, nullFlavor, entry count and entry templates. Does not echo patient demographics.',
    inputSchema: { type: 'object', properties: source },
  },
  {
    name: 'ccda_check',
    description:
      'Structural checks on a C-CDA document: US Realm Header required elements, CCD document code, documentationOf and the six required CCD sections, section templateId/LOINC code agreement, sections that require entries, and empty sections without nullFlavor. Not schema or Schematron validation.',
    inputSchema: { type: 'object', properties: source },
  },
  {
    name: 'ccda_to_fhir',
    description:
      'Map a C-CDA document to a FHIR R4 transaction Bundle with urn:uuid references, following HL7 C-CDA on FHIR 2.0.0: Patient, Problems to Condition, Allergies to AllergyIntolerance, Medications to MedicationRequest, Results to DiagnosticReport + Observation, Vital Signs to a panel Observation + members (blood pressure as one Observation with components).',
    inputSchema: {
      type: 'object',
      properties: {
        ...source,
        timezone: { type: 'string', description: 'Offset for times sent without one, e.g. -05:00. Default: the offset on ClinicalDocument/effectiveTime; if that has none, such times are cut to the date' },
      },
    },
  },
];

function readSource(args) {
  if (typeof args.document === 'string' && args.document.trim()) return args.document;
  if (typeof args.path === 'string' && args.path) {
    const size = statSync(args.path).size;
    if (size > MAX_FILE) throw new Error(`file is ${size} bytes; the limit is ${MAX_FILE}`);
    return readFileSync(args.path, 'utf8');
  }
  throw new Error('pass the XML in "document" or a file path in "path"');
}

function callTool(name, args = {}) {
  switch (name) {
    case 'ccda_summarize':
      return summarize(readSource(args));
    case 'ccda_check':
      return check(readSource(args));
    case 'ccda_to_fhir':
      return ccdaToFhir(readSource(args), { timezone: args.timezone });
    default:
      throw Object.assign(new Error(`unknown tool ${name}`), { code: -32602 });
  }
}

const MAX = 200_000; // keep tool results within a sane context budget
const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);

function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return; // notifications need no reply
  try {
    if (method === 'initialize')
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'ccda-toolkit', version: '0.1.0' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      try {
        let text = JSON.stringify(callTool(params?.name, params?.arguments), null, 1);
        if (text.length > MAX) text = `${text.slice(0, MAX)}\n... truncated (${text.length} chars)`;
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
