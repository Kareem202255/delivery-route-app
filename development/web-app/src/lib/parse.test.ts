import { describe, expect, it } from 'vitest';
import { CLOUD_LOW_CONFIDENCE, DEVICE_LOW_CONFIDENCE } from './ocr/types';
import {
  cleanOcrText,
  fixStreetSuffix,
  FLAG_TEXT,
  flagDraft,
  houseNumberFlag,
  isJunkLine,
  isLowConfidence,
  LOW_CONFIDENCE,
  mergeDuplicates,
  normalizeAddress,
  parseCsv,
  parseLine,
  parseOcrLines,
  parseRows,
  parseText,
  stripChatPrefix,
} from './parse';

describe('parseLine', () => {
  it.each([
    ['14 Baker St, London 3x', '14 Baker St, London', 3],
    ['14 Baker St 3 x', '14 Baker St', 3],
    ['Hauptstr. 5, Berlin Pakete: 2', 'Hauptstr. 5, Berlin', 2],
    ['22 Elm Road - 4 parcels', '22 Elm Road', 4],
    ['2 parcels 14 Baker St', '14 Baker St', 2],
    ['Gartenweg 7, 3 Pakete', 'Gartenweg 7', 3],
    ['x2 9 Mill Lane', '9 Mill Lane', 2],
    ['10 Downing St', '10 Downing St', 1],
  ])('%s', (line, address, parcels) => {
    const r = parseLine(line);
    expect(r.address).toBe(address);
    expect(r.parcels).toBe(parcels);
  });

  it('strips list markers and extracts notes and phone', () => {
    const r = parseLine('3. 5 High St (back door) tel: +44 20 7123 4567');
    expect(r.address).toBe('5 High St');
    expect(r.note).toBe('back door');
    expect(r.phone).toBe('+442071234567');
  });

  it('does not treat house number + postcode as a phone', () => {
    const r = parseLine('Musterweg 12 10115 Berlin');
    expect(r.phone).toBeUndefined();
    expect(r.address).toBe('Musterweg 12 10115 Berlin');
  });

  it('reads note keyword', () => {
    expect(parseLine('7 Oak Ave 2x note: leave at garage').note).toBe('leave at garage');
  });
});

describe('parseText', () => {
  it('splits lines and skips blanks', () => {
    const r = parseText('1 A St\n\n2 B St 2x\r\n');
    expect(r.map((d) => [d.address, d.parcels])).toEqual([
      ['1 A St', 1],
      ['2 B St', 2],
    ]);
  });

  it('handles tab-separated pasted spreadsheet', () => {
    const r = parseText('Address\tQty\n1 A St\t3\n2 B St\t1');
    expect(r.map((d) => [d.address, d.parcels])).toEqual([
      ['1 A St', 3],
      ['2 B St', 1],
    ]);
  });
});

describe('parseCsv / parseRows', () => {
  it('parses quoted CSV with header columns', () => {
    const csv = 'Street,PLZ,City,Pakete,Notes\n"Hauptstr. 5",10115,Berlin,2,"Ring ""twice"""\nBahnhofstr. 1,10117,Berlin,,';
    const r = parseRows(parseCsv(csv));
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ address: 'Hauptstr. 5, 10115 Berlin', parcels: 2, note: 'Ring "twice"' });
    expect(r[1]).toMatchObject({ address: 'Bahnhofstr. 1, 10117 Berlin', parcels: 1 });
  });

  it('detects semicolon delimiter and lat/lng columns', () => {
    const r = parseRows(parseCsv('address;qty;lat;lng\n1 A St;2;51.5;-0.1'));
    expect(r[0]).toMatchObject({ address: '1 A St', parcels: 2, lat: 51.5, lng: -0.1 });
  });

  it('guesses columns without a header', () => {
    const r = parseRows([['14 Baker St', 'London', '3']]);
    expect(r[0]).toMatchObject({ address: '14 Baker St, London', parcels: 3 });
  });
});

