/* ============================================================
   lab.js — the JS Lab. Every demo calls ORBIT's real functions
   (from core.js, api.js and dropdown.js) on ORBIT's real data.
   Code blocks are generated with fn.toString(), so they always
   match what actually runs.
   ============================================================ */
{
const $ = id => document.getElementById(id);

/* ---------- show a function's real source, highlighted ---------- */
function source(fn) {
  const lines = fn.toString().split('\n');
  const indents = lines.slice(1).filter(l => l.trim()).map(l => l.match(/^ */)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return [lines[0], ...lines.slice(1).map(l => l.slice(cut))].join('\n');
}
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*")|\b(const|let|var|function|return|async|await|new|class|extends|for|of|while|if|else|try|catch|finally|throw|yield|this|typeof)\b|\b(\d+(?:\.\d+)?(?:e\d+)?)\b/g;
function hl(code) {
  let out = '', last = 0;
  code.replace(TOKEN, (m, com, str, kw, num, i) => {
    out += esc(code.slice(last, i));
    out += `<span class="${com ? 'c' : str ? 's' : kw ? 'k' : 'n'}">${esc(m)}</span>`;
    last = i + m.length;
  });
  return out + esc(code.slice(last));
}
const codeOf = (...fns) => hl(fns.map(source).join('\n\n'));
const fmt = v => typeof v === 'string' ? v : v instanceof Error ? v.message : JSON.stringify(v);
const baseMap = () => `<g fill="#fff" fill-opacity=".35">${landDots(WORLD_MASK)}</g>`;

/* A fake DOM element, so makeCountdown() can run without a card on the page */
const fakeEl = log => ({ set textContent(v) { log(`el.textContent = "${v}"`); }, classList: { toggle() {} } });

/* ============================================================
   1. LANGUAGE PATTERNS — each one is real ORBIT code
   ============================================================ */
const PATTERNS = [
  { name: 'Closures', where: 'core.js → makeCountdown()',
    why: 'Each launch card gets its own update() function that remembers its own element and launch. One shared setInterval calls them all every second.',
    show: [makeCountdown],
    run: async function closureDemo(log) {
      const [first, second] = sampleLaunches();
      const tickA = makeCountdown(fakeEl(log), first);
      const tickB = makeCountdown(fakeEl(log), second);
      tickA(); tickB();
      await new Promise(r => setTimeout(r, 1000));
      log('…one second later, the same functions still remember their launch:');
      tickA(); tickB();
    } },
  { name: 'Higher-order functions & debounce', where: 'core.js → debounce(), used by the launch search box',
    why: 'debounce takes a function and returns a new function. The search only runs after you stop typing for 300 ms. Type in the box below.',
    show: [debounce, filterLaunches],
    run: function debounceDemo(log) {
      const launches = sampleLaunches();
      const search = debounce(q => {
        const hits = filterLaunches(launches, q).map(l => l.name);
        log(`search("${q}") ran → ${hits.length ? hits.join(', ') : 'no match'}`);
      }, 300);
      log('Debounced search is ready. Type in the box below.');
      return search;                         // the box below calls this on every keystroke
    }, widget: 'search' },
  { name: 'Optional chaining & ??', where: 'api.js → normalizeLaunch()',
    why: 'Launch Library objects are deeply nested and often have missing fields. ?. stops safely at null, and ?? supplies a fallback without throwing away 0 or "".',
    show: [normalizeLaunch],
    run: function optionalDemo(log) {
      const messy = { name: 'Electron | Owl For One', net: '2026-12-20T02:30:00Z', mission: null, status: { name: 'Go for Launch' } };
      log(normalizeLaunch(messy));
    } },
  { name: 'Destructuring & default parameters', where: 'api.js → sampleLaunches(), getLaunches({ force = false } = {})',
    why: 'Each row array is unpacked into named variables right in the parameter list. getLaunches takes an options object whose properties have defaults.',
    show: [sampleLaunches],
    run: function destructuringDemo(log) {
      const [first, ...rest] = sampleLaunches();
      const { name, rocket, provider } = first;
      log(name, '·', rocket, '·', provider);
      log(`…and ${rest.length} more launches in "rest"`);
    } },
  { name: 'Array methods chain', where: 'core.js → filterLaunches(), launch list rendering',
    why: 'filter → sort → map → join turns data into UI without a single manual loop or index variable.',
    show: [filterLaunches],
    run: function chainDemo(log) {
      const list = filterLaunches(sampleLaunches(), 'cape');
      log(list.map(l => `${l.name} (${l.rocket})`).join(' | '));
    } },
  { name: 'Template literals & escaping', where: 'core.js → launchCardHTML()',
    why: 'Each launch card is built with a template literal. Every API value goes through esc(), so a malicious name can\'t inject HTML.',
    show: [launchCardHTML],
    run: function templateDemo(log) {
      const evil = { ...sampleLaunches()[0], name: '<img src=x onerror=alert(1)>' };
      log(launchCardHTML(evil).split('\n').find(l => l.includes('<h3>')).trim());
    } },
  { name: 'async / await, fetch & AbortController', where: 'api.js → fetchJSON(), getISS()',
    why: 'fetch hands the request to the browser. await pauses only this function. An AbortController cancels the request if it takes more than 6 seconds, and finally always clears the timer.',
    show: [fetchJSON],
    run: async function fetchDemo(log) {
      API.trace = (kind, msg) => log(`[${kind}] ${msg}`);
      const pos = await getISS();
      log(`ISS: ${pos.lat.toFixed(2)}°, ${pos.lon.toFixed(2)}° (${pos.live ? 'live API' : 'orbit model fallback'})`);
    } },
  { name: 'Retry with exponential backoff', where: 'api.js → fetchWithRetry()',
    why: 'Networks fail. ORBIT retries, waiting longer each time (500 ms, 1 s, 2 s…). After the last try it gives up and falls back. This run forces failures so you can watch it.',
    show: [fetchWithRetry],
    run: async function retryDemo(log) {
      API.trace = (kind, msg) => log(`[${kind}] ${msg}`);
      API.forceFail = true;                  // the same switch as the dashboard's "Simulate network failure"
      try { await getLaunches({ force: true }); }
      finally { API.forceFail = false; }
    } },
  { name: 'Promise.all: parallel requests', where: 'api.js → loadAll(), called at startup',
    why: 'Both requests leave at the same time, so startup waits for the slower one, not for the two added together.',
    show: [loadAll],
    run: async function parallelDemo(log) {
      API.trace = () => {};
      const t = performance.now();
      const { pos, launches } = await loadAll();
      log(`both done in ${Math.round(performance.now() - t)} ms: ISS ${pos.live ? 'live' : 'modelled'}, ${launches.length} launches`);
    } },
  { name: 'Caching with try / catch', where: 'api.js → readCache(), writeCache()',
    why: 'Launches change slowly and the free API allows about 15 calls an hour, so results are kept in localStorage for 10 minutes. Storage can be blocked, so every access is wrapped in try/catch.',
    show: [readCache, writeCache],
    run: async function cacheDemo(log) {
      API.trace = (kind, msg) => log(`[${kind}] ${msg}`);
      writeCache(sampleLaunches());
      log('cache written. Asking for launches again:');
      await getLaunches();
      log('cached copy:', readCache() ? `${readCache().list.length} launches` : 'unavailable (storage blocked)');
    } },
  { name: 'Callbacks as hooks (observer)', where: 'api.js → API.trace / API.onStats, markOK(), markFail()',
    why: 'api.js doesn\'t know about the page. It just calls whatever function is plugged into API.onStats. app.js plugs in the dashboard renderer, and this demo plugs in a logger.',
    show: [markOK, markFail],
    run: async function hookDemo(log) {
      API.trace = () => {};
      API.onStats = () => log(`onStats fired → ISS ok: ${API.stats.iss.ok}, failed: ${API.stats.iss.fail}, source: ${API.stats.iss.source}`);
      await getISS();
      API.onStats = () => {};
    } },
  { name: 'Pure functions & Math', where: 'api.js → simulateISS()',
    why: 'Same input, same output, no side effects. That makes it the perfect fallback, and easy to test. It is a little orbital mechanics with Math.sin, Math.asin and Math.atan2.',
    show: [simulateISS],
    run: function pureDemo(log) {
      const now = Date.now();
      for (const min of [0, 10, 20, 30]) {
        const p = simulateISS(now + min * 60e3);
        log(`+${min} min → ${p.lat.toFixed(1)}°, ${p.lon.toFixed(1)}°`);
      }
      log('called again with the same time:', simulateISS(now).lat === simulateISS(now).lat);
    } }
];

let pIndex = 0;
$('plist').innerHTML = PATTERNS.map((p, i) => `<button role="tab" data-i="${i}">${p.name}</button>`).join('');
$('plist').addEventListener('click', e => { const b = e.target.closest('button'); if (b) selectPattern(+b.dataset.i); });

function selectPattern(i) {
  pIndex = i;
  const p = PATTERNS[i];
  document.querySelectorAll('#plist button').forEach((b, n) => b.setAttribute('aria-selected', n === i));
  $('p-name').textContent = p.name;
  $('p-why').textContent = p.why;
  $('p-where').textContent = p.where;
  $('p-code').innerHTML = codeOf(...p.show);
  $('p-driver').innerHTML = codeOf(p.run);
  $('p-out').innerHTML = '<span style="opacity:.6">Press Run to execute it.</span>';
  $('p-widget').innerHTML = '';
}

$('p-run').addEventListener('click', async () => {
  const p = PATTERNS[pIndex];
  $('p-out').innerHTML = '';
  const log = (...a) => { const d = document.createElement('div'); d.className = 'ln'; d.textContent = a.map(fmt).join(' '); $('p-out').append(d); };
  try {
    const result = await p.run(log);
    if (p.widget === 'search') {
      $('p-widget').innerHTML = `<input id="p-search" type="search" placeholder="Type a rocket, agency or place…" aria-label="Search launches"
        style="font:16px Inter,sans-serif;min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid var(--line);background:var(--panel);color:var(--ink);width:100%">
        <p class="tip" id="p-keys">keystrokes: 0 · searches run: 0</p>`;
      let keys = 0, runs = 0;
      const counted = debounce(() => { $('p-keys').textContent = `keystrokes: ${keys} · searches run: ${++runs}`; }, 300);
      $('p-search').addEventListener('input', e => {
        $('p-keys').textContent = `keystrokes: ${++keys} · searches run: ${runs}`;
        result(e.target.value); counted();
      });
      $('p-search').focus();
    }
  } catch (e) { log('Error: ' + e.message); }
  finally { API.trace = () => {}; }
});
selectPattern(0);

/* ============================================================
   2. BENCHMARK: map vs for, on ORBIT's own jobs
   ============================================================ */
let sink = 0;   // results are stored here so the engine can't skip the work as "unused"
const BENCH = {
  track: {
    label: 'Ground track → pixels',
    sizes: [[95, '1 orbit (95 min)'], [1440, '1 day'], [10080, '1 week']],
    input: minutes => predictTrack(simulateISS(Date.now()), true, minutes, 1),   // 1 point per second
    units: pts => pts.length,
    count: pts => `${pts.length.toLocaleString()} track points`,
    methods: {
      'for': function trackFor(pts) {
        const out = new Array(pts.length);
        for (let i = 0; i < pts.length; i++) out[i] = { x: toX(pts[i].lon), y: toY(pts[i].lat) };
        return out;
      },
      'for...of': function trackForOf(pts) {
        const out = [];
        for (const p of pts) out.push({ x: toX(p.lon), y: toY(p.lat) });
        return out;
      },
      'forEach': function trackForEach(pts) {
        const out = [];
        pts.forEach(p => out.push({ x: toX(p.lon), y: toY(p.lat) }));
        return out;
      },
      'map': function trackMap(pts) {
        return pts.map(p => ({ x: toX(p.lon), y: toY(p.lat) }));
      }
    }
  },
  dots: {
    label: 'World map land dots',
    sizes: [[1, '1 map (the real one)'], [10, '10 maps'], [50, '50 maps']],
    input: k => Array.from({ length: k }, () => WORLD_MASK).flat(),
    units: rows => rows.length * 120,
    count: rows => `${(rows.length * 120).toLocaleString()} map cells`,
    methods: {
      'forEach': landDots,                   // ← the app's real function
      'for': function dotsFor(mask) {
        let dots = '';
        for (let r = 0; r < mask.length; r++)
          for (let c = 0; c < mask[r].length; c++)
            if (mask[r][c] === '1') dots += `<circle cx="${5 + c * 10}" cy="${5 + r * 10}" r="3.3"/>`;
        return dots;
      },
      'map + join': function dotsMap(mask) {
        return mask.map((row, r) => [...row]
          .map((cell, c) => cell === '1' ? `<circle cx="${5 + c * 10}" cy="${5 + r * 10}" r="3.3"/>` : '')
          .join('')).join('');
      },
      'reduce': function dotsReduce(mask) {
        return mask.reduce((acc, row, r) => [...row].reduce((a, cell, c) =>
          cell === '1' ? a + `<circle cx="${5 + c * 10}" cy="${5 + r * 10}" r="3.3"/>` : a, acc), '');
      }
    }
  }
};

let sizeDD;
const opDD = createDropdown({
  mount: $('b-op'), label: 'Job', value: 'track',
  options: Object.entries(BENCH).map(([value, b]) => ({ value, label: b.label })),
  onChange: () => { makeSizeDD(); showBenchCode(); $('b-bars').innerHTML = ''; }
});
function makeSizeDD() {
  const b = BENCH[opDD.value];
  sizeDD = createDropdown({ mount: $('b-size'), label: 'Amount', value: b.sizes[0][0], options: b.sizes.map(([value, label]) => ({ value, label })) });
}
function showBenchCode() {
  $('b-codes').innerHTML = Object.entries(BENCH[opDD.value].methods)
    .map(([k, fn]) => `<small>${k}${fn === landDots ? ' (the app\'s real landDots)' : ''}</small><pre class="code">${hl(source(fn))}</pre>`).join('');
}
makeSizeDD(); showBenchCode();

$('b-run').addEventListener('click', async () => {
  const btn = $('b-run');
  btn.disabled = true;
  const job = BENCH[opDD.value], data = job.input(sizeDD.value);
  const names = Object.keys(job.methods), results = {};
  const sig = r => typeof r === 'string' ? r : r.length + JSON.stringify(r[r.length >> 1]);
  const outputs = names.map(k => sig(job.methods[k](data)));
  const same = outputs.every(o => o === outputs[0]);
  $('b-bars').innerHTML = '';
  $('b-verdict').textContent = `Running on ${job.count(data)}…`;
  const ROUNDS = 12, WARM = 2, total = names.length * (ROUNDS + WARM);
  const reps = Math.max(1, Math.ceil(50000 / job.units(data)));   // small inputs: repeat so each round is long enough to time
  let done = 0;
  for (const name of names) {
    const times = [];
    for (let r = 0; r < ROUNDS + WARM; r++) {
      const t = performance.now();
      let res;
      for (let k = 0; k < reps; k++) res = job.methods[name](data);
      const dt = (performance.now() - t) / reps;
      sink += res.length;
      if (r >= WARM) times.push(dt);
      $('b-prog').style.width = `${++done / total * 100}%`;
      await new Promise(r => setTimeout(r, 0));   // give the event loop a turn so the bar repaints
    }
    times.sort((a, b) => a - b);
    results[name] = times[Math.floor(times.length / 2)];
  }
  const max = Math.max(...Object.values(results));
  const best = names.reduce((a, b) => (results[a] <= results[b] ? a : b));
  const slowest = names.reduce((a, b) => (results[a] >= results[b] ? a : b));
  const ms = v => (v < 1 ? v.toFixed(3) : v.toFixed(2)) + ' ms';
  $('b-bars').innerHTML = names.map(k => `
    <div class="b ${k === best ? 'best' : ''}"><span>${k}</span>
      <div class="track"><div class="fill" style="width:${results[k] / max * 100}%"></div></div>
      <strong>${ms(results[k])}</strong></div>`).join('');
  $('b-verdict').innerHTML = `On ${job.count(data)}, <b>${best}</b> was fastest: ${(results[slowest] / results[best]).toFixed(1)}× quicker than <b>${slowest}</b>, saving ${ms(results[slowest] - results[best])} per run. ${same ? 'All versions produced identical output ✓' : ''}`;
  btn.disabled = false;
});

/* ============================================================
   3. QUEUED TASKS: the app's real backfillTrail() queue
   ============================================================ */
async function instrumentedBackfill(limit, onStart, onDone) {
  const now = Date.now();
  const times = Array.from({ length: 10 }, (_, i) => now - (10 - i) * 5 * 60e3);   // same times as backfillTrail()
  const tasks = times.map((t, i) => async () => {
    onStart(i);
    const pos = await getPastPosition(t);   // the app's real request (or its fallback)
    onDone(i, pos);
    return pos;
  });
  return runPool(tasks, limit);              // the app's real queue
}
$('q-codes').innerHTML = [runPool, backfillTrail, getPastPosition, instrumentedBackfill].map(fn => `<pre class="code">${codeOf(fn)}</pre>`).join('');

const limitDD = createDropdown({
  mount: $('q-limit'), label: 'Max at once', value: 2,
  options: [[1, '1 (one by one)'], [2, '2 (what the app uses)'], [3, '3'], [5, '5'], [10, '10 (all at once)']].map(([value, label]) => ({ value, label }))
});

let state = [], qStart = 0, qRunning = false, inFlight = 0, peak = 0, scale = 8000;
const resetQueue = () => { state = Array.from({ length: 10 }, () => ({ start: null, end: null, pos: null })); };
function drawQueue() {
  const now = qRunning ? performance.now() - qStart : 0;
  scale = Math.max(8000, now, ...state.map(s => s.end ?? 0));   // the timeline stretches if a run takes longer than 8 s
  $('q-gantt').innerHTML = state.map((s, i) => {
    const bar = s.start == null ? '' :
      `<i class="${s.end != null ? 'done' : ''}" style="left:${s.start / scale * 100}%;width:${Math.max(0.6, ((s.end ?? now) - s.start) / scale * 100)}%"></i>`;
    const label = `−${(10 - i) * 5} min`;
    return `<div class="g"><span>${label} <span class="st">${s.pos ? (s.pos.live ? 'live' : 'model') : ''}</span></span><div class="lane">${bar}</div></div>`;
  }).join('');
  const pts = state.filter(s => s.pos).map(s => `<circle cx="${toX(s.pos.lon)}" cy="${toY(s.pos.lat)}" r="12" fill="#ff5a1f" stroke="#fff" stroke-width="3"/>`).join('');
  $('q-map').innerHTML = baseMap() + pts;
  $('q-flight').textContent = inFlight;
  $('q-wait').textContent = state.filter(s => s.start == null).length;
  if (qRunning) $('q-time').textContent = `${(now / 1000).toFixed(1)} s`;
}
function animateQueue() { drawQueue(); if (qRunning) requestAnimationFrame(animateQueue); }

$('q-pool').addEventListener('click', async () => {
  if (qRunning) return;
  qRunning = true; $('q-pool').disabled = true;
  resetQueue(); inFlight = 0; peak = 0;
  API.trace = () => {};
  qStart = performance.now();
  requestAnimationFrame(animateQueue);
  const limit = limitDD.value;
  await instrumentedBackfill(limit,
    i => { state[i].start = performance.now() - qStart; peak = Math.max(peak, ++inFlight); },
    (i, pos) => { state[i].end = performance.now() - qStart; state[i].pos = pos; inFlight--; });
  const total = performance.now() - qStart;
  qRunning = false; drawQueue();
  $('q-time').textContent = `${(total / 1000).toFixed(1)} s`;
  $('q-res').insertAdjacentHTML('afterbegin', `<tr><td>${limit}</td><td>${(total / 1000).toFixed(2)} s</td><td>${peak}</td></tr>`);
  const live = state.some(s => s.pos?.live);
  $('q-note').textContent = live
    ? 'These are real past positions from api.wheretheiss.at.'
    : 'The API couldn\'t be reached here, so getPastPosition() used its fallback: positions from the orbit model, with a simulated network delay. Run the project locally to see real requests.';
  $('q-pool').disabled = false;
});
resetQueue(); drawQueue();

/* ============================================================
   4. EVENT LOOP: the app's real startup, logged in order
   ============================================================ */
async function runStartup(log) {
  log('sync', 'calling loadAll()');
  const pending = loadAll();                         // starts both requests
  log('sync', 'loadAll() returned a pending Promise, so no data yet');
  log('sync', 'startup code finished, the main thread is free');
  const { pos, launches } = await pending;           // resumes later, as a microtask
  log('micro', `loadAll resolved: ISS at ${pos.lat.toFixed(1)}°, ${pos.lon.toFixed(1)}° and ${launches.length} launches`);
}
$('el-code').innerHTML = codeOf(runStartup, loadAll);

const TAG = { sync: ['t-sync', 'SYNC'], micro: ['t-micro', 'MICROTASK'], macro: ['t-macro', 'MACROTASK'], web: ['t-web', 'WEB API'], error: ['t-error', 'ERROR'], event: ['t-event', 'EVENT'] };
$('el-run').addEventListener('click', async () => {
  $('el-order').innerHTML = '';
  let n = 0;
  const log = (kind, msg) => {
    const li = document.createElement('li');
    li.style.animationDelay = `${(n++) * 0.05}s`;
    li.innerHTML = `<span></span><span class="tag ${TAG[kind][0]}">${TAG[kind][1]}</span>`;
    li.firstChild.textContent = msg;
    $('el-order').append(li);
  };
  log('event', 'click on "Run startup", handler runs as a task');
  API.trace = log;
  try { localStorage.removeItem('orbit.launches'); } catch {}   // start cold, like a first visit
  await runStartup(log);
  API.trace = () => {};
});
$('el-fail').addEventListener('click', e => {
  API.forceFail = !API.forceFail;
  e.currentTarget.setAttribute('aria-pressed', API.forceFail);
  e.currentTarget.textContent = API.forceFail ? 'Network failure ON' : 'Simulate network failure';
});

/* ---- freeze test with the app's real predictTrack() ---- */
function predictAtOnce(pos, days) {
  let points = 0;
  for (let d = 0; d < days; d++) points += predictTrack(pos, true, 1440, 1).length;   // one day per call
  return points;                                     // the loop never lets the event loop run
}
async function predictInChunks(pos, days) {
  let points = 0;
  for (let d = 0; d < days; d++) {
    points += predictTrack(pos, true, 1440, 1).length;
    await new Promise(r => setTimeout(r, 0));        // hand control back between days
  }
  return points;
}
$('fz-code').innerHTML = codeOf(predictAtOnce, predictInChunks);

$('fz-map').innerHTML = baseMap() + '<path id="fz-trail" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/><g id="fz-iss"><circle r="26" fill="#ff5a1f" opacity=".25"/><circle r="11" fill="#ff5a1f" stroke="#fff" stroke-width="3"/></g>';
const simStart = Date.now();
let frames = 0, lastFps = performance.now(), handled = 0;
function fly() {
  const t = simStart + (Date.now() - simStart) * 300;   // 300× speed: one orbit in about 19 seconds
  const p = simulateISS(t);
  $('fz-iss').setAttribute('transform', `translate(${toX(p.lon)},${toY(p.lat)})`);
  frames++;
  const now = performance.now();
  if (now - lastFps > 500) {
    $('fps').textContent = `${Math.round(frames * 1000 / (now - lastFps))} fps`;
    $('fz-trail').outerHTML = pathFor(predictTrack(p, Math.cos(2 * Math.PI * t / ORBIT.period) > 0)).replace('<path', '<path id="fz-trail" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"');
    frames = 0; lastFps = now;
  }
  requestAnimationFrame(fly);
}
requestAnimationFrame(fly);

const DAYS = 120;
$('fz-block').addEventListener('click', () => {
  $('fz-status').textContent = 'working, all at once…';
  setTimeout(() => {                                 // let the status text paint first
    const t = performance.now();
    const n = predictAtOnce(simulateISS(Date.now()), DAYS);
    $('fz-status').textContent = `${n.toLocaleString()} points in ${Math.round(performance.now() - t)} ms. The page was frozen the whole time.`;
  }, 50);
});
$('fz-chunk').addEventListener('click', async () => {
  $('fz-status').textContent = 'working, a day at a time…';
  const t = performance.now();
  const n = await predictInChunks(simulateISS(Date.now()), DAYS);
  $('fz-status').textContent = `${n.toLocaleString()} points in ${Math.round(performance.now() - t)} ms. The page stayed smooth.`;
});
$('fz-click').addEventListener('click', () => { $('clicks').textContent = `clicks handled: ${++handled}`; });
$('fz-block').textContent = `Predict ${DAYS} days at once`;
$('fz-chunk').textContent = `Predict ${DAYS} days in chunks`;

/* ============================================================
   5. ACCESSIBLE DROPDOWN: the app's own component
   ============================================================ */
const sr = msg => {
  const li = document.createElement('li');
  li.textContent = '🔊 ' + msg;
  const list = $('dd-sr');
  if (list.firstElementChild && !list.firstElementChild.textContent.startsWith('🔊')) list.innerHTML = '';
  list.prepend(li);
  while (list.children.length > 30) list.lastChild.remove();
};
// Same configuration as the tracker's "Update every" control in app.js
const rate = createDropdown({
  mount: $('dd-demo'), label: 'Update every', value: 5000,
  options: [{ value: 2000, label: '2 seconds' }, { value: 5000, label: '5 seconds' }, { value: 10000, label: '10 seconds' }, { value: 30000, label: '30 seconds' }],
  onChange: v => sr(`(onChange fired: the tracker would now poll every ${v / 1000} s)`),
  onAnnounce: sr
});

// A second dropdown filled with the real upcoming launches
getLaunches().then(launches => {
  const list = filterLaunches(launches, '');
  const follow = l => { $('dd-follow').textContent = `Following ${l.name} on ${l.rocket}, ${l.live ? 'from the live API' : 'from sample data (API unreachable)'}.`; };
  createDropdown({
    mount: $('dd-launch'), label: 'Follow launch', value: 0,
    options: list.map((l, i) => ({ value: i, label: l.name })),
    onChange: i => follow(list[i]),
    onAnnounce: sr
  });
  follow(list[0]);
});

let prevAttrs = {};
function inspect() {
  const b = rate.button, l = rate.list;
  const rows = [
    ['button aria-expanded', b.getAttribute('aria-expanded')],
    ['button aria-haspopup', b.getAttribute('aria-haspopup')],
    ['listbox hidden', String(l.hidden)],
    ['listbox aria-activedescendant', l.getAttribute('aria-activedescendant')],
    ['selected option', l.querySelector('[aria-selected=true]')?.textContent],
    ['document.activeElement', document.activeElement === b ? 'the button' : document.activeElement === l ? 'the listbox' : document.activeElement?.tagName.toLowerCase()]
  ];
  $('dd-attrs').innerHTML = rows.map(([k, v]) => `<div class="${prevAttrs[k] !== undefined && prevAttrs[k] !== v ? 'hot' : ''}"><span>${k}</span><span>${esc(v)}</span></div>`).join('');
  prevAttrs = Object.fromEntries(rows);
}
new MutationObserver(inspect).observe($('dd-demo'), { attributes: true, subtree: true });
document.addEventListener('focusin', inspect);
inspect();
}
