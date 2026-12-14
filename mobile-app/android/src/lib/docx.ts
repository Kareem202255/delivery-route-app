import JSZip from 'jszip';

/** Text content of a .docx: top-level tables as rows of cell text, plus the plain paragraph text. */
export interface DocxContent {
  tables: string[][][];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e] ?? m),
  );

/** Text of a run of WordprocessingML: `<w:t>` text, tabs and line breaks. */
function runText(xml: string, tab: string, br: string): string {
  let out = '';
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:(?:br|cr)(?:\s[^>]*)?\/>/g)) {
    if (m[1] !== undefined) out += unescapeXml(m[1]);
    else if (m[0].startsWith('<w:tab')) out += tab;
    else out += br;
  }
  return out;
}

function paragraphs(xml: string, tab = '\t', br = '\n'): string[] {
  return Array.from(xml.matchAll(/<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g), (m) => runText(m[1] ?? '', tab, br));
}

/** Splits `xml` into top-level `<tag>…</tag>` blocks (nested blocks of the same tag stay inside their parent). */
function topLevel(xml: string, tag: string): { start: number; end: number; inner: string }[] {
  const re = new RegExp(`<(/?)${tag}(?:\\s[^>]*)?>`, 'g');
  const out: { start: number; end: number; inner: string }[] = [];
  let depth = 0;
  let start = 0;
  let innerStart = 0;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[0].endsWith('/>')) continue;
    if (!m[1]) {
      if (depth++ === 0) {
        start = m.index;
        innerStart = m.index + m[0].length;
      }
    } else if (depth > 0 && --depth === 0) {
      out.push({ start, end: m.index + m[0].length, inner: xml.slice(innerStart, m.index) });
    }
  }
  return out;
}

export function parseDocumentXml(xml: string): DocxContent {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml)?.[1] ?? xml;
  const tables = topLevel(body, 'w:tbl').map((t) =>
    topLevel(t.inner, 'w:tr').map((r) =>
      topLevel(r.inner, 'w:tc').map((c) => paragraphs(c.inner, ' ', ' ').join(' ').replace(/\s+/g, ' ').trim()),
    ),
  );
  return { tables, text: paragraphs(body).join('\n') };
}

export async function readDocx(bytes: Uint8Array): Promise<DocxContent> {
  const zip = await JSZip.loadAsync(bytes);
  const doc = zip.file('word/document.xml');
  if (!doc) throw new Error('No document.xml in this Word file');
  return parseDocumentXml(await doc.async('string'));
}