describe('mergeDuplicates', () => {
  it('sums parcels for the same normalized address', () => {
    const { stops, merged } = mergeDuplicates([
      { key: 'a', address: '14 Baker Street', parcels: 2 },
      { key: 'b', address: '14 baker st.', parcels: 1, note: 'gate' },
      { key: 'c', address: '1 Other Rd', parcels: 1 },
    ]);
    expect(merged).toBe(1);
    expect(stops).toHaveLength(2);
    expect(stops[0]).toMatchObject({ parcels: 3, note: 'gate' });
  });

  it('normalizes German street spellings', () => {
    expect(normalizeAddress('Hauptstraße 5')).toBe(normalizeAddress('Hauptstr. 5'));
  });

  it('keeps the first occurrence text for display', () => {
    const { stops } = mergeDuplicates([
      { key: 'a', address: 'Hauptstr. 5, Berlin', parcels: 1 },
      { key: 'b', address: 'HAUPTSTRASSE 5 BERLIN', parcels: 2 },
    ]);
    expect(stops).toEqual([{ key: 'a', address: 'Hauptstr. 5, Berlin', parcels: 3 }]);
  });

  it('merges sample D (Torstraße) but not 5 vs 5a', () => {
    const { stops, merged } = mergeDuplicates([
      { key: '1', address: 'Torstraße 1, 10119 Berlin', parcels: 2 },
      { key: '2', address: 'torstrasse 1, 10119 berlin', parcels: 1 },
      { key: '3', address: 'Torstraße 1,10119 Berlin', parcels: 1 },
      { key: '4', address: 'Hauptstr. 5, 10827 Berlin', parcels: 1 },
      { key: '5', address: 'Hauptstr. 5a, 10827 Berlin', parcels: 1 },
    ]);
    expect(merged).toBe(2);
    expect(stops.map((s) => [s.address, s.parcels])).toEqual([
      ['Torstraße 1, 10119 Berlin', 4],
      ['Hauptstr. 5, 10827 Berlin', 1],
      ['Hauptstr. 5a, 10827 Berlin', 1],
    ]);
  });

  it('keeps the lowest OCR confidence when merging', () => {
    const { stops } = mergeDuplicates([
      { key: 'a', address: '1 A Street', parcels: 1, confidence: 90 },
      { key: 'b', address: '1 A St.', parcels: 1, confidence: 40 },
    ]);
    expect(stops[0].confidence).toBe(40);
  });
});

describe('normalizeAddress', () => {
  const same = (a: string, b: string) => expect(normalizeAddress(a)).toBe(normalizeAddress(b));
  const differ = (a: string, b: string) => expect(normalizeAddress(a)).not.toBe(normalizeAddress(b));

  it.each([
    ['Hauptstr. 5', 'Hauptstraße 5'],
    ['Hauptstr. 5', 'Hauptstrasse 5'],
    ['Hauptstr 5', 'Hauptstraße 5'],
    ['Berliner Str. 12', 'Berliner Straße 12'],
    ['Berliner Strasse 12', 'berliner str 12'],
    ['Großbeerenstraße 5', 'Grossbeerenstrasse 5'],
    ['Müllerstraße 12', 'Muellerstrasse 12'],
    ['Äußere Uferstraße 7', 'Aeussere Uferstr. 7'],
    ['Öschweg 3', 'Oeschweg 3'],
    ['14 Baker St.', '14 Baker Street'],
    ['14 Baker St', '14 BAKER STREET'],
    ['  Torstraße  1 ,  10119   Berlin ', 'Torstraße 1, 10119 Berlin'],
    ['Torstraße 1; 10119 Berlin!', 'Torstraße 1 10119 Berlin'],
    ['Hauptstr.5', 'Hauptstraße 5'],
  ])('%s == %s', same);

  it('handles decomposed umlauts (macOS / iOS input)', () => {
    same('Mu\u0308llerstraße 12', 'Müllerstraße 12');
  });

  it.each([
    ['Hauptstr. 5', 'Hauptstr. 5a'],
    ['Hauptstr. 5', 'Hauptstr. 15'],
    ['Hauptstr. 5', 'Hauptweg 5'],
    ['14 Baker Street', '41 Baker Street'],
  ])('%s != %s', differ);

  it('is a comparison key only (lowercase, single spaces)', () => {
    expect(normalizeAddress('Hauptstraße 5, Berlin')).toBe('hauptstr 5 berlin');
  });
});

describe('OCR lines and confidence flags', () => {
  it('turns OCR lines into drafts with rounded confidence and drops noise lines', () => {
    const drafts = parseOcrLines([
      { text: 'Hauptstr. 5, Berlin 3x', confidence: 91.4 },
      { text: '— | —', confidence: 20 },
      { text: 'Gartenweg 7', confidence: 55.6 },
    ]);
    expect(drafts.map((d) => [d.address, d.parcels, d.confidence])).toEqual([
      ['Hauptstr. 5, Berlin', 3, 91],
      ['Gartenweg 7', 1, 56],
    ]);
  });

  it(`flags lines below ${LOW_CONFIDENCE} as unclear`, () => {
    expect(isLowConfidence({ confidence: 69 })).toBe(true);
    expect(isLowConfidence({ confidence: 70 })).toBe(false);
    expect(isLowConfidence({})).toBe(false);
    expect(flagDraft({ key: '1', address: '14 Baker Street', parcels: 1, confidence: 42 })).toBe('unclear');
    expect(flagDraft({ key: '1', address: '14 Baker Street', parcels: 1, confidence: 88 })).toBeNull();
  });

  it('empty still wins over unclear; typed text is never unclear', () => {
    expect(flagDraft({ key: '1', address: '', parcels: 1, confidence: 10 })).toBe('empty');
    expect(parseText('14 Baker Street')[0].confidence).toBeUndefined();
  });
});

