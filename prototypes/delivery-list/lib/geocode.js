const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { dataDir } = require('./store');

const USER_AGENT = 'ShortRouteDeliveryList/1.0 (local bakery route desk; geocode on click)';
const cacheFile = path.join(dataDir, 'geocode-cache.json');

let chain = Promise.resolve();
let lastNetworkAt = 0;
let curlWarned = false;

function normalize(query) {
  return String(query || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function readCache() {
  try {
    if (!fs.existsSync(cacheFile)) return { version: 1, entries: {} };
    const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) return { version: 1, entries: {} };
    return parsed;
  } catch (err) {
    return { version: 1, entries: {} };
  }
}

function writeCache(cache) {
  fs.mkdirSync(dataDir, { recursive: true });
  const tmp = `${cacheFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
  fs.renameSync(tmp, cacheFile);
}

function schedule(fn) {
  const run = chain.then(async () => {
    const wait = 1100 - (Date.now() - lastNetworkAt);
    if (lastNetworkAt && wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    try {
      return await fn();
    } finally {
      lastNetworkAt = Date.now();
    }
  });
  chain = run.then(() => {}, () => {});
  return run;
}

function mapResult(row) {
  const lat = Number(row && row.lat);
  const lon = Number(row && row.lon);
  const displayName = String((row && row.display_name) || '').trim();
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !displayName) return null;
  return { lat, lon, display_name: displayName };
}

function nominatimUrl(query) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'json');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', '5');
  return url;
}

function readNominatimPayload(data) {
  if (!Array.isArray(data)) throw new Error('Unerwartete Nominatim-Antwort');
  return data.map(mapResult).filter(Boolean);
}

async function nominatimFetch(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      'Accept-Language': 'de'
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`Nominatim HTTP ${response.status}`);
  return readNominatimPayload(await response.json());
}

function certError(err) {
  const message = String((err && err.cause && err.cause.message) || (err && err.message) || err);
  return /certificate|CERT_|revocation|UNABLE_TO_VERIFY|SELF_SIGNED/i.test(message);
}

function curlJson(url) {
  const args = [
    '-sS',
    '--ssl-no-revoke',
    '-A', USER_AGENT,
    '-H', 'Accept: application/json',
    '-H', 'Accept-Language: de',
    '--max-time', '20',
    url.toString()
  ];
  return new Promise((resolve, reject) => {
    execFile('curl', args, { timeout: 25000, maxBuffer: 1024 * 1024, windowsHide: true }, (err, stdout) => {
      if (err) {
        reject(err);
        return;
      }
      try {
        resolve(readNominatimPayload(JSON.parse(stdout)));
      } catch (parseErr) {
        reject(parseErr);
      }
    });
  });
}

async function nominatim(query) {
  const url = nominatimUrl(query);
  try {
    return await nominatimFetch(url);
  } catch (err) {
    if (!certError(err)) throw err;
    if (!curlWarned) {
      curlWarned = true;
      console.warn('Nominatim fetch could not verify TLS. Retrying through curl.');
    }
    return curlJson(url);
  }
}

async function geocode(query) {
  const key = normalize(query);
  if (!key) {
    return {
      status: 'not_found',
      message: 'Keine Abfrage.',
      candidates: [],
      cached: false
    };
  }
  const cache = readCache();
  if (cache.entries[key]) {
    return { ...cache.entries[key], cached: true };
  }
  try {
    return await schedule(async () => {
      const again = readCache();
      if (again.entries[key]) return { ...again.entries[key], cached: true };
      const candidates = await nominatim(key);
      const entry = {
        status: candidates.length ? 'choices' : 'not_found',
        message: candidates.length
          ? ''
          : 'Kein Treffer. Koordinaten eintragen oder überspringen.',
        candidates,
        fetchedAt: new Date().toISOString()
      };
      const fresh = readCache();
      fresh.entries[key] = entry;
      writeCache(fresh);
      return { ...entry, cached: false };
    });
  } catch (err) {
    return {
      status: 'error',
      message: 'Nominatim ist nicht erreichbar. Koordinaten eintragen oder überspringen.',
      candidates: [],
      cached: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

function pinFromConfirm(body, candidates, fallbackLabel) {
  const hasLat = body && body.lat != null && body.lat !== '';
  const hasLon = body && ((body.lon != null && body.lon !== '') || (body.lng != null && body.lng !== ''));
  if (hasLat || hasLon) {
    const lat = Number(body.lat);
    const lon = Number(body.lon != null && body.lon !== '' ? body.lon : body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return { error: 'Koordinaten ungültig. Erwartet wird lat, lng.' };
    }
    const label = String((body && body.label) || fallbackLabel || 'Eingegebene Koordinaten').trim().slice(0, 300);
    return {
      pin: {
        lat,
        lon,
        label: label || 'Eingegebene Koordinaten',
        source: 'typed'
      }
    };
  }
  if (body && body.candidateIndex != null && body.candidateIndex !== '') {
    const index = Number(body.candidateIndex);
    const candidate = Array.isArray(candidates) ? candidates[index] : null;
    if (!Number.isInteger(index) || !candidate) {
      return { error: 'Bitte einen Treffer auswählen.' };
    }
    return {
      pin: {
        lat: candidate.lat,
        lon: candidate.lon,
        label: candidate.display_name,
        source: 'nominatim'
      }
    };
  }
  return { error: 'Bitte einen Treffer auswählen oder Koordinaten eintragen.' };
}

module.exports = {
  USER_AGENT,
  geocode,
  pinFromConfirm,
  normalize
};
