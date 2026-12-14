import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const base = process.env.BASE || 'http://127.0.0.1:3000';
const { classifyLine } = require('../lib/classify.js');

const failures = [];
function check(ok, message) {
  const line = `${ok ? 'PASS' : 'FAIL'} ${message}`;
  console.log(line);
  if (!ok) failures.push(message);
}

// Coordinates looked up from Nominatim on 2026-11-22.
// Used only when this run cannot geocode, and sent as typed lat/lng.
// Bahnstraße uses the Mödling 2340 street hit, not the Achau hit from the same search.
const typedFallback = {
  'Mariahilfer Straße 45, 1060 Wien': { lat: 48.1996797, lon: 16.3557275 },
  'Hauptplatz 1, 2700 Wiener Neustadt': { lat: 47.8127648, lon: 16.2435895 },
  'Landstraßer Hauptstraße 12, 1030 Wien': { lat: 48.2047196, lon: 16.3875773 },
  'Bahnstraße 8, 2340 Mödling': { lat: 48.0852542, lon: 16.2965205 },
  'Herrengasse 5, 1010 Wien': { lat: 48.2085563, lon: 16.3661517 }
};

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function zipStored(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const data = Buffer.from(file.data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    parts.push(local, name, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += local.length + name.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}

function simplePdf(text) {
  const stream = `BT /F1 12 Tf 40 120 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = Buffer.byteLength(out);
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += xref;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

async function api(url, options) {
  const response = await fetch(`${base}${url}`, options);
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

function post(url, body) {
  return api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
}

async function upload(filename, buffer, type) {
  const form = new FormData();
  form.append('file', new File([buffer], filename, { type }));
  return api('/api/upload', { method: 'POST', body: form });
}

function stopsOf(payload) {
  return (payload.state || payload).stops || [];
}

check(classifyLine('20 Semmeln').bucket === 'ignored', 'classify quantity 20 Semmeln');
check(classifyLine('2x 0,5l').bucket === 'ignored', 'classify quantity 2x 0,5l');
check(classifyLine('Hotel Post').bucket === 'unsure', 'classify name-only Hotel Post');
check(classifyLine('Kärntner Straße 12, 1010 Wien').bucket === 'place', 'classify full address');
check(classifyLine('Semmelgasse 3, 1010 Wien').bucket === 'place', 'street named Semmelgasse stays a place');
check(classifyLine('10. Oktober Straße 5, 2340 Mödling').bucket === 'place', 'street with a leading number stays a place');

const html = await (await fetch(`${base}/`)).text();
check(html.includes('placeholder="Beispiel Bäckerei, Wien"'), 'placeholder address only');
check(html.includes('id="depot-address"') && html.includes('value=""'), 'depot field starts empty');
check(!/48\.\d{3,}/.test(html), 'page does not ship a fake coordinate');
check(html.includes('Keep file order'), 'keep file order button');

const health = await api('/api/health');
check(health.status === 200 && health.data.ok === true, 'health');

const initial = await api('/api/state');
check(initial.data.depot.pin === null && initial.data.depot.confirmed === false, 'depot has no pin until a person confirms');
check(initial.data.released === false, 'tour starts unreleased');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const image = await upload('note.png', png, 'image/png');
check(image.status === 200 && image.data.imageReading === true, 'photo upload accepted');
check(/nicht enthalten/i.test(image.data.message || ''), 'photo says image reading is not in this build');
check((image.data.state.stops || []).length === 0, 'photo does not invent stops');

const scanned = await upload('scan.pdf', simplePdf(''), 'application/pdf');
check(scanned.status === 200 && scanned.data.imageReading === true, 'empty PDF treated as unread image');
check(/nicht enthalten/i.test(scanned.data.message || ''), 'scanned PDF does not claim text was read');

const textPdf = await upload('stop.pdf', simplePdf('Herrengasse 5, 1010 Wien'), 'application/pdf');
check(textPdf.status === 200 && textPdf.data.imageReading === false, 'text PDF accepted');
check(stopsOf(textPdf.data).some((stop) => stop.bucket === 'place' && /Herrengasse/.test(stop.text)), 'text PDF yields the address');

const XLSX = require('xlsx');
const workbook = XLSX.utils.book_new();
const sheet = XLSX.utils.aoa_to_sheet([
  ['Kärntner Straße 12', '1010', 'Wien'],
  ['2x 0,5l']
]);
XLSX.utils.book_append_sheet(workbook, sheet, 'Tour');
const xlsx = await upload('tour.xlsx', XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const xlsxStops = stopsOf(xlsx.data);
check(xlsx.status === 200, 'excel upload accepted');
check(xlsxStops.some((stop) => stop.bucket === 'place' && /Kärntner/.test(stop.text)), 'excel address becomes a place');
check(xlsxStops.some((stop) => stop.bucket === 'ignored' && stop.text === '2x 0,5l'), 'excel quantity line ignored');

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>Herrengasse 5, 1010 Wien</w:t></w:r></w:p>
<w:p><w:r><w:t>20 Semmeln</w:t></w:r></w:p>
</w:body></w:document>`;
const docx = zipStored([
  { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>` },
  { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>` },
  { name: 'word/document.xml', data: documentXml }
]);
const word = await upload('tour.docx', docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
const wordStops = stopsOf(word.data);
check(word.status === 200, `word upload accepted (${word.status})`);
check(wordStops.some((stop) => stop.bucket === 'place' && /Herrengasse/.test(stop.text)), 'word address becomes a place');
check(wordStops.some((stop) => stop.bucket === 'ignored' && stop.text === '20 Semmeln'), 'word quantity line ignored');

const messy = fs.readFileSync(path.join(root, 'samples', 'messy.txt'), 'utf8');
const pasted = await post('/api/paste', { text: messy });
const messyStops = stopsOf(pasted.data);
check(pasted.status === 200, 'paste messy.txt');
check(messyStops.some((stop) => stop.text === 'Hotel Post' && stop.bucket === 'unsure' && stop.confirmed === false), 'Hotel Post is unsure and unconfirmed');
check(messyStops.some((stop) => stop.text === '2x 0,5l' && stop.bucket === 'ignored'), 'pasted quantity ignored');
check(messyStops.some((stop) => stop.bucket === 'place' && /Kärntner Straße/.test(stop.text)), 'pasted full address is a place');

const hotel = messyStops.find((stop) => stop.text === 'Hotel Post');
const hotelGeo = await post(`/api/stops/${hotel.id}/geocode`);
const hotelAfter = (hotelGeo.data.stops || []).find((stop) => stop.id === hotel.id);
check(hotelGeo.status === 200, 'Hotel Post geocode request returns');
check(hotelAfter && hotelAfter.confirmed === false && hotelAfter.pin === null, 'same-name place is not auto-picked or confirmed');
if (hotelAfter && hotelAfter.geocodeStatus === 'error') {
  console.log('INFO Hotel Post live lookup failed:', hotelAfter.geocodeMessage);
} else if (hotelAfter) {
  check((hotelAfter.candidates || []).length > 1, `Hotel Post stays a choice (${(hotelAfter.candidates || []).length} matches)`);
}

const tourPath = path.join(root, 'samples', 'tour.csv');
const tour = await upload('tour.csv', fs.readFileSync(tourPath), 'text/csv');
const tourStops = stopsOf(tour.data);
check(tour.status === 200, 'upload tour.csv');
const places = tourStops.filter((stop) => stop.bucket === 'place');
const ignored = tourStops.filter((stop) => stop.bucket === 'ignored');
check(places.length === 5, `five places (${places.length})`);
check(ignored.length === 1 && ignored[0].text === '20 Semmeln' && ignored[0].reason === 'quantity', 'quantity line 20 Semmeln ignored and still visible');
check(places.every((stop) => stop.confirmed === false && stop.pin === null), 'places are unconfirmed after upload');

const blockedDriver = await api('/api/driver');
check(blockedDriver.status === 409 && blockedDriver.data.released === false && blockedDriver.data.stop === null, 'driver endpoint blocked before release');
const blockedRelease = await post('/api/release');
check(blockedRelease.status === 409 && blockedRelease.data.blocked === true && blockedRelease.data.released === false, 'release blocked before confirm');

const first = places[0];
const emptyConfirm = await post(`/api/stops/${first.id}/confirm`, {});
check(emptyConfirm.status === 400, 'confirm without a choice is rejected');
const still = (await api('/api/state')).data.stops.find((stop) => stop.id === first.id);
check(still.confirmed === false && still.pin === null, 'rejected confirm does not set a pin');

let liveLookup = true;
const choices = [];
for (const place of places) {
  const result = await post(`/api/stops/${place.id}/geocode`);
  const stop = (result.data.stops || []).find((item) => item.id === place.id);
  check(result.status === 200 && stop && stop.confirmed === false && stop.pin === null, `geocode does not confirm ${place.text}`);
  if (!stop || stop.geocodeStatus === 'error' || !(stop.candidates || []).length) {
    liveLookup = false;
    console.log('INFO geocode unavailable for', place.text, stop && (stop.geocodeMessage || stop.geocodeStatus));
    choices.push({ id: place.id, text: place.text, mode: 'typed' });
  } else {
    const index = (() => {
      const plz = (place.text.match(/\b\d{4}\b/) || [])[0];
      if (!plz) return 0;
      const found = stop.candidates.findIndex((candidate) => candidate.display_name.includes(plz));
      return found >= 0 ? found : 0;
    })();
    choices.push({
      id: place.id,
      text: place.text,
      mode: 'nominatim',
      index,
      candidate: stop.candidates[index]
    });
  }
}

const stillBlocked = await post('/api/release');
check(stillBlocked.status === 409 && stillBlocked.data.blocked === true, 'release still blocked after geocode, before confirm');

for (const choice of choices) {
  const body = choice.mode === 'nominatim'
    ? { candidateIndex: choice.index }
    : { ...typedFallback[choice.text], label: choice.text };
  const confirmed = await post(`/api/stops/${choice.id}/confirm`, body);
  const stop = (confirmed.data.stops || []).find((item) => item.id === choice.id);
  check(confirmed.status === 200 && stop && stop.confirmed === true && stop.pin, `person confirmed ${choice.text}`);
  if (stop && stop.pin) {
    if (choice.mode === 'nominatim') {
      check(stop.pin.source === 'nominatim' && stop.pin.lat === choice.candidate.lat && stop.pin.lon === choice.candidate.lon, `pin matches the chosen Nominatim hit for ${choice.text}`);
    } else {
      check(stop.pin.source === 'typed', `typed coordinates used for ${choice.text}`);
    }
  }
}

const savedBefore = JSON.parse(fs.readFileSync(path.join(root, 'data', 'state.json'), 'utf8'));
const originalOrder = savedBefore.order.slice();
const moved = await post('/api/order/move', { id: originalOrder[0], direction: 'down' });
check(moved.status === 200 && moved.data.order[0] === originalOrder[1], 'down button changes order');
const onDisk = JSON.parse(fs.readFileSync(path.join(root, 'data', 'state.json'), 'utf8'));
check(onDisk.order[0] === originalOrder[1] && onDisk.orderMode === 'manual', 'manual order is saved in data/state.json');
const restored = await post('/api/order/file');
check(restored.status === 200 && restored.data.orderMode === 'file' && restored.data.order[0] === originalOrder[0], 'Keep file order restores the file');

const nearest = await post('/api/order/nearest');
check(nearest.status === 400, 'nearest-next refuses to run without a confirmed depot pin');

const release = await post('/api/release');
check(release.status === 200 && release.data.released === true && release.data.blocked === false, 'release allowed after every open stop is confirmed');

const driver = await api('/api/driver');
check(driver.status === 200 && driver.data.released === true, 'driver endpoint open after release');
check(driver.data.stop && /Mariahilfer Straße 45/.test(driver.data.stop.text), 'driver endpoint returns the first stop');
check(driver.data.stop && String(driver.data.stop.mapsUrl || '').startsWith('https://www.openstreetmap.org/'), 'driver stop has an OpenStreetMap link');
check(driver.data.stop && String(driver.data.stop.mapsUrl).includes(String(driver.data.stop.pin.lat)), 'map link uses the confirmed latitude');

const done = await post('/api/driver/done', { note: 'abgegeben' });
check(done.status === 200 && done.data.stop && /Hauptplatz 1/.test(done.data.stop.text), 'done moves the driver to the next stop');

console.log(liveLookup
  ? 'INFO live Nominatim lookup verified for the five tour stops'
  : 'INFO live map lookup was not verified for every stop; confirm used typed coordinates that were looked up earlier');

if (failures.length) {
  console.error(`RESULT fail ${failures.length}`);
  process.exit(1);
}
console.log('RESULT pass');
