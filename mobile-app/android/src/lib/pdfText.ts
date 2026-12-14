import { inflate } from 'pako';
import type { PdfTextItem } from './pdfLines';

/**
 * Minimal PDF reader for React Native (pdf.js needs canvas/workers, which RN doesn't have).
 * Extracts positioned text runs per page (fed into the same `reconstructLines` as the web app) and, for pages
 * without text, the embedded JPEG so it can go to OCR. Handles FlateDecode streams, object streams,
 * ToUnicode CMaps (incl. Identity-H fonts from Chrome/Word "Save as PDF") and simple single-byte fonts.
 */

type PdfRef = { ref: number };
type PdfValue = number | string | boolean | null | PdfName | PdfRef | PdfValue[] | PdfDict | PdfStr;
type PdfName = { name: string };
type PdfStr = { str: string };
type PdfDict = { dict: Record<string, PdfValue> };

interface PdfObj {
  value: PdfValue;
  stream?: Uint8Array;
}

export class PdfError extends Error {
  constructor(
    message: string,
    readonly code: 'encrypted' | 'damaged',
  ) {
    super(message);
    this.name = 'PdfError';
  }
}

const isRef = (v: unknown): v is PdfRef => typeof v === 'object' && v !== null && 'ref' in v;
const isDict = (v: unknown): v is PdfDict => typeof v === 'object' && v !== null && 'dict' in v;
const isName = (v: unknown): v is PdfName => typeof v === 'object' && v !== null && 'name' in v;
const isStr = (v: unknown): v is PdfStr => typeof v === 'object' && v !== null && 'str' in v;

function latin1(bytes: Uint8Array, start = 0, end = bytes.length): string {
  let out = '';
  for (let i = start; i < end; i += 8192) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, Math.min(end, i + 8192))));
  }
  return out;
}

const WS = /[\0\t\n\f\r ]/;
const DELIM = /[()<>[\]{}/%]/;

/** Tokenizer/parser for PDF object syntax, also used for content streams (operators come back as `{ op }`). */
class Lexer {
  pos = 0;
  constructor(readonly s: string) {}

  skipWs() {
    const s = this.s;
    while (this.pos < s.length) {
      const ch = s[this.pos];
      if (WS.test(ch)) this.pos++;
      else if (ch === '%') {
        while (this.pos < s.length && s[this.pos] !== '\n' && s[this.pos] !== '\r') this.pos++;
      } else break;
    }
  }

  /** Next value, or `{ op }` for a bare keyword. Returns undefined at end. */
  next(): PdfValue | { op: string } | undefined {
    this.skipWs();
    const s = this.s;
    if (this.pos >= s.length) return undefined;
    const ch = s[this.pos];
    if (ch === '/') {
      let j = this.pos + 1;
      while (j < s.length && !WS.test(s[j]) && !DELIM.test(s[j])) j++;
      const name = s.slice(this.pos + 1, j).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      this.pos = j;
      return { name };
    }
    if (ch === '(') return { str: this.literal() };
    if (ch === '<') {
      if (s[this.pos + 1] === '<') {
        this.pos += 2;
        const dict: Record<string, PdfValue> = {};
        for (;;) {
          this.skipWs();
          if (s.startsWith('>>', this.pos)) {
            this.pos += 2;
            return { dict };
          }
          const k = this.next();
          if (k === undefined) return { dict };
          if (!isName(k)) continue;
          const v = this.value();
          if (v !== undefined) dict[k.name] = v;
        }
      }
      const end = s.indexOf('>', this.pos);
      const hex = s.slice(this.pos + 1, end < 0 ? s.length : end).replace(/[^0-9a-fA-F]/g, '');
      this.pos = end < 0 ? s.length : end + 1;
      let str = '';
      for (let i = 0; i < hex.length; i += 2) str += String.fromCharCode(parseInt((hex[i] + (hex[i + 1] ?? '0')), 16));
      return { str };
    }
    if (ch === '[') {
      this.pos++;
      const arr: PdfValue[] = [];
      for (;;) {
        this.skipWs();
        if (s[this.pos] === ']') {
          this.pos++;
          return arr;
        }
        const v = this.value();
        if (v === undefined) return arr;
        arr.push(v);
      }
    }
    if (ch === ']' || ch === '>' || ch === ')' || ch === '{' || ch === '}') {
      this.pos++;
      return this.next();
    }
    let j = this.pos;
    while (j < s.length && !WS.test(s[j]) && !DELIM.test(s[j])) j++;
    const word = s.slice(this.pos, j);
    this.pos = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) return parseFloat(word);
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    return { op: word };
  }

  /** Like `next`, but folds `n g R` into a reference (object syntax only). */
  value(): PdfValue | undefined {
    const v = this.next();
    if (typeof v === 'number' && Number.isInteger(v)) {
      const save = this.pos;
      const g = this.next();
      if (typeof g === 'number') {
        const r = this.next();
        if (r && typeof r === 'object' && 'op' in r && r.op === 'R') return { ref: v };
      }
      this.pos = save;
    }
    if (v && typeof v === 'object' && 'op' in v) return null;
    return v as PdfValue | undefined;
  }

  literal(): string {
    const s = this.s;
    let depth = 0;
    let out = '';
    this.pos++;
    while (this.pos < s.length) {
      const ch = s[this.pos++];
      if (ch === '\\') {
        const n = s[this.pos++];
        const map: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
        if (n in map) out += map[n];
        else if (/[0-7]/.test(n)) {
          let oct = n;
          while (oct.length < 3 && /[0-7]/.test(s[this.pos])) oct += s[this.pos++];
          out += String.fromCharCode(parseInt(oct, 8) & 0xff);
        } else if (n === '\r') {
          if (s[this.pos] === '\n') this.pos++;
        } else if (n !== '\n') out += n;
      } else if (ch === '(') {
        depth++;
        out += ch;
      } else if (ch === ')') {
        if (depth === 0) break;
        depth--;
        out += ch;
      } else out += ch;
    }
    return out;
  }
}

