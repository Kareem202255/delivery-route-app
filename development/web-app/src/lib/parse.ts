import type { DraftStop } from '../types';
import { uid } from './id';
import { DEVICE_LOW_CONFIDENCE } from './ocr/types';

const MAX_PARCELS = 99;

const COUNT_PATTERNS: RegExp[] = [
  // "3 parcels", "3 Pakete", "3 pcs", "3 Stück"
  /\b(\d{1,2})\s*(?:parcels?|packages?|pkgs?|pakete?|paket|pcs|stk|st(?:ü|ue)ck)(?![a-zäöü])/i,
  // "Pakete: 3", "parcels=3", "qty 3"
  /\b(?:parcels?|packages?|pakete?|paket|qty|anzahl|pcs|stk)\s*[:=]?\s*(\d{1,2})\b/i,
  // "3x", "3 x", "3×"
  /(?:^|\s|,|;)(\d{1,2})\s*[x×](?=\s|$|,|;)/i,
  // "x3"
  /(?:^|\s|,|;)[x×]\s*(\d{1,2})(?=\s|$|,|;)/i,
];

const NOTE_KEYWORD = /\b(?:note|notes|notiz|hinweis|info)\s*[:=]\s*(.+)$/i;
// Keyword-prefixed numbers, or numbers starting with "+" / "0" (avoids eating "12 10115" house number + postcode).
const PHONE_KEYWORD = /\b(?:tel|phone|telefon|mobile|ph)\.?\s*[:=]?\s*(\+?\d[\d\s/().-]{5,}\d)/i;
const PHONE_BARE = /(?:^|\s|,)((?:\+|0)\d[\d\s/-]{7,}\d)(?=$|\s|,)/;

export interface LineParse {
  address: string;
  parcels: number;
  note?: string;
  phone?: string;
  /** The line said 0 parcels; `parcels` was set to 1 and the draft is flagged. */
  zeroParcels?: boolean;
}

const EMOJI = '[\\p{Extended_Pictographic}\\u{1F1E6}-\\u{1F1FF}\\u{1F3FB}-\\u{1F3FF}\\uFE0F\\u200D\\u20E3]';
const EMOJI_EDGE = new RegExp(`^(?:${EMOJI}|\\s)+|(?:${EMOJI}|\\s)+$`, 'gu');
const EMOJI_MID = new RegExp(`\\s*(?:${EMOJI})+\\s*`, 'gu');

function tidy(s: string): string {
  return s
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,;:|\-–—‒―]+|[\s,;:|\-–—‒―]+$/g, '')
    .trim();
}

// "ß" as OCR misreads it at the end of a street name: TorstraRe, Oranienstrafe, AdalbertstraBe, Stra8e.
// Typed text only gets the forms that are never correct; OCR text also gets strale/strae/strafte/strasse …
const SZ_TYPED = '[BRF8$f]';
const SZ_OCR = '(?:[BRF8$Il1|]|f[st]?|fi|li|ls|ss|)';

/** Repairs misread "ß" in German street suffixes ("Torstrafe" → "Torstraße"). */
export function fixStreetSuffix(s: string, ocr = false): string {
  const re = new RegExp(`(\\p{L}*)([sS])tra(${ocr ? SZ_OCR : SZ_TYPED})e(?![\\p{L}\\p{N}])`, 'gu');
  return s.replace(re, (m, pre: string, S: string, x: string, offset: number, all: string) => {
    if (pre.length === 1) return m;
    if (!pre) {
      // A word on its own ("Potsdamer StraBe 100"): only capitalised, and "Strafe" (a real word) only before a number.
      if (S !== 'S') return m;
      if (/^f$/i.test(x) && !/^\s*\d/.test(all.slice(offset + m.length))) return m;
    }
    return `${pre}${S}traße`;
  });
}

/** A street suffix that still looks garbled after `fixStreetSuffix` ("Hauntstrane", typed "Leopoldstrae"). */
const GARBLED_SUFFIX = /\p{L}{2,}stra(?!(?:ße|sse)(?![\p{L}]))[\p{L}$8|]{0,2}e(?![\p{L}])/iu;

