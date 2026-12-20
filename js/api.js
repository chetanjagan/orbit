/* ============================================================
   api.js — everything that talks to the network.
   Concepts: fetch, Promises, async/await, AbortController (timeouts),
   try/catch/finally, retry with exponential backoff, caching with a TTL,
   fallbacks, and per-endpoint health stats for the dashboard.
   ============================================================ */

const API = {
  ISS_URL: 'https://api.wheretheiss.at/v1/satellites/25544',      // 25544 = the ISS's NORAD id
  LAUNCH_URL: 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=6',
  TIMEOUT_MS: 6000,
  CACHE_TTL: 10 * 60e3,       // launches change slowly and the free API allows ~15 calls/hour → cache 10 min
  forceFail: false,           // the dashboard's "Simulate network failure" switch
  trace: () => {},            // app.js replaces this to feed the live "behind the scenes" log
  onStats: () => {},          // app.js replaces this to redraw the API health panel
  stats: {
    iss:      { name: 'ISS position',      url: 'api.wheretheiss.at', calls: 0, ok: 0, fail: 0, retries: 0, ms: null, last: null, source: 'waiting', error: '', hist: [] },
    history:  { name: 'Past positions',    url: 'api.wheretheiss.at/…/positions', calls: 0, ok: 0, fail: 0, retries: 0, ms: null, last: null, source: 'waiting', error: '', hist: [] },
    launches: { name: 'Upcoming launches', url: 'll.thespacedevs.com', calls: 0, ok: 0, fail: 0, retries: 0, ms: null, last: null, source: 'waiting', error: '', hist: [] }
  }
};

const sleep = ms => new Promise(r => setTimeout(r, ms));          // promisified setTimeout

/* One request: timeout via AbortController, timing via performance.now() */
async function fetchJSON(url, key) {
  const s = API.stats[key];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API.TIMEOUT_MS);
  const start = performance.now();
  s.calls++;
  API.trace('web', `fetch() → ${s.name}: the browser takes the request, main thread is free`);
  try {
    if (API.forceFail) {                                  // pretend the network is down
      await sleep(250);
      throw new TypeError('Failed to fetch (simulated)');
    }
    const res = await fetch(url, { signal: controller.signal });
    API.trace('micro', `${s.name}: response headers arrived (HTTP ${res.status}), await resumes`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);   // fetch only rejects on network errors, not 404/500
    const data = await res.json();                        // reading the body is async too
    s.ms = Math.round(performance.now() - start);
    API.trace('micro', `${s.name}: body parsed into a JS object (${s.ms} ms)`);
    return data;
  } finally {
    clearTimeout(timer);                                  // runs on success AND on error
  }
}

/* Retry with exponential backoff: wait 500 ms, then 1000 ms, then 2000 ms… */
async function fetchWithRetry(url, key, retries) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchJSON(url, key);
    } catch (err) {
      if (attempt >= retries) throw err;
      const wait = 500 * 2 ** attempt;
      API.stats[key].retries++;
      API.trace('error', `${API.stats[key].name} failed (${errText(err)}), retry ${attempt + 1} in ${wait} ms`);
      API.onStats();
      await sleep(wait);
    }
  }
}

const errText = err => (err.name === 'AbortError' ? 'timeout' : err.message);

function remember(key, v) {                                 // last 24 results for the dashboard's mini chart
  const h = API.stats[key].hist; h.push(v); if (h.length > 24) h.shift();
}
function markOK(key, source) {
  remember(key, source === 'cache' ? { cache: true } : { ms: API.stats[key].ms });
  Object.assign(API.stats[key], { ok: API.stats[key].ok + 1, last: Date.now(), source, error: '' });
  API.onStats();
}
function markFail(key, err, source) {
  remember(key, { fail: true });
  Object.assign(API.stats[key], { fail: API.stats[key].fail + 1, source, error: errText(err) });
  API.onStats();
}

