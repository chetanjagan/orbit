/* ============================================================
   app.js — the UI. Concepts shown here:
   DOM, events, setInterval, requestAnimationFrame, closures,
   debounce, Promise.all, template literals, array methods
   ============================================================ */
{
const $ = id => document.getElementById(id);
const t0 = performance.now();

/* ---------- 1. The live "behind the scenes" log ---------- */
const counts = { fetch: 0, macro: 0, micro: 0, frame: 0 };
let logPaused = false;
const LABEL = { sync: 'SYNC', web: 'WEB API', micro: 'MICROTASK', macro: 'MACROTASK', event: 'EVENT', error: 'ERROR' };

function trace(kind, msg) {
  if (kind === 'web') counts.fetch++;
  if (kind === 'micro') counts.micro++;
  if (kind === 'macro') counts.macro++;
  if (logPaused) return;
  const li = document.createElement('li');
  const secs = ((performance.now() - t0) / 1000).toFixed(2) + 's';
  li.innerHTML = `<time>${secs}</time><span class="tag t-${kind}">${LABEL[kind]}</span><span></span>`;
  li.lastChild.textContent = msg;                   // textContent: never inject API text as HTML
  $('log').prepend(li);
  while ($('log').children.length > 120) $('log').lastChild.remove();
}
API.trace = trace;                                   // api.js reports into the same log

setInterval(() => {                                  // counters refresh 4× a second
  for (const k in counts) $('c-' + k).textContent = counts[k].toLocaleString();
}, 250);

$('logpause').addEventListener('click', e => {
  logPaused = !logPaused;
  e.currentTarget.textContent = logPaused ? 'Resume log' : 'Pause log';
});
$('logclear').addEventListener('click', () => { $('log').innerHTML = ''; });

/* ---------- 2. The dot-matrix world map (built once) ---------- */
const { W, H } = MAP;               // toX, toY, landDots, pathFor live in core.js
const svg = $('map');

function drawMap() {
  const dots = landDots(WORLD_MASK);
  let grid = '';
  for (let lat = -60; lat <= 60; lat += 30) grid += `<line x1="0" x2="${W}" y1="${toY(lat)}" y2="${toY(lat)}"/>`;
  for (let lon = -150; lon <= 150; lon += 30) grid += `<line y1="0" y2="${H}" x1="${toX(lon)}" x2="${toX(lon)}"/>`;
  svg.innerHTML = `
    <g stroke="#ffffff" stroke-opacity=".08">${grid}</g>
    <g fill="#ffffff" fill-opacity=".42">${dots}</g>
    <g id="future" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-dasharray="2 9" stroke-linecap="round" opacity=".8"></g>
    <g id="trail" fill="none" stroke="#ff5a1f" stroke-width="3.5" stroke-linecap="round"></g>
    <g id="iss">
      <circle r="30" fill="#ff5a1f" opacity=".18"><animate attributeName="r" values="14;34;14" dur="2.4s" repeatCount="indefinite"/></circle>
      <circle r="9" fill="#ff5a1f" stroke="#fff" stroke-width="3"/>
      <text y="-20" text-anchor="middle" fill="#fff" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="20">ISS</text>
    </g>`;
  trace('sync', `Map built: ${dots.split('<circle').length - 1} land dots drawn into the SVG`);
}

/* ---------- 3. Tracking the ISS: setInterval + async + requestAnimationFrame ---------- */
const trail = [];            // past positions
let last = null, current = null, shown = null;
let pollId = null, busy = false, paused = false;
let kmSinceOpen = 0;

async function tick(reason) {
  if (busy) return;                         // don't start a 2nd request while one is in flight
  busy = true;
  trace(reason === 'click' ? 'event' : 'macro', reason === 'click' ? 'Click on "Fetch now" → handler runs' : 'setInterval callback fired → asking for the ISS');
  try {
    const pos = await getISS();
    pos.recv = Date.now();                  // when WE got it (for smooth animation)
    if (current) {
      kmSinceOpen += pos.vel * Math.max(0, pos.time - current.time) / 3600e3;   // never negative if clocks disagree
    }
    last = current ? { ...current } : null;
    current = pos;
    trail.push({ lat: pos.lat, lon: pos.lon });
    if (trail.length > 400) trail.shift();
    render(pos);
  } finally {
    busy = false;
  }
}

function render(pos) {
  $('status').className = 'status ' + (pos.live ? 'live' : 'model');
  $('status').lastElementChild.textContent = pos.live
    ? `Live · updated ${new Date(pos.time).toLocaleTimeString()}`
    : 'API unreachable · showing orbit model';
  $('s-lat').textContent = `${Math.abs(pos.lat).toFixed(2)}° ${pos.lat >= 0 ? 'N' : 'S'}`;
  $('s-lon').textContent = `${Math.abs(pos.lon).toFixed(2)}° ${pos.lon >= 0 ? 'E' : 'W'}`;
  $('s-alt').textContent = `${Math.round(pos.alt)} km`;
  $('s-vel').textContent = `${Math.round(pos.vel).toLocaleString()} km/h`;
  $('s-km').textContent = `${Math.round(kmSinceOpen).toLocaleString()} km`;

  const prev = last ?? trail.at(-2);         // the point before this one tells us north- or southbound
  const ascending = prev ? pos.lat >= prev.lat : true;
  document.getElementById('trail').innerHTML = trail.length > 1 ? pathFor(trail) : '';
  document.getElementById('future').innerHTML = pathFor(predictTrack(pos, ascending));
  trace('sync', `render(): stats + trail updated (${trail.length} points)`);
}

/* Smoothly glide the dot between two samples instead of jumping.
   requestAnimationFrame runs our function right before the browser paints (~60×/s). */
function animate() {
  if (current) {
    const k = last ? Math.min(1, (Date.now() - (current.recv ?? Date.now())) / interval()) : 1;
    const from = last && Math.abs(current.lon - last.lon) < 180 ? last : current;
    shown = {
      lat: from.lat + (current.lat - from.lat) * k,
      lon: from.lon + (current.lon - from.lon) * k
    };
    document.getElementById('iss').setAttribute('transform', `translate(${toX(shown.lon)},${toY(shown.lat)})`);
    counts.frame++;
  }
  requestAnimationFrame(animate);
}

/* The update-rate picker uses our own accessible dropdown (js/dropdown.js) */
const rateDD = createDropdown({
  mount: $('rate'), label: 'Update every', variant: 'on-blue', value: 5000,
  options: [{ value: 2000, label: '2 seconds' }, { value: 5000, label: '5 seconds' }, { value: 10000, label: '10 seconds' }, { value: 30000, label: '30 seconds' }],
  onChange: v => { trace('event', `Update rate changed to ${v / 1000}s (custom dropdown)`); if (!paused) startPolling(); }
});
const interval = () => rateDD.value;

function startPolling() {
  clearInterval(pollId);
  pollId = setInterval(() => tick('timer'), interval());
  trace('web', `setInterval registered: browser will queue tick() every ${interval() / 1000}s`);
}

$('pause').addEventListener('click', e => {
  paused = !paused;
  if (paused) { clearInterval(pollId); trace('event', 'Tracking paused → clearInterval() cancels the timer'); }
  else startPolling();
  e.currentTarget.textContent = paused ? 'Resume tracking' : 'Pause tracking';
});
$('now').addEventListener('click', () => tick('click'));

/* ---------- 4. Launch countdowns: closures ---------- */
let launches = [];
let tickers = [];

function renderLaunches(query = '') {
  const list = filterLaunches(launches, query);
  $('list').innerHTML = list.length ? list.map(launchCardHTML).join('')
    : `<p class="empty">${launches.length ? 'No launches match that search.' : 'The API returned no upcoming launches.'}</p>`;
  const timers = $('list').querySelectorAll('.t');
  tickers = list.map((l, i) => makeCountdown(timers[i], l));
  tickers.forEach(f => f());
}

setInterval(() => tickers.forEach(f => f()), 1000);   // one timer drives every countdown

const runSearch = debounce(q => {
  trace('macro', `Debounced search ran for "${q}" (typing stopped for 300 ms)`);
  renderLaunches(q);
}, 300);
$('search').addEventListener('input', e => runSearch(e.target.value));

/* ---------- 5. Concept cards linking into the visualizer ---------- */
const CONCEPTS = [
  ['call-stack', 'The call stack', 'How formatPosition() calls nest and unwind.'],
  ['event-loop', 'Event loop showdown', 'Why a Promise beats setTimeout(…, 0).'],
  ['fetch-iss', 'Fetching the ISS', 'A click, fetch(), two awaits, one render.'],
  ['polling', 'Polling + errors', 'setInterval, try/catch and a failed request.'],
  ['closures', 'Countdown closures', 'How each countdown remembers its own rocket.'],
  ['lab.html#patterns', 'JS Lab: language patterns', '12 patterns, each one a real ORBIT function you can run.'],
  ['lab.html#benchmark', 'JS Lab: map vs for', 'Benchmark loops on ORBIT\'s own map and orbit data.'],
  ['lab.html#queue', 'JS Lab: queued tasks', 'The app\'s backfillTrail() queue, drawn as a timeline.'],
  ['lab.html#event-loop', 'JS Lab: event loop', 'ORBIT\'s startup in order, and a real main-thread freeze.'],
  ['lab.html#dropdown', 'JS Lab: accessible dropdown', 'The app\'s dropdown with keyboard, ARIA and narration, live.']
];
$('concepts').innerHTML = CONCEPTS.map(([id, t, d]) =>
  `<a href="${id.includes('.html') ? id : 'visualizer.html#' + id}"><b>${t}</b><span>${d}</span></a>`).join('');


/* ---------- 5b. API health dashboard ---------- */
const PILL = { live: 'LIVE', cache: 'CACHED', fallback: 'FALLBACK', waiting: 'WAITING' };
const ago = t => {
  if (!t) return 'never';
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ${s % 60}s ago`;
};

function renderHealth() {
  const all = Object.values(API.stats);
  const calls = all.reduce((n, s) => n + s.calls, 0);
  const ok = all.reduce((n, s) => n + s.ok, 0), fail = all.reduce((n, s) => n + s.fail, 0);
  const lat = all.flatMap(s => s.hist.filter(h => h.ms != null).map(h => h.ms));
  $('k-req').textContent = calls;
  $('k-rate').textContent = ok + fail ? `${Math.round(ok / (ok + fail) * 100)}%` : '–';
  $('k-lat').textContent = lat.length ? `${Math.round(lat.reduce((a, b) => a + b, 0) / lat.length)} ms` : '–';
  $('k-retry').textContent = all.reduce((n, s) => n + s.retries, 0);

  const max = Math.max(100, ...lat);
  $('eps').innerHTML = Object.entries(API.stats).map(([key, s]) => `
    <article class="ep">
      <div class="ep-head">
        <div><h3>${s.name}</h3><small>${s.url}</small></div>
        <span class="pill ${s.source}">${PILL[s.source]}</span>
      </div>
      <dl>
        <div><dt>Latency</dt><dd>${s.ms != null ? s.ms + ' ms' : '–'}</dd></div>
        <div><dt>OK / failed</dt><dd>${s.ok} / ${s.fail}</dd></div>
        <div><dt>Retries</dt><dd>${s.retries}</dd></div>
        <div><dt>Last good data</dt><dd data-ago="${key}">${ago(s.last)}</dd></div>
      </dl>
      <div class="spark" aria-label="Last ${s.hist.length} results: bars are latency, red is a failure, light blue is a cache hit">
        ${s.hist.map(h => h.fail ? '<i class="f"></i>' : h.cache ? '<i class="c" style="height:20%"></i>' : `<i style="height:${Math.max(6, h.ms / max * 100)}%"></i>`).join('')}
      </div>
      <p class="err">${s.error ? 'Last error: ' + esc(s.error) : ''}</p>
    </article>`).join('');
}
API.onStats = renderHealth;
setInterval(() => document.querySelectorAll('[data-ago]').forEach(el => {
  el.textContent = ago(API.stats[el.dataset.ago].last);
}), 1000);

$('fail').addEventListener('click', e => {
  API.forceFail = !API.forceFail;
  e.currentTarget.setAttribute('aria-pressed', API.forceFail);
  e.currentTarget.textContent = API.forceFail ? 'Network failure ON: click to restore' : 'Simulate network failure';
  trace('event', API.forceFail ? 'Simulated failure ON: every request will now reject' : 'Simulated failure OFF');
});

async function loadLaunches(force) {
  $('list').innerHTML = '<article class="card skel"><i></i><i></i><i></i></article>'.repeat(3);   // loading state
  const list = await getLaunches({ force });
  launches = list.sort((a, b) => a.net - b.net);
  $('sample').hidden = list[0]?.live !== false;
  renderLaunches($('search').value);
}
$('refresh').addEventListener('click', () => { trace('event', 'Refresh launches clicked, skipping the cache'); loadLaunches(true); });

/* ---------- 6. Start-up ---------- */
async function init() {
  trace('sync', 'Script started: main thread is running init()');
  drawMap();
  requestAnimationFrame(animate);
  trace('web', 'requestAnimationFrame registered: animate() runs before each repaint');

  // Both requests leave at the same time; Promise.all waits for both.
  trace('sync', 'loadAll(): Promise.all([getISS(), getLaunches()]), two requests in parallel');
  const { pos, launches: list } = await loadAll();
  trace('micro', 'Promise.all resolved: both results are in');

  pos.recv = Date.now();
  current = pos;
  trail.push({ lat: pos.lat, lon: pos.lon });
  render(pos);
  launches = list.sort((a, b) => a.net - b.net);
  $('sample').hidden = list[0]?.live !== false;
  renderLaunches();
  renderHealth();
  startPolling();

  // Queued tasks: fetch the last 50 minutes of positions, max 2 requests at a time
  trace('sync', 'backfillTrail(): 10 past-position requests queued, max 2 at once');
  const past = await backfillTrail();
  // Never mix modelled points into a live trail (one rate-limited request would make the line jump)
  const usable = past.filter(p => p.live || !current.live);
  trail.unshift(...usable.map(p => ({ lat: p.lat, lon: p.lon })));
  trace('micro', `Queue finished: ${usable.length} of ${past.length} past positions added to the trail`);
  render(current);
}

init();
trace('sync', 'init() hit its first await and returned — this line runs BEFORE any data arrives');
}
