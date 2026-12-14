const path = require('path');
const { classifyLines } = require('./classify');

const IMAGE_MESSAGE = 'Bildlesen ist in dieser Version nicht enthalten. Die Datei wurde angenommen, aber nicht gelesen. Bitte die Zeilen unten einfügen.';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.heic', '.heif', '.tif', '.tiff']);

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(name || '');
  return match ? `.${match[1].toLowerCase()}` : '';
}

function bufferToText(buffer) {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.toString('utf16le').replace(/^\uFEFF/, '');
  }
  return buffer.toString('utf8').replace(/^\uFEFF/, '');
}

function splitDelimited(line, delimiter) {
  const cells = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function linesFromText(text) {
  const rawLines = String(text || '').split(/\r?\n/);
  const nonEmpty = rawLines.map((line) => line.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return [];
  const semis = nonEmpty.filter((line) => line.includes(';')).length;
  const tabs = nonEmpty.filter((line) => line.includes('\t')).length;
  if (semis >= Math.ceil(nonEmpty.length / 2) || tabs >= Math.ceil(nonEmpty.length / 2)) {
    const delimiter = tabs > semis ? '\t' : ';';
    return nonEmpty
      .map((line) => splitDelimited(line, delimiter).filter(Boolean).join(', '))
      .filter(Boolean);
  }
  return nonEmpty;
}

function loadXlsx() {
  return require('xlsx');
}

function loadMammoth() {
  return require('mammoth');
}

function loadPdfParse() {
  return require('pdf-parse/lib/pdf-parse.js');
}

function linesFromWorkbook(buffer) {
  const XLSX = loadXlsx();
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    raw: false,
    defval: ''
  });
  return rows
    .map((row) => (Array.isArray(row) ? row : [])
      .map((cell) => String(cell).trim())
      .filter(Boolean)
      .join(', '))
    .filter(Boolean);
}

async function linesFromDocx(buffer) {
  const mammoth = loadMammoth();
  const result = await mammoth.extractRawText({ buffer });
  return linesFromText(result.value || '');
}

function looksUnreadable(text) {
  const letters = (String(text || '').match(/[A-Za-zÄÖÜäöüß]/g) || []).length;
  return letters < 8;
}

async function linesFromPdf(buffer) {
  const pdfParse = loadPdfParse();
  // pdf.js reads the underlying ArrayBuffer from byte 0 and ignores Buffer#byteOffset.
  const bytes = Uint8Array.from(buffer);
  const parsed = await pdfParse(bytes);
  const text = parsed && parsed.text ? parsed.text : '';
  if (looksUnreadable(text)) {
    return { imageReading: true, message: IMAGE_MESSAGE, lines: [] };
  }
  return { imageReading: false, lines: linesFromText(text) };
}

async function parseUpload(file) {
  const ext = extensionOf(file.originalname);
  const mime = String(file.mimetype || '').toLowerCase();
  if (IMAGE_EXT.has(ext) || mime.startsWith('image/')) {
    return { imageReading: true, message: IMAGE_MESSAGE, items: [] };
  }
  if (ext === '.csv' || ext === '.txt') {
    return { imageReading: false, items: classifyLines(linesFromText(bufferToText(file.buffer))) };
  }
  if (ext === '.xlsx' || ext === '.xls') {
    return { imageReading: false, items: classifyLines(linesFromWorkbook(file.buffer)) };
  }
  if (ext === '.docx') {
    const lines = await linesFromDocx(file.buffer);
    return { imageReading: false, items: classifyLines(lines) };
  }
  if (ext === '.pdf' || mime === 'application/pdf') {
    const parsed = await linesFromPdf(file.buffer);
    if (parsed.imageReading) return { imageReading: true, message: parsed.message, items: [] };
    return { imageReading: false, items: classifyLines(parsed.lines) };
  }
  return {
    error: 'Dieser Dateityp wird nicht gelesen. Bitte CSV, Excel, Word, PDF oder die Zeilen einfügen.'
  };
}

function parsePastedText(text) {
  const items = classifyLines(linesFromText(text));
  return { imageReading: false, items };
}

function safeName(name) {
  const base = path.basename(String(name || 'liste'));
  return base.slice(0, 180);
}

module.exports = {
  IMAGE_MESSAGE,
  parseUpload,
  parsePastedText,
  linesFromText,
  safeName
};