class PdfDoc {
  private objs = new Map<number, PdfObj>();
  private raw: string;

  constructor(private bytes: Uint8Array) {
    this.raw = latin1(bytes);
    if (!this.raw.startsWith('%PDF') && !this.raw.slice(0, 1024).includes('%PDF')) throw new PdfError('Not a PDF', 'damaged');
    this.scan();
  }

  private scan() {
    const re = /(\d+)\s+(\d+)\s+obj\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.raw))) {
      const num = parseInt(m[1], 10);
      const lex = new Lexer(this.raw);
      lex.pos = m.index + m[0].length;
      const value = lex.value() ?? null;
      lex.skipWs();
      let stream: Uint8Array | undefined;
      if (this.raw.startsWith('stream', lex.pos)) {
        let start = lex.pos + 6;
        if (this.raw[start] === '\r') start++;
        if (this.raw[start] === '\n') start++;
        const len = isDict(value) ? value.dict.Length : undefined;
        let end = typeof len === 'number' ? start + len : -1;
        if (end < 0 || !this.raw.startsWith('endstream', this.skipWsAt(end))) {
          end = this.raw.indexOf('endstream', start);
          if (end < 0) end = this.raw.length;
          while (end > start && (this.raw[end - 1] === '\n' || this.raw[end - 1] === '\r')) end--;
        }
        stream = this.bytes.subarray(start, end);
        re.lastIndex = end;
      } else {
        re.lastIndex = lex.pos;
      }
      this.objs.set(num, { value, stream });
    }
    // Objects packed into object streams (PDF 1.5+).
    for (const [, o] of Array.from(this.objs)) {
      if (!o.stream || !isDict(o.value) || (o.value.dict.Type as PdfName | undefined)?.name !== 'ObjStm') continue;
      try {
        const data = latin1(this.decode(o));
        const n = this.num(o.value.dict.N);
        const first = this.num(o.value.dict.First);
        const head = new Lexer(data.slice(0, first));
        const pairs: [number, number][] = [];
        for (let i = 0; i < n; i++) pairs.push([head.next() as number, head.next() as number]);
        for (const [num, off] of pairs) {
          if (this.objs.has(num)) continue;
          const lex = new Lexer(data);
          lex.pos = first + off;
          this.objs.set(num, { value: lex.value() ?? null });
        }
      } catch {
        /* unreadable object stream: skip */
      }
    }
  }

  private skipWsAt(i: number) {
    while (i < this.raw.length && WS.test(this.raw[i])) i++;
    return i;
  }

  get(v: PdfValue | undefined): PdfValue | undefined {
    let cur = v;
    for (let i = 0; i < 16 && isRef(cur); i++) cur = this.objs.get(cur.ref)?.value;
    return cur;
  }

  obj(v: PdfValue | undefined): PdfObj | undefined {
    return isRef(v) ? this.objs.get(v.ref) : v === undefined ? undefined : { value: v };
  }

  dict(v: PdfValue | undefined): Record<string, PdfValue> {
    const d = this.get(v);
    return isDict(d) ? d.dict : {};
  }

  num(v: PdfValue | undefined, fallback = 0): number {
    const n = this.get(v);
    return typeof n === 'number' ? n : fallback;
  }

  arr(v: PdfValue | undefined): PdfValue[] {
    const a = this.get(v);
    return Array.isArray(a) ? a : [];
  }

  decode(o: PdfObj): Uint8Array {
    if (!o.stream) return new Uint8Array();
    const d = isDict(o.value) ? o.value.dict : {};
    const f = this.get(d.Filter);
    const filters = (Array.isArray(f) ? f : f ? [f] : []).map((x) => (isName(x) ? x.name : ''));
    let data = o.stream;
    for (const name of filters) {
      if (name === 'FlateDecode' || name === 'Fl') data = inflate(data);
      else throw new Error(`Unsupported filter ${name}`);
    }
    return data;
  }

  get encrypted(): boolean {
    return /\/Encrypt\s/.test(this.raw.slice(Math.max(0, this.raw.length - 4096))) || /trailer[\s\S]{0,400}\/Encrypt/.test(this.raw);
  }

  pages(): Record<string, PdfValue>[] {
    const out: Record<string, PdfValue>[] = [];
    let root: Record<string, PdfValue> = {};
    for (const [, o] of this.objs) {
      if (isDict(o.value) && (o.value.dict.Type as PdfName | undefined)?.name === 'Catalog') root = o.value.dict;
    }
    const seen = new Set<PdfValue>();
    const walk = (node: PdfValue | undefined, inherited: Record<string, PdfValue>) => {
      if (node === undefined || seen.has(node) || out.length > 500) return;
      if (isRef(node)) seen.add(node);
      const d = this.dict(node);
      const merged = { ...inherited };
      for (const k of ['Resources', 'MediaBox']) if (d[k] !== undefined) merged[k] = d[k];
      if ((d.Type as PdfName | undefined)?.name === 'Pages' || d.Kids) {
        for (const kid of this.arr(d.Kids)) walk(kid, merged);
      } else {
        out.push({ ...d, ...merged });
      }
    };
    walk(root.Pages, {});
    if (out.length === 0) {
      // Broken page tree: fall back to every /Type /Page object in file order.
      for (const [, o] of this.objs) {
        if (isDict(o.value) && (o.value.dict.Type as PdfName | undefined)?.name === 'Page') out.push(o.value.dict);
      }
    }
    return out;
  }
}