describe('flagDraft', () => {
  it('flags empty, short and number-less addresses', () => {
    expect(flagDraft({ key: '1', address: '', parcels: 1 })).toBe('empty');
    expect(flagDraft({ key: '1', address: 'A 1', parcels: 1 })).toBe('short');
    expect(flagDraft({ key: '1', address: 'Baker Street', parcels: 1 })).toBe('no-number');
    expect(flagDraft({ key: '1', address: '14 Baker Street', parcels: 1 })).toBeNull();
  });
});

describe('cloud confidence floor', () => {
  it('flags cloud lines below the cloud floor, tesseract lines below 70', () => {
    const [cloud] = parseOcrLines([{ text: 'Hauptstr. 5, Berlin', confidence: 75 }], CLOUD_LOW_CONFIDENCE);
    expect(cloud.confidenceFloor).toBe(CLOUD_LOW_CONFIDENCE);
    expect(flagDraft(cloud)).toBe('unclear');
    const [device] = parseOcrLines([{ text: 'Hauptstr. 5, Berlin', confidence: 75 }], DEVICE_LOW_CONFIDENCE);
    expect(device.confidenceFloor).toBeUndefined();
    expect(flagDraft(device)).toBeNull();
    expect(flagDraft({ ...cloud, confidence: 92 })).toBeNull();
  });
});

describe('house number rule (any engine, typed text too)', () => {
  it.each([
    'Gartenweg +, 10115 Berlin',
    'Gartenweg +',
    'Gartenweg ?, Berlin',
    'Hauptstr. 1?, 10115 Berlin',
    'Hauptstr. #4, Berlin',
    'Hauptstr. 5+, Berlin',
    'Lindenallee *7',
  ])('%s → odd or missing number', (address) => {
    expect(['no-number', 'odd-number']).toContain(flagDraft({ key: '1', address, parcels: 1 }));
  });

  it('a postcode is not a house number', () => {
    expect(houseNumberFlag('Gartenweg, 10115 Berlin')).toBe('no-number');
    expect(houseNumberFlag('Gartenweg F, 10115 Berlin')).toBe('no-number');
    expect(houseNumberFlag('Baker Street, London NW1 6XE')).toBe('no-number');
  });

  it('flags "Gartenweg +" even when OCR was confident', () => {
    const [d] = parseOcrLines([{ text: 'Gartenweg +, 10115 Berlin 2x', confidence: 97 }], CLOUD_LOW_CONFIDENCE);
    expect(d.address).toBe('Gartenweg +, 10115 Berlin');
    expect(flagDraft(d)).toBe('no-number');
    expect(houseNumberFlag('Gartenweg 7+, 10115 Berlin')).toBe('odd-number');
  });

  it.each([
    'Hauptstr. 5, 10115 Berlin',
    'Hauptstr. 5a, Berlin',
    'Kantstraße 12-14',
    'Am Hang 7/1, 70173 Stuttgart',
    '14 Baker Street, London NW1 6XE',
    'Flat 2B, 3 High St',
    'Bahnhofstr. 3, 8001 Zürich',
    'Torstraße 1; 10119 Berlin!',
    'Müller & Söhne, Hauptstr. 5',
  ])('%s → no number flag', (address) => {
    expect(houseNumberFlag(address)).toBeNull();
    expect(flagDraft({ key: '1', address, parcels: 1 })).toBeNull();
  });
});

