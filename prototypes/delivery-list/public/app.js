const els = {
  depotAddress: document.querySelector('#depot-address'),
  depotLat: document.querySelector('#depot-lat'),
  depotLon: document.querySelector('#depot-lon'),
  depotPanel: document.querySelector('#depot-panel'),
  notice: document.querySelector('#notice'),
  summary: document.querySelector('#summary'),
  releaseText: document.querySelector('#release-text'),
  release: document.querySelector('#release'),
  route: document.querySelector('#route'),
  ignored: document.querySelector('#ignored'),
  driver: document.querySelector('#driver'),
  file: document.querySelector('#file'),
  paste: document.querySelector('#paste')
};

let state = null;
let draftNote = '';

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

function jsonCall(url, body, method) {
  return request(url, {
    method: method || 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
}

function applyState(next) {
  state = next.state || next;
  render();
}

async function refresh() {
  const { data } = await request('/api/state');
  state = data;
  render();
}

function badge(text, kind) {
  const span = document.createElement('span');
  span.className = `badge ${kind || ''}`;
  span.textContent = text;
  return span;
}

function button(label, onClick, primary) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  if (primary) el.className = 'primary';
  el.addEventListener('click', onClick);
  return el;
}

function coordsFields(latId, lonId) {
  const wrap = document.createElement('div');
  wrap.className = 'coords';
  const latLabel = document.createElement('label');
  latLabel.textContent = 'Breite ';
  const lat = document.createElement('input');
  lat.id = latId;
  lat.inputMode = 'decimal';
  lat.placeholder = 'lat';
  lat.autocomplete = 'off';
  latLabel.appendChild(lat);
  const lonLabel = document.createElement('label');
  lonLabel.textContent = 'Länge ';
  const lon = document.createElement('input');
  lon.id = lonId;
  lon.inputMode = 'decimal';
  lon.placeholder = 'lng';
  lon.autocomplete = 'off';
  lonLabel.appendChild(lon);
  wrap.append(latLabel, lonLabel);
  return wrap;
}

function renderDepot() {
  const depot = state.depot;
  if (document.activeElement !== els.depotAddress && els.depotAddress.value !== depot.address) {
    els.depotAddress.value = depot.address || '';
  }
  els.depotPanel.replaceChildren();
  if (depot.message) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = depot.message;
    els.depotPanel.appendChild(p);
  }
  if (depot.confirmed && depot.pin) {
    const p = document.createElement('p');
    p.textContent = `Bestätigter Punkt: ${depot.pin.label} (${depot.pin.lat}, ${depot.pin.lon})`;
    els.depotPanel.appendChild(p);
  }
  (depot.candidates || []).forEach((candidate, index) => {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'depot-candidate';
    input.value = String(index);
    const text = document.createElement('span');
    text.textContent = `${candidate.display_name} (${candidate.lat}, ${candidate.lon})`;
    label.append(input, text);
    els.depotPanel.appendChild(label);
  });
}

function stopById(id) {
  return state.stops.find((stop) => stop.id === id);
}

