// Regenerates the whole import test-data pack (text, CSV, XLSX, DOCX, PDF, photos, ground truth).
// Usage (from delivery-app/):  node test-data/generate.mjs
// Needs: the app's node_modules (xlsx) and Chrome or Edge (for photos and PDFs; set CHROME_PATH if not found).
// All recipient names are fictional. Streets/postcodes are real public places in Berlin and Munich.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { launchBrowser, navigate, evaluate } from './cdp.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const OUT = dirname(fileURLToPath(import.meta.url));
mkdirSync(OUT, { recursive: true });
const write = (name, data) => {
  writeFileSync(join(OUT, name), data);
  console.log('wrote', name);
};

// ---------------------------------------------------------------------------------------------------------------
// Ground truth helpers
// ---------------------------------------------------------------------------------------------------------------
const GT = [];
/** One expected stop. parcels 0 = must NOT be delivered (crossed out). */
const S = (street, no, plz, city, parcels = 1, note = '', flag = 'no') => ({ street, no, plz, city, parcels, note, flag });
const gt = (file, line, s) =>
  GT.push({ file, line_no: line, street: s.street, house_no: s.no, postcode: s.plz, city: s.city, parcels: s.parcels, note: s.note, expect_flag: s.flag });

const FIRST = ['Anna', 'Ben', 'Clara', 'David', 'Ella', 'Finn', 'Greta', 'Hannes', 'Ida', 'Jonas', 'Kira', 'Lukas', 'Mia', 'Noah', 'Olga', 'Paul', 'Rosa', 'Sami', 'Tilda', 'Vito'];
const LAST = ['Beispiel', 'Musterfrau', 'Mustermann', 'Testmann', 'Fiktiva', 'Platzhalter', 'Demohaus', 'Probegut', 'Exempla', 'Blindtext'];
const fakeName = (i) => `${FIRST[i % FIRST.length]} ${LAST[(i * 7 + 3) % LAST.length]}`;

const B = 'Berlin';
const M = 'München';
const IMPLIED = 'Berlin (implied)';

// ---------------------------------------------------------------------------------------------------------------
// 01 simple paste
// ---------------------------------------------------------------------------------------------------------------
const f01 = [
  ['Alexanderplatz 1, 10178 Berlin — 2 Pakete', S('Alexanderplatz', '1', '10178', B, 2)],
  ['Torstraße 125, 10119 Berlin 3x', S('Torstraße', '125', '10119', B, 3)],
  ['Kastanienallee 12, 10435 Berlin Pakete: 2', S('Kastanienallee', '12', '10435', B, 2)],
  ['Oranienstraße 25, 10999 Berlin', S('Oranienstraße', '25', '10999', B, 1)],
  ['Bergmannstraße 15, 10961 Berlin — 1 Paket (klingeln)', S('Bergmannstraße', '15', '10961', B, 1, 'klingeln')],
  ['Schönhauser Allee 36, 10435 Berlin 4x Hinweis: Abstellgenehmigung Garage', S('Schönhauser Allee', '36', '10435', B, 4, 'Abstellgenehmigung Garage')],
  ['Karl-Marx-Allee 90, 10243 Berlin — Pakete: 3', S('Karl-Marx-Allee', '90', '10243', B, 3)],
  ['Hauptstraße 5, 10827 Berlin 2 Pakete (Hinterhaus, klingeln)', S('Hauptstraße', '5', '10827', B, 2, 'Hinterhaus, klingeln')],
  ['Marienplatz 8, 80331 München', S('Marienplatz', '8', '80331', M, 1)],
  ['Leopoldstraße 50, 80802 München — 5 Stück Hinweis: bei Nachbarn abgeben', S('Leopoldstraße', '50', '80802', M, 5, 'bei Nachbarn abgeben')],
];
write('01_simple_paste.txt', f01.map((l) => l[0]).join('\r\n') + '\r\n');
f01.forEach(([, s], i) => gt('01_simple_paste.txt', i + 1, s));

// ---------------------------------------------------------------------------------------------------------------
// 02 WhatsApp dispatch (null = chat noise, not a stop)
// ---------------------------------------------------------------------------------------------------------------
const f02 = [
  ['[14.12.26, 06:42] Dispo Kevin: Moin Leute 👋☀️', null],
  ['[14.12.26, 06:42] Dispo Kevin: Tour für heute, bitte bis 12 Uhr durch 🙏', null],
  ['[14.12.26, 06:43] Dispo Kevin: 📦 Warschauer Str. 33 – 2x', S('Warschauer Straße', '33', '', IMPLIED, 2)],
  ['Boxhagener Straße 20 3 Pakete 🚚', S('Boxhagener Straße', '20', '', IMPLIED, 3)],
  ['Kollwitzstr. 40, 10405', S('Kollwitzstraße', '40', '10405', IMPLIED, 1)],
  ['👉 Danziger Straße 60 (Hinterhof) ', S('Danziger Straße', '60', '', IMPLIED, 1, 'Hinterhof')],
  ['', null],
  ['[14.12.26, 06:44] Dispo Kevin: ach und noch', null],
  ['Prenzlauer Allee 80, 10405 Berlin Pakete: 2', S('Prenzlauer Allee', '80', '10405', B, 2)],
  ['Invalidenstraße 50 – zw. 9-10 Uhr!!', S('Invalidenstraße', '50', '', IMPLIED, 1, 'zw. 9-10 Uhr')],
  ['Brunnenstraße 10, 10119 Berlin 1x 🔔 klingeln', S('Brunnenstraße', '10', '10119', B, 1, 'klingeln')],
  ['Weinmeisterstr 5 bitte 2 Pakete 😅', S('Weinmeisterstraße', '5', '', IMPLIED, 2)],
  ['[14.12.26, 06:45] Dispo Kevin: Danke euch 💪 schönen Tag', null],
];
write('02_whatsapp_dispatch.txt', f02.map((l) => l[0]).join('\r\n') + '\r\n');
f02.forEach(([, s], i) => s && gt('02_whatsapp_dispatch.txt', i + 1, s));