describe('QA 1: house-number and name columns (03_manifest)', () => {
  const header = 'Name,Straße,Hausnummer,PLZ,Ort,Pakete,Hinweis';
  const rows = ['Anna Testmann,Alexanderplatz,1,10178,Berlin,2,"Bitte klingeln, 3. OG"', 'Clara Probegut,Kastanienallee,12a,10435,Berlin,3,'];

  it('joins Straße + Hausnummer + PLZ + Ort; name goes to the note', () => {
    const r = parseRows(parseCsv([header, ...rows].join('\n')));
    expect(r.map((d) => [d.address, d.parcels, d.note])).toEqual([
      ['Alexanderplatz 1, 10178 Berlin', 2, 'Anna Testmann; Bitte klingeln, 3. OG'],
      ['Kastanienallee 12a, 10435 Berlin', 3, 'Clara Probegut'],
    ]);
    expect(r.map(flagDraft)).toEqual([null, null]);
  });

  it('semicolon, UTF-8 BOM and umlauts', () => {
    const csv = '\uFEFFName;Straße;Hausnummer;PLZ;Ort;Pakete;Hinweis\nGreta Platzhalter;Kurfürstendamm;21;10719;Berlin;4;';
    expect(parseRows(parseCsv(csv))[0]).toMatchObject({ address: 'Kurfürstendamm 21, 10719 Berlin', parcels: 4, note: 'Greta Platzhalter' });
  });

  it.each(['Hnr', 'Hnr.', 'house number', 'House No', 'number', 'Hausnr'])('recognises "%s" as house number', (col) => {
    expect(parseRows([['Street', col, 'City'], ['Torstraße', '125', 'Berlin']])[0].address).toBe('Torstraße 125, Berlin');
  });

  it('"Nr." right after the street is the house number, elsewhere a running index', () => {
    expect(parseRows([['Straße', 'Nr.', 'Ort'], ['Torstraße', '125', 'Berlin']])[0].address).toBe('Torstraße 125, Berlin');
    const indexed = parseRows([['Nr', 'Adresse', 'Ort'], ['1', 'Torstraße 125', 'Berlin'], ['2', 'Kantstraße 30', 'Berlin']]);
    expect(indexed.map((d) => [d.address, d.parcels])).toEqual([['Torstraße 125, Berlin', 1], ['Kantstraße 30, Berlin', 1]]);
  });

  it('does not repeat a house number already in the street cell', () => {
    expect(parseRows([['Straße', 'Hausnummer'], ['Torstraße 125', '125']])[0].address).toBe('Torstraße 125');
  });
});

describe('QA 2: spreadsheet with a title row (04_tour.xlsx)', () => {
  const rows = [
    ['Tour 12 – Berlin Süd-West – Mo 14.12.2026', '', '', '', '', '', ''],
    ['', '', '', '', '', '', ''],
    ['Nr', 'Empfänger', 'Adresse', 'PLZ', 'Ort', 'Qty', 'Bemerkung'],
    ['1', 'David Fiktiva', 'Hauptstr. 5', '10827', 'Berlin', '2', 'Hinterhaus'],
    ['2', 'Ella Musterfrau', 'Bergmannstraße 15', '10961', 'Berlin', '2', ''],
    ['3', 'Olga Musterfrau', 'Hauptstraße 5', '10827', 'Berlin', '1', 'zweites Paket'],
    ['4', 'Sami Mustermann', 'Bergmannstrasse 15', '10961', 'Berlin', '1', ''],
  ];

  it('finds the header below the title; Nr is not the parcel count; Qty is; names stay out of the address', () => {
    const r = parseRows(rows);
    expect(r.map((d) => [d.address, d.parcels])).toEqual([
      ['Hauptstr. 5, 10827 Berlin', 2],
      ['Bergmannstraße 15, 10961 Berlin', 2],
      ['Hauptstraße 5, 10827 Berlin', 1],
      ['Bergmannstrasse 15, 10961 Berlin', 1],
    ]);
    expect(r[0].note).toBe('David Fiktiva; Hinterhaus');
  });

  it('merges Hauptstr. 5 / Hauptstraße 5 and Bergmannstraße / Bergmannstrasse', () => {
    const { stops, merged } = mergeDuplicates(parseRows(rows));
    expect(merged).toBe(2);
    expect(stops.map((s) => s.parcels)).toEqual([3, 3]);
  });

  it.each(['Menge', 'Anzahl', 'Pakete', 'Stück', 'Parcels'])('recognises "%s" as parcel column', (col) => {
    expect(parseRows([['#', 'Adresse', col], ['1', 'Torstraße 125', '4'], ['2', 'Kantstraße 30', '2']]).map((d) => d.parcels)).toEqual([4, 2]);
  });

  it('never uses a running index as parcel count without a header', () => {
    const r = parseRows([['1', 'Torstraße 125', 'Berlin'], ['2', 'Kantstraße 30', 'Berlin'], ['3', 'Oranienstraße 25', 'Berlin']]);
    expect(r.map((d) => d.parcels)).toEqual([1, 1, 1]);
  });
});

