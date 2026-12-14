const crypto = require('crypto');
const path = require('path');
const express = require('express');
const multer = require('multer');
const store = require('./lib/store');
const { parseUpload, parsePastedText, safeName } = require('./lib/parse');
const { geocode, pinFromConfirm } = require('./lib/geocode');
const {
  releaseBlock,
  nextDriverStop,
  fileOrder,
  nearestOrder,
  moveId,
  sameIds,
  present,
  publicStop
} = require('./lib/order');

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }
});

app.use(express.json({ limit: '1mb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

function sendState(res, status = 200) {
  res.status(status).json(present(store.read()));
}

function newId() {
  return crypto.randomBytes(6).toString('hex');
}

function buildStops(items) {
  const stops = items.map((item, index) => ({
    id: newId(),
    text: item.text,
    bucket: item.bucket,
    reason: item.reason,
    sourceOrder: index,
    confirmed: false,
    skipped: false,
    promoted: false,
    geocodeStatus: 'idle',
    geocodeMessage: '',
    candidates: [],
    pin: null,
    driverStatus: 'pending',
    note: ''
  }));
  return {
    stops,
    order: stops.filter((stop) => stop.bucket !== 'ignored').map((stop) => stop.id)
  };
}

function replaceList(state, built, sourceName) {
  state.stops = built.stops;
  state.order = built.order;
  state.orderMode = 'file';
  state.released = false;
  state.sourceName = sourceName || '';
  state.notice = null;
}

function findStop(state, id) {
  return state.stops.find((stop) => stop.id === id) || null;
}

function clearConfirmation(stop) {
  stop.confirmed = false;
  stop.pin = null;
  stop.driverStatus = 'pending';
  stop.note = '';
}

function keepReleaseIfAllowed(state) {
  if (state.released && !releaseBlock(state).allowed) state.released = false;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/state', (req, res) => {
  sendState(res);
});

app.put('/api/depot', async (req, res) => {
  const address = String((req.body && req.body.address) || '').trim().slice(0, 300);
  const state = await store.mutate((current) => {
    if (address !== current.depot.address) {
      current.depot.address = address;
      current.depot.pin = null;
      current.depot.confirmed = false;
      current.depot.candidates = [];
      current.depot.status = 'idle';
      current.depot.message = address
        ? 'Adresse gemerkt. Noch kein bestätigter Punkt.'
        : '';
    }
    return current;
  });
  res.json(present(state));
});

app.post('/api/depot/geocode', async (req, res) => {
  const address = String((req.body && req.body.address) != null
    ? req.body.address
    : store.read().depot.address).trim().slice(0, 300);
  const result = await geocode(address);
  const state = await store.mutate((current) => {
    current.depot.address = address;
    current.depot.candidates = result.candidates;
    current.depot.pin = null;
    current.depot.confirmed = false;
    current.depot.status = result.status === 'choices' ? 'choices' : result.status;
    current.depot.message = result.message || (result.candidates.length
      ? 'Treffer stehen zur Auswahl. Bitte einen Punkt bestätigen.'
      : '');
    return current;
  });
  res.json(present(state));
});

app.post('/api/depot/confirm', async (req, res) => {
  const current = store.read();
  const chosen = pinFromConfirm(req.body || {}, current.depot.candidates, current.depot.address);
  if (chosen.error) return res.status(400).json({ error: chosen.error });
  const state = await store.mutate((draft) => {
    draft.depot.pin = chosen.pin;
    draft.depot.confirmed = true;
    draft.depot.status = 'confirmed';
    if (!draft.depot.address) draft.depot.address = chosen.pin.label;
    draft.depot.message = 'Depot bestätigt.';
    return draft;
  });
  res.json(present(state));
});

app.post('/api/upload', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return next(err);
    handleUpload(req, res).catch(next);
  });
});

async function handleUpload(req, res) {
  if (!req.file) return res.status(400).json({ error: 'Keine Datei erhalten.' });
  let parsed;
  try {
    parsed = await parseUpload(req.file);
  } catch (err) {
    console.error(err);
    return res.status(400).json({
      error: 'Datei konnte nicht gelesen werden. Bitte die Zeilen einfügen.'
    });
  }
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const state = await store.mutate((current) => {
    if (parsed.imageReading) {
      current.notice = { imageReading: true, message: parsed.message };
      return current;
    }
    if (!parsed.items.length) {
      current.notice = {
        imageReading: false,
        message: 'Keine Zeilen gefunden. Bitte eine andere Datei oder die Zeilen einfügen.'
      };
      return current;
    }
    replaceList(current, buildStops(parsed.items), safeName(req.file.originalname));
    return current;
  });
  res.json({
    ok: true,
    imageReading: Boolean(parsed.imageReading),
    message: parsed.message || null,
    state: present(state)
  });
}

