#!/usr/bin/env node
// Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0). No SDK, so nothing to install.
import { readFileSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { x12Check, x12Explain, x12Parse } from './x12.mjs';

const INPUT = {
  text: { type: 'string', description: 'The X12 interchange text, starting at ISA' },
  path: { type: 'string', description: 'Or a local file to read instead of text (keeps large files out of the conversation)' },
};

const TOOLS = [
  {
    name: 'x12_parse',
    description:
      'Parse an X12 005010 interchange: delimiters read from the ISA segment, ISA/GS/ST envelopes, and each transaction\'s segments grouped into loops (270/271, 276/277, 278, 835, 837P, 837I). Other transaction sets get envelopes and a flat segment list.',
    inputSchema: {
      type: 'object',
      properties: { ...INPUT, loops: { type: 'boolean', description: 'Include the loop tree (default true). Set false for envelopes only', default: true } },
    },
  },
  {
    name: 'x12_explain',
    description:
      'Walk one or all transactions in an X12 interchange in plain English: who is who (payer, provider, subscriber, patient), claims, lines, payments, adjustments, benefits and statuses, loop by loop.',
    inputSchema: {
      type: 'object',
      properties: {
        ...INPUT,
        transaction: { type: ['string', 'integer'], description: 'Only this transaction: its ST02 control number (string) or its position in the file (1-based integer)' },
        maxSegments: { type: 'integer', minimum: 1, maximum: 5000, default: 400 },
      },
    },
  },
  {
    name: 'x12_check',
    description:
      'Check envelope integrity: ISA length and fields, ISA13/IEA02, GS06/GE02 and ST02/SE02 control numbers, IEA01 group count, GE01 transaction count, SE01 segment count, GS01 vs ST01, ST03 vs GS08, HL numbering and parents. Not a full implementation guide (SNIP level 2+) validator.',
    inputSchema: { type: 'object', properties: INPUT },
  },
];

const MAX_FILE = 20 * 1024 * 1024;
function input(args) {
  if (args.text) return args.text;
  if (!args.path) throw new Error('pass text (the X12) or path (a local file)');
  if (statSync(args.path).size > MAX_FILE) throw new Error(`file is over ${MAX_FILE / 1024 / 1024} MB; split it first`);
  return readFileSync(args.path, 'utf8');
}

async function callTool(name, args = {}) {
  switch (name) {
    case 'x12_parse':
      return x12Parse(input(args), { includeLoops: args.loops !== false });
    case 'x12_explain':
      return x12Explain(input(args), { transaction: args.transaction, maxSegments: args.maxSegments ?? 400 });
    case 'x12_check':
      return x12Check(input(args));
    default:
      throw Object.assign(new Error(`unknown tool ${name}`), { code: -32602 });
  }
}

const MAX = 100_000; // keep tool results within a sane context budget
const send = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);

async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return; // notifications need no reply
  try {
    if (method === 'initialize')
      return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'x12-edi', version: '0.1.0' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    if (method === 'tools/call') {
      try {
        const result = await callTool(params?.name, params?.arguments);
        let text = params?.name === 'x12_explain' ? `${result.text}\n\n${result.note}` : JSON.stringify(result, null, 1);
        if (text.length > MAX) text = `${text.slice(0, MAX)}\n... truncated (${text.length} chars); use loops=false, a transaction filter or a smaller file`;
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