describe('QA 3: OCR misreads of "ß"', () => {
  it.each([
    ['TorstraRe 125', 'Torstraße 125'],
    ['Oranienstrafe 25', 'Oranienstraße 25'],
    ['AdalbertstraBe 10', 'Adalbertstraße 10'],
    ['Berliner Stra8e 5', 'Berliner Straße 5'],
    ['Potsdamer StraBe 100', 'Potsdamer Straße 100'],
    ['Kantstra$e 30', 'Kantstraße 30'],
  ])('typed/any text: %s → %s', (input, out) => {
    expect(fixStreetSuffix(input)).toBe(out);
  });

  it('OCR text also repairs strale / strafse / strae', () => {
    expect(fixStreetSuffix('Kantstrale 30', true)).toBe('Kantstraße 30');
    expect(fixStreetSuffix('Müllerstrafse 30', true)).toBe('Müllerstraße 30');
    expect(fixStreetSuffix('Goltzstrae 15', true)).toBe('Goltzstraße 15');
  });

  it('leaves correct spellings, Str. and the word "Strafe" alone', () => {
    expect(fixStreetSuffix('Hauptstrasse 5')).toBe('Hauptstrasse 5');
    expect(fixStreetSuffix('Hauptstr. 5')).toBe('Hauptstr. 5');
    expect(fixStreetSuffix('Berliner Str 5')).toBe('Berliner Str 5');
    expect(fixStreetSuffix('Strafe zahlen')).toBe('Strafe zahlen');
  });

  it('a corrected confident OCR line is not flagged', () => {
    const [d] = parseOcrLines([{ text: 'MillerstraBe 30, 13353 Berlin 3x', confidence: 90 }]);
    expect(d.address).toBe('Millerstraße 30, 13353 Berlin');
    expect(flagDraft(d)).toBeNull();
  });

  it('a still-garbled suffix is flagged amber even with high confidence', () => {
    const [d] = parseOcrLines([{ text: 'Hauntstrane 5, 10827 Berlin', confidence: 95 }]);
    expect(flagDraft(d)).toBe('odd-street');
    expect(flagDraft({ key: '1', address: 'Leopoldstrae 50, 80802 München', parcels: 1 })).toBe('odd-street');
  });

  it('OCR "I’ Paket" is read as 1 parcel and leaves the address clean', () => {
    expect(cleanOcrText('Rosenthaler Straße 40, 10178 Berlin I’ Paket')).toBe('Rosenthaler Straße 40, 10178 Berlin 1 Paket');
    const [d] = parseOcrLines([{ text: 'Rosenthaler Straße 40, 10178 Berlin I’ Paket', confidence: 81 }]);
    expect([d.address, d.parcels]).toEqual(['Rosenthaler Straße 40, 10178 Berlin', 1]);
  });
});

describe('QA 4: titles and page footers in OCR text', () => {
  it.each(['Seite 1 von 2', 'Page 2 of 3', '- Seite 2 -', 'Lieferliste', 'Scan – Lieferliste Tour 5', 'Tour 4711', 'Datum: 14.12.2026', 'Straße Hausnummer PLZ Ort', 'Fahrer: Kevin', 'Tour 12 Pakete 4'])(
    'drops "%s"',
    (text) => {
      expect(isJunkLine(text, true)).toBe(true);
      expect(parseOcrLines([{ text, confidence: 95 }])).toEqual([]);
    },
  );

  it('a lone number without a street-ish word is not an address', () => {
    expect(isJunkLine('Liste 12', true)).toBe(true);
    expect(isJunkLine('12 Uhr', true)).toBe(true);
    expect(isJunkLine('Sendlinger Straße 20, 80331 München', true)).toBe(false);
    expect(isJunkLine('Gartenweg 7', true)).toBe(false);
    expect(isJunkLine('10435 Berlin', true)).toBe(false);
  });

  it('keeps address lines between title and footer', () => {
    const drafts = parseOcrLines([
      { text: 'Lieferliste München', confidence: 92 },
      { text: 'Marienplatz 8, 80331 München 2x', confidence: 94 },
      { text: 'Seite 1 von 2', confidence: 95 },
    ]);
    expect(drafts.map((d) => [d.address, d.parcels])).toEqual([['Marienplatz 8, 80331 München', 2]]);
  });
});

describe('QA 5: WhatsApp exports', () => {
  it.each([
    ['[14.12.26, 06:43] Dispo Kevin: Warschauer Str. 33', 'Warschauer Str. 33'],
    ['14.12.26, 06:43 - Kevin: Torstraße 1', 'Torstraße 1'],
    ['[14.12.2026, 6:43:10 PM] Kevin: Torstraße 1', 'Torstraße 1'],
  ])('strips "%s"', (line, text) => {
    expect(stripChatPrefix(line)).toEqual({ text, chat: true });
  });

  it('drops greetings and chat lines, strips emojis', () => {
    const text = [
      '[14.12.26, 06:42] Dispo Kevin: Moin Leute 👋☀️',
      '[14.12.26, 06:42] Dispo Kevin: Tour für heute, bitte bis 12 Uhr durch 🙏',
      '[14.12.26, 06:43] Dispo Kevin: 📦 Warschauer Str. 33 – 2x',
      '👉 Danziger Straße 60 (Hinterhof) ',
      '[14.12.26, 06:44] Dispo Kevin: ach und noch',
      'Guten Morgen',
      'ok 👍',
      '🙏🙏',
      'Brunnenstraße 10, 10119 Berlin 1x 🔔 klingeln',
      '[14.12.26, 06:45] Dispo Kevin: Danke euch 💪 schönen Tag',
    ].join('\n');
    expect(parseText(text).map((d) => [d.address, d.parcels, d.note])).toEqual([
      ['Warschauer Str. 33', 2, undefined],
      ['Danziger Straße 60', 1, 'Hinterhof'],
      ['Brunnenstraße 10, 10119 Berlin', 1, 'klingeln'],
    ]);
  });
});