interface Font {
  bytesPerCode: number;
  toUnicode: Map<number, string> | null;
  widths: (code: number) => number;
}

function parseCMap(text: string): { map: Map<number, string>; bytes: number } {
  const map = new Map<number, string>();
  let bytes = 1;
  const range = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text);
  if (range) {
    const h = /<([0-9a-fA-F]+)>/.exec(range[1]);
    if (h) bytes = Math.max(1, h[1].length / 2);
  }
  const hexToStr = (h: string) => {
    if (h.length <= 2) return h ? String.fromCharCode(parseInt(h, 16)) : '';
    let s = '';
    for (let i = 0; i < h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4).padEnd(4, '0'), 16));
    return s;
  };
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) map.set(parseInt(m[1], 16), hexToStr(m[2]));
  }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
      const lo = parseInt(m[1], 16);
      const hi = parseInt(m[2], 16);
      if (hi - lo > 65535) continue;
      if (m[3].startsWith('[')) {
        const items = Array.from(m[3].matchAll(/<([0-9a-fA-F]*)>/g), (x) => x[1]);
        items.forEach((h, i) => map.set(lo + i, hexToStr(h)));
      } else {
        const base = m[3].slice(1, -1);
        const start = parseInt(base.slice(-4) || '0', 16);
        const prefix = hexToStr(base.slice(0, -4));
        for (let c = lo; c <= hi; c++) map.set(c, prefix + String.fromCharCode(start + (c - lo)));
      }
    }
  }
  return { map, bytes };
}

/** Windows-1252 differences from Latin-1 for 0x80–0x9F (WinAnsiEncoding). */
const WIN_ANSI: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x84: '„', 0x85: '…', 0x8a: 'Š', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’',
  0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x9a: 'š', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