app.post('/api/paste', async (req, res) => {
  const text = String((req.body && req.body.text) || '');
  const parsed = parsePastedText(text);
  if (!parsed.items.length) {
    return res.status(400).json({ error: 'Keine Zeilen gefunden.' });
  }
  const state = await store.mutate((current) => {
    replaceList(current, buildStops(parsed.items), 'eingefügte Zeilen');
    return current;
  });
  res.json({ ok: true, imageReading: false, message: null, state: present(state) });
});

app.post('/api/stops/:id/geocode', async (req, res) => {
  const existing = findStop(store.read(), req.params.id);
  if (!existing) return res.status(404).json({ error: 'Stopp nicht gefunden.' });
  if (existing.bucket === 'ignored') {
    return res.status(400).json({ error: 'Ignorierte Zeilen erst als Stopp übernehmen.' });
  }
  const result = await geocode(existing.text);
  const state = await store.mutate((current) => {
    const stop = findStop(current, req.params.id);
    if (!stop) return current;
    stop.candidates = result.candidates;
    stop.geocodeStatus = result.status;
    stop.geocodeMessage = result.message || (result.candidates.length > 1
      ? 'Mehrere Treffer. Bitte einen auswählen und bestätigen.'
      : result.candidates.length === 1
        ? 'Ein Treffer. Bitte bestätigen.'
        : '');
    clearConfirmation(stop);
    keepReleaseIfAllowed(current);
    return current;
  });
  res.json(present(state));
});

app.post('/api/stops/:id/confirm', async (req, res) => {
  const existing = findStop(store.read(), req.params.id);
  if (!existing) return res.status(404).json({ error: 'Stopp nicht gefunden.' });
  if (existing.bucket === 'ignored') {
    return res.status(400).json({ error: 'Ignorierte Zeilen erst als Stopp übernehmen.' });
  }
  const chosen = pinFromConfirm(req.body || {}, existing.candidates, existing.text);
  if (chosen.error) return res.status(400).json({ error: chosen.error });
  const state = await store.mutate((current) => {
    const stop = findStop(current, req.params.id);
    if (!stop) return current;
    stop.pin = chosen.pin;
    stop.confirmed = true;
    stop.skipped = false;
    stop.geocodeStatus = 'confirmed';
    stop.geocodeMessage = 'Von einer Person bestätigt.';
    stop.driverStatus = 'pending';
    return current;
  });
  res.json(present(state));
});

app.post('/api/stops/:id/skip', async (req, res) => {
  const state = await store.mutate((current) => {
    const stop = findStop(current, req.params.id);
    if (!stop) return current;
    stop.skipped = true;
    stop.driverStatus = 'pending';
    keepReleaseIfAllowed(current);
    return current;
  });
  if (!findStop(state, req.params.id)) return res.status(404).json({ error: 'Stopp nicht gefunden.' });
  res.json(present(state));
});

app.post('/api/stops/:id/restore', async (req, res) => {
  const state = await store.mutate((current) => {
    const stop = findStop(current, req.params.id);
    if (!stop) return current;
    stop.skipped = false;
    keepReleaseIfAllowed(current);
    return current;
  });
  if (!findStop(state, req.params.id)) return res.status(404).json({ error: 'Stopp nicht gefunden.' });
  res.json(present(state));
});

app.post('/api/stops/:id/promote', async (req, res) => {
  const state = await store.mutate((current) => {
    const stop = findStop(current, req.params.id);
    if (!stop) return current;
    stop.bucket = 'place';
    stop.promoted = true;
    stop.reason = 'promoted';
    stop.skipped = false;
    if (!current.order.includes(stop.id)) current.order.push(stop.id);
    keepReleaseIfAllowed(current);
    return current;
  });
  if (!findStop(state, req.params.id)) return res.status(404).json({ error: 'Stopp nicht gefunden.' });
  res.json(present(state));
});

