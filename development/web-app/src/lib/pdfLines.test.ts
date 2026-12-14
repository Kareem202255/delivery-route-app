import { describe, expect, it } from 'vitest';
import { isScannedPage, reconstructLines, tableRows, type PdfTextItem } from './pdfLines';
import { parseRows, parseText } from './parse';

/** Mock pdf.js text item: x/y in PDF units (y grows upwards), approx. 0.5em per character. */
const item = (str: string, x: number, y: number, h = 10, w = str.length * h * 0.5): PdfTextItem => ({
  str,
  transform: [h, 0, 0, h, x, y],
  width: w,
  height: h,
});

describe('reconstructLines', () => {
  it('orders lines top to bottom and runs left to right, regardless of item order', () => {
    const lines = reconstructLines([
      item('Berlin', 115, 700),
      item('Gartenweg 7', 50, 680),
      item('Hauptstr. 5,', 50, 700),
    ]);
    expect(lines).toEqual(['Hauptstr. 5, Berlin', 'Gartenweg 7']);
  });

  it('groups runs with slightly different baselines (sub-pixel jitter, mixed fonts)', () => {
    expect(reconstructLines([item('Torstraße', 50, 500), item('1', 100, 501.8), item('3x', 110, 499)])).toEqual([
      'Torstraße 1 3x',
    ]);
  });

  it('joins character-split runs without inserting spaces', () => {
    // Some generators emit one item per glyph with no gap between them.
    const glyphs = 'Weg 9'.split('').map((c, i) => item(c, 50 + i * 5, 400, 10, 5));
    expect(reconstructLines(glyphs)).toEqual(['Weg 9']);
  });

  it('puts a tab between table columns so the row parser sees cells', () => {
    const lines = reconstructLines([
      item('Address', 50, 700),
      item('Qty', 300, 700),
      item('Hauptstr. 5, 10115 Berlin', 50, 685),
      item('3', 300, 685),
      item('Gartenweg 7, 10117 Berlin', 50, 670),
      item('1', 300, 670),
    ]);
    expect(lines).toEqual(['Address\tQty', 'Hauptstr. 5, 10115 Berlin\t3', 'Gartenweg 7, 10117 Berlin\t1']);
    expect(parseText(lines.join('\n')).map((d) => [d.address, d.parcels])).toEqual([
      ['Hauptstr. 5, 10115 Berlin', 3],
      ['Gartenweg 7, 10117 Berlin', 1],
    ]);
  });

  it('skips whitespace-only items and empty pages', () => {
    expect(reconstructLines([item(' ', 50, 700), item('', 60, 700)])).toEqual([]);
    expect(reconstructLines([])).toEqual([]);
  });

  it('does not double spaces when items already carry them', () => {
    expect(reconstructLines([item('14 Baker ', 50, 300), item('St', 98, 300)])).toEqual(['14 Baker St']);
  });
});

describe('tableRows', () => {
  it('drops a title above the table, repeated headers and page footers', () => {
    const rows = tableRows([
      'Delivery list 13.12.2026',
      'Address\tQty',
      'Hauptstrasse 5, 10115 Berlin\t3',
      'Page 1 of 2',
      'Address\tQty',
      'Gartenweg 7, 10117 Berlin\t1',
      'Torstrasse 1, 10119 Berlin',
    ]);
    expect(rows).toEqual([
      ['Address', 'Qty'],
      ['Hauptstrasse 5, 10115 Berlin', '3'],
      ['Gartenweg 7, 10117 Berlin', '1'],
      ['Torstrasse 1, 10119 Berlin'],
    ]);
    expect(parseRows(rows!).map((d) => [d.address, d.parcels])).toEqual([
      ['Hauptstrasse 5, 10115 Berlin', 3],
      ['Gartenweg 7, 10117 Berlin', 1],
      ['Torstrasse 1, 10119 Berlin', 1],
    ]);
  });

  it('returns null for plain lists', () => {
    expect(tableRows(['Hauptstr. 5 3x', 'Gartenweg 7', 'Weg 9\tnote'])).toBeNull();
  });
});

describe('isScannedPage', () => {
  it('treats pages with (almost) no text as scanned', () => {
    expect(isScannedPage([])).toBe(true);
    expect(isScannedPage(['Page 1'])).toBe(true);
    expect(isScannedPage(['Hauptstr. 5, 10115 Berlin'])).toBe(false);
  });
});
