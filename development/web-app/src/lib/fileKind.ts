export type FileKind = 'image' | 'pdf' | 'docx' | 'doc' | 'sheet' | 'csv' | 'text' | 'unknown';

const ext = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';

const startsWith = (b: Uint8Array, sig: number[]) => sig.every((v, i) => b[i] === v);

const contains = (b: Uint8Array, ascii: string) => {
  const s = Array.from(ascii, (c) => c.charCodeAt(0));
  outer: for (let i = 0; i <= b.length - s.length; i++) {
    for (let j = 0; j < s.length; j++) if (b[i + j] !== s[j]) continue outer;
    return true;
  }
  return false;
};

/**
 * Auto-detects the import type from the file's first bytes, falling back to extension and MIME type
 * (files shared from other apps often have a wrong or missing extension).
 */
export function detectFileKind(name: string, mime: string, head: Uint8Array): FileKind {
  const e = ext(name);
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46])) return 'pdf'; // %PDF
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) {
    // ZIP container: Word vs Excel/ODS by extension, else by entry names near the start.
    if (e === 'docx' || contains(head, 'word/')) return 'docx';
    if (['xlsx', 'xlsm', 'ods'].includes(e) || contains(head, 'xl/')) return 'sheet';
    return mime.includes('word') ? 'docx' : 'sheet';
  }
  if (startsWith(head, [0xd0, 0xcf, 0x11, 0xe0])) return e === 'xls' || mime.includes('excel') ? 'sheet' : 'doc'; // OLE
  if (
    mime.startsWith('image/') ||
    startsWith(head, [0xff, 0xd8, 0xff]) ||
    startsWith(head, [0x89, 0x50, 0x4e, 0x47]) ||
    (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && contains(head.subarray(8, 12), 'WEBP')) ||
    contains(head.subarray(4, 12), 'ftyphei') ||
    contains(head.subarray(4, 12), 'ftypmif')
  )
    return 'image';
  if (e === 'doc') return 'doc';
  if (e === 'docx') return 'docx';
  if (['xlsx', 'xls', 'ods', 'xlsm'].includes(e)) return 'sheet';
  if (e === 'csv' || mime === 'text/csv') return 'csv';
  if (e === 'txt' || e === 'tsv' || mime.startsWith('text/')) return 'text';
  return head.includes(0) ? 'unknown' : 'text';
}
