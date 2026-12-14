const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '..', 'data');
const stateFile = path.join(dataDir, 'state.json');

function blankState() {
  return {
    version: 1,
    depot: {
      address: '',
      candidates: [],
      pin: null,
      confirmed: false,
      status: 'idle',
      message: ''
    },
    stops: [],
    order: [],
    orderMode: 'file',
    released: false,
    sourceName: '',
    notice: null,
    updatedAt: null
  };
}

function ensureDir() {
  fs.mkdirSync(dataDir, { recursive: true });
}

function read() {
  ensureDir();
  if (!fs.existsSync(stateFile)) {
    const initial = blankState();
    write(initial);
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const base = blankState();
  return {
    ...base,
    ...parsed,
    depot: { ...base.depot, ...(parsed.depot || {}) },
    stops: Array.isArray(parsed.stops) ? parsed.stops : [],
    order: Array.isArray(parsed.order) ? parsed.order : []
  };
}

function write(state) {
  ensureDir();
  state.updatedAt = new Date().toISOString();
  const tmp = `${stateFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile);
}

let queue = Promise.resolve();

function mutate(fn) {
  const run = queue.then(() => {
    const state = read();
    const out = fn(state);
    write(state);
    return out === undefined ? state : out;
  });
  queue = run.then(() => {}, () => {});
  return run;
}

module.exports = {
  dataDir,
  blankState,
  read,
  write,
  mutate
};