describe('QA 6: trailing dashes', () => {
  it.each([
    ['Alexanderplatz 1, 10178 Berlin — 2 Pakete', 'Alexanderplatz 1, 10178 Berlin', 2],
    ['Alexanderplatz 1, 10178 Berlin –', 'Alexanderplatz 1, 10178 Berlin', 1],
    ['Alexanderplatz 1, 10178 Berlin - 3x', 'Alexanderplatz 1, 10178 Berlin', 3],
    ['Alexanderplatz 1, 10178 Berlin ‒ ', 'Alexanderplatz 1, 10178 Berlin', 1],
    ['Alexanderplatz 1, 10178 Berlin ―,', 'Alexanderplatz 1, 10178 Berlin', 1],
    ['Warschauer Str. 33 – 2x', 'Warschauer Str. 33', 2],
  ])('%s', (line, address, parcels) => {
    expect(parseLine(line)).toMatchObject({ address, parcels });
  });

  it('a dash before a note separates it; hyphenated street names survive', () => {
    expect(parseLine('Invalidenstraße 50 – zw. 9-10 Uhr!!')).toMatchObject({ address: 'Invalidenstraße 50', note: 'zw. 9-10 Uhr!!' });
    expect(parseLine('Karl-Marx-Allee 90, 10243 Berlin — 3x').address).toBe('Karl-Marx-Allee 90, 10243 Berlin');
  });
});

describe('QA 7: zero parcels', () => {
  it('"Pakete: 0" keeps 1 parcel and is flagged amber', () => {
    const [d] = parseText('Oranienstraße 25, 10999 Berlin Pakete: 0');
    expect(d).toMatchObject({ address: 'Oranienstraße 25, 10999 Berlin', parcels: 1, zeroParcels: true });
    expect(flagDraft(d)).toBe('zero-parcels');
    expect(FLAG_TEXT['zero-parcels']).toMatch(/0/);
  });

  it('a 0 in a parcel column is flagged too', () => {
    const [d] = parseRows([['Adresse', 'Pakete'], ['Oranienstraße 25', '0']]);
    expect([d.parcels, flagDraft(d)]).toEqual([1, 'zero-parcels']);
  });

  it('13_edge_cases: Tour 4711 and Danke! are not stops', () => {
    const drafts = parseText('Tour 4711\n\nAlexanderplatz 1, 10178 Berlin 2x\nDanke!\nOranienstraße 25, 10999 Berlin Pakete: 0');
    expect(drafts.map((d) => d.address)).toEqual(['Alexanderplatz 1, 10178 Berlin', 'Oranienstraße 25, 10999 Berlin']);
  });
});

describe('ADV-12: "Tour N" / "Route N" in front of an address', () => {
  it.each([
    ['Tour 3 – Kantstraße 30 2x', 'Kantstraße 30', 2],
    ['Tour 2: Hauptstraße 5', 'Hauptstraße 5', 1],
    ['Route 1 Hauptstraße 5', 'Hauptstraße 5', 1],
    ['[14.12.26, 06:43] Kevin: Tour 3 Kantstraße 30', 'Kantstraße 30', 1],
    ['Tour 3 Kantstraße 30, 10623 Berlin', 'Kantstraße 30, 10623 Berlin', 1],
  ])('keeps "%s" without the prefix', (line, address, parcels) => {
    const drafts = parseText(line);
    expect(drafts.map((d) => [d.address, d.parcels])).toEqual([[address, parcels]]);
    expect(flagDraft(drafts[0])).toBeNull();
  });

  it('OCR lines too; titles without a street + number still go', () => {
    expect(parseOcrLines([{ text: 'Tour 2: Hauptstraße 5', confidence: 95 }]).map((d) => d.address)).toEqual(['Hauptstraße 5']);
    expect(parseOcrLines([{ text: 'Lieferliste Tour 9 Miinchen', confidence: 95 }])).toEqual([]);
    expect(parseText('Lieferliste Hauptstraße 5').map((d) => d.address)).toEqual(['Lieferliste Hauptstraße 5']);
    const text = 'Lieferliste Tour 9\nTour 4711\nTour 12 – Berlin Süd-West – Mo 14.12.2026\nTour 12 Pakete 4\nSeite 1 von 1';
    expect(parseText(text)).toEqual([]);
  });
});

