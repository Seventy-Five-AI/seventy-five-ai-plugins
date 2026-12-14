#!/usr/bin/env node
// Reads a questionnaire file (xlsx, csv, docx) and prints its non-empty cells as JSON,
// each with a reference the answer can point back to (Sheet!B7, csv row 12, Table 2 row 4).
// Zero dependencies, Node 18+. Reads only; never writes the file it is given.
//
// Usage: node read-questionnaire.mjs <file> [--sheet <name>]
//
// Output shape (same for all three formats):
//   { file, type, sheets: [ { name, rows: [ { row, cells: { A: "text", B: "text" } } ] } ] }
// For docx, each table is a sheet named "Table N" and loose paragraphs are the sheet "Paragraphs".

import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { basename, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

// ---------- zip ----------

export function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw new Error('ZIP64 archives are not supported; re-save the file');
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('corrupt zip central directory');
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + compSize);
    files.set(name, () => {
      if (method === 0) return raw;
      if (method === 8) return inflateRawSync(raw);
      throw new Error(`unsupported zip compression method ${method} for ${name}`);
    });
  }
  return { has: (n) => files.has(n), text: (n) => files.get(n)?.().toString('utf8') };
}

// ---------- xml helpers ----------

export function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
    return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[k];
  });
}

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? decode(m[1]) : undefined;
};

export const colLetters = (n) => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const colIndex = (letters) => [...letters].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

// ---------- xlsx ----------

function sharedStrings(zip) {
  const xml = zip.text('xl/sharedStrings.xml');
  if (!xml) return [];
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decode([...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
}

function sheetTargets(zip) {
  const wb = zip.text('xl/workbook.xml');
  const rels = zip.text('xl/_rels/workbook.xml.rels') || '';
  const byId = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], 'Id'), attr(m[0], 'Target')]));
  return [...wb.matchAll(/<sheet\b[^>]*>/g)].map((m) => {
    const target = byId.get(attr(m[0], 'r:id')) || '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    return { name: attr(m[0], 'name'), path };
  });
}

function parseSheet(xml, strings) {
  const rows = [];
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNum = Number(attr(rm[0], 'r')) || (rows.length ? rows[rows.length - 1].row + 1 : 1);
    const cells = {};
    let next = 0;
    for (const cm of (rm[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(`<c${cm[1]}>`, 'r');
      const col = ref ? colIndex(ref.replace(/\d+/g, '')) : next;
      next = col + 1;
      const type = attr(`<c${cm[1]}>`, 't');
      const body = cm[2] || '';
      let v;
      if (type === 'inlineStr') v = decode([...body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
      else {
        const vm = body.match(/<v>([\s\S]*?)<\/v>/);
        if (!vm) continue;
        v = decode(vm[1]);
        if (type === 's') v = strings[Number(v)] ?? '';
        else if (type === 'b') v = v === '1' ? 'TRUE' : 'FALSE';
      }
      if (String(v).trim() !== '') cells[colLetters(col)] = String(v);
    }
    if (Object.keys(cells).length) rows.push({ row: rowNum, cells });
  }
  return rows;
}

export function readXlsx(buf) {
  const zip = unzip(buf);
  if (!zip.has('xl/workbook.xml')) throw new Error('not an xlsx workbook (no xl/workbook.xml); .xls and .xlsb are not supported, save as .xlsx or .csv');
  const strings = sharedStrings(zip);
  return sheetTargets(zip).map(({ name, path }) => ({ name, rows: zip.has(path) ? parseSheet(zip.text(path), strings) : [] }));
}

// ---------- csv ----------

export function readCsv(text) {
  const rows = [];
  let row = [], field = '', q = false, line = 1, start = 1;
  const pushRow = () => {
    row.push(field);
    const cells = {};
    row.forEach((v, i) => { if (v.trim() !== '') cells[colLetters(i)] = v; });
    if (Object.keys(cells).length) rows.push({ row: start, cells });
    row = []; field = '';
  };
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else { if (c === '\n') line++; field += c; }
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      pushRow(); line++; start = line;
    } else field += c;
  }
  if (field !== '' || row.length) pushRow();
  return [{ name: 'csv', rows }];
}

// ---------- docx ----------

const paraText = (xml) => decode(xml
  .replace(/<w:tab\/>/g, '\t')
  .replace(/<w:br\/>/g, '\n')
  .replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<[^>]+>/g, (_, t) => t ?? '')).trim();

export function readDocx(buf) {
  const zip = unzip(buf);
  const doc = zip.text('word/document.xml');
  if (!doc) throw new Error('not a docx file (no word/document.xml); .doc is not supported, save as .docx');
  const sheets = [];
  // shortcut: a table nested inside a table cell is flattened into that cell's text; split it by hand if a questionnaire does that.
  const tables = [...doc.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)];
  tables.forEach((t, ti) => {
    const rows = [];
    [...t[0].matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].forEach((tr, ri) => {
      const cells = {};
      [...tr[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].forEach((tc, ci) => {
        const v = [...tc[0].matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map((p) => paraText(p[0])).filter(Boolean).join('\n');
        if (v) cells[colLetters(ci)] = v;
      });
      if (Object.keys(cells).length) rows.push({ row: ri + 1, cells });
    });
    sheets.push({ name: `Table ${ti + 1}`, rows });
  });
  const loose = doc.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, '');
  const paras = [...loose.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map((p) => paraText(p[0]));
  const rows = [];
  paras.forEach((v, i) => { if (v) rows.push({ row: i + 1, cells: { A: v } }); });
  if (rows.length) sheets.unshift({ name: 'Paragraphs', rows });
  return sheets;
}

// ---------- main ----------

export function read(file) {
  const type = extname(file).slice(1).toLowerCase();
  const buf = readFileSync(file);
  const sheets = type === 'xlsx' || type === 'xlsm' ? readXlsx(buf)
    : type === 'csv' ? readCsv(buf.toString('utf8'))
    : type === 'docx' ? readDocx(buf)
    : null;
  if (!sheets) throw new Error(`unsupported file type .${type}: use xlsx, csv or docx`);
  return { file: basename(file), type, sheets };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--sheet');
  const only = args.includes('--sheet') ? args[args.indexOf('--sheet') + 1] : null;
  if (!file) { console.error('usage: node read-questionnaire.mjs <file.xlsx|.csv|.docx> [--sheet <name>]'); process.exit(2); }
  try {
    const out = read(file);
    if (only) out.sheets = out.sheets.filter((s) => s.name === only);
    // one row per line: valid JSON, but cheap to read
    const sheets = out.sheets.map((s) => `{"name":${JSON.stringify(s.name)},"rows":[\n${s.rows.map((r) => JSON.stringify(r)).join(',\n')}]}`);
    process.stdout.write(`{"file":${JSON.stringify(out.file)},"type":"${out.type}","sheets":[\n${sheets.join(',\n')}]}\n`);
  } catch (e) {
    console.error(`read-questionnaire: ${e.message}`);
    process.exit(1);
  }
}