function loadFont(doc: PdfDoc, ref: PdfValue | undefined, cache: Map<PdfValue, Font>): Font {
  const key = ref ?? 'none';
  const hit = cache.get(key);
  if (hit) return hit;
  const d = doc.dict(ref);
  const subtype = (doc.get(d.Subtype) as PdfName | undefined)?.name;
  let toUnicode: Map<number, string> | null = null;
  let bytesPerCode = subtype === 'Type0' ? 2 : 1;
  const tu = doc.obj(d.ToUnicode);
  if (tu?.stream) {
    try {
      const cm = parseCMap(latin1(doc.decode(tu)));
      toUnicode = cm.map;
      if (subtype === 'Type0') bytesPerCode = cm.bytes;
    } catch {
      /* fall back to raw codes */
    }
  }
  let widths: (code: number) => number;
  if (subtype === 'Type0') {
    const desc = doc.dict(doc.arr(d.DescendantFonts)[0]);
    const dw = doc.num(desc.DW, 1000);
    const w = doc.arr(desc.W);
    const map = new Map<number, number>();
    for (let i = 0; i < w.length; ) {
      const first = doc.num(w[i]);
      const next = doc.get(w[i + 1]);
      if (Array.isArray(next)) {
        next.forEach((x, j) => map.set(first + j, doc.num(x)));
        i += 2;
      } else {
        const last = doc.num(next);
        const width = doc.num(w[i + 2]);
        for (let c = first; c <= last && c - first < 65536; c++) map.set(c, width);
        i += 3;
      }
    }
    widths = (c) => map.get(c) ?? dw;
  } else {
    const first = doc.num(d.FirstChar);
    const list = doc.arr(d.Widths).map((x) => doc.num(x));
    widths = (c) => list[c - first] ?? 500;
  }
  const font: Font = { bytesPerCode, toUnicode, widths };
  cache.set(key, font);
  return font;
}

function decodeText(font: Font, raw: string): { text: string; width: number; spaces: number } {
  let text = '';
  let width = 0;
  let spaces = 0;
  for (let i = 0; i < raw.length; i += font.bytesPerCode) {
    let code = 0;
    for (let b = 0; b < font.bytesPerCode; b++) code = (code << 8) | (raw.charCodeAt(i + b) || 0);
    const ch = font.toUnicode?.get(code) ?? (font.bytesPerCode === 1 ? (WIN_ANSI[code] ?? String.fromCharCode(code)) : '');
    if (ch === ' ' && font.bytesPerCode === 1) spaces++;
    text += ch;
    width += font.widths(code);
  }
  return { text, width, spaces };
}

type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];
const I: M = [1, 0, 0, 1, 0, 0];