/** Extracts address, parcel count, note and phone from one free-text line. */
export function parseLine(raw: string): LineParse {
  let s = fixStreetSuffix(raw.replace(/\t/g, ' ').trim());
  // Leading/trailing emojis go; one between address and text separates a note ("Berlin 1x 🔔 klingeln").
  s = s.replace(EMOJI_EDGE, '').replace(EMOJI_MID, ' | ');
  // Leading list markers: "1.", "2)", "-", "•", "*"
  s = s.replace(/^\s*(?:\d{1,3}[.)]\s+|[-•*]\s+)/, '');

  let note: string | undefined;
  const noteMatch = s.match(NOTE_KEYWORD);
  if (noteMatch) {
    note = noteMatch[1].trim();
    s = s.slice(0, noteMatch.index);
  }
  const paren = s.match(/\(([^)]*)\)/);
  if (paren) {
    const inner = paren[1];
    // A parenthesised count like "(3x)" is handled below; anything else is a note.
    if (!COUNT_PATTERNS.some((p) => p.test(` ${inner} `))) {
      note = note ? `${inner.trim()}; ${note}` : inner.trim();
      s = s.replace(paren[0], ' ');
    } else {
      s = s.replace(paren[0], ` ${inner} `);
    }
  }
  let phone: string | undefined;
  const phoneMatch = s.match(PHONE_KEYWORD) ?? s.match(PHONE_BARE);
  if (phoneMatch && phoneMatch[1].replace(/\D/g, '').length >= 7) {
    phone = phoneMatch[1].replace(/[\s/().-]/g, '');
    s = s.replace(phoneMatch[0], ' ');
  }

  let parcels = 1;
  let zeroParcels = false;
  for (const p of COUNT_PATTERNS) {
    const m = s.match(p);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > 0) parcels = Math.min(n, MAX_PARCELS);
      else zeroParcels = true;
      s = s.replace(m[0], ' ');
      break;
    }
  }

  // Counted above so "Torstraße 125 👉 2 Pakete" keeps its count; whatever else follows the emoji is a note.
  const pipe = s.match(/\s\|(?:\s|$)/);
  if (pipe) {
    const rest = tidy(s.slice(pipe.index! + pipe[0].length).replace(/\s*\|\s*/g, '; '));
    s = s.slice(0, pipe.index);
    if (rest) note = note ? `${note}; ${rest}` : rest;
  }

  // "Invalidenstraße 50 – zw. 9-10 Uhr": text after a spaced dash is a note, not part of the address.
  const dash = s.match(/\s[–—‒―]\s+(.*\p{L}{2,}.*)$/u);
  if (dash && /\d/.test(s.slice(0, dash.index)) && !POSTCODE.test(dash[1])) {
    const rest = tidy(dash[1]);
    note = note ? `${rest}; ${note}` : rest;
    s = s.slice(0, dash.index);
  }
  s = s.replace(/[\s,;\-–—‒―]+(?:bitte|pls|please)[\s!.]*$/i, '');

  const split = splitTrailingNote(s);
  if (split) {
    s = split.address;
    note = note ? `${split.note}; ${note}` : split.note;
  }

  const r: LineParse = { address: tidy(s), parcels, note: note ? tidy(note) : undefined, phone };
  if (zeroParcels) r.zeroParcels = true;
  return r;
}

const NOTE_START =
  /[\s,;]+(?=(?:bitte|klingeln|bis|ab|nach|hinterhof|hof|tür|tuer|etage|og|eg|links|rechts|bei|c\/o|nachbarn?|garage|please|ring|leave|after|before)(?![\p{L}]))/giu;
/** The address part before a note ends in a house number ("Hauptstraße 5"), postcode + city or an English street word. */
const ENDS_WITH_NUMBER = /\p{L}{2,}\.?\s*\d{1,4}\s?[a-z]?(?:\s*[-/]\s*\d{1,4}[a-z]?)?$/iu;
const ENDS_WITH_CITY = /(?<![\p{N}])\d{4,5}\s+\p{L}[\p{L}.-]*(?:\s+\p{L}[\p{L}.-]*)?$/u;
const ENDS_WITH_EN_STREET = /\d.*\s(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane|way|drive)$/iu;