function renderRouteStop(stop, index, total) {
  const article = document.createElement('article');
  article.className = 'stop';
  article.draggable = true;
  article.dataset.id = stop.id;

  const header = document.createElement('header');
  const title = document.createElement('strong');
  title.textContent = stop.text;
  const flags = document.createElement('span');
  if (stop.skipped) flags.appendChild(badge('Übersprungen', 'ignored'));
  else if (stop.confirmed) flags.appendChild(badge('Bestätigt', 'confirmed'));
  else if (stop.bucket === 'unsure') flags.appendChild(badge('Unsicher', 'unsure'));
  else flags.appendChild(badge('Ort', 'place'));
  if (stop.driverStatus === 'done') flags.appendChild(badge('Erledigt', 'confirmed'));
  if (stop.driverStatus === 'refused') flags.appendChild(badge('Abgelehnt', 'bad'));
  header.append(title, flags);

  const meta = document.createElement('p');
  meta.className = 'meta';
  const bits = [`#${index + 1}`];
  if (stop.reason === 'name') bits.push('nur ein Name');
  if (stop.promoted) bits.push('übernommen');
  if (stop.legMeters != null) bits.push(`Luftlinie ${formatMeters(stop.legMeters)}`);
  if (stop.pin) bits.push(`${stop.pin.source === 'typed' ? 'eingetragen' : 'Nominatim'}: ${stop.pin.lat}, ${stop.pin.lon}`);
  meta.textContent = bits.join(' · ');

  article.append(header, meta);
  if (stop.geocodeMessage) {
    const msg = document.createElement('p');
    msg.className = 'hint';
    msg.textContent = stop.geocodeMessage;
    article.appendChild(msg);
  }
  if (stop.note) {
    const note = document.createElement('p');
    note.textContent = `Notiz: ${stop.note}`;
    article.appendChild(note);
  }

  (stop.candidates || []).forEach((candidate, candidateIndex) => {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `cand-${stop.id}`;
    input.value = String(candidateIndex);
    const text = document.createElement('span');
    text.textContent = `${candidate.display_name} (${candidate.lat}, ${candidate.lon})`;
    label.append(input, text);
    article.appendChild(label);
  });

  article.appendChild(coordsFields(`lat-${stop.id}`, `lon-${stop.id}`));

  const row = document.createElement('div');
  row.className = 'row';
  const up = button('Nach oben', () => moveStop(stop.id, 'up'));
  const down = button('Nach unten', () => moveStop(stop.id, 'down'));
  if (index === 0) up.disabled = true;
  if (index === total - 1) down.disabled = true;
  row.append(
    button('Geocodieren', () => geocodeStop(stop.id)),
    button('Bestätigen', () => confirmStop(stop.id), true),
    button(stop.skipped ? 'Wieder aufnehmen' : 'Überspringen', () => skipStop(stop, stop.skipped)),
    up,
    down
  );
  article.appendChild(row);
  return article;
}

function renderIgnored(stop) {
  const article = document.createElement('article');
  article.className = 'stop';
  const header = document.createElement('header');
  const title = document.createElement('strong');
  title.textContent = stop.text;
  header.append(title, badge(stop.reason === 'quantity' ? 'Menge' : 'Ignoriert', 'ignored'));
  article.appendChild(header);
  const row = document.createElement('div');
  row.className = 'row';
  row.appendChild(button('Als Stopp übernehmen', () => promoteStop(stop.id), true));
  article.appendChild(row);
  return article;
}