app.post('/api/order', async (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(String) : null;
  const currentOrder = store.read().order;
  if (!ids || !sameIds(ids, currentOrder)) {
    return res.status(400).json({ error: 'Die Reihenfolge muss dieselben Stopps enthalten.' });
  }
  const state = await store.mutate((current) => {
    current.order = ids;
    current.orderMode = 'manual';
    return current;
  });
  res.json(present(state));
});

app.post('/api/order/move', async (req, res) => {
  const id = String((req.body && req.body.id) || '');
  const direction = req.body && req.body.direction === 'up' ? 'up' : 'down';
  const state = await store.mutate((current) => {
    if (!current.order.includes(id)) return current;
    current.order = moveId(current.order, id, direction);
    current.orderMode = 'manual';
    return current;
  });
  res.json(present(state));
});

app.post('/api/order/file', async (req, res) => {
  const state = await store.mutate((current) => {
    current.order = fileOrder(current);
    current.orderMode = 'file';
    return current;
  });
  res.json(present(state));
});

app.post('/api/order/nearest', async (req, res) => {
  const preview = store.read();
  const result = nearestOrder(preview);
  if (result.error) return res.status(400).json({ error: result.error });
  const state = await store.mutate((current) => {
    const again = nearestOrder(current);
    if (again.error) return current;
    current.order = again.ids;
    current.orderMode = 'nearest';
    current.notice = {
      imageReading: false,
      message: again.heldBack
        ? `Nächste zuerst nach Luftlinie. ${again.heldBack} ohne Punkt bleiben am Ende.`
        : 'Nächste zuerst nach Luftlinie ab dem bestätigten Depot.'
    };
    return current;
  });
  res.json(present(state));
});

app.post('/api/release', async (req, res) => {
  const block = releaseBlock(store.read());
  if (!block.allowed) {
    return res.status(409).json({
      ok: false,
      blocked: true,
      released: false,
      message: block.message,
      unconfirmed: block.unconfirmed
    });
  }
  const state = await store.mutate((current) => {
    const again = releaseBlock(current);
    current.released = again.allowed;
    return current;
  });
  const after = releaseBlock(state);
  if (!after.allowed) {
    return res.status(409).json({
      ok: false,
      blocked: true,
      released: false,
      message: after.message,
      unconfirmed: after.unconfirmed
    });
  }
  res.json({ ok: true, blocked: false, released: true, message: after.message, state: present(state) });
});

app.get('/api/driver', (req, res) => {
  const state = store.read();
  if (!state.released) {
    return res.status(409).json({
      released: false,
      stop: null,
      message: 'Tour ist noch nicht freigegeben.'
    });
  }
  const stop = nextDriverStop(state);
  res.json({
    released: true,
    stop: stop ? publicStop(stop) : null,
    message: stop ? '' : 'Alle Stopps erledigt.'
  });
});

app.post('/api/driver/done', (req, res) => advanceDriver(req, res, 'done'));
app.post('/api/driver/refused', (req, res) => advanceDriver(req, res, 'refused'));

async function advanceDriver(req, res, status) {
  const before = store.read();
  if (!before.released) {
    return res.status(409).json({
      released: false,
      stop: null,
      message: 'Tour ist noch nicht freigegeben.'
    });
  }
  const currentStop = nextDriverStop(before);
  if (!currentStop) {
    return res.status(409).json({
      released: true,
      stop: null,
      message: 'Kein offener Stopp.'
    });
  }
  const note = String((req.body && req.body.note) || '').slice(0, 500);
  const state = await store.mutate((current) => {
    const stop = nextDriverStop(current);
    if (!stop || stop.id !== currentStop.id) return current;
    stop.driverStatus = status;
    stop.note = note;
    return current;
  });
  const next = nextDriverStop(state);
  res.json({
    released: true,
    completed: publicStop(findStop(state, currentStop.id)),
    stop: next ? publicStop(next) : null,
    message: next ? '' : 'Alle Stopps erledigt.'
  });
}

app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Datei ist zu groß (max. 8 MB).' });
  }
  console.error(err);
  res.status(500).json({ error: 'Unerwarteter Fehler.' });
});

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Delivery list at http://127.0.0.1:${port}`);
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Set PORT to a free port and run npm start again.`);
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