/** "Hauptstraße 5 bitte klingeln" → address + note "bitte klingeln". "Hauptstraße 5 bis 7" is a range, not a note. */
function splitTrailingNote(s: string): { address: string; note: string } | null {
  for (const m of s.matchAll(NOTE_START)) {
    const address = s.slice(0, m.index);
    const note = s.slice(m.index + m[0].length);
    if (!/\d/.test(address)) continue;
    if (!ENDS_WITH_NUMBER.test(address) && !ENDS_WITH_CITY.test(address) && !ENDS_WITH_EN_STREET.test(address)) continue;
    if (/^bis\s+\d{1,4}(?![\p{N}])[a-z]?(?!\s*(?:uhr|h(?![\p{L}])|:|\.\d))/iu.test(note)) continue;
    return { address, note: tidy(note) };
  }
  return null;
}

const POSTCODE = /(?<![\p{L}\p{N}])\d{5}(?![\p{N}])/u;
const STREET_SUFFIX =
  /\p{L}{2,}(?:str\.?|straße|strasse|weg|allee|platz|damm|ring|gasse|ufer|chaussee|markt|steig|pfad|promenade|graben|zeile)(?![\p{L}])/iu;
const STREET_WORD =
  /(?<![\p{L}])(?:str\.?|straße|strasse|weg|allee|platz|markt|damm|ufer|gasse|chaussee|street|st\.|road|rd\.?|avenue|ave\.?|lane|way|drive|close|square|place)(?![\p{L}])/iu;
/** Words that come before/after a number but don't make a street: "Tour 4711", "Seite 2", "12 Uhr". */
const NOT_STREET = new Set([
  'tour', 'route', 'seite', 'page', 'nr', 'no', 'uhr', 'datum', 'date', 'paket', 'pakete', 'parcel', 'parcels',
  'stück', 'stk', 'pcs', 'liste', 'lieferliste', 'tel', 'telefon', 'fax', 'kunde', 'summe', 'gesamt', 'total',
  'stops', 'stopps', 'tag', 'woche', 'kw',
]);

/** Whether a line has something address-shaped: a postcode, a street word, or "Word 12" / "12 Word". */
export function looksLikeAddress(s: string): boolean {
  if (POSTCODE.test(s) || STREET_SUFFIX.test(s) || STREET_WORD.test(s)) return true;
  for (const m of s.matchAll(/(\p{Lu}\p{L}{2,})\.?\s+\d{1,4}[a-z]?(?![\p{L}\p{N}])/gu)) {
    if (!NOT_STREET.has(m[1].toLowerCase())) return true;
  }
  for (const m of s.matchAll(/(?<![\p{L}\p{N}.:])\d{1,4}[a-z]?\s+(\p{Lu}\p{L}{2,})/gu)) {
    if (!NOT_STREET.has(m[1].toLowerCase())) return true;
  }
  return false;
}