function formatMeters(meters) {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function renderLists() {
  const order = state.order.map(stopById).filter(Boolean);
  const ignored = state.stops.filter((stop) => stop.bucket === 'ignored');
  const places = state.stops.filter((stop) => stop.bucket === 'place').length;
  const unsure = state.stops.filter((stop) => stop.bucket === 'unsure').length;
  els.summary.textContent = state.stops.length
    ? `${places} Orte · ${unsure} unsicher · ${ignored.length} ignoriert · Reihenfolge: ${state.orderMode === 'file' ? 'Datei' : state.orderMode === 'nearest' ? 'Luftlinie' : 'manuell'}`
    : 'Noch keine Liste.';
  els.route.replaceChildren(...order.map((stop, index) => renderRouteStop(stop, index, order.length)));
  els.ignored.replaceChildren(...(ignored.length
    ? ignored.map(renderIgnored)
    : [Object.assign(document.createElement('p'), { className: 'hint', textContent: 'Keine ignorierten Zeilen.' })]));
  const block = state.release || { allowed: false, message: '' };
  els.releaseText.textContent = block.message || '';
  els.release.disabled = !block.allowed;
}

function renderNotice() {
  const notice = state.notice;
  if (!notice || !notice.message) {
    els.notice.hidden = true;
    els.notice.textContent = '';
    return;
  }
  els.notice.hidden = false;
  els.notice.textContent = notice.message;
}

function renderDriver() {
  els.driver.replaceChildren();
  const driver = state.driver || { released: false, stop: null };
  if (!driver.released) {
    const p = document.createElement('p');
    p.textContent = 'Tour ist noch nicht freigegeben.';
    els.driver.appendChild(p);
    return;
  }
  if (!driver.stop) {
    const p = document.createElement('p');
    p.className = 'big';
    p.textContent = 'Alle Stopps erledigt.';
    els.driver.appendChild(p);
    return;
  }
  const stop = driver.stop;
  const line = document.createElement('p');
  line.className = 'big';
  line.textContent = stop.text;
  const pin = document.createElement('p');
  pin.textContent = stop.pin
    ? `${stop.pin.label} · ${stop.pin.lat}, ${stop.pin.lon}`
    : '';
  const actions = document.createElement('div');
  actions.className = 'driver-actions';
  if (stop.mapsUrl) {
    const map = document.createElement('a');
    map.className = 'primary';
    map.href = stop.mapsUrl;
    map.target = '_blank';
    map.rel = 'noopener noreferrer';
    map.textContent = 'In Karte öffnen';
    actions.appendChild(map);
  }
  if (stop.geoUrl) {
    const geo = document.createElement('a');
    geo.href = stop.geoUrl;
    geo.textContent = 'Im Kartenprogramm öffnen';
    actions.appendChild(geo);
  }
  const noteLabel = document.createElement('label');
  noteLabel.textContent = 'Notiz';
  const note = document.createElement('textarea');
  note.id = 'driver-note';
  note.rows = 3;
  note.value = draftNote;
  note.addEventListener('input', () => { draftNote = note.value; });
  actions.append(
    noteLabel,
    note,
    button('Erledigt', () => finish('done'), true),
    button('Abgelehnt', () => finish('refused'))
  );
  els.driver.append(line, pin, actions);
}

function render() {
  if (!state) return;
  renderDepot();
  renderNotice();
  renderLists();
  renderDriver();
}

async function geocodeStop(id) {
  const { data, status } = await jsonCall(`/api/stops/${id}/geocode`);
  if (status >= 400) return alert(data.error || 'Geocodieren fehlgeschlagen.');
  applyState(data);
}

async function confirmStop(id) {
  const selected = document.querySelector(`input[name="cand-${id}"]:checked`);
  const lat = document.querySelector(`#lat-${id}`).value.trim();
  const lon = document.querySelector(`#lon-${id}`).value.trim();
  let body = null;
  if (lat || lon) body = { lat, lon };
  else if (selected) body = { candidateIndex: Number(selected.value) };
  else {
    alert('Bitte einen Treffer auswählen oder Koordinaten eintragen.');
    return;
  }
  const { data, status } = await jsonCall(`/api/stops/${id}/confirm`, body);
  if (status >= 400) return alert(data.error || 'Bestätigen fehlgeschlagen.');
  applyState(data);
}

async function skipStop(stop, restore) {
  const path = restore ? 'restore' : 'skip';
  const { data, status } = await jsonCall(`/api/stops/${stop.id}/${path}`);
  if (status >= 400) return alert(data.error || 'Konnte den Stopp nicht ändern.');
  applyState(data);
}

async function promoteStop(id) {
  const { data, status } = await jsonCall(`/api/stops/${id}/promote`);
  if (status >= 400) return alert(data.error || 'Übernehmen fehlgeschlagen.');
  applyState(data);
}

async function moveStop(id, direction) {
  const { data, status } = await jsonCall('/api/order/move', { id, direction });
  if (status >= 400) return alert(data.error || 'Reihenfolge fehlgeschlagen.');
  applyState(data);
}

async function finish(kind) {
  const { data, status } = await jsonCall(`/api/driver/${kind}`, { note: draftNote });
  if (status >= 400) return alert(data.message || data.error || 'Fahreraktion fehlgeschlagen.');
  draftNote = '';
  await refresh();
}

document.querySelector('#depot-save').addEventListener('click', async () => {
  const { data, status } = await jsonCall('/api/depot', { address: els.depotAddress.value }, 'PUT');
  if (status >= 400) return alert(data.error || 'Speichern fehlgeschlagen.');
  applyState(data);
});

document.querySelector('#depot-geocode').addEventListener('click', async () => {
  const { data, status } = await jsonCall('/api/depot/geocode', { address: els.depotAddress.value });
  if (status >= 400) return alert(data.error || 'Geocodieren fehlgeschlagen.');
  applyState(data);
});

document.querySelector('#depot-confirm').addEventListener('click', async () => {
  const selected = document.querySelector('input[name="depot-candidate"]:checked');
  const lat = els.depotLat.value.trim();
  const lon = els.depotLon.value.trim();
  let body = null;
  if (lat || lon) body = { lat, lon, label: els.depotAddress.value.trim() };
  else if (selected) body = { candidateIndex: Number(selected.value) };
  else {
    alert('Bitte einen Treffer auswählen oder Koordinaten eintragen.');
    return;
  }
  const { data, status } = await jsonCall('/api/depot/confirm', body);
  if (status >= 400) return alert(data.error || 'Depot nicht bestätigt.');
  els.depotLat.value = '';
  els.depotLon.value = '';
  applyState(data);
});

document.querySelector('#upload').addEventListener('click', async () => {
  const file = els.file.files && els.file.files[0];
  if (!file) return alert('Bitte eine Datei wählen.');
  const form = new FormData();
  form.append('file', file);
  const { data, status } = await request('/api/upload', { method: 'POST', body: form });
  if (status >= 400) return alert(data.error || 'Datei nicht gelesen.');
  applyState(data);
});

document.querySelector('#paste-btn').addEventListener('click', async () => {
  const { data, status } = await jsonCall('/api/paste', { text: els.paste.value });
  if (status >= 400) return alert(data.error || 'Keine Zeilen.');
  applyState(data);
});

document.querySelector('#nearest').addEventListener('click', async () => {
  const { data, status } = await jsonCall('/api/order/nearest');
  if (status >= 400) return alert(data.error || 'Sortierung nicht möglich.');
  applyState(data);
});

document.querySelector('#file-order').addEventListener('click', async () => {
  const { data, status } = await jsonCall('/api/order/file');
  if (status >= 400) return alert(data.error || 'Dateireihenfolge fehlgeschlagen.');
  applyState(data);
});

document.querySelector('#release').addEventListener('click', async () => {
  const { data, status } = await jsonCall('/api/release');
  if (status === 409 || data.blocked) {
    alert(data.message || 'Freigabe gesperrt.');
    await refresh();
    return;
  }
  if (status >= 400) return alert(data.error || 'Freigabe fehlgeschlagen.');
  applyState(data);
});

let dragId = null;
els.route.addEventListener('dragstart', (event) => {
  const row = event.target.closest('[data-id]');
  if (!row) return;
  dragId = row.dataset.id;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', dragId);
});
els.route.addEventListener('dragover', (event) => {
  if (dragId) event.preventDefault();
});
els.route.addEventListener('drop', async (event) => {
  const row = event.target.closest('[data-id]');
  if (!row || !dragId || row.dataset.id === dragId) return;
  event.preventDefault();
  const ids = [...els.route.querySelectorAll('[data-id]')].map((el) => el.dataset.id);
  const from = ids.indexOf(dragId);
  const to = ids.indexOf(row.dataset.id);
  if (from < 0 || to < 0) return;
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved);
  dragId = null;
  const { data, status } = await jsonCall('/api/order', { ids });
  if (status >= 400) return alert(data.error || 'Reihenfolge fehlgeschlagen.');
  applyState(data);
});

refresh().catch((err) => {
  els.notice.hidden = false;
  els.notice.textContent = `Liste nicht geladen: ${err.message || err}`;
});
