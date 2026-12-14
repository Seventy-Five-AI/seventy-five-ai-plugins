// Shared pieces: reading a file or text as a stream of strings, the issue collector, small checks.
import { createReadStream, openSync, readSync, closeSync, statSync } from 'node:fs';
import { createGunzip } from 'node:zlib';

export const DEFAULT_MAX_MB = 2048;

// Yields utf8 strings from `text` or a local file. Gzip (.gz or the gzip magic bytes) is decompressed on
// the fly. The cap counts decompressed bytes, so a small .gz cannot expand without limit.
export async function* openSource({ text, path, maxMB = DEFAULT_MAX_MB }) {
  const cap = maxMB * 1024 * 1024;
  if (typeof text === 'string' && text.length) {
    if (Buffer.byteLength(text) > cap) throw new Error(`text is over ${maxMB} MB`);
    yield text;
    return;
  }
  if (!path) throw new Error('pass text (the file content) or path (a local file)');
  const st = statSync(path);
  if (!st.isFile()) throw new Error(`${path} is not a file`);
  if (st.size > cap) throw new Error(`file is ${(st.size / 1048576).toFixed(0)} MB, over the ${maxMB} MB cap; raise maxMB if you mean it`);
  let stream = createReadStream(path);
  if (isGzip(path)) stream = stream.pipe(createGunzip());
  stream.setEncoding('utf8');
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += Buffer.byteLength(chunk);
    if (bytes > cap) { stream.destroy(); throw new Error(`decompressed content passed the ${maxMB} MB cap; raise maxMB if you mean it`); }
    yield chunk;
  }
}

function isGzip(path) {
  if (/\.gz$/i.test(path)) return true;
  const fd = openSync(path, 'r');
  try {
    const b = Buffer.alloc(2);
    return readSync(fd, b, 0, 2, 0) === 2 && b[0] === 0x1f && b[1] === 0x8b;
  } finally { closeSync(fd); }
}

// Reads the first few KB so the caller can tell JSON from CSV and hospital from health plan files.
export async function peek(src, n = 65536) {
  const head = [];
  let len = 0;
  const it = src[Symbol.asyncIterator]();
  while (len < n) {
    const r = await it.next();
    if (r.done) break;
    head.push(r.value);
    len += r.value.length;
  }
  const text = head.join('');
  async function* rest() {
    if (text) yield text;
    for (;;) { const r = await it.next(); if (r.done) return; yield r.value; }
  }
  return { head: text.replace(/^\uFEFF/, ''), source: rest() };
}

// Collects issues: every issue is counted by code, only the first `max` are kept with detail.
export class Issues {
  constructor(max = 200) { this.max = max; this.list = []; this.counts = {}; this.errors = 0; this.warnings = 0; }
  add(severity, code, where, message) {
    this.counts[code] = (this.counts[code] || 0) + 1;
    if (severity === 'error') this.errors++; else if (severity === 'warning') this.warnings++;
    if (this.list.length < this.max) this.list.push({ severity, code, where, message });
  }
  error(code, where, message) { this.add('error', code, where, message); }
  warn(code, where, message) { this.add('warning', code, where, message); }
  info(code, where, message) { this.add('info', code, where, message); }
  report() {
    const total = Object.values(this.counts).reduce((a, b) => a + b, 0);
    return { errors: this.errors, warnings: this.warnings, countsByCode: this.counts, issues: this.list, issuesShown: this.list.length, issuesTotal: total };
  }
}

export function bump(obj, key) { obj[key] = (obj[key] || 0) + 1; }

// A real calendar date in YYYY-MM-DD.
export function isIsoDate(v) {
  const m = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const days = [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= days[mo - 1];
}

export const isStr = (v) => typeof v === 'string' && v.length > 0;
