// Zero-dependency tests. Run: node --test plugins/security-questionnaire/skills/security-questionnaire/scripts/read-questionnaire.test.mjs
// Fixtures are synthetic (fictional customer, our own question wording; no SIG or CAIQ text).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { colLetters, decode, read, readCsv, readXlsx, unzip } from './read-questionnaire.mjs';

const trial = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'trial');

// Minimal stored (uncompressed) zip. CRCs are left 0: the reader does not check them.
function zip(files) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), d = Buffer.from(text);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt32LE(d.length, 18); lh.writeUInt32LE(d.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt32LE(d.length, 20); ch.writeUInt32LE(d.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, d); centrals.push(ch, n);
    offset += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

test('colLetters', () => {
  assert.deepEqual([0, 25, 26, 701, 702].map(colLetters), ['A', 'Z', 'AA', 'ZZ', 'AAA']);
});

test('decode entities', () => {
  assert.equal(decode('a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos; &#233; &#x2713;'), 'a & b <c> "d" \'e\' é ✓');
});

test('unzip rejects a non-zip', () => {
  assert.throws(() => unzip(Buffer.from('not a zip at all, just some bytes here')), /not a zip/);
});

test('trial xlsx: 20 questions with cell references', () => {
  const out = read(join(trial, 'questionnaire.xlsx'));
  assert.equal(out.type, 'xlsx');
  assert.deepEqual(out.sheets.map((s) => s.name), ['Instructions', 'Security Questions']);
  const q = out.sheets[1].rows;
  assert.equal(q.length, 21);
  assert.deepEqual(q[0].cells, { A: 'ID', B: 'Domain', C: 'Question', D: 'Response', E: 'Comments' });
  assert.equal(q[1].row, 2);
  assert.equal(q[1].cells.A, 'AC-1');
  assert.match(q[1].cells.C, /multi-factor/);
  assert.equal(q[20].cells.A, 'PR-1');
  assert.equal(out.sheets[0].rows[1].row, 3, 'empty row 2 is skipped but numbering is kept');
});

test('trial docx: paragraphs and table rows', () => {
  const out = read(join(trial, 'questionnaire-sample.docx'));
  const [paras, table] = out.sheets;
  assert.equal(paras.name, 'Paragraphs');
  assert.match(paras.rows[1].cells.A, /cover email & sign/);
  assert.equal(table.name, 'Table 1');
  assert.equal(table.rows.length, 4);
  assert.deepEqual(Object.keys(table.rows[3].cells), ['A', 'B'], 'empty answer cell is left out');
  assert.equal(table.rows[3].cells.A, 'AC-3');
});

test('xlsx edge cases: inline strings, booleans, rich text, phonetic runs, missing r, absolute rel target', () => {
  const buf = zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="Q &amp; A" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="x" Target="/xl/worksheets/s1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><r><t>Do you </t></r><r><t xml:space="preserve">encrypt?</t></r><rPh><t>skip</t></rPh></si><si><t>plain</t></si></sst>',
    'xl/worksheets/s1.xml': '<worksheet><sheetData>'
      + '<row r="4"><c r="B4" t="s"><v>0</v></c><c r="C4" t="inlineStr"><is><t>inline &lt;x&gt;</t></is></c><c r="D4" t="b"><v>1</v></c></row>'
      + '<row r="5"><c t="s"><v>1</v></c><c><v>42</v></c><c r="F5"/></row>'
      + '</sheetData></worksheet>',
  });
  const [sheet] = readXlsx(buf);
  assert.equal(sheet.name, 'Q & A');
  assert.deepEqual(sheet.rows, [
    { row: 4, cells: { B: 'Do you encrypt?', C: 'inline <x>', D: 'TRUE' } },
    { row: 5, cells: { A: 'plain', B: '42' } },
  ]);
});

test('csv: quotes, doubled quotes, multi-line fields, BOM, CRLF; row is the physical line', () => {
  const [s] = readCsv('﻿ID,Question\r\nQ1,"Do you, ever, ""encrypt""?"\r\nQ2,"line one\nline two"\r\n\r\nQ3,last');
  assert.deepEqual(s.rows, [
    { row: 1, cells: { A: 'ID', B: 'Question' } },
    { row: 2, cells: { A: 'Q1', B: 'Do you, ever, "encrypt"?' } },
    { row: 3, cells: { A: 'Q2', B: 'line one\nline two' } },
    { row: 6, cells: { A: 'Q3', B: 'last' } },
  ]);
});

test('unsupported types are refused with a clear message', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sq-'));
  const f = join(dir, 'old.xls');
  writeFileSync(f, 'x');
  assert.throws(() => read(f), /unsupported file type \.xls/);
  const fake = join(dir, 'fake.xlsx');
  writeFileSync(fake, zip({ 'hello.txt': 'hi' }));
  assert.throws(() => read(fake), /not an xlsx workbook/);
});