describe('ADV-14: lowercase chat addresses without a street suffix', () => {
  it.each([
    ['[14.12.26, 06:43] Kevin: unter den linden 77', 'unter den linden 77'],
    ['[14.12.26, 06:43] Kevin: alt-moabit 101', 'alt-moabit 101'],
    ['[14.12.26, 06:43] Kevin: lindenhof 3, berlin', 'lindenhof 3, berlin'],
  ])('keeps "%s" and asks the driver to check it', (line, address) => {
    const [d] = parseText(line);
    expect(d.address).toBe(address);
    expect(flagDraft(d)).toBe('check-address');
    expect(FLAG_TEXT['check-address']).toBe('Check: is this an address?');
  });

  it('"hackescher markt 2" counts as a street (markt as its own word)', () => {
    const [d] = parseText('[14.12.26, 06:43] Kevin: hackescher markt 2');
    expect([d.address, flagDraft(d)]).toEqual(['hackescher markt 2', null]);
  });

  it('greetings, times and counts in chat stay filtered', () => {
    const chat = [
      '[14.12.26, 06:42] Kevin: Moin Leute 👋',
      '[14.12.26, 06:42] Kevin: Tour für heute, bitte bis 12 Uhr durch 🙏',
      '[14.12.26, 06:42] Kevin: bin um 10 da',
      '[14.12.26, 06:42] Kevin: habe 2 Pakete vergessen',
      '[14.12.26, 06:42] Kevin: Danke euch 💪 schönen Tag',
      '[14.12.26, 06:42] Kevin: noch 3 stopps',
    ].join('\n');
    expect(parseText(chat)).toEqual([]);
  });

  it('editing the address clears the check; merging with a sure line drops it', () => {
    const [d] = parseText('[14.12.26, 06:43] Kevin: alt-moabit 101');
    const { stops } = mergeDuplicates([d, { key: 'x', address: 'Alt-Moabit 101', parcels: 1 }]);
    expect(stops[0].checkAddress).toBeUndefined();
    expect(flagDraft(stops[0])).toBeNull();
  });
});

describe('ADV-13: parcel count after an emoji', () => {
  it.each([
    ['Torstraße 125 👉 2 Pakete', 'Torstraße 125', 2, undefined],
    ['📦 Kantstr. 30 🔔 3x', 'Kantstr. 30', 3, undefined],
    ['Kantstr. 30 🔔 klingeln 👉 3x', 'Kantstr. 30', 3, 'klingeln'],
    ['Brunnenstraße 10, 10119 Berlin 1x 🔔 klingeln', 'Brunnenstraße 10, 10119 Berlin', 1, 'klingeln'],
  ])('%s', (line, address, parcels, note) => {
    expect(parseLine(line)).toMatchObject({ address, parcels, note });
  });
});

describe('ADV-09: No/Nr column before the street', () => {
  it('Qty,City,Zip,No,Street keeps house numbers', () => {
    const csv = 'Qty,City,Zip,No,Street\n2,Berlin,10115,12a,Torstraße\n1,Berlin,10243,3-5,Karl-Marx-Allee\n3,Stuttgart,70173,7/1,Am Hang';
    const r = parseRows(parseCsv(csv));
    expect(r.map((d) => [d.address, d.parcels])).toEqual([
      ['Torstraße 12a, 10115 Berlin', 2],
      ['Karl-Marx-Allee 3-5, 10243 Berlin', 1],
      ['Am Hang 7/1, 70173 Stuttgart', 3],
    ]);
    expect(r.map(flagDraft)).toEqual([null, null, null]);
  });

  it('a 1..N sequence or a column without a street column stays an index', () => {
    const seq = parseRows([['No', 'Street', 'Hnr', 'City'], ['1', 'Torstraße', '125', 'Berlin'], ['2', 'Kantstraße', '30', 'Berlin']]);
    expect(seq.map((d) => d.address)).toEqual(['Torstraße 125, Berlin', 'Kantstraße 30, Berlin']);
    const seq2 = parseRows([['Nr', 'City', 'Straße'], ['1', 'Berlin', 'Torstraße 125'], ['2', 'Berlin', 'Kantstraße 30'], ['3', 'Berlin', 'Gartenweg 7']]);
    expect(seq2.map((d) => d.address)).toEqual(['Torstraße 125, Berlin', 'Kantstraße 30, Berlin', 'Gartenweg 7, Berlin']);
  });
});

