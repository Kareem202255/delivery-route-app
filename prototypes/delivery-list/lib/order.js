function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function byIdMap(state) {
  return new Map(state.stops.map((stop) => [stop.id, stop]));
}

function routeStops(state) {
  const stops = byIdMap(state);
  return state.order.map((id) => stops.get(id)).filter((stop) => stop && stop.bucket !== 'ignored');
}

function activeStops(state) {
  return routeStops(state).filter((stop) => !stop.skipped);
}

function releaseBlock(state) {
  const route = activeStops(state);
  if (route.length === 0) {
    return {
      allowed: false,
      message: 'Keine Stopps zum Freigeben.',
      unconfirmed: []
    };
  }
  const unconfirmed = route.filter((stop) => !stop.confirmed || !stop.pin);
  if (unconfirmed.length) {
    const noun = unconfirmed.length === 1 ? 'Stopp ist' : 'Stopps sind';
    return {
      allowed: false,
      message: `Freigabe gesperrt: ${unconfirmed.length} ${noun} noch nicht bestätigt.`,
      unconfirmed: unconfirmed.map((stop) => ({ id: stop.id, text: stop.text }))
    };
  }
  return {
    allowed: true,
    message: 'Alle offenen Stopps sind bestätigt.',
    unconfirmed: []
  };
}

function nextDriverStop(state) {
  return routeStops(state).find((stop) => (
    stop.confirmed && stop.pin && !stop.skipped && stop.driverStatus === 'pending'
  )) || null;
}

function fileOrder(state) {
  return state.stops
    .filter((stop) => stop.bucket !== 'ignored')
    .slice()
    .sort((a, b) => a.sourceOrder - b.sourceOrder)
    .map((stop) => stop.id);
}

function nearestOrder(state) {
  if (!state.depot || !state.depot.confirmed || !state.depot.pin) {
    return { error: 'Bitte zuerst das Depot bestätigen. Geocodieren oder Koordinaten eintragen.' };
  }
  const route = routeStops(state);
  const located = [];
  const rest = [];
  for (const stop of route) {
    if (stop.pin && stop.confirmed && !stop.skipped) located.push(stop);
    else rest.push(stop);
  }
  if (located.length === 0) {
    return { error: 'Noch keine bestätigten Koordinaten. Die Dateireihenfolge bleibt.' };
  }
  const pending = located.slice();
  const ordered = [];
  let current = { lat: Number(state.depot.pin.lat), lon: Number(state.depot.pin.lon) };
  while (pending.length) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < pending.length; i += 1) {
      const distance = haversineMeters(current, {
        lat: Number(pending[i].pin.lat),
        lon: Number(pending[i].pin.lon)
      });
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    const next = pending.splice(bestIndex, 1)[0];
    ordered.push(next);
    current = { lat: Number(next.pin.lat), lon: Number(next.pin.lon) };
  }
  return {
    ids: ordered.map((stop) => stop.id).concat(rest.map((stop) => stop.id)),
    located: ordered.length,
    heldBack: rest.length
  };
}

function moveId(order, id, direction) {
  const ids = order.slice();
  const index = ids.indexOf(id);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return ids;
  const [item] = ids.splice(index, 1);
  ids.splice(target, 0, item);
  return ids;
}

function sameIds(left, right) {
  if (left.length !== right.length) return false;
  const seen = new Set(left);
  return right.every((id) => seen.has(id));
}

function mapsUrl(pin) {
  const lat = Number(pin && pin.lat);
  const lon = Number(pin && pin.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
}

function geoUrl(pin, address) {
  const lat = Number(pin && pin.lat);
  const lon = Number(pin && pin.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const label = encodeURIComponent(address || `${lat},${lon}`);
  return `geo:${lat},${lon}?q=${lat},${lon}(${label})`;
}

function present(state) {
  const copy = structuredClone(state);
  const stops = new Map(copy.stops.map((stop) => [stop.id, stop]));
  let previous = copy.depot && copy.depot.confirmed && copy.depot.pin
    ? { lat: Number(copy.depot.pin.lat), lon: Number(copy.depot.pin.lon) }
    : null;
  for (const id of copy.order) {
    const stop = stops.get(id);
    if (!stop || !stop.pin) {
      if (stop) stop.legMeters = null;
      continue;
    }
    if (!previous) {
      stop.legMeters = null;
    } else {
      stop.legMeters = Math.round(haversineMeters(previous, {
        lat: Number(stop.pin.lat),
        lon: Number(stop.pin.lon)
      }));
    }
    previous = { lat: Number(stop.pin.lat), lon: Number(stop.pin.lon) };
    stop.mapsUrl = mapsUrl(stop.pin);
    stop.geoUrl = geoUrl(stop.pin, stop.pin.label || stop.text);
  }
  copy.release = releaseBlock(copy);
  const driverStop = copy.released ? nextDriverStop(copy) : null;
  copy.driver = {
    released: Boolean(copy.released),
    stop: driverStop ? publicStop(driverStop) : null
  };
  return copy;
}

function publicStop(stop) {
  return {
    id: stop.id,
    text: stop.text,
    pin: stop.pin,
    note: stop.note || '',
    driverStatus: stop.driverStatus,
    mapsUrl: mapsUrl(stop.pin),
    geoUrl: geoUrl(stop.pin, (stop.pin && stop.pin.label) || stop.text)
  };
}

module.exports = {
  haversineMeters,
  routeStops,
  activeStops,
  releaseBlock,
  nextDriverStop,
  fileOrder,
  nearestOrder,
  moveId,
  sameIds,
  mapsUrl,
  geoUrl,
  present,
  publicStop
};
