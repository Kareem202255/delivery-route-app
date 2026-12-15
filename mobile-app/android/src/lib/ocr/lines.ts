import type { OcrLine } from './types';

/** One line as returned by the native `MlkitOcr.recognize` (Android ML Kit Text Recognition v2). */
export interface NativeLine {
  text: string;
  /** 0–1; ML Kit reports per-line confidence. */
  confidence: number;
  /** Pixels in the upright image, y grows downwards. */
  frame?: { left: number; top: number; right: number; bottom: number };
}

/** 0–1 → 0–100. Missing or invalid values count as 0, so the line is flagged amber instead of trusted. */
export const toPercent = (c: unknown) =>
  typeof c === 'number' && Number.isFinite(c) ? Math.round(Math.min(1, Math.max(0, c)) * 100) : 0;

type Box = { text: string; confidence: number; left: number; right: number; cy: number; h: number };

/**
 * Turns one page of ML Kit lines into reading-order `OcrLine`s. ML Kit groups text into blocks, so a table row
 * ("Hauptstr. 5, Berlin" … "3x") often comes back as separate lines from different blocks. Lines whose vertical
 * centres are within ~half a line height are joined left to right into one row (like tesseract's lines on the web);
 * the row keeps its lowest confidence so one doubtful cell flags the whole stop. Without frames, ML Kit order is kept.
 */
export function toOcrLines(raw: readonly NativeLine[], page: number): OcrLine[] {
  const valid = raw.filter((l) => typeof l?.text === 'string' && l.text.trim() !== '');
  if (!valid.every((l) => l.frame)) {
    return valid.map((l) => ({ text: l.text.trim(), confidence: toPercent(l.confidence), page }));
  }

  const boxes: Box[] = valid.map((l) => {
    const f = l.frame!;
    return {
      text: l.text.trim(),
      confidence: toPercent(l.confidence),
      left: f.left,
      right: f.right,
      cy: (f.top + f.bottom) / 2,
      h: Math.max(1, f.bottom - f.top),
    };
  });
  boxes.sort((a, b) => a.cy - b.cy || a.left - b.left);

  const rows: Box[][] = [];
  for (const b of boxes) {
    const row = rows[rows.length - 1];
    if (row) {
      const cy = row.reduce((s, x) => s + x.cy, 0) / row.length;
      const h = Math.min(b.h, ...row.map((x) => x.h));
      if (Math.abs(b.cy - cy) <= h * 0.5) {
        row.push(b);
        continue;
      }
    }
    rows.push([b]);
  }

  return rows.map((row) => {
    row.sort((a, b) => a.left - b.left);
    return {
      text: row.map((b) => b.text).join(' '),
      confidence: Math.min(...row.map((b) => b.confidence)),
      page,
    };
  });
}
