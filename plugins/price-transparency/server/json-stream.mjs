// Streaming JSON reader. Builds the root object in memory, except the root-level arrays named in
// `stream`: their items are handed to onItem(key, item, index) one at a time and then dropped, so a
// multi-gigabyte in_network or standard_charge_information array never sits in memory at once.
// No dependencies. Input is an async iterable of strings (a file stream with setEncoding('utf8')).

const NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const RUN = /[-+0-9.eE]*/y; // characters a number can contain

export class JsonSyntaxError extends Error {
  constructor(message, offset) {
    super(`${message} at character ${offset}`);
    this.offset = offset;
  }
}

export async function readJson(source, { stream = [], onItem = () => {} } = {}) {
  const streamed = new Set(stream);
  const counts = {}; // streamed key -> number of items seen
  const stack = []; // frames: { t: 'o'|'a', v, k (pending key), sk (streamed key), n }
  let state = 'value'; // value | key | keyOrEnd | colon | after | valueOrEnd
  let root;
  let hasRoot = false;
  let buf = '';
  let pos = 0;
  let base = 0; // characters consumed before buf[0]

  const fail = (msg) => { throw new JsonSyntaxError(msg, base + pos); };

  function emit(value) {
    const top = stack[stack.length - 1];
    if (!top) { root = value; hasRoot = true; }
    else if (top.t === 'a') {
      if (top.sk) onItem(top.sk, value, top.n++);
      else top.v.push(value);
    } else top.v[top.k] = value;
    state = 'after';
  }

  function open(t) {
    const parent = stack[stack.length - 1];
    const frame = { t, v: t === 'o' ? {} : [], k: undefined, sk: undefined, n: 0 };
    if (t === 'a' && stack.length === 1 && parent.t === 'o' && streamed.has(parent.k)) frame.sk = parent.k;
    stack.push(frame);
    state = t === 'o' ? 'keyOrEnd' : 'valueOrEnd';
  }

  function close(t) {
    const frame = stack.pop();
    if (frame.t !== t) fail(`unexpected '${t === 'o' ? '}' : ']'}'`);
    if (frame.sk) counts[frame.sk] = frame.n;
    emit(frame.v);
  }

  // Returns false when the buffer ends mid-token and more input is needed.
  function step(final) {
    while (pos < buf.length) {
      const c = buf[pos];
      if (c === ' ' || c === '\n' || c === '\r' || c === '\t') { pos++; continue; }
      if (hasRoot && stack.length === 0) fail('unexpected data after the end of the JSON value');
      if (state === 'colon') {
        if (c !== ':') fail("expected ':'");
        pos++; state = 'value'; continue;
      }
      if (state === 'after') {
        const top = stack[stack.length - 1];
        if (c === ',') { pos++; state = top.t === 'o' ? 'key' : 'value'; continue; }
        if (c === '}' && top.t === 'o') { pos++; close('o'); continue; }
        if (c === ']' && top.t === 'a') { pos++; close('a'); continue; }
        fail(`expected ',' or '${top.t === 'o' ? '}' : ']'}'`);
      }
      if (state === 'keyOrEnd' && c === '}') { pos++; close('o'); continue; }
      if (state === 'valueOrEnd' && c === ']') { pos++; close('a'); continue; }
      if (state === 'key' || state === 'keyOrEnd') {
        if (c !== '"') fail('expected a property name in double quotes');
        const s = readString(final);
        if (s === undefined) return false;
        stack[stack.length - 1].k = s;
        state = 'colon';
        continue;
      }
      // state is value or valueOrEnd
      if (c === '{') { pos++; open('o'); continue; }
      if (c === '[') { pos++; open('a'); continue; }
      if (c === '"') {
        const s = readString(final);
        if (s === undefined) return false;
        emit(s);
        continue;
      }
      if (c === 't' || c === 'f' || c === 'n') {
        const word = c === 't' ? 'true' : c === 'f' ? 'false' : 'null';
        if (buf.length - pos < word.length && !final) return false;
        if (buf.startsWith(word, pos)) { pos += word.length; emit(c === 't' ? true : c === 'f' ? false : null); continue; }
        fail('unexpected token');
      }
      RUN.lastIndex = pos;
      const run = RUN.exec(buf)[0];
      if (pos + run.length === buf.length && !final) return false; // the number may continue in the next chunk
      NUM.lastIndex = pos;
      const m = NUM.exec(buf);
      if (!run || !m || m[0].length !== run.length) fail('unexpected token');
      pos += run.length;
      emit(Number(run));
    }
    return true;
  }

  function readString(final) {
    let i = pos + 1;
    for (;;) {
      const q = buf.indexOf('"', i);
      if (q < 0) { if (final) fail('unterminated string'); return undefined; }
      let bs = 0;
      for (let j = q - 1; buf[j] === '\\'; j--) bs++;
      if (bs % 2 === 0) {
        let s = buf.slice(pos + 1, q);
        if (s.includes('\\')) { try { s = JSON.parse(buf.slice(pos, q + 1)); } catch { fail('invalid string'); } }
        pos = q + 1;
        return s;
      }
      i = q + 1;
    }
  }

  for await (const chunk of source) {
    buf = buf.slice(pos) + chunk;
    base += pos;
    pos = 0;
    if (!hasRoot && base === 0 && buf.charCodeAt(0) === 0xfeff) pos = 1; // byte order mark
    step(false);
  }
  step(true);
  if (!hasRoot || stack.length) { pos = buf.length; fail('unexpected end of input'); }
  return { root, counts };
}