describe('ADV-10/11: spreadsheet footer and totals rows', () => {
  it.each([
    [',,,,Gesamt,5'],
    ['Summe,,,,,5'],
    [',,Total,,,5'],
    ['Seite 1 von 1,,,,,'],
  ])('"%s" is not a stop and adds no parcels', (footer) => {
    const csv = `Name,Street,No,Zip,City,Qty\nAnna,Torstraße,125,10119,Berlin,2\nBen,Kantstraße,30,10623,Berlin,3\n${footer}`;
    const r = parseRows(parseCsv(csv));
    expect(r.map((d) => d.address)).toEqual(['Torstraße 125, 10119 Berlin', 'Kantstraße 30, 10623 Berlin']);
    expect(r.reduce((n, d) => n + d.parcels, 0)).toBe(5);
  });

  it('XLSX-style: title, blank row, #/Recipient/Street/No header, footer', () => {
    const rows = [
      ['Lieferliste Tour 9', '', '', '', '', '', ''],
      ['', '', '', '', '', '', ''],
      ['#', 'Recipient', 'Street', 'No', 'Postcode', 'City', 'Qty'],
      ['1', 'A', 'Torstraße', '125', '10119', 'Berlin', '1'],
      ['2', 'B', 'Kantstraße', '30', '10623', 'Berlin', '2'],
      ['3', 'C', 'Gartenweg', '7', '10115', 'Berlin', '1'],
      ['4', 'D', 'Hauptstraße', '5', '10827', 'Berlin', '1'],
      ['Seite 1 von 1', '', '', '', '', '', ''],
    ];
    const r = parseRows(rows);
    expect(r).toHaveLength(4);
    expect(r.reduce((n, d) => n + d.parcels, 0)).toBe(5);
    expect(r.map(flagDraft)).toEqual([null, null, null, null]);
  });

  it('header-less rows: a totals row is dropped too', () => {
    const r = parseRows([['Torstraße 125', 'Berlin', '2'], ['Kantstraße 30', 'Berlin', '3'], ['Gesamt', '', '5']]);
    expect(r.map((d) => [d.address, d.parcels])).toEqual([['Torstraße 125, Berlin', 2], ['Kantstraße 30, Berlin', 3]]);
  });
});

describe('ADV-15: notes after the address', () => {
  it.each([
    ['Hauptstraße 5 bitte klingeln', 'Hauptstraße 5', 'bitte klingeln'],
    ['Torstraße 125 bis 12 Uhr', 'Torstraße 125', 'bis 12 Uhr'],
    ['Hauptstraße 5, 10827 Berlin; klingeln', 'Hauptstraße 5, 10827 Berlin', 'klingeln'],
    ['Hauptstraße 5, 10827 Berlin Hinterhof links', 'Hauptstraße 5, 10827 Berlin', 'Hinterhof links'],
    ['Torstraße 125 2x bei Müller', 'Torstraße 125', 'bei Müller'],
    ['14 Baker St please leave at door', '14 Baker St', 'please leave at door'],
  ])('%s', (line, address, note) => {
    expect(parseLine(line)).toMatchObject({ address, note });
  });

  it('street names with note words and house-number ranges stay intact', () => {
    expect(parseLine('Am Hof 3, 10117 Berlin')).toMatchObject({ address: 'Am Hof 3, 10117 Berlin', note: undefined });
    expect(parseLine('Hauptstraße 5 bis 7')).toMatchObject({ address: 'Hauptstraße 5 bis 7', note: undefined });
    expect(parseLine('12 Ring Road')).toMatchObject({ address: '12 Ring Road', note: undefined });
    expect(parseLine('Weinmeisterstr 5 bitte 2 Pakete 😅')).toMatchObject({ address: 'Weinmeisterstr 5', parcels: 2, note: undefined });
  });

  it('a ;-separated paste keeps the note out of the address', () => {
    const r = parseText('Hauptstraße 5, 10827 Berlin; klingeln\nTorstraße 125, 10119 Berlin; bitte nicht vor 10');
    expect(r.map((d) => [d.address, d.note])).toEqual([
      ['Hauptstraße 5, 10827 Berlin', 'klingeln'],
      ['Torstraße 125, 10119 Berlin', 'bitte nicht vor 10'],
    ]);
  });
});

describe('OCR umlauts in known city names', () => {
  it.each([
    ['Marienplatz 8, 80331 Miinchen', 'Marienplatz 8, 80331 München'],
    ['Marienplatz 8, 80331 Munchen', 'Marienplatz 8, 80331 München'],
    ['Domkloster 4, 50667 Koln', 'Domkloster 4, 50667 Köln'],
    ['Königsallee 1, 40212 Dusseldorf', 'Königsallee 1, 40212 Düsseldorf'],
    ['Hauptmarkt 1, 90403 Nurnberg', 'Hauptmarkt 1, 90403 Nürnberg'],
    ['Millerstraße 30, 13353 Berlin', 'Millerstraße 30, 13353 Berlin'],
  ])('%s → %s', (input, out) => {
    expect(cleanOcrText(input)).toBe(out);
  });
});
