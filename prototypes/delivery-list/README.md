# Delivery list (version 1)

Local Node app for one short delivery tour. No Java and no Angular.

## Run

```bash
npm install
npm start
```

Then open http://127.0.0.1:3000

Sample lists are in `samples/tour.csv` and `samples/messy.txt`.

The depot starts blank. `Beispiel Bäckerei, Wien` is only placeholder text. Geocoding runs when you click Geocodieren and uses OpenStreetMap Nominatim. If Node cannot verify the HTTPS certificate, that lookup retries through curl. A stop is released to the driver only after a person confirms it.

Image reading (OCR), road routing, and in-app navigation are not in this version. Photos, screenshots, and scanned PDFs are accepted and left unread so the lines can be pasted.