/** Chat words that come before a number without making it a house number: "bis 12", "noch 3", "um 10". */
const NOT_STREET_LOWER = new Set([
  ...NOT_STREET, 'bis', 'ab', 'um', 'vor', 'nach', 'zw', 'ca', 'circa', 'etwa', 'von', 'gegen', 'seit', 'für', 'fuer',
  'in', 'im', 'am', 'an', 'auf', 'zu', 'zum', 'zur', 'mit', 'und', 'oder', 'noch', 'nur', 'mal', 'heute', 'morgen',
  'gestern', 'ich', 'du', 'wir', 'sind', 'bin', 'habe', 'hab', 'hat', 'haben', 'es', 'sie', 'er', 'the', 'at', 'by',
  'to', 'of', 'and', 'or', 'on', 'for', 'about', 'approx', 'also', 'min', 'minuten', 'euro', 'eur',
]);
/** "unter den linden 77", "alt-moabit 101": word(s) + house number, any case, not followed by a unit ("12 Uhr", "3 Pakete"). */
const WORD_NUMBER =
  /(?<![\p{L}\p{N}])(\p{L}[\p{L}'’-]*\p{L})\.?\s+\d{1,4}[a-z]?(?![\p{L}\p{N}]|[.:,]\d)(?!\s*(?:uhr|h|min|minuten|std|stunden?|sek|euro|eur|€|%|x|×|pakete?|parcels?|packages?|stück|stk|pcs|stops|stopps|km|kg|m)(?![\p{L}]))/giu;

/** Address-shaped for sure (`true`), maybe — only word(s) + house number, e.g. lowercase chat (`'maybe'`), or not. */
function addressShape(s: string): boolean | 'maybe' {
  if (looksLikeAddress(s)) return true;
  for (const m of s.matchAll(WORD_NUMBER)) {
    if (!NOT_STREET_LOWER.has(m[1].toLowerCase())) return 'maybe';
  }
  return false;
}

/**
 * Enough to keep a line that also looks like a title: a house number plus a street word ("Lieferliste Hauptstraße 5"),
 * or, once a "Tour 3" prefix is gone, anything address-shaped ("Tour 3 alt-moabit 101").
 */
function hasStreetAndNumber(s: string, prefixGone: boolean): boolean {
  if (!HOUSE_NUMBER.test(s.replace(new RegExp(POSTCODE.source, 'gu'), ' '))) return false;
  return prefixGone ? addressShape(s) !== false : STREET_SUFFIX.test(s) || STREET_WORD.test(s);
}

export const PAGE_FOOTER = /^[\s\-–—]*(?:page|seite|s\.)\s*\d+(?:\s*(?:of|von|aus|\/)\s*\d+)?[\s\-–—.]*$/i;
const TITLE =
  /\b(?:lieferliste|lieferschein|tourliste|packliste|delivery list)\b|^\s*(?:tour|route)\s*(?:nr\.?\s*)?\d+|^\s*(?:datum|date|fahrer|driver|stand)\s*:/iu;
/** "Tour 3 – ", "Route 1: ", "Tour Nr. 2 " in front of an address. */
const TOUR_PREFIX = /^\s*(?:tour|route)\s*(?:nr\.?\s*)?\d+(?![\p{N}])[\s:.,;|\-–—‒―]*/iu;
const GREETING =
  /^\s*(?:moin|hallo|hi|hey|servus|guten\s+(?:morgen|tag|abend)|good\s+morning|danke|vielen\s+dank|thanks?|thank\s+you|ok(?:ay)?|alles\s+klar|super|top|viele\s+grüße|liebe\s+grüße|lg|mfg|grüße|gruß|bis\s+später|tschüss|ciao|bye)(?![\p{L}])/iu;

function isHeaderLine(s: string): boolean {
  const cells = s.split(/[\t,;|]|\s{2,}|\s/).map((c) => c.trim()).filter(Boolean);
  return cells.length >= 2 && cells.every((c) => headerCol(c) !== undefined);
}

/**
 * `null` for lines that are not stops: page footers, list titles, column headers, greetings, emoji-only lines.
 * A title line with a street and house number is kept without its "Tour 3 –" prefix.
 * `strict` (OCR, chat messages) also drops lines without anything address-shaped; lines that are only maybe an
 * address (word + house number) are kept with `check` so the driver confirms them.
 */
export function prepareLine(s: string, strict = false): { text: string; check?: true } | null {
  let t = s.replace(EMOJI_EDGE, '').trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return null;
  if (PAGE_FOOTER.test(t)) return null;
  if (TITLE.test(t)) {
    const rest = t.replace(TOUR_PREFIX, '').trim();
    if (!rest || (!hasStreetAndNumber(rest, rest !== t) && !POSTCODE.test(rest))) return null;
    t = rest;
  }
  if (isHeaderLine(t)) return null;
  const shape = addressShape(t);
  if (GREETING.test(t) && shape !== true) return null;
  if (!strict) return { text: t };
  if (!shape) return null;
  return shape === 'maybe' ? { text: t, check: true } : { text: t };
}

export function isJunkLine(s: string, strict = false): boolean {
  return prepareLine(s, strict) === null;
}

const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AaPp]\.?[Mm]\.?)?`;
const DATE = String.raw`\d{1,2}[./]\d{1,2}[./]\d{2,4}`;
const CHAT_PREFIX = new RegExp(String.raw`^\s*\u200E?(?:\[${DATE},?\s+${TIME}\]|${DATE},?\s+${TIME}\s+[-–])\s*(?:[^:]{1,40}:\s+)?`);

/** Strips a WhatsApp export prefix ("[14.12.26, 06:43] Dispo Kevin: ", "14.12.26, 06:43 - Kevin: "). */
export function stripChatPrefix(line: string): { text: string; chat: boolean } {
  const m = line.match(CHAT_PREFIX);
  return m ? { text: line.slice(m[0].length), chat: true } : { text: line, chat: false };
}

export function parseText(text: string): DraftStop[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  // Spreadsheet content pasted as text (tabs or semicolons in most lines) goes through the row parser.
  const delimiter = detectDelimiter(lines);
  if (delimiter && delimiter !== ',') {
    return parseRows(parseCsv(text, delimiter));
  }
  return lines.flatMap((l) => {
    const { text, chat } = stripChatPrefix(l);
    const line = prepareLine(text, chat);
    return line ? [toDraft(line)] : [];
  });
}

function toDraft(line: { text: string; check?: true }): DraftStop {
  const draft: DraftStop = { key: uid('d'), ...parseLine(line.text) };
  if (line.check) draft.checkAddress = true;
  return draft;
}

/** OCR reads "ü"/"ö" as "ii", "u", "ti" …; only cities we know for sure are repaired, street names stay as read. */
const OCR_CITIES: [RegExp, string][] = [
  [/(?<![\p{L}])M(?:ii|u|ti|li)nchen(?![\p{L}])/gu, 'München'],
  [/(?<![\p{L}])Koln(?![\p{L}])/gu, 'Köln'],
  [/(?<![\p{L}])D(?:ii|u|ti)sseldorf(?![\p{L}])/gu, 'Düsseldorf'],
  [/(?<![\p{L}])N(?:ii|u|ti)rnberg(?![\p{L}])/gu, 'Nürnberg'],
];

/**
 * OCR-only clean-up: misread "ß", "1" read as "I’" before "Paket", a stray single character at the end ("…Berlin i"),
 * known city names without their umlaut ("Miinchen").
 */
export function cleanOcrText(s: string): string {
  let out = fixStreetSuffix(s.trim(), true)
    .replace(/(?<=\s)[Il|]['’`]?\s*(?=(?:pakete?|parcels?|stück|stk)(?![\p{L}]))/giu, '1 ')
    .replace(/(?<=\p{L}{3}[.,]?)\s+[^\s\p{N}]$/u, '');
  for (const [re, city] of OCR_CITIES) out = out.replace(re, city);
  return out;
}