// ---------------------------------------------------------------------------------------------------------------
// 03 manifest CSV (comma) + German Excel style (semicolon, BOM)
// ---------------------------------------------------------------------------------------------------------------
const f03 = [
  ['Alexanderplatz', '1', '10178', B, 2, 'Bitte klingeln, 3. OG'],
  ['Torstraße', '125', '10119', B, 1, ''],
  ['Kastanienallee', '12a', '10435', B, 3, 'Abstellgenehmigung Garage'],
  ['Schönhauser Allee', '36', '10435', B, 1, ''],
  ['Oranienstraße', '25', '10999', B, 2, 'Hinterhaus'],
  ['Bergmannstraße', '15', '10961', B, 1, ''],
  ['Kurfürstendamm', '21', '10719', B, 4, 'Empfang, nicht vor 9 Uhr'],
  ['Müllerstraße', '30', '13353', B, 1, ''],
  ['Kollwitzstraße', '40', '10405', B, 2, 'Nachbar Nr. 12'],
  ['Sonnenallee', '50', '12045', B, 1, ''],
  ['Marienplatz', '8', '80331', M, 2, ''],
  ['Leopoldstraße', '50', '80802', M, 1, 'klingeln'],
  ['Sendlinger Straße', '20', '80331', M, 3, ''],
  ['Türkenstraße', '40', '80799', M, 1, 'Briefkasten zu klein, an Tür'],
  ['Schellingstraße', '30', '80799', M, 2, ''],
  ['Maximilianstraße', '15', '80539', M, 1, ''],
  ['Rosenheimer Straße', '30', '81669', M, 5, 'Rampe hinten'],
  ['Lindwurmstraße', '50', '80337', M, 1, ''],
  ['Augustenstraße', '20', '80333', M, 2, 'Abholstation, Code folgt'],
  ['Dachauer Straße', '25', '80335', M, 1, ''],
];
const header03 = ['Name', 'Straße', 'Hausnummer', 'PLZ', 'Ort', 'Pakete', 'Hinweis'];
const csvCell = (v, d) => {
  const s = String(v);
  return s.includes(d) || s.includes('"') || /[\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows, d) => rows.map((r) => r.map((c) => csvCell(c, d)).join(d)).join('\r\n') + '\r\n';
const rows03 = [header03, ...f03.map((r, i) => [fakeName(i), ...r])];
write('03_manifest.csv', toCsv(rows03, ','));
write('03_manifest_semicolon.csv', '\uFEFF' + toCsv(rows03, ';'));
for (const file of ['03_manifest.csv', '03_manifest_semicolon.csv']) {
  f03.forEach((r, i) => gt(file, i + 2, S(r[0], r[1], r[2], r[3], r[4], [fakeName(i), r[5]].filter(Boolean).join('; '))));
}

// ---------------------------------------------------------------------------------------------------------------
// 04 tour.xlsx: title row, blank row, header, Nr + Qty columns, 2 duplicates in different spelling
// ---------------------------------------------------------------------------------------------------------------
const f04 = [
  ['Hauptstr. 5', '10827', 2, 'Hinterhaus'],
  ['Akazienstraße 10', '10823', 1, ''],
  ['Goltzstraße 15', '10781', 3, ''],
  ['Potsdamer Straße 100', '10785', 1, 'Laden, bis 18 Uhr'],
  ['Bergmannstraße 15', '10961', 2, ''],
  ['Gneisenaustraße 20', '10961', 1, ''],
  ['Oranienstraße 25', '10999', 4, ''],
  ['Adalbertstraße 10', '10999', 1, 'klingeln'],
  ['Kurfürstendamm 21', '10719', 2, ''],
  ['Kantstraße 30', '10623', 1, ''],
  ['Wilmersdorfer Straße 46', '10627', 1, ''],
  ['Hauptstraße 5', '10827', 1, 'zweites Paket, gleicher Empfänger'],
  ['Sonnenallee 50', '12045', 2, ''],
  ['Friedrichstraße 43', '10117', 1, ''],
  ['Bergmannstrasse 15', '10961', 1, ''],
  ['Rosenthaler Straße 40', '10178', 2, ''],
  ['Weinmeisterstraße 5', '10178', 1, ''],
  ['Torstraße 125', '10119', 3, ''],
  ['Brunnenstraße 10', '10119', 1, ''],
  ['Invalidenstraße 50', '10115', 1, 'Pforte'],
  ['Müllerstraße 30', '13353', 2, ''],
  ['Warschauer Straße 33', '10243', 1, ''],
  ['Boxhagener Straße 20', '10245', 2, ''],
  ['Greifswalder Straße 20', '10405', 1, ''],
  ['Prenzlauer Allee 80', '10405', 1, ''],
];
{
  const aoa = [
    ['Tour 12 – Berlin Süd-West – Mo 14.12.2026', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Nr', 'Empfänger', 'Adresse', 'PLZ', 'Ort', 'Qty', 'Bemerkung'],
    ...f04.map((r, i) => [i + 1, fakeName(i + 3), r[0], r[1], B, r[2], r[3]]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }];
  ws['!cols'] = [{ wch: 4 }, { wch: 20 }, { wch: 26 }, { wch: 7 }, { wch: 9 }, { wch: 5 }, { wch: 32 }];
  for (let r = 3; r < aoa.length; r++) ws[XLSX.utils.encode_cell({ r, c: 3 })].t = 's';
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tour 12');
  write('04_tour.xlsx', XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  f04.forEach((r, i) => {
    const [street, no] = [r[0].replace(/\s+\d+\w*$/, ''), r[0].match(/(\d+\w*)$/)[1]];
    const dupe = i === 11 ? 'merges with row 4 (Hauptstr. 5)' : i === 14 ? 'merges with row 8 (Bergmannstraße 15)' : '';
    gt('04_tour.xlsx', i + 4, S(street, no, r[1], B, r[2], [fakeName(i + 3), r[3], dupe].filter(Boolean).join('; ')));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 05 Word documents (minimal OOXML built by hand)
// ---------------------------------------------------------------------------------------------------------------
function zip(entries) {
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 14;
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const n = Buffer.from(name, 'utf8');
    const comp = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, comp);
    centrals.push(ch, n);
    offset += lh.length + n.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const para = (text, bold = false) =>
  `<w:p><w:r>${bold ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
const cell = (text, w, bold = false) =>
  `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${para(text, false).replace('<w:r>', bold ? '<w:r><w:rPr><w:b/></w:rPr>' : '<w:r>')}</w:tc>`;
function table(rows, widths) {
  const border = (s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="888888"/>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
    rows.map((r, i) => `<w:tr>${r.map((c, j) => cell(String(c), widths[j], i === 0)).join('')}</w:tr>`).join('') +
    `</w:tbl>`
  );
}
function docx(bodyXml) {
  const doc =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}` +
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    {
      name: '[Content_Types].xml',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ),
    },
    {
      name: '_rels/.rels',
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ),
    },
    { name: 'word/document.xml', data: Buffer.from(doc) },
  ]);
}

const f05a = [
  ['Lieferliste Dienstag', null],
  ['Rosenheimer Straße 30, 81669 München – 2 Pakete', S('Rosenheimer Straße', '30', '81669', M, 2)],
  ['Lindwurmstraße 50, 80337 München (Hinterhof)', S('Lindwurmstraße', '50', '80337', M, 1, 'Hinterhof')],
  ['Dachauer Straße 25, 80335 München 3x', S('Dachauer Straße', '25', '80335', M, 3)],
  ['Augustenstraße 20, 80333 München – Pakete: 2', S('Augustenstraße', '20', '80333', M, 2)],
  ['Maximilianstraße 15, 80539 München', S('Maximilianstraße', '15', '80539', M, 1)],
  ['Schellingstraße 30, 80799 München – 1 Paket Hinweis: klingeln', S('Schellingstraße', '30', '80799', M, 1, 'klingeln')],
  ['Hohenzollernstraße 60, 80801 München 2x', S('Hohenzollernstraße', '60', '80801', M, 2)],
  ['Türkenstraße 40, 80799 München', S('Türkenstraße', '40', '80799', M, 1)],
  ['Viele Grüße, Dispo', null],
];
write('05a_paragraphs.docx', docx(f05a.map(([t], i) => para(t, i === 0)).join('')));
f05a.forEach(([, s], i) => s && gt('05a_paragraphs.docx', i + 1, s));

const f05b = [
  ['Friedrichstraße 43', '10117', B, 2, 'Empfang'],
  ['Rosenthaler Straße 40', '10178', B, 1, ''],
  ['Kastanienallee 12', '10435', B, 3, 'klingeln'],
  ['Greifswalder Straße 20', '10405', B, 1, ''],
  ['Kantstraße 30', '10623', B, 2, ''],
  ['Sendlinger Straße 20', '80331', M, 1, 'Hinterhaus'],
  ['Kaufingerstraße 10', '80331', M, 4, ''],
  ['Marienplatz 8', '80331', M, 1, 'Abstellgenehmigung Garage'],
];
{
  const rows = [['Empfänger', 'Adresse', 'PLZ', 'Ort', 'Pakete', 'Hinweis'], ...f05b.map((r, i) => [fakeName(i + 5), ...r])];
  write('05b_table.docx', docx(para('Lieferliste Mittwoch', true) + table(rows, [2000, 2600, 900, 1100, 800, 2200]) + para('')));
  f05b.forEach((r, i) => {
    const no = r[0].match(/(\d+\w*)$/)[1];
    gt('05b_table.docx', i + 2, S(r[0].replace(/\s+\d+\w*$/, ''), no, r[1], r[2], r[3], [fakeName(i + 5), r[4]].filter(Boolean).join('; ')));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 06 text PDF table, 07 scanned PDF, photos 08–12 (Chrome below)
// ---------------------------------------------------------------------------------------------------------------
const f06 = [
  ['Alexanderplatz 1', '10178', B, 2, 'Bürogebäude, Empfang'],
  ['Karl-Marx-Allee 90', '10243', B, 1, ''],
  ['Warschauer Straße 33', '10243', B, 3, ''],
  ['Boxhagener Straße 20', '10245', B, 1, 'klingeln'],
  ['Kollwitzstraße 40', '10405', B, 2, ''],
  ['Danziger Straße 60', '10435', B, 1, 'Hinterhof'],
  ['Prenzlauer Allee 80', '10405', B, 1, ''],
  ['Invalidenstraße 50', '10115', B, 4, 'Pforte'],
  ['Brunnenstraße 10', '10119', B, 1, ''],
  ['Torstraße 125', '10119', B, 2, ''],
  ['Leopoldstraße 50', '80802', M, 1, ''],
  ['Schellingstraße 30', '80799', M, 2, 'Abstellgenehmigung'],
  ['Türkenstraße 40', '80799', M, 1, ''],
  ['Maximilianstraße 15', '80539', M, 3, ''],
  ['Marienplatz 8', '80331', M, 1, 'Info-Schalter'],
];
f06.forEach((r, i) => {
  const no = r[0].match(/(\d+\w*)$/)[1];
  gt('06_route_text.pdf', i + 1, S(r[0].replace(/\s+\d+\w*$/, ''), no, r[1], r[2], r[3], [fakeName(i + 8), r[4]].filter(Boolean).join('; ')));
});
const html06 = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: A4 landscape; margin: 16mm 14mm 20mm; }
body { font-family: Arial, sans-serif; font-size: 10pt; color: #111; }
h1 { font-size: 16pt; margin: 0 0 4pt; }
p { margin: 0 0 10pt; }
table { border-collapse: collapse; }
th, td { border: 0.6pt solid #888; padding: 3pt 12pt; text-align: left; white-space: nowrap; }
th { background: #eee; }
.footer { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 9pt; color: #444; }
</style></head><body>
<h1>Routenplan Tour 7</h1>
<p>Fahrer: B. Beispiel</p>
<table><tr><th>Nr</th><th>Empfänger</th><th>Adresse</th><th>PLZ</th><th>Ort</th><th>Pakete</th><th>Hinweis</th></tr>
${f06.map((r, i) => `<tr><td>${i + 1}</td><td>${fakeName(i + 8)}</td><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('\n')}
</table>
<div class="footer">Seite 1 von 1</div>
</body></html>`;

const f07 = [
  ['Kantstraße 30, 10623 Berlin', 2],
  ['Wilmersdorfer Straße 46, 10627 Berlin', 1],
  ['Müllerstraße 30, 13353 Berlin', 3],
  ['Adalbertstraße 10, 10999 Berlin', 1],
  ['Gneisenaustraße 20, 10961 Berlin', 2],
  ['Akazienstraße 10, 10823 Berlin', 1],
  ['Goltzstraße 15, 10781 Berlin', 1],
  ['Potsdamer Straße 100, 10785 Berlin', 2],
  ['Rosenthaler Straße 40, 10178 Berlin', 1],
  ['Weinmeisterstraße 5, 10178 Berlin', 4],
];
const pak = (n) => `${n} ${n === 1 ? 'Paket' : 'Pakete'}`;
const splitAddr = (a) => {
  const m = a.match(/^(.+?)\s+(\d+\w*),\s*(\d{5})\s+(.+)$/);
  return { street: m[1], no: m[2], plz: m[3], city: m[4] };
};
f07.forEach(([a, n], i) => {
  const p = splitAddr(a);
  gt('07_scanned.pdf', i + 2, S(p.street, p.no, p.plz, p.city, n));
});

const f08 = [
  ['Alexanderplatz 1, 10178 Berlin', 2, ''],
  ['Karl-Marx-Allee 90, 10243 Berlin', 1, ''],
  ['Torstraße 125, 10119 Berlin', 3, ''],
  ['Kastanienallee 12, 10435 Berlin', 1, ''],
  ['Oranienstraße 25, 10999 Berlin', 2, ''],
  ['Bergmannstraße 15, 10961 Berlin', 1, 'klingeln'],
  ['Schönhauser Allee 36, 10435 Berlin', 4, ''],
  ['Hauptstraße 5, 10827 Berlin', 2, ''],
  ['Friedrichstraße 43, 10117 Berlin', 1, ''],
  ['Kurfürstendamm 21, 10719 Berlin', 2, ''],
  ['Sonnenallee 50, 12045 Berlin', 1, ''],
  ['Warschauer Straße 33, 10243 Berlin', 3, ''],
];
const printedLines = (list, start = 1) => list.map(([a, n, note], i) => `${i + start}. ${a} – ${pak(n)}${note ? ` (${note})` : ''}`);
for (const [file, flag] of [
  ['08_printed_photo.jpg', 'no'],
  ['11_blurry_lowlight.jpg', 'yes'],
]) {
  f08.forEach(([a, n, note], i) => {
    const p = splitAddr(a);
    gt(file, i + 2, S(p.street, p.no, p.plz, p.city, n, note, flag));
  });
}

const f09 = [
  ['MARIENPLATZ 8, 80331 MÜNCHEN 2x', S('Marienplatz', '8', '80331', M, 2)],
  ['LEOPOLDSTR. 50, 80802 MÜNCHEN', S('Leopoldstraße', '50', '80802', M, 1)],
  ['SENDLINGER STR. 20, 80331 MÜNCHEN 3x', S('Sendlinger Straße', '20', '80331', M, 3)],
  ['KAUFINGERSTR. 10, 80331 MÜNCHEN', S('Kaufingerstraße', '10', '80331', M, 1)],
  ['SCHELLINGSTR. 30, 80799 MÜNCHEN 2x', S('Schellingstraße', '30', '80799', M, 2)],
  ['TÜRKENSTR. 40, 80799 MÜNCHEN (KLINGELN)', S('Türkenstraße', '40', '80799', M, 1, 'klingeln')],
  ['ROSENHEIMER STR. 30, 81669 MÜNCHEN 4x', S('Rosenheimer Straße', '30', '81669', M, 4)],
  ['AUGUSTENSTR. 20, 80333 MÜNCHEN', S('Augustenstraße', '20', '80333', M, 1)],
];
f09.forEach(([, s], i) => gt('09_handwritten_neat.jpg', i + 1, s));

// {7} = a hand-drawn 7 with a crossbar that looks like "+". strike = crossed out.
const f10 = [
  [{ text: 'Kollwitzstr. 40   2x' }, S('Kollwitzstraße', '40', '', IMPLIED, 2)],
  [{ text: 'Danziger Str. 60, 10435' }, S('Danziger Straße', '60', '10435', IMPLIED, 1)],
  [{ text: 'Gneisenaustr. {7}   3x' }, S('Gneisenaustraße', '7', '', IMPLIED, 3, 'the 7 is drawn like a "+"', 'yes')],
  [{ text: 'Akazienstr. 10 (Hinterhof)' }, S('Akazienstraße', '10', '', IMPLIED, 1, 'Hinterhof')],
  [{ text: 'Müllerstr. 30', strike: true }, S('Müllerstraße', '30', '', IMPLIED, 0, 'CROSSED OUT: must not be delivered', 'yes')],
  [{ text: 'Goltzstr. 15, 10781' }, S('Goltzstraße', '15', '10781', IMPLIED, 1)],
  [{ text: 'Potsdamer Str. 100  x3' }, S('Potsdamer Straße', '100', '', IMPLIED, 3)],
  [{ text: 'Sonnenallee 50   2x' }, S('Sonnenallee', '50', '', IMPLIED, 2)],
];
f10.forEach(([, s], i) => gt('10_handwritten_messy.jpg', i + 1, s));

const f12a = [
  ['Marienplatz 8, 80331 München', 2],
  ['Sendlinger Straße 20, 80331 München', 1],
  ['Kaufingerstraße 10, 80331 München', 3],
  ['Maximilianstraße 15, 80539 München', 1],
  ['Leopoldstraße 50, 80802 München', 2],
  ['Schellingstraße 30, 80799 München', 1],
  ['Türkenstraße 40, 80799 München', 2],
  ['Hohenzollernstraße 60, 80801 München', 1],
];
const f12b = [
  ['Augustenstraße 20, 80333 München', 2],
  ['Dachauer Straße 25, 80335 München', 1],
  ['Lindwurmstraße 50, 80337 München', 3],
  ['Rosenheimer Straße 30, 81669 München', 1],
  ['Sendlinger Straße 20, 80331 München', 1],
  ['Schwanthalerstraße 10, 80336 München', 2],
  ['Nymphenburger Straße 100, 80636 München', 1],
];
f12a.forEach(([a, n], i) => {
  const p = splitAddr(a);
  gt('12_multipage_p1.jpg', i + 2, S(p.street, p.no, p.plz, p.city, n));
});
f12b.forEach(([a, n], i) => {
  const p = splitAddr(a);
  gt('12_multipage_p2.jpg', i + 1, S(p.street, p.no, p.plz, p.city, n, i === 4 ? 'merges with page 1 line 3 (Sendlinger Straße 20)' : ''));
});

// ---------------------------------------------------------------------------------------------------------------
// 13 edge cases
// ---------------------------------------------------------------------------------------------------------------
const longNote =
  'Hinweis: Bitte nicht vor 10 Uhr klingeln, Kind schläft. Falls niemand öffnet, Paket beim Kiosk an der Ecke abgeben, ' +
  'NICHT bei Nachbarn im 2. OG. Hund im Hof ist freundlich, Tor klemmt etwas, kräftig drücken. Bei Regen Paket in die ' +
  'graue Box neben der Tür legen und Foto machen. Rückfragen bitte über die Zentrale, nicht direkt anrufen. Danke!';
const f13 = [
  ['', null],
  ['Tour 4711', S('(junk: tour number)', '', '', '', 0, 'not a stop', 'yes')],
  ['', null],
  ['Alexanderplatz 1, 10178 Berlin 2x', S('Alexanderplatz', '1', '10178', B, 2, 'merges with next line (total 3)')],
  ['alexanderplatz 1, 10178 berlin', S('Alexanderplatz', '1', '10178', B, 1, 'duplicate of previous line in lower case')],
  ['Gartenweg, 10115 Berlin', S('Gartenweg', '', '10115', B, 1, 'missing house number', 'yes')],
  ['Hauptstr. 1?, 10827 Berlin', S('Hauptstraße', '1?', '10827', B, 1, 'unclear house number', 'yes')],
  ['10435', S('', '', '10435', '', 1, 'postcode only', 'yes')],
  ['   \t  ', null],
  [`Torstraße 125, 10119 Berlin ${longNote}`, S('Torstraße', '125', '10119', B, 1, 'very long note (~400 chars)')],
  ['Danke!', S('(junk: Danke!)', '', '', '', 0, 'not a stop', 'yes')],
  ['Oranienstraße 25, 10999 Berlin Pakete: 0', S('Oranienstraße', '25', '10999', B, 1, 'zero parcels is invalid', 'yes')],
  ['Bergmannstraße 15, 10961 Berlin 40x', S('Bergmannstraße', '15', '10961', B, 40, 'unusually many parcels', 'yes')],
  ['Sonnenallee 50, 12045 Berlin Tel: 030 12345678', S('Sonnenallee', '50', '12045', B, 1, 'fake phone 03012345678')],
];
write('13_edge_cases.txt', f13.map((l) => l[0]).join('\r\n') + '\r\n');
f13.forEach(([, s], i) => s && gt('13_edge_cases.txt', i + 1, s));

// ---------------------------------------------------------------------------------------------------------------
// 14 large generated CSV (seeded, deterministic, no duplicate addresses)
// ---------------------------------------------------------------------------------------------------------------
{
  const streets = [
    ['Alexanderplatz', '10178', B], ['Karl-Marx-Allee', '10243', B], ['Torstraße', '10119', B], ['Kastanienallee', '10435', B],
    ['Oranienstraße', '10999', B], ['Bergmannstraße', '10961', B], ['Schönhauser Allee', '10435', B], ['Hauptstraße', '10827', B],
    ['Friedrichstraße', '10117', B], ['Kurfürstendamm', '10719', B], ['Sonnenallee', '12045', B], ['Warschauer Straße', '10243', B],
    ['Boxhagener Straße', '10245', B], ['Kollwitzstraße', '10405', B], ['Prenzlauer Allee', '10405', B], ['Invalidenstraße', '10115', B],
    ['Brunnenstraße', '10119', B], ['Kantstraße', '10623', B], ['Müllerstraße', '13353', B], ['Potsdamer Straße', '10785', B],
    ['Leopoldstraße', '80802', M], ['Sendlinger Straße', '80331', M], ['Kaufingerstraße', '80331', M], ['Maximilianstraße', '80539', M],
    ['Schellingstraße', '80799', M], ['Türkenstraße', '80799', M], ['Rosenheimer Straße', '81669', M], ['Lindwurmstraße', '80337', M],
  ];
  const notes = ['', '', '', 'klingeln', 'Hinterhaus', 'Abstellgenehmigung', 'Nachbar', 'nicht vor 10 Uhr'];
  let seed = 4711;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const seen = new Set();
  const rows = [['Name', 'Adresse', 'PLZ', 'Ort', 'Pakete', 'Hinweis']];
  let parcels = 0;
  while (rows.length < 201) {
    const [st, plz, city] = streets[Math.floor(rnd() * streets.length)];
    const no = 1 + Math.floor(rnd() * 120);
    if (seen.has(`${st} ${no}`)) continue;
    seen.add(`${st} ${no}`);
    const n = 1 + Math.floor(rnd() * rnd() * 6);
    parcels += n;
    rows.push([fakeName(rows.length), `${st} ${no}`, plz, city, n, notes[Math.floor(rnd() * notes.length)]]);
  }
  write('14_large_200_stops.csv', toCsv(rows, ','));
  GT.push({ file: '14_large_200_stops.csv', line_no: '2-201', street: '(200 generated stops)', house_no: '', postcode: '', city: 'Berlin/München', parcels, note: 'generated, see generator (seed 4711, all addresses unique)', expect_flag: 'no' });
}

// ---------------------------------------------------------------------------------------------------------------
// 15 empty, 16 legacy .doc
// ---------------------------------------------------------------------------------------------------------------
write('15_empty.txt', Buffer.alloc(0));
{
  const ole = Buffer.alloc(1536);
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(ole, 0);
  ole.writeUInt16LE(0x003e, 24);
  ole.writeUInt16LE(0x0003, 26);
  ole.writeUInt16LE(0xfffe, 28);
  ole.writeUInt16LE(0x0009, 30);
  ole.writeUInt16LE(0x0006, 32);
  Buffer.from('Fake legacy Word file for import rejection test. Alexanderplatz 1, 10178 Berlin', 'latin1').copy(ole, 512);
  write('16_old_word.doc', ole);
}
GT.push({ file: '15_empty.txt', line_no: '', street: '', house_no: '', postcode: '', city: '', parcels: 0, note: 'expect error: No addresses found', expect_flag: 'no' });
GT.push({ file: '16_old_word.doc', line_no: '', street: '', house_no: '', postcode: '', city: '', parcels: 0, note: "expect error: Old .doc files aren't supported", expect_flag: 'no' });

// ---------------------------------------------------------------------------------------------------------------
// Browser-rendered files (runs inside Chrome; must be self-contained)
// ---------------------------------------------------------------------------------------------------------------
function drawList(o) {
  let seed = o.seed || 1;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pw = o.paperW;
  const ph = o.paperH;
  const paper = document.createElement('canvas');
  paper.width = pw;
  paper.height = ph;
  const p = paper.getContext('2d');
  p.fillStyle = o.paperColor || '#fff';
  p.fillRect(0, 0, pw, ph);
  const fs = o.fontSize;
  if (o.ruled) {
    p.strokeStyle = 'rgba(80,130,200,0.45)';
    p.lineWidth = 2;
    for (let y = o.top + fs * 0.25; y < ph - 40; y += o.lineHeight) {
      p.beginPath();
      p.moveTo(0, y);
      p.lineTo(pw, y);
      p.stroke();
    }
    p.strokeStyle = 'rgba(210,60,60,0.55)';
    p.beginPath();
    p.moveTo(o.left - 30, 0);
    p.lineTo(o.left - 30, ph);
    p.stroke();
  }
  p.fillStyle = o.ink || '#1a1a1a';
  p.strokeStyle = o.ink || '#1a1a1a';
  p.textBaseline = 'alphabetic';

  const drawSeven = (x, y) => {
    p.save();
    p.lineCap = 'round';
    p.lineWidth = fs * 0.075;
    p.beginPath();
    p.moveTo(x + fs * 0.14, y - fs * 0.7);
    p.lineTo(x + fs * 0.3, y - fs * 0.74);
    p.moveTo(x + fs * 0.3, y - fs * 0.74);
    p.lineTo(x + fs * 0.24, y + fs * 0.05);
    p.moveTo(x + fs * 0.02, y - fs * 0.36);
    p.lineTo(x + fs * 0.5, y - fs * 0.4);
    p.stroke();
    p.restore();
    return fs * 0.58;
  };
  const drawLine = (text, x, y, jitter) => {
    const startX = x;
    p.save();
    if (jitter) {
      p.translate(x, y);
      p.rotate((rand() - 0.5) * 0.03 * jitter);
      p.translate(-x, -y);
    }
    for (const part of text.split(/(\{7\})/)) {
      if (part === '{7}') {
        x += drawSeven(x, y);
        continue;
      }
      if (!jitter) {
        p.fillText(part, x, y);
        x += p.measureText(part).width;
        continue;
      }
      for (const ch of part) {
        const w = p.measureText(ch).width;
        p.save();
        p.translate(x, y + (rand() - 0.5) * fs * 0.12 * jitter);
        p.rotate((rand() - 0.5) * 0.12 * jitter);
        p.fillText(ch, 0, 0);
        p.restore();
        x += w * (1 + (rand() - 0.5) * 0.1 * jitter);
      }
    }
    p.restore();
    return x - startX;
  };

  let y = o.top;
  if (o.title) {
    p.font = o.titleFont || `bold ${Math.round(fs * 1.25)}px ${o.fontFamily}`;
    p.fillText(o.title, o.left, y);
    y += o.lineHeight * 1.3;
  }
  p.font = `${fs}px ${o.fontFamily}`;
  for (const l of o.lines) {
    const line = typeof l === 'string' ? { text: l } : l;
    const lx = o.left + (o.jitter ? (rand() - 0.5) * fs * 0.6 : 0);
    const w = drawLine(line.text, lx, y, o.jitter || 0);
    if (line.strike) {
      p.save();
      p.lineWidth = fs * 0.08;
      p.lineCap = 'round';
      p.beginPath();
      p.moveTo(lx - 10, y - fs * 0.3);
      for (let i = 1; i <= 12; i++) p.lineTo(lx - 10 + ((w + 20) * i) / 12, y - fs * 0.3 + (i % 2 ? -1 : 1) * fs * 0.06);
      p.stroke();
      p.beginPath();
      p.moveTo(lx - 5, y - fs * 0.45);
      p.lineTo(lx + w + 15, y - fs * 0.2);
      p.stroke();
      p.restore();
    }
    y += o.lineHeight;
  }
  if (o.footer) {
    p.font = `${Math.round(fs * 0.8)}px ${o.fontFamily}`;
    const fw = p.measureText(o.footer).width;
    p.fillText(o.footer, (pw - fw) / 2, ph - o.top * 0.6);
  }

  // Compose onto the "photo": table background, rotation, drop shadow, uneven lighting.
  const W = o.width;
  const H = o.height;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = o.bg || '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 + (o.offsetX || 0), H / 2 + (o.offsetY || 0));
  ctx.rotate(((o.rotate || 0) * Math.PI) / 180);
  if (o.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetX = 14;
    ctx.shadowOffsetY = 18;
  }
  ctx.drawImage(paper, -pw / 2, -ph / 2);
  ctx.restore();
  if (o.lighting) {
    const g = ctx.createRadialGradient(W * 0.3, H * 0.25, W * 0.1, W * 0.55, H * 0.6, W * 0.95);
    g.addColorStop(0, 'rgba(255,250,235,0.10)');
    g.addColorStop(1, 'rgba(40,25,10,0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  let out = c;
  if (o.filter) {
    out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const o2 = out.getContext('2d');
    o2.filter = o.filter;
    o2.drawImage(c, 0, 0);
  }
  if (o.noise) {
    const octx = out.getContext('2d');
    const img = octx.getImageData(0, 0, W, H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() - 0.5) * o.noise;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    if (o.specks) {
      for (let k = 0; k < o.specks; k++) {
        const x = Math.floor(rand() * W);
        const yy = Math.floor(rand() * H);
        const r = 1 + Math.floor(rand() * 3);
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const idx = ((yy + dy) * W + (x + dx)) * 4;
            if (idx >= 0 && idx < d.length) d[idx] = d[idx + 1] = d[idx + 2] = 60;
          }
      }
    }
    octx.putImageData(img, 0, 0);
  }
  return out.toDataURL('image/jpeg', o.quality || 0.88);
}

const PHOTO = { width: 1500, height: 2000, paperW: 1240, paperH: 1754, top: 150, left: 110 };
const printed = (lines, extra) => ({
  ...PHOTO,
  fontFamily: 'Arial',
  fontSize: 34,
  lineHeight: 64,
  ink: '#1c1c1c',
  ...extra,
  lines,
});

const images = {
  '08_printed_photo.jpg': printed(printedLines(f08), {
    title: 'Lieferliste Tour 3 – Mo. 14.12.2026',
    paperColor: '#f4ead3',
    bg: '#5d4a38',
    rotate: 3,
    shadow: true,
    lighting: true,
    noise: 10,
    seed: 8,
  }),
  '09_handwritten_neat.jpg': {
    ...PHOTO,
    fontFamily: '"Segoe Print"',
    fontSize: 44,
    lineHeight: 96,
    top: 190,
    left: 120,
    ink: '#1d2c78',
    paperColor: '#fbfaf5',
    ruled: true,
    bg: '#8a8f96',
    rotate: -0.8,
    shadow: true,
    lighting: true,
    noise: 8,
    jitter: 0.25,
    seed: 9,
    lines: f09.map((l) => l[0]),
  },
  '10_handwritten_messy.jpg': {
    ...PHOTO,
    fontFamily: '"Ink Free"',
    fontSize: 54,
    lineHeight: 110,
    top: 200,
    left: 130,
    ink: '#202a5c',
    paperColor: '#f6f3ea',
    ruled: true,
    bg: '#4b4f55',
    rotate: -2.5,
    shadow: true,
    lighting: true,
    noise: 22,
    specks: 260,
    jitter: 1,
    seed: 10,
    lines: f10.map((l) => l[0]),
  },
  '11_blurry_lowlight.jpg': printed(printedLines(f08), {
    title: 'Lieferliste Tour 3 – Mo. 14.12.2026',
    paperColor: '#f4ead3',
    bg: '#5d4a38',
    rotate: 3,
    shadow: true,
    lighting: true,
    filter: 'blur(2.4px) brightness(0.42) contrast(0.75)',
    noise: 26,
    quality: 0.7,
    seed: 11,
  }),
  '12_multipage_p1.jpg': printed(printedLines(f12a), {
    title: 'Lieferliste Tour 9 München',
    footer: 'Seite 1 von 2',
    paperColor: '#fdfdfb',
    bg: '#6f7378',
    rotate: 1,
    shadow: true,
    lighting: true,
    noise: 8,
    seed: 12,
  }),
  '12_multipage_p2.jpg': printed(printedLines(f12b, 9), {
    footer: 'Seite 2 von 2',
    paperColor: '#fdfdfb',
    bg: '#6f7378',
    rotate: -1.5,
    shadow: true,
    lighting: true,
    noise: 8,
    seed: 13,
  }),
};
const scan07 = {
  width: 1240,
  height: 1754,
  paperW: 1240,
  paperH: 1754,
  top: 160,
  left: 120,
  fontFamily: '"Courier New"',
  fontSize: 30,
  lineHeight: 62,
  ink: '#222',
  paperColor: '#f2f2f0',
  rotate: 0.5,
  bg: '#f2f2f0',
  noise: 14,
  specks: 40,
  quality: 0.8,
  seed: 7,
  title: 'Scan – Lieferliste Tour 5',
  titleFont: 'bold 38px "Courier New"',
  lines: f07.map(([a, n]) => `${a}   ${pak(n)}`),
};

/** Image-only PDF: one A4 page holding a JPEG (DCTDecode), no text layer. */
function jpegPdf(jpeg, w, h) {
  const parts = [];
  const offsets = [];
  let len = 0;
  const push = (b) => {
    const buf = typeof b === 'string' ? Buffer.from(b, 'latin1') : b;
    parts.push(buf);
    len += buf.length;
  };
  const obj = (n, body) => {
    offsets[n] = len;
    push(`${n} 0 obj\n`);
    body();
    push('\nendobj\n');
  };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push('\nendstream');
  });
  const content = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}

const browser = await launchBrowser({ port: 9333 });
try {
  const { cdp } = browser;
  await navigate(cdp, 'about:blank');
  await evaluate(cdp, `document.fonts.ready.then(() => true)`);
  const render = async (opts) => {
    const dataUrl = await evaluate(cdp, `(${drawList.toString()})(${JSON.stringify(opts)})`);
    return Buffer.from(dataUrl.split(',')[1], 'base64');
  };
  for (const [name, opts] of Object.entries(images)) write(name, await render(opts));
  write('07_scanned.pdf', jpegPdf(await render(scan07), scan07.width, scan07.height));

  await navigate(cdp, 'data:text/html;charset=utf-8;base64,' + Buffer.from(html06).toString('base64'));
  const pdf = await cdp.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
  write('06_route_text.pdf', Buffer.from(pdf.data, 'base64'));
} finally {
  await browser.close();
}

// ---------------------------------------------------------------------------------------------------------------
// Ground truth
// ---------------------------------------------------------------------------------------------------------------
const cols = ['file', 'line_no', 'street', 'house_no', 'postcode', 'city', 'parcels', 'note', 'expect_flag'];
write('ground_truth.csv', '\uFEFF' + toCsv([cols, ...GT.map((r) => cols.map((c) => r[c]))], ','));
console.log(`\n${GT.length} ground-truth rows.`);
