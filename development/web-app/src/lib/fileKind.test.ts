import { describe, expect, it } from 'vitest';
import { detectFileKind } from './fileKind';

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? Array.from(p, (c) => c.charCodeAt(0)) : p)));

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

describe('detectFileKind', () => {
  it('detects by content even with a wrong or missing extension', () => {
    expect(detectFileKind('manifest', '', bytes('%PDF-1.7'))).toBe('pdf');
    expect(detectFileKind('list.txt', '', bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('image');
    expect(detectFileKind('shot', '', bytes([0x89, 0x50, 0x4e, 0x47]))).toBe('image');
    expect(detectFileKind('IMG_0001', '', bytes([0, 0, 0, 0x18], 'ftypheic'))).toBe('image');
  });

  it('tells Word from Excel inside ZIP containers', () => {
    expect(detectFileKind('route.docx', '', bytes(ZIP))).toBe('docx');
    expect(detectFileKind('route.xlsx', '', bytes(ZIP))).toBe('sheet');
    expect(detectFileKind('download', '', bytes(ZIP, '....word/document.xml'))).toBe('docx');
    expect(detectFileKind('download', '', bytes(ZIP, '....xl/workbook.xml'))).toBe('sheet');
  });

  it('flags legacy .doc but keeps legacy .xls', () => {
    expect(detectFileKind('route.doc', 'application/msword', bytes(OLE))).toBe('doc');
    expect(detectFileKind('route.xls', '', bytes(OLE))).toBe('sheet');
    expect(detectFileKind('route.doc', '', bytes())).toBe('doc');
  });

  it('falls back to extension / MIME for text formats', () => {
    expect(detectFileKind('stops.csv', '', bytes('address,qty'))).toBe('csv');
    expect(detectFileKind('stops.txt', 'text/plain', bytes('1 A St'))).toBe('text');
    expect(detectFileKind('shared', '', bytes('Hauptstr. 5'))).toBe('text');
    expect(detectFileKind('blob.bin', '', bytes([1, 0, 2, 0]))).toBe('unknown');
  });
});