/**
 * One draft per OCR line, keeping the line's confidence so unclear lines can be flagged. Drops noise, titles,
 * page footers and other lines without anything address-shaped.
 * `floor` is the engine's confidence threshold (tesseract 70, cloud 80); omitted = `LOW_CONFIDENCE`.
 */
export function parseOcrLines(lines: { text: string; confidence?: number }[], floor?: number): DraftStop[] {
  return lines.flatMap((l) => {
    const line = prepareLine(cleanOcrText(l.text), true);
    if (!line) return [];
    const draft = toDraft(line);
    if (l.confidence !== undefined) draft.confidence = Math.round(l.confidence);
    if (floor !== undefined && floor !== LOW_CONFIDENCE) draft.confidenceFloor = floor;
    return [draft];
  });
}

function detectDelimiter(lines: string[]): string | null {
  const sample = lines.slice(0, 10);
  for (const d of ['\t', ';', ',']) {
    const counts = sample.map((l) => l.split(d).length - 1);
    const withDelim = counts.filter((c) => c > 0).length;
    if (withDelim >= Math.ceil(sample.length * 0.8) && counts.every((c) => c === counts[0])) {
      return d;
    }
  }
  return null;
}

/** Minimal RFC-4180 style CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const d = delimiter ?? detectDelimiter(text.split(/\r?\n/).filter((l) => l.trim())) ?? ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === '') {
      quoted = true;
    } else if (c === d) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** `nr` is a house number right after a street column, otherwise a running index; `index` columns are ignored. */
type Col =
  | 'address' | 'street' | 'house' | 'zip' | 'city' | 'parcels' | 'note' | 'phone' | 'lat' | 'lng' | 'name' | 'index' | 'nr';

