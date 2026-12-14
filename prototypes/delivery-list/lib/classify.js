const STREET = /(straße|strasse|str\.|gasse|platz|weg|ring|allee|kai|ufer|promenade|zeile|steig|graben|gürtel|guertel)\b/i;
const PLZ = /\b\d{4}\b/;
const HEADER_WORD = /^(adresse|adressen|kunde|kunden|name|ort|straße|strasse|plz|postleitzahl|menge|artikel|produkt|lieferung|tour|stop|stopps|nr\.?|nummer|#|ortschaft|stadt|hausnummer|telefon|tel\.?|notiz)$/i;

function clean(raw) {
  return String(raw || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function isHeader(text) {
  const parts = text.split(/[,;|\t]/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((part) => HEADER_WORD.test(part));
}

function isQuantity(text) {
  if (STREET.test(text)) return false;
  if (/^\s*\d+([.,]\d+)?\s*[x×]/i.test(text)) return true;
  if (/[x×]\s*\d+([.,]\d+)?/i.test(text)) return true;
  if (/^\s*\d+([.,]\d+)?\b/.test(text)) return true;
  if (/\b(stk\.?|stück|stueck|stck\.?|kg|dag|packung|pkg|kiste|kisten|sack|säcke|saecke|semmel|semmeln|weckerl|kornspitz|gebäck|gebaeck|liter|col|karton)\b/i.test(text) && !PLZ.test(text)) {
    return true;
  }
  return false;
}

function classifyLine(raw) {
  const text = clean(raw);
  if (!text) return null;
  if (isHeader(text)) return { text, bucket: 'ignored', reason: 'header' };
  if (isQuantity(text)) return { text, bucket: 'ignored', reason: 'quantity' };
  if (STREET.test(text) || PLZ.test(text)) return { text, bucket: 'place', reason: 'address' };
  return { text, bucket: 'unsure', reason: 'name' };
}

function classifyLines(lines) {
  const items = [];
  for (const line of lines) {
    const item = classifyLine(line);
    if (item) items.push(item);
  }
  return items;
}

module.exports = {
  STREET,
  classifyLine,
  classifyLines,
  clean
};
