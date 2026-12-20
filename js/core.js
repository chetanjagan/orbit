/* ============================================================
   core.js — ORBIT's shared building blocks.
   Used by the tracker (app.js) AND shown/run by the JS Lab (lab.js),
   so the Lab always demonstrates the app's real code.
   ============================================================ */

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Map projection (equirectangular) ---------- */
const MAP = { W: 1200, H: 590 };
const toX = lon => (lon + 180) / 360 * MAP.W;
const toY = lat => (88.5 - lat) / 177 * MAP.H;

/* Turn the 0/1 land mask into SVG dots. drawMap() in app.js calls this. */
function landDots(mask) {
  let dots = '';
  mask.forEach((row, r) => {
    [...row].forEach((cell, c) => {
      if (cell === '1') dots += `<circle cx="${5 + c * 10}" cy="${5 + r * 10}" r="3.3"/>`;
    });
  });
  return dots;
}

/* Turn lat/lon points into an SVG path, breaking it where it crosses the date line */
function pathFor(points) {
  let d = '', prev = null;
  for (const p of points) {
    const jump = prev && Math.abs(p.lon - prev.lon) > 180;
    d += `${!prev || jump ? 'M' : 'L'}${toX(p.lon).toFixed(1)},${toY(p.lat).toFixed(1)}`;
    prev = p;
  }
  return `<path d="${d}"/>`;
}

/* ---------- Launch helpers ---------- */

/* makeCountdown returns a function that "remembers" its el and launch
   even after makeCountdown has finished. That memory is a closure. */
function makeCountdown(el, launch) {
  return function update() {
    const ms = launch.net - Date.now();
    const sign = ms < 0 ? '+' : '-';
    const s = Math.floor(Math.abs(ms) / 1000);
    const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, sec = s % 60;
    const pad = n => String(n).padStart(2, '0');
    el.textContent = `T${sign} ${d ? d + 'd ' : ''}${pad(h)}:${pad(m)}:${pad(sec)}`;
    el.classList.toggle('soon', ms > 0 && ms < 6 * 3600e3);
  };
}

/* Debounce: wait until calls stop for `ms` before running fn.
   Each call cancels the previous timer: another closure, over `timer`. */
function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/* The launch search: filter by any text field, soonest first */
function filterLaunches(launches, query) {
  const q = query.trim().toLowerCase();
  return launches
    .filter(l => [l.name, l.rocket, l.provider, l.pad].join(' ').toLowerCase().includes(q))
    .sort((a, b) => a.net - b.net);
}

/* One launch card as HTML. Template literals + escaping, because API text is never trusted as markup. */
function launchCardHTML(l) {
  return `
    <article class="card">
      <div class="t">T- --:--:--</div>
      <h3>${esc(l.name)}</h3>
      <p>${esc(l.rocket)} · ${esc(l.provider)}</p>
      <p>${esc(l.pad)}</p>
      <div class="row">
        <span class="tag t-sync">${esc(l.status)}</span>
        ${l.orbit ? `<span class="tag t-web">${esc(l.orbit)}</span>` : ''}
        <span class="tag t-macro">${esc(new Date(l.net).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</span>
      </div>
    </article>`;
}
