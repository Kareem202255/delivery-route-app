import { PAGE_FOOTER } from './parse';

/** The subset of a pdf.js TextItem needed to rebuild lines. `transform[4]`/`[5]` are x/y (PDF y grows upwards). */
export interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

/**
 * Rebuilds reading-order lines from positioned text runs: items whose baselines are within ~half a line height
 * are one line (top to bottom, then left to right). Small gaps become a space, wide gaps (table columns)
 * become a tab so `parseText` can treat a table as rows.
 */
export function reconstructLines(items: PdfTextItem[]): string[] {
  const runs = items
    .filter((i) => i.str.trim() !== '')
    .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.height) || 10 }));
  if (runs.length === 0) return [];

  runs.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: (typeof runs)[] = [];
  for (const r of runs) {
    const row = rows[rows.length - 1];
    if (row) {
      const y = row.reduce((s, x) => s + x.y, 0) / row.length;
      const h = Math.max(...row.map((x) => x.h), r.h);
      if (Math.abs(y - r.y) <= h * 0.5) {
        row.push(r);
        continue;
      }
    }
    rows.push([r]);
  }

  return rows
    .map((row) => {
      row.sort((a, b) => a.x - b.x);
      let line = '';
      let end = -Infinity;
      for (const r of row) {
        const gap = r.x - end;
        if (line) {
          if (gap > r.h * 1.5) line = line.trimEnd() + '\t';
          else if (gap > r.h * 0.15 && !/\s$/.test(line) && !/^\s/.test(r.str)) line += ' ';
        }
        line += line.endsWith('\t') ? r.str.trimStart() : r.str;
        end = r.x + r.w;
      }
      return line.replace(/ {2,}/g, ' ').trim();
    })
    .filter(Boolean);
}

/**
 * If the text looks like a table (at least half the lines have tab-separated cells), returns its rows starting
 * at the first tabbed line. Titles above the table, repeated header rows and "Page 1 of 2" footers are dropped.
 */
export function tableRows(lines: string[]): string[][] | null {
  const tabbed = lines.filter((l) => l.includes('\t')).length;
  if (tabbed < 2 || tabbed < lines.length * 0.5) return null;
  const rows = lines
    .slice(lines.findIndex((l) => l.includes('\t')))
    .filter((l) => !PAGE_FOOTER.test(l.trim()))
    .map((l) => l.split('\t').map((c) => c.trim()));
  const header = rows[0].join('\t').toLowerCase();
  return rows.filter((r, i) => i === 0 || r.join('\t').toLowerCase() !== header);
}

/** A page counts as scanned when its text layer is (almost) empty. */
export function isScannedPage(lines: string[]): boolean {
  return lines.join('').replace(/\s/g, '').length < 20;
}