function runContent(doc: PdfDoc, content: string, resources: Record<string, PdfValue>, fontCache: Map<PdfValue, Font>, items: PdfTextItem[], depth = 0) {
  const fonts = doc.dict(resources.Font);
  const xobjects = doc.dict(resources.XObject);
  const lex = new Lexer(content);
  const stack: (PdfValue | { op: string })[] = [];
  let ctm: M = I;
  const saved: M[] = [];
  let tm: M = I;
  let tlm: M = I;
  let font: Font | null = null;
  let size = 12;
  let leading = 0;
  let charSpace = 0;
  let wordSpace = 0;
  let hScale = 1;

  const show = (parts: PdfValue[]) => {
    if (!font) return;
    let text = '';
    let tx = 0;
    const start = mul(tm, ctm);
    for (const p of parts) {
      if (typeof p === 'number') {
        const shift = (-p / 1000) * size * hScale;
        if (p < -200 && text && !text.endsWith(' ')) text += ' ';
        tx += shift;
      } else if (isStr(p)) {
        const d = decodeText(font, p.str);
        text += d.text;
        const glyphs = p.str.length / font.bytesPerCode;
        tx += ((d.width / 1000) * size + charSpace * glyphs + wordSpace * d.spaces) * hScale;
      }
    }
    const scaleY = Math.hypot(start[2], start[3]) || 1;
    const scaleX = Math.hypot(start[0], start[1]) || 1;
    if (text) items.push({ str: text, transform: [start[0], start[1], start[2], start[3], start[4], start[5]], width: tx * scaleX, height: size * scaleY });
    tm = mul([1, 0, 0, 1, tx, 0], tm);
  };

  const nextLine = (tx: number, ty: number) => {
    tlm = mul([1, 0, 0, 1, tx, ty], tlm);
    tm = tlm;
  };

  for (let tok = lex.next(); tok !== undefined; tok = lex.next()) {
    if (!(tok && typeof tok === 'object' && 'op' in tok)) {
      stack.push(tok);
      continue;
    }
    const a = stack.splice(0) as PdfValue[];
    const n = (i: number) => (typeof a[i] === 'number' ? (a[i] as number) : 0);
    switch (tok.op) {
      case 'q':
        saved.push(ctm);
        break;
      case 'Q':
        ctm = saved.pop() ?? I;
        break;
      case 'cm':
        ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], ctm);
        break;
      case 'BT':
        tm = I;
        tlm = I;
        break;
      case 'Tf': {
        const name = a[0];
        font = loadFont(doc, isName(name) ? fonts[name.name] : undefined, fontCache);
        size = n(1);
        break;
      }
      case 'Tc':
        charSpace = n(0);
        break;
      case 'Tw':
        wordSpace = n(0);
        break;
      case 'Tz':
        hScale = n(0) / 100;
        break;
      case 'TL':
        leading = n(0);
        break;
      case 'Td':
        nextLine(n(0), n(1));
        break;
      case 'TD':
        leading = -n(1);
        nextLine(n(0), n(1));
        break;
      case 'Tm':
        tlm = [n(0), n(1), n(2), n(3), n(4), n(5)];
        tm = tlm;
        break;
      case 'T*':
        nextLine(0, -leading);
        break;
      case 'Tj':
        show([a[0]]);
        break;
      case 'TJ':
        show(Array.isArray(a[0]) ? a[0] : []);
        break;
      case "'":
        nextLine(0, -leading);
        show([a[0]]);
        break;
      case '"':
        wordSpace = n(0);
        charSpace = n(1);
        nextLine(0, -leading);
        show([a[2]]);
        break;
      case 'Do': {
        const name = a[0];
        if (!isName(name) || depth > 4) break;
        const xo = doc.obj(xobjects[name.name]);
        const xd = xo && isDict(xo.value) ? xo.value.dict : {};
        if ((doc.get(xd.Subtype) as PdfName | undefined)?.name !== 'Form') break;
        try {
          const m = doc.arr(xd.Matrix).map((x) => doc.num(x));
          const inner: PdfTextItem[] = [];
          runContent(doc, latin1(doc.decode(xo!)), xd.Resources ? doc.dict(xd.Resources) : resources, fontCache, inner, depth + 1);
          const fm = (m.length === 6 ? (m as M) : I);
          const base = mul(fm, ctm);
          for (const it of inner) {
            const t = mul(it.transform as M, base);
            items.push({ ...it, transform: t });
          }
        } catch {
          /* unreadable form: skip */
        }
        break;
      }
      case 'BI': {
        const end = content.indexOf('EI', lex.pos);
        lex.pos = end < 0 ? content.length : end + 2;
        break;
      }
    }
  }
}

export interface PdfPage {
  items: PdfTextItem[];
  /** Largest embedded JPEG on the page (for OCR of scanned pages). */
  jpeg?: Uint8Array;
}

function largestJpeg(doc: PdfDoc, resources: Record<string, PdfValue>): Uint8Array | undefined {
  let best: Uint8Array | undefined;
  for (const v of Object.values(doc.dict(resources.XObject))) {
    const o = doc.obj(v);
    if (!o?.stream || !isDict(o.value)) continue;
    const d = o.value.dict;
    if ((doc.get(d.Subtype) as PdfName | undefined)?.name !== 'Image') continue;
    const f = doc.get(d.Filter);
    const filters = (Array.isArray(f) ? f : f ? [f] : []).map((x) => (isName(x) ? x.name : ''));
    if (filters.length !== 1 || filters[0] !== 'DCTDecode') continue;
    if (!best || o.stream.length > best.length) best = o.stream;
  }
  return best;
}

export function readPdf(bytes: Uint8Array): PdfPage[] {
  const doc = new PdfDoc(bytes);
  if (doc.encrypted) throw new PdfError('Encrypted PDF', 'encrypted');
  const fontCache = new Map<PdfValue, Font>();
  return doc.pages().map((page) => {
    const resources = doc.dict(page.Resources);
    const contents = doc.get(page.Contents);
    const parts = Array.isArray(contents) ? contents : [page.Contents];
    let content = '';
    for (const p of parts) {
      const o = doc.obj(p);
      if (!o) continue;
      try {
        content += latin1(doc.decode(o)) + '\n';
      } catch {
        /* unsupported filter: skip this stream */
      }
    }
    const items: PdfTextItem[] = [];
    try {
      runContent(doc, content, resources, fontCache, items);
    } catch {
      /* keep what was read */
    }
    return { items, jpeg: largestJpeg(doc, resources) };
  });
}
