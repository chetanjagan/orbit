/* ============================================================
   dropdown.js — an accessible custom dropdown (ARIA "select-only combobox / listbox" pattern)

   Why not just <select>? Native <select> IS accessible, but it can't be styled much.
   When you build your own, you must re-create everything the browser gave you for free:
     • roles:      button + listbox + option, so screen readers know what it is
     • states:     aria-expanded, aria-selected, aria-activedescendant
     • keyboard:   ↑ ↓ Home End Enter Space Esc Tab, and type-to-search
     • focus:      return focus to the button after closing
     • pointer:    click to open, click outside to close
   ============================================================ */

let ddCount = 0;
const ddEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));   // labels can come from an API

function createDropdown({ mount, label, options, value, onChange = () => {}, onAnnounce = () => {}, variant = '' }) {
  const id = `dd${++ddCount}`;
  let selected = Math.max(0, options.findIndex(o => o.value === value));
  let active = selected;           // the option highlighted while the list is open
  let typed = '', typedTimer;

  mount.innerHTML = `
    <div class="dd ${variant}">
      <span class="dd-label" id="${id}-label">${ddEsc(label)}</span>
      <button type="button" class="dd-btn" id="${id}-btn"
        aria-haspopup="listbox" aria-expanded="false"
        aria-labelledby="${id}-label ${id}-btn"
        aria-controls="${id}-list"><span class="dd-val"></span><span class="dd-caret" aria-hidden="true">▾</span></button>
      <ul class="dd-list" id="${id}-list" role="listbox" tabindex="-1" aria-labelledby="${id}-label" hidden>
        ${options.map((o, i) => `<li role="option" id="${id}-opt${i}" aria-selected="false">${ddEsc(o.label)}</li>`).join('')}
      </ul>
    </div>`;

  const btn = mount.querySelector('.dd-btn');
  const list = mount.querySelector('.dd-list');
  const items = [...list.children];

  function paint() {
    btn.querySelector('.dd-val').textContent = options[selected].label;
    items.forEach((li, i) => {
      li.setAttribute('aria-selected', i === selected);
      li.classList.toggle('active', i === active);
    });
    list.setAttribute('aria-activedescendant', `${id}-opt${active}`);
  }

  function open() {
    active = selected;
    list.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    paint();
    list.focus();                                     // focus moves into the listbox
    items[active].scrollIntoView({ block: 'nearest' });
    onAnnounce(`Opened "${label}" list, ${options.length} options, "${options[active].label}" highlighted`);
  }

  function close(commit, refocus = true) {
    if (list.hidden) return;
    if (commit && active !== selected) {
      selected = active;
      onChange(options[selected].value, options[selected]);
      onAnnounce(`Selected "${options[selected].label}"`);
    } else onAnnounce(commit ? `Kept "${options[selected].label}"` : 'Closed without changing');
    list.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    paint();
    if (refocus) btn.focus();                         // focus goes back where it came from
  }

  function move(to) {
    active = Math.max(0, Math.min(options.length - 1, to));
    paint();
    items[active].scrollIntoView({ block: 'nearest' });
    onAnnounce(`"${options[active].label}", ${active + 1} of ${options.length}`);
  }

  btn.addEventListener('click', () => (list.hidden ? open() : close(false)));
  btn.addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); open(); }
  });

  list.addEventListener('keydown', e => {
    const keys = {
      ArrowDown: () => move(active + 1),
      ArrowUp: () => move(active - 1),
      Home: () => move(0),
      End: () => move(options.length - 1),
      Enter: () => close(true),
      ' ': () => close(true),
      Escape: () => close(false),
      Tab: () => close(true)
    };
    if (keys[e.key]) {
      if (e.key !== 'Tab') e.preventDefault();
      keys[e.key]();
    } else if (e.key.length === 1) {                  // type-ahead: jump to the first match
      clearTimeout(typedTimer);
      typed += e.key.toLowerCase();
      typedTimer = setTimeout(() => (typed = ''), 600);
      const hit = options.findIndex(o => o.label.toLowerCase().startsWith(typed));
      if (hit >= 0) move(hit);
    }
  });

  items.forEach((li, i) => {
    li.addEventListener('mousemove', () => { if (active !== i) { active = i; paint(); } });
    li.addEventListener('click', () => { active = i; close(true); });
  });

  document.addEventListener('pointerdown', e => {    // click outside closes
    if (!list.hidden && !mount.contains(e.target)) close(false, false);
  });

  paint();
  return {
    get value() { return options[selected].value; },
    button: btn, list
  };
}