const HEADER_MAP: Record<string, Col> = {
  address: 'address', adresse: 'address', addr: 'address', anschrift: 'address', destination: 'address',
  'street address': 'address', 'straße hausnummer': 'address', 'strasse hausnummer': 'address',
  street: 'street', strasse: 'street', 'straße': 'street', str: 'street',
  hausnummer: 'house', hausnr: 'house', 'haus nr': 'house', hnr: 'house', 'house number': 'house', 'house no': 'house',
  'house nr': 'house', housenumber: 'house', number: 'house', 'street number': 'house',
  nr: 'nr', no: 'nr', nummer: 'nr',
  '#': 'index', pos: 'index', position: 'index', 'lfd nr': 'index', lfd: 'index', 'laufende nummer': 'index', index: 'index',
  zip: 'zip', postcode: 'zip', postal: 'zip', plz: 'zip', 'postal code': 'zip', postleitzahl: 'zip',
  city: 'city', town: 'city', ort: 'city', stadt: 'city',
  parcels: 'parcels', parcel: 'parcels', qty: 'parcels', quantity: 'parcels', pakete: 'parcels',
  paket: 'parcels', count: 'parcels', anzahl: 'parcels', packages: 'parcels', pcs: 'parcels', menge: 'parcels',
  'stück': 'parcels', stueck: 'parcels', stk: 'parcels', paketanzahl: 'parcels', 'anzahl pakete': 'parcels',
  note: 'note', notes: 'note', notiz: 'note', hinweis: 'note', comment: 'note', bemerkung: 'note', info: 'note',
  phone: 'phone', tel: 'phone', telefon: 'phone', mobile: 'phone', handy: 'phone',
  lat: 'lat', latitude: 'lat', lng: 'lng', lon: 'lng', long: 'lng', longitude: 'lng',
  name: 'name', recipient: 'name', customer: 'name', kunde: 'name', empfänger: 'name', empfaenger: 'name',
  kundenname: 'name', firma: 'name', company: 'name',
};

function headerCol(cell: string): Col | undefined {
  const k = cell.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[_./]/g, ' ').replace(/\s+/g, ' ').trim();
  return HEADER_MAP[k] ?? HEADER_MAP[k.replace(/\s/g, '')];
}

/** `nr` right after a street column is the house number; elsewhere it stays `nr` until `resolveNr` sees the values. */
function mapHeader(row: string[]): (Col | undefined)[] {
  const mapped = row.map(headerCol);
  const hasHouse = mapped.includes('house');
  return mapped.map((m, i) => (m === 'nr' ? (hasHouse ? 'index' : mapped[i - 1] === 'street' ? 'house' : 'nr') : m));
}

const HOUSE_CELL = /^\d{1,4}\s?[a-z]?(?:\s*[-/]\s*\d{1,4}\s?[a-z]?)?$/i;

function isRunningIndex(values: string[]): boolean {
  return values.length >= 2 && values.every((v, i) => /^\d+$/.test(v) && (i === 0 || +v === +values[i - 1] + 1));
}

/** "Qty,City,Zip,No,Street": a `No`/`Nr` column is the house number when there is a street column and its values look like house numbers. */
function resolveNr(mapped: (Col | undefined)[], rows: string[][]): (Col | undefined)[] {
  let hasHouse = mapped.includes('house');
  const hasStreet = mapped.includes('street');
  return mapped.map((m, j) => {
    if (m !== 'nr') return m;
    const values = rows.map((r) => r[j] ?? '').filter(Boolean);
    if (hasHouse || !hasStreet || !values.length || !values.every((v) => HOUSE_CELL.test(v)) || isRunningIndex(values)) {
      return 'index';
    }
    hasHouse = true;
    return 'house';
  });
}

const TOTAL = /^(?:gesamt|summe|total|totals|sum|insgesamt|gesamtsumme|zwischensumme|subtotal|grand total)(?![\p{L}])/iu;

/** Spreadsheet footers: "Seite 1 von 1", or a "Gesamt"/"Summe"/"Total" row whose other cells are only numbers. */
function isFooterRow(r: string[]): boolean {
  const filled = r.filter(Boolean);
  if (PAGE_FOOTER.test(filled.join(' '))) return true;
  const words = filled.filter((c) => /\p{L}/u.test(c));
  return words.length > 0 && words.every((c) => TOTAL.test(c) || PAGE_FOOTER.test(c));
}

