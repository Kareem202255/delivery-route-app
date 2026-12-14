import { readFileSync } from 'fs';
import { join } from 'path';
import { DOC_UNSUPPORTED, importFile, ImportError, SCAN_UNSUPPORTED } from './importers';
import { flagDraft, mergeDuplicates } from './parse';

const DATA = join(__dirname, '..', '..', 'test-data');
const noop = () => undefined;

async function run(name: string) {
  const bytes = new Uint8Array(readFileSync(join(DATA, name)));
  const { drafts } = await importFile({ name, bytes }, noop, new AbortController().signal);
  const { stops, merged } = mergeDuplicates(drafts);
  return {
    stops: stops.length,
    parcels: stops.reduce((n, d) => n + d.parcels, 0),
    amber: stops.filter((d) => flagDraft(d)).length,
    merged,
    drafts: stops,
  };
}

/** Same targets as the PWA's test-data/README.md ("Expected" column). */
describe('importFile matches the web app on the shared test pack', () => {
  it.each([
    ['01_simple_paste.txt', 10, 24, 0],
    ['02_whatsapp_dispatch.txt', 8, 13, 0],
    ['03_manifest.csv', 20, 37, 0],
    ['03_manifest_semicolon.csv', 20, 37, 0],
    ['04_tour.xlsx', 23, 39, 0],
    ['05a_paragraphs.docx', 8, 13, 0],
    ['05b_table.docx', 8, 15, 0],
    ['06_route_text.pdf', 15, 26, 0],
    ['13_edge_cases.txt', 8, 49, 5],
    ['14_large_200_stops.csv', 200, 416, 0],
  ])('%s → %i stops, %i parcels, %i amber', async (file, stops, parcels, amber) => {
    const r = await run(file);
    expect({ stops: r.stops, parcels: r.parcels, amber: r.amber }).toEqual({ stops, parcels, amber });
  });

  it('merges spelling variants in the Excel tour (Hauptstr./Hauptstraße, ß/ss)', async () => {
    const r = await run('04_tour.xlsx');
    expect(r.merged).toBe(2);
  });

  it('keeps name and Hinweis in the note for CSV manifests', async () => {
    const r = await run('03_manifest_semicolon.csv');
    expect(r.drafts.some((d) => d.note && /\S/.test(d.note))).toBe(true);
    expect(r.drafts.some((d) => /ß|ü|ö|ä/.test(d.address))).toBe(true);
  });

  it('returns no stops for an empty file', async () => {
    expect((await run('15_empty.txt')).stops).toBe(0);
  });

  it('rejects legacy .doc with a clear message', async () => {
    await expect(run('16_old_word.doc')).rejects.toThrow(DOC_UNSUPPORTED);
  });

  it('explains that scanned PDFs need the full build when OCR is not available', async () => {
    await expect(run('07_scanned.pdf')).rejects.toThrow(ImportError);
    await expect(run('07_scanned.pdf')).rejects.toThrow(SCAN_UNSUPPORTED);
  });
});