/* ---------- ISS position ---------- */
async function getISS() {
  try {
    const d = await fetchWithRetry(API.ISS_URL, 'iss', 1);
    markOK('iss', 'live');
    return {
      lat: d.latitude, lon: d.longitude,
      alt: d.altitude, vel: d.velocity,
      daylight: d.visibility === 'daylight',
      time: d.timestamp * 1000, live: true
    };
  } catch (err) {
    markFail('iss', err, 'fallback');
    API.trace('error', `ISS API failed (${errText(err)}), using the orbit model`);
    return simulateISS(Date.now());
  }
}

/* Fallback: a simple circular-orbit model of the ISS.
   Inclination 51.64°, one lap every ~92.9 min, Earth turning underneath. */
const ORBIT = { inc: 51.64 * Math.PI / 180, period: 92.9 * 60e3, earthDay: 86164e3 };

function simulateISS(t) {
  const u = 2 * Math.PI * (t / ORBIT.period);                 // angle travelled along the orbit
  const lat = Math.asin(Math.sin(ORBIT.inc) * Math.sin(u));
  const lonOrbit = Math.atan2(Math.cos(ORBIT.inc) * Math.sin(u), Math.cos(u));
  const lonEarth = 2 * Math.PI * (t / ORBIT.earthDay);       // Earth rotating eastward
  let lon = (lonOrbit - lonEarth) * 180 / Math.PI;
  lon = ((lon % 360) + 540) % 360 - 180;                     // wrap into -180..180
  return { lat: lat * 180 / Math.PI, lon, alt: 418 + 4 * Math.sin(u), vel: 27580, daylight: Math.cos(u) > -0.2, time: t, live: false };
}

/* Predict where the ISS will be over the next `minutes`, starting from a real position. */
function predictTrack(pos, ascending, minutes = 95, stepSec = 60) {
  const i = ORBIT.inc, rad = Math.PI / 180;
  let u0 = Math.asin(Math.max(-1, Math.min(1, Math.sin(pos.lat * rad) / Math.sin(i))));
  if (!ascending) u0 = Math.PI - u0;
  const base = Math.atan2(Math.cos(i) * Math.sin(u0), Math.cos(u0));
  const pts = [];
  for (let s = 0; s <= minutes * 60; s += stepSec) {
    const u = u0 + 2 * Math.PI * (s * 1000 / ORBIT.period);
    const lat = Math.asin(Math.sin(i) * Math.sin(u)) / rad;
    const dl = Math.atan2(Math.cos(i) * Math.sin(u), Math.cos(u)) - base;
    let lon = pos.lon + dl / rad - 360 * (s * 1000 / ORBIT.earthDay);
    lon = ((lon + 540) % 360 + 360) % 360 - 180;
    pts.push({ lat, lon });
  }
  return pts;
}

/* ---------- Upcoming rocket launches (cached) ---------- */
function readCache() {
  try {                                                      // storage can be blocked: never let it crash the app
    const c = JSON.parse(localStorage.getItem('orbit.launches'));
    return c && Date.now() - c.t < API.CACHE_TTL ? c : null;
  } catch { return null; }
}
function writeCache(list) {
  try { localStorage.setItem('orbit.launches', JSON.stringify({ t: Date.now(), list })); } catch {}
}

async function getLaunches({ force = false } = {}) {
  const cached = !force && !API.forceFail && readCache();
  if (cached) {
    API.trace('sync', `Launches served from localStorage cache (${Math.round((Date.now() - cached.t) / 1000)} s old), no network call`);
    markOK('launches', 'cache');
    API.stats.launches.last = cached.t;
    return cached.list;
  }
  try {
    const d = await fetchWithRetry(API.LAUNCH_URL, 'launches', 2);
    const list = d.results.map(normalizeLaunch);
    writeCache(list);
    markOK('launches', 'live');
    return list;
  } catch (err) {
    markFail('launches', err, 'fallback');
    API.trace('error', `Launch API failed (${errText(err)}), showing sample launches`);
    return sampleLaunches();
  }
}

