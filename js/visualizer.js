/* ============================================================
   visualizer.js — plays the snapshots from scenarios.js.
   Renders each runtime panel and highlights what changed.
   ============================================================ */
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let sc = SCENARIOS[0], i = 0, timer = null, angle = -90;

/* Tiny syntax highlighter: strings, keywords, built-ins */
const KW = /\b(function|return|const|let|async|await|try|catch|new)\b/g;
function highlight(line) {
  return line.split(/('[^']*')/).map((part, n) =>
    n % 2 ? `<span class="s">${esc(part)}</span>`
          : esc(part).replace(KW, '<span class="k">$1</span>')
                     .replace(/\b(console|setTimeout|setInterval|Promise|fetch|Math|Date|document)\b/g, '<span class="c">$1</span>')
  ).join('');
}

/* Tabs */
$('tabs').innerHTML = SCENARIOS.map(s =>
  `<button role="tab" id="tab-${s.id}" data-id="${s.id}">${s.name}</button>`).join('');
$('tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) location.hash = b.dataset.id;
});

function load(id) {
  sc = SCENARIOS.find(s => s.id === id) || SCENARIOS[0];
  i = 0; stop();
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.id === sc.id));
  $('tab-' + sc.id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('blurb').textContent = sc.blurb;
  $('code').innerHTML = sc.code.map(l => `<div><span>${highlight(l) || ' '}</span></div>`).join('');
  renderQuiz();
  render(true);
}

function renderQuiz() {
  const q = sc.quiz;
  $('quiz').hidden = !q;
  if (!q) return;
  $('quiz').innerHTML = `<p>${esc(q.q)}</p><div class="opts">${q.options.map((o, n) => `<button data-n="${n}">${o}</button>`).join('')}</div><div class="res"></div>`;
  $('quiz').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    const n = Number(b.dataset.n);
    $('quiz').querySelectorAll('button').forEach(x => { x.disabled = true; x.classList.toggle('right', Number(x.dataset.n) === q.answer); });
    if (n !== q.answer) b.classList.add('wrong');
    $('quiz').querySelector('.res').textContent = n === q.answer
      ? 'Correct. Now step through to see why.'
      : 'Not quite. Most people guess that. Step through to see why.';
  }));
}

/* Render a list panel, marking items that weren't there in the previous step */
function list(el, items, prevItems, empty, reverse) {
  const shown = reverse ? [...items].reverse() : items;
  const prev = prevItems || [];
  el.innerHTML = shown.length
    ? shown.map(t => `<div class="it ${prev.includes(t) ? '' : 'new'}">${esc(t)}</div>`).join('')
    : `<div class="none">${empty}</div>`;
}

function render(first) {
  const s = sc.steps[i], p = i > 0 ? sc.steps[i - 1] : null;

  document.querySelectorAll('#code div').forEach((d, n) => d.classList.toggle('on', n === s.line - 1));
  document.querySelector('#code div.on')?.scrollIntoView({ block: 'nearest' });

  list($('stack'), s.stack, p?.stack, 'empty: nothing running', true);
  list($('web'), s.web, p?.web, 'nothing pending');
  list($('micro'), s.micro, p?.micro, 'empty');
  list($('macro'), s.macro, p?.macro, 'empty');

  $('out').innerHTML = s.out.map((t, n) => `<div class="${p && n >= p.out.length ? 'new' : ''}">${esc(t)}</div>`).join('') || '<div style="opacity:.5">no output yet</div>';

  $('mem').innerHTML = s.mem.map(m => `
    <div class="box ${m.kind}">
      <b>${esc(m.name)} <small>${{ global: 'global scope', frame: 'execution context', closure: 'closure (kept alive)', suspended: 'suspended at await' }[m.kind]}</small></b>
      ${m.vars.map(([k, v]) => `<div><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}
    </div>`).join('') || '<div class="items"><div class="none">nothing in memory yet</div></div>';

  // Event loop dial: run/macro both mean "running a task"
  const ph = { run: 'task', macro: 'task', micro: 'micro', render: 'render', idle: 'idle' }[s.phase];
  document.querySelectorAll('#loop .node').forEach(n => n.classList.toggle('on', n.dataset.p === ph));
  const target = { task: -90, micro: 0, render: 90, idle: 180 }[ph];
  angle = first ? target : angle + (((target - angle) % 360) + 360) % 360;   // always travel clockwise
  const sat = $('sat');
  sat.style.transformBox = 'view-box';
  sat.style.transformOrigin = '0 0';
  sat.style.transform = `translate(120px,100px) rotate(${angle}deg) translate(70px)`;
  $('phase').textContent = { task: 'running a task', micro: 'draining microtasks', render: 'may repaint', idle: 'waiting for work' }[ph];

  // Outline panels whose content changed
  if (p) for (const [k, el] of [['stack', 'p-stack'], ['web', 'p-web'], ['micro', 'p-micro'], ['macro', 'p-macro'], ['out', 'p-out'], ['mem', 'p-mem']]) {
    $(el).classList.toggle('changed', JSON.stringify(s[k]) !== JSON.stringify(p[k]));
  } else document.querySelectorAll('.panel.changed').forEach(e => e.classList.remove('changed'));

  $('title').textContent = s.title;
  $('note').textContent = s.note;
  $('count').textContent = `${i + 1} / ${sc.steps.length}`;
  $('prog').style.width = `${(i + 1) / sc.steps.length * 100}%`;
  $('prev').disabled = i === 0;
  $('next').disabled = i === sc.steps.length - 1;
}

const go = d => { const n = i + d; if (n < 0 || n >= sc.steps.length) return false; i = n; render(); return true; };
function stop() { clearInterval(timer); timer = null; $('play').textContent = '▶ Play'; }
function play() {
  if (timer) return stop();
  if (i === sc.steps.length - 1) { i = 0; render(true); }
  $('play').textContent = '❚❚ Pause';
  timer = setInterval(() => { if (!go(1)) stop(); }, 2600);
}

$('next').addEventListener('click', () => { stop(); go(1); });
$('prev').addEventListener('click', () => { stop(); go(-1); });
$('reset').addEventListener('click', () => { stop(); i = 0; render(true); });
$('play').addEventListener('click', play);
document.addEventListener('keydown', e => {
  if (e.target.closest('input,select,textarea')) return;
  if (e.key === 'ArrowRight') { stop(); go(1); }
  else if (e.key === 'ArrowLeft') { stop(); go(-1); }
  else if (e.key === ' ') { e.preventDefault(); play(); }
});

const fromHash = () => load(location.hash.slice(1));
window.addEventListener('hashchange', fromHash);
fromHash();
}
