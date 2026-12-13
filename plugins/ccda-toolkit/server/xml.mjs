// Small namespace-aware XML reader with no dependencies. Enough for CDA: elements, attributes,
// namespaces, the five predefined entities, character references, CDATA, comments and PIs.
// DOCTYPE and entity declarations are refused outright, so there is no XXE or entity expansion.

export const XSI = 'http://www.w3.org/2001/XMLSchema-instance';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const PREDEFINED = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const NAME = /[A-Za-z_][\w.\-]*(?::[A-Za-z_][\w.\-]*)?/y;

export class XmlError extends Error {}

function decode(text, at) {
  if (!text.includes('&')) return text;
  return text.replace(/&([^;&\s]*);?/g, (m, ref) => {
    if (!m.endsWith(';')) throw new XmlError(`bare "&" near offset ${at}`);
    if (ref[0] === '#') {
      const cp = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      if (!Number.isInteger(cp) || cp < 1 || cp > 0x10ffff) throw new XmlError(`bad character reference &${ref}; near offset ${at}`);
      return String.fromCodePoint(cp);
    }
    if (ref in PREDEFINED) return PREDEFINED[ref];
    throw new XmlError(`undeclared entity &${ref}; near offset ${at} (only the five XML entities are allowed)`);
  });
}

const split = (qname) => {
  const i = qname.indexOf(':');
  return i < 0 ? ['', qname] : [qname.slice(0, i), qname.slice(i + 1)];
};

/**
 * Parse an XML string into a tree of { name, local, ns, attrs, children, text, parent }.
 * attrs is keyed by local name for unprefixed attributes and by "{namespace}local" for prefixed ones.
 * text is the element's own character data (children's text excluded); parts keeps text and child
 * elements in document order.
 */
export function parseXml(src, { maxBytes = 20 * 1024 * 1024, maxDepth = 256 } = {}) {
  if (typeof src !== 'string') throw new XmlError('XML must be a string');
  if (src.length > maxBytes) throw new XmlError(`document is larger than ${maxBytes} characters`);
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  if (/<!DOCTYPE/i.test(src) || /<!ENTITY/i.test(src)) throw new XmlError('DOCTYPE and entity declarations are not allowed (XXE protection)');

  let i = 0;
  let root = null;
  const stack = [];
  const scopes = [{ xml: XML_NS }];

  const text = (s) => {
    const top = stack[stack.length - 1];
    if (top) { top.text += s; top.parts.push(s); }
    else if (s.trim()) throw new XmlError(`text outside the root element near offset ${i}`);
  };

  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { text(decode(src.slice(i), i)); break; }
    if (lt > i) text(decode(src.slice(i, lt), i));
    i = lt;
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) throw new XmlError('unclosed comment');
      i = end + 3;
    } else if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i + 9);
      if (end < 0) throw new XmlError('unclosed CDATA section');
      if (!stack.length) throw new XmlError('CDATA outside the root element');
      text(src.slice(i + 9, end));
      i = end + 3;
    } else if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      if (end < 0) throw new XmlError('unclosed processing instruction');
      i = end + 2;
    } else if (src.startsWith('<!', i)) {
      throw new XmlError(`markup declarations are not allowed (offset ${i})`);
    } else if (src[i + 1] === '/') {
      NAME.lastIndex = i + 2;
      const m = NAME.exec(src);
      const top = stack.pop();
      scopes.pop();
      if (!m || !top || m[0] !== top.name) throw new XmlError(`mismatched end tag </${m ? m[0] : '?'}> near offset ${i}${top ? `, expected </${top.name}>` : ''}`);
      i = NAME.lastIndex;
      while (/\s/.test(src[i])) i++;
      if (src[i] !== '>') throw new XmlError(`bad end tag near offset ${i}`);
      i++;
    } else {
      NAME.lastIndex = i + 1;
      const m = NAME.exec(src);
      if (!m) throw new XmlError(`bad tag near offset ${i}`);
      i = NAME.lastIndex;
      const raw = [];
      for (;;) {
        const ws = i;
        while (/\s/.test(src[i])) i++;
        if (src[i] === '>' || src.startsWith('/>', i)) break;
        if (i === ws) throw new XmlError(`expected whitespace between attributes near offset ${i}`);
        NAME.lastIndex = i;
        const a = NAME.exec(src);
        if (!a) throw new XmlError(`bad attribute near offset ${i}`);
        i = NAME.lastIndex;
        while (/\s/.test(src[i])) i++;
        if (src[i] !== '=') throw new XmlError(`attribute ${a[0]} has no value near offset ${i}`);
        i++;
        while (/\s/.test(src[i])) i++;
        const q = src[i];
        if (q !== '"' && q !== "'") throw new XmlError(`attribute ${a[0]} value must be quoted near offset ${i}`);
        const end = src.indexOf(q, i + 1);
        if (end < 0) throw new XmlError(`unclosed attribute value near offset ${i}`);
        const value = src.slice(i + 1, end);
        if (value.includes('<')) throw new XmlError(`"<" in attribute ${a[0]} near offset ${i}`);
        raw.push([a[0], decode(value, i)]);
        i = end + 1;
      }
      const selfClose = src[i] === '/';
      i += selfClose ? 2 : 1;

      const scope = Object.create(scopes[scopes.length - 1]);
      for (const [k, v] of raw) {
        if (k === 'xmlns') scope[''] = v;
        else if (k.startsWith('xmlns:')) scope[k.slice(6)] = v;
      }
      const [prefix, local] = split(m[0]);
      if (prefix && !(prefix in scope)) throw new XmlError(`undeclared namespace prefix "${prefix}" on <${m[0]}>`);
      const attrs = {};
      for (const [k, v] of raw) {
        if (k === 'xmlns' || k.startsWith('xmlns:')) continue;
        const [p, l] = split(k);
        if (!p) { attrs[l] = v; continue; }
        if (!(p in scope)) throw new XmlError(`undeclared namespace prefix "${p}" on attribute ${k}`);
        attrs[`{${scope[p]}}${l}`] = v;
      }
      const parent = stack[stack.length - 1] || null;
      const node = { name: m[0], local, ns: scope[prefix] || '', attrs, children: [], parts: [], text: '', parent, scope };
      if (parent) { parent.children.push(node); parent.parts.push(node); }
      else if (root) throw new XmlError('more than one root element');
      else root = node;
      if (!selfClose) {
        if (stack.length >= maxDepth) throw new XmlError(`elements nested deeper than ${maxDepth}`);
        stack.push(node);
        scopes.push(scope);
      }
    }
  }
  if (stack.length) throw new XmlError(`unclosed element <${stack[stack.length - 1].name}>`);
  if (!root) throw new XmlError('no root element');
  return root;
}

/** xsi:type value with any namespace prefix removed, e.g. "CD", "PQ", "IVL_TS". */
export const xsiType = (node) => (node?.attrs[`{${XSI}}type`] || '').replace(/^.*:/, '');

/** All descendant text, in document order (for narrative blocks). */
export function textContent(node) {
  if (!node) return '';
  return node.parts.map((p) => (typeof p === 'string' ? p : textContent(p))).join('');
}