/** Scans the first rows for the header (most recognised column names), skipping titles above it. */
function findHeader(rows: string[][]): { index: number; mapped: (Col | undefined)[] } | null {
  let index = -1;
  let mapped: (Col | undefined)[] = [];
  let score = 0;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const m = mapHeader(rows[i]);
    const s = new Set(m.filter((c) => c && c !== 'index' && c !== 'nr')).size;
    if (s > score) [index, mapped, score] = [i, m, s];
  }
  if (index < 0) return null;
  const core = mapped.some((m) => m === 'address' || m === 'street' || m === 'parcels');
  return score >= 2 || core ? { index, mapped } : null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Columns holding a running number 1, 2, 3 … (Nr, #, Pos): never a parcel count. */
function indexColumns(rows: string[][]): Set<number> {
  const out = new Set<number>();
  if (rows.length < 3) return out;
  const width = Math.max(...rows.map((r) => r.length));
  for (let j = 0; j < width; j++) {
    const nums = rows.map((r) => (/^\d+$/.test(r[j] ?? '') ? parseInt(r[j], 10) : NaN));
    if (nums.every((n, i) => !isNaN(n) && (i === 0 || n === nums[i - 1] + 1))) out.add(j);
  }
  return out;
}

function guessRow(r: string[], skip: Set<number>): DraftStop {
  const cells = r.map((c, i) => (skip.has(i) ? '' : c));
  const smallInts = cells.flatMap((c, i) => (/^\d{1,2}$/.test(c) ? [i] : []));
  let qty = smallInts.length ? smallInts[smallInts.length - 1] : -1;
  // A lone small number right after a street name is its house number.
  const prev = qty > 0 ? cells.slice(0, qty).filter(Boolean).pop() ?? '' : '';
  if (smallInts.length === 1 && (STREET_SUFFIX.test(prev) || STREET_WORD.test(prev)) && !/\d/.test(prev)) qty = -1;
  const parts: string[] = [];
  cells.forEach((c, i) => {
    if (!c || i === qty) return;
    if (/^\d{1,4}[a-z]?$/i.test(c) && parts.length && !/\d/.test(parts[parts.length - 1])) parts[parts.length - 1] += ` ${c}`;
    else parts.push(c);
  });
  const parsed = parseLine(parts.join(', '));
  const draft: DraftStop = { key: uid('d'), ...parsed };
  if (qty >= 0) {
    const n = parseInt(cells[qty], 10);
    draft.parcels = n > 0 ? Math.min(n, MAX_PARCELS) : 1;
    if (n === 0) draft.zeroParcels = true;
  }
  return draft;
}

/** Parses spreadsheet rows (CSV/XLSX). Uses header names when present, otherwise guesses per cell. */
export function parseRows(rows: string[][]): DraftStop[] {
  const clean = rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some((c) => c));
  if (clean.length === 0) return [];

  const header = findHeader(clean);
  if (!header) {
    const body = clean.filter((r) => !isFooterRow(r));
    const skip = indexColumns(body);
    return body.map((r) => guessRow(r, skip));
  }
  const body = clean.slice(header.index + 1).filter((r) => !isFooterRow(r));
  const mapped = resolveNr(header.mapped, body);

  return body.map((r) => {
    const get = (col: Col) =>
      mapped
        .map((m, i) => (m === col ? r[i] ?? '' : ''))
        .filter(Boolean)
        .join(' ');
    let street = get('address') || get('street');
    const house = get('house');
    if (house && !new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(house)}(?![\\p{L}\\p{N}])`, 'u').test(street)) {
      street = `${street} ${house}`.trim();
    }
    const addressParts = [street, [get('zip'), get('city')].filter(Boolean).join(' ')].filter(Boolean);
    const parsed = parseLine(addressParts.join(', '));
    const qtyCell = get('parcels');
    const qty = parseInt(qtyCell, 10);
    const lat = parseFloat(get('lat'));
    const lng = parseFloat(get('lng'));
    const notes = [get('name'), get('note'), parsed.note].filter(Boolean).join('; ');
    const draft: DraftStop = {
      key: uid('d'),
      address: parsed.address,
      parcels: qty > 0 ? Math.min(qty, MAX_PARCELS) : parsed.parcels,
      note: notes || undefined,
      phone: get('phone') || parsed.phone,
    };
    if (qty === 0 || (isNaN(qty) && parsed.zeroParcels)) draft.zeroParcels = true;
    if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      draft.lat = lat;
      draft.lng = lng;
    }
    return draft;
  });
}

const TOKEN_ALIASES: Record<string, string> = { street: 'st', road: 'rd', avenue: 'ave' };

/**
 * Comparison key for duplicate detection only (never shown). Ignores case, spacing and punctuation;
 * treats ß = ss, ä/ö/ü = ae/oe/ue, Straße/Strasse/Str./Str = str (also as a suffix: Hauptstr. = Hauptstraße)
 * and Street = St.
 */
export function normalizeAddress(a: string): string {
  return a
    .normalize('NFC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((t) => TOKEN_ALIASES[t] ?? t.replace(/strasse$/, 'str'))
    .join(' ');
}

export function mergeDuplicates(drafts: DraftStop[]): { stops: DraftStop[]; merged: number } {
  const byKey = new Map<string, DraftStop>();
  const out: DraftStop[] = [];
  let merged = 0;
  for (const d of drafts) {
    const k = normalizeAddress(d.address);
    if (!k) {
      out.push({ ...d });
      continue;
    }
    const existing = byKey.get(k);
    if (existing) {
      existing.parcels = Math.min(existing.parcels + d.parcels, MAX_PARCELS);
      if (d.note && d.note !== existing.note) existing.note = existing.note ? `${existing.note}; ${d.note}` : d.note;
      existing.phone ??= d.phone;
      if (d.zeroParcels) existing.zeroParcels = true;
      if (!d.checkAddress) delete existing.checkAddress;
      if (d.confidence !== undefined) existing.confidence = Math.min(existing.confidence ?? 100, d.confidence);
      if (existing.lat === undefined && d.lat !== undefined) {
        existing.lat = d.lat;
        existing.lng = d.lng;
      }
      merged++;
    } else {
      const copy = { ...d };
      byKey.set(k, copy);
      out.push(copy);
    }
  }
  return { stops: out, merged };
}

export type DraftFlag =
  | 'empty'
  | 'unclear'
  | 'no-number'
  | 'odd-number'
  | 'odd-street'
  | 'check-address'
  | 'short'
  | 'zero-parcels'
  | 'many-parcels';

/** OCR lines below this confidence (0–100) are flagged for the driver to check, unless the draft has its own floor. */
export const LOW_CONFIDENCE = DEVICE_LOW_CONFIDENCE;

export function isLowConfidence(d: Pick<DraftStop, 'confidence' | 'confidenceFloor'>): boolean {
  return d.confidence !== undefined && d.confidence < (d.confidenceFloor ?? LOW_CONFIDENCE);
}

/** A standalone house-number-like token: 1–4 digits, optional letter (5, 5a, 12-14, 7/1). Postcodes (5 digits) don't count. */
const HOUSE_NUMBER = /(?<![\p{L}\p{N}])\d{1,4}[a-z]?(?![\p{L}\p{N}])/iu;
/**
 * Characters OCR produces for unclear digits, which never belong in a house number: standing alone where the number
 * should be ("Gartenweg +, 10115 Berlin") or touching a digit ("Hauptstr. 1?", "#4").
 */
const ODD_NUMBER = /(?:^|[\s,;])[+?#*~=^<>§$%|\\!]+(?=[\s,;]|$)|\d[+?#*~=^<>§$%|\\!]|[+?#*~=^<>§$%|\\!]\d/u;

/** Applies to every import, typed or read by any OCR engine. */
export function houseNumberFlag(address: string): 'no-number' | 'odd-number' | null {
  if (!HOUSE_NUMBER.test(address)) return 'no-number';
  if (ODD_NUMBER.test(address)) return 'odd-number';
  return null;
}

export function flagDraft(d: DraftStop): DraftFlag | null {
  const a = d.address.trim();
  if (!a) return 'empty';
  if (isLowConfidence(d)) return 'unclear';
  if (a.length < 6) return 'short';
  const number = houseNumberFlag(a);
  if (number) return number;
  if (GARBLED_SUFFIX.test(a)) return 'odd-street';
  if (d.checkAddress) return 'check-address';
  if (d.zeroParcels) return 'zero-parcels';
  if (d.parcels > 30) return 'many-parcels';
  return null;
}

export const FLAG_TEXT: Record<DraftFlag, string> = {
  empty: 'Address is empty',
  unclear: 'Hard to read. Check against the original',
  short: 'Address looks too short',
  'no-number': 'No house number found',
  'odd-number': 'House number looks wrong. Check against the original',
  'odd-street': 'Street name looks misread. Check against the original',
  'check-address': 'Check: is this an address?',
  'zero-parcels': 'Parcel count is 0. Set to 1, please check',
  'many-parcels': 'Unusually many parcels',
};