/* The API's launch objects are big and deeply nested, and fields go missing.
   Optional chaining (?.) stops at the first null/undefined, and ?? supplies a fallback. */
function normalizeLaunch(l) {
  return {
    name: l.mission?.name ?? l.name?.split('|')[1]?.trim() ?? l.name,
    rocket: l.rocket?.configuration?.name ?? l.name?.split('|')[0]?.trim() ?? 'Rocket',
    provider: l.launch_service_provider?.name ?? l.lsp_name ?? '',
    pad: l.pad?.location?.name ?? l.location ?? '',
    orbit: l.mission?.orbit?.abbrev ?? '',
    status: l.status?.abbrev ?? l.status?.name ?? 'TBD',
    net: new Date(l.net).getTime(),
    live: true
  };
}

/* Startup: both requests leave at the same time, and Promise.all waits for both */
async function loadAll() {
  const [pos, launches] = await Promise.all([getISS(), getLaunches()]);
  return { pos, launches };
}

/* ---------- Queued tasks: fetch past positions, at most `limit` at a time ---------- */

/* A tiny task queue. `tasks` are functions that return promises.
   `limit` workers each take the next task from the front until the queue is empty. */
async function runPool(tasks, limit) {
  const queue = tasks.map((task, i) => ({ task, i }));   // the waiting line (first in, first out)
  const results = [];
  async function worker() {
    while (queue.length) {
      const { task, i } = queue.shift();                   // take the next job
      results[i] = await task();                           // wait for it, then loop for another
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

/* Where was the ISS at time t? Real API first; if unreachable, the orbit model.
   The model answers instantly, so on fallback we add a realistic network delay
   to keep the queue's timing honest to what a real request would feel like. */
async function getPastPosition(t) {
  try {
    const d = await fetchJSON(`${API.ISS_URL}/positions?timestamps=${Math.floor(t / 1000)}&units=kilometers`, 'history');
    markOK('history', 'live');
    return { lat: d[0].latitude, lon: d[0].longitude, time: t, live: true };
  } catch (err) {
    markFail('history', err, 'fallback');
    await sleep(250 + Math.random() * 900);                // simulated latency (fallback only)
    const p = simulateISS(t);
    return { lat: p.lat, lon: p.lon, time: t, live: false };
  }
}

/* The tracker uses this at startup to draw the last 50 minutes of trail.
   wheretheiss.at allows about 1 request per second, so we queue: max 2 at once. */
function backfillTrail(count = 10, everyMin = 5, limit = 2) {
  const now = Date.now();
  const times = Array.from({ length: count }, (_, i) => now - (count - i) * everyMin * 60e3);
  return runPool(times.map(t => () => getPastPosition(t)), limit);
}

/* Sample data, used only if the launch API can't be reached. Times are relative to now so countdowns still run. */
function sampleLaunches() {
  const h = 3600e3, now = Date.now();
  return [
    ['Starlink Group 12-7', 'Falcon 9 Block 5', 'SpaceX', 'Cape Canaveral, FL, USA', 'LEO', 5.2],
    ['PSLV-C62 / EOS', 'PSLV-XL', 'ISRO', 'Sriharikota, India', 'SSO', 19.5],
    ['Kuiper KA-04', 'Atlas V 551', 'United Launch Alliance', 'Cape Canaveral, FL, USA', 'LEO', 41],
    ['Shenzhou crew rotation', 'Long March 2F', 'CASC', 'Jiuquan, China', 'LEO', 70],
    ['Galileo L14', 'Ariane 6', 'Arianespace', 'Kourou, French Guiana', 'MEO', 118],
    ['Electron rideshare', 'Electron', 'Rocket Lab', 'Mahia Peninsula, New Zealand', 'SSO', 150]
  ].map(([name, rocket, provider, pad, orbit, hrs]) =>
    ({ name, rocket, provider, pad, orbit, status: 'Go', net: now + hrs * h, live: false }));
}
