// Context menu, confirm / prompt dialogs, quick open (Ctrl/Cmd+P)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

export function createUI(root, T) {
  const active = () => { const r = root.getRootNode(); return r.activeElement ?? document.activeElement; };
  let openMenu = null;
  const closeMenu = () => {
    if (!openMenu) return;
    openMenu.remove(); openMenu = null; document.removeEventListener('pointerdown', outside, true);
    if (returnFocus?.isConnected && (!active() || active() === document.body || !root.contains(active()))) returnFocus.focus({ preventScroll: true });
  };
  const outside = (e) => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); };

  /** items: { label, keys?, run, disabled? } | '-' */
  let returnFocus = null;
  function menu(items, x, y) {
    closeMenu();
    returnFocus = active();
    const list = items.filter((it, i, a) => it && !(it === '-' && (i === 0 || a[i - 1] === '-' || i === a.length - 1)));
    const m = h('div', { className: 'wik-menu', role: 'menu' });
    for (const it of list) {
      if (it === '-') { m.append(h('hr')); continue; }
      m.append(h('button', {
        role: 'menuitem', disabled: !!it.disabled,
        onclick: () => { closeMenu(); it.run(); },
      }, h('span', { textContent: it.label }), h('span', { textContent: it.keys || '' })));
    }
    m.addEventListener('keydown', (e) => {
      const btns = [...m.querySelectorAll('button:not(:disabled)')];
      const i = btns.indexOf(active());
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
    });
    root.append(m);
    const w = m.offsetWidth, hh = m.offsetHeight;
    m.style.left = `${Math.max(4, Math.min(x, innerWidth - w - 4))}px`;
    m.style.top = `${y + hh > innerHeight - 4 ? Math.max(4, y - hh) : y}px`;
    openMenu = m;
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
    m.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  /** a small dialog. value → text box. Resolves with the text, true (confirmed), the id of a choice, or null.
   *  choices: extra buttons [{ id, label, danger?, primary? }]; ok: null hides the OK button */
  function dialog({ title, message, value, ok = T.ok, danger = false, validate, selection, choices }) {
    root.querySelector('.wik-dialog')?.remove();
    return new Promise((resolve) => {
      const input = value !== undefined ? h('input', { className: 'wik-input', value, spellcheck: false }) : null;
      const err = h('div', { className: 'wik-dialog-msg', style: { color: '#f85149', marginBottom: '6px' } });
      const okBtn = h('button', { className: `wik-btn ${danger ? 'danger' : 'primary'}`, textContent: ok ?? '', style: ok === null ? { display: 'none' } : {} });
      const cancel = h('button', { className: 'wik-btn', textContent: T.cancel });
      const extra = (choices || []).map((c) => h('button', { className: `wik-btn${c.danger ? ' danger' : c.primary ? ' primary' : ''}`, textContent: c.label, onclick: () => done(c.id) }));
      const box = h('div', { className: 'wik-dialog', role: 'dialog' },
        h('div', { className: 'wik-dialog-title', textContent: title }),
        message ? h('div', { className: 'wik-dialog-msg', textContent: message }) : null,
        input, input && validate ? err : null,
        h('div', { className: 'wik-dialog-btns' }, cancel, ...extra, okBtn));
      const check = () => { const m = input && validate ? validate(input.value) : null; err.textContent = m || ''; okBtn.disabled = !!m; return !m; };
      const done = (v) => { box.remove(); resolve(v); };
      const submit = () => { if (check()) done(input ? input.value : true); };
      box.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); done(null); }
        else if (e.key === 'Enter' && !e.isComposing && ok !== null) { e.preventDefault(); submit(); }
      });
      okBtn.onclick = submit; cancel.onclick = () => done(null);
      root.append(box);
      if (input) {
        input.oninput = check; check(); input.focus();
        const [a, b] = selection || [0, input.value.length];
        input.setSelectionRange(a, b);
      } else (ok === null ? (extra[0] || cancel) : okBtn).focus();
    });
  }
  const choose = (title, message, choices) => dialog({ title, message, choices, ok: null });
  const confirm = (title, message, opts = {}) => dialog({ title, message, ...opts }).then((v) => v === true);
  const prompt = (title, value = '', opts = {}) => dialog({ title, value, ...opts });

  /** quick open: fuzzy search over a list of paths */
  function quickOpen(paths, { placeholder = T.quickOpen, iconOf, onPick, current }) {
    root.querySelector('.wik-quick')?.remove();
    const input = h('input', { className: 'wik-input', placeholder, spellcheck: false });
    const list = h('div', { className: 'wik-quick-list' });
    const box = h('div', { className: 'wik-quick' }, input, list);
    let items = [], at = Math.max(0, current ? paths.indexOf(current) : 0);
    const score = (q, p) => {
      // all query characters in order; prefer matches in the file name and consecutive runs
      const name = p.slice(p.lastIndexOf('/') + 1).toLowerCase(), lp = p.toLowerCase();
      let i = 0, s = 0, last = -2;
      const hits = [];
      for (const ch of q) {
        const j = lp.indexOf(ch, i);
        if (j < 0) return null;
        s += j === last + 1 ? 5 : 1;
        hits.push(j); last = j; i = j + 1;
      }
      if (name.includes(q)) s += 20;
      if (name.startsWith(q)) s += 10;
      return { s: s - p.length * 0.01, hits };
    };
    const mark = (p, hits) => {
      const set = new Set(hits);
      return [...p].map((c, i) => (set.has(i) ? h('b', { textContent: c }) : c));
    };
    const draw = () => {
      const q = input.value.trim().toLowerCase().replace(/\s+/g, '');
      items = (q ? paths.map((p) => ({ p, r: score(q, p) })).filter((x) => x.r).sort((a, b) => b.r.s - a.r.s) : paths.map((p) => ({ p, r: { hits: [] } }))).slice(0, 60);
      at = Math.min(at, Math.max(0, items.length - 1));
      list.replaceChildren(...(items.length ? items.map(({ p, r }, i) => {
        const cut = p.lastIndexOf('/');
        const nameHits = r.hits.filter((x) => x > cut).map((x) => x - cut - 1);
        return h('div', { className: `wik-quick-item${i === at ? ' on' : ''}`, onmousedown: (e) => { e.preventDefault(); pick(i); } },
          iconOf ? h('img', { src: iconOf(p) || '', alt: '' }) : null,
          h('span', {}, mark(p.slice(cut + 1), nameHits)), h('small', { textContent: cut > 0 ? p.slice(0, cut) : '' }));
      }) : [h('div', { className: 'wik-quick-empty', textContent: T.noResults })]));
      list.children[at]?.scrollIntoView({ block: 'nearest' });
    };
    const close = () => box.remove();
    const pick = (i) => { const it = items[i]; close(); if (it) onPick(it.p); };
    input.addEventListener('input', () => { at = 0; draw(); });
    input.placeholder = placeholder;
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(items.length - 1, at + 1); draw(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); draw(); }
      else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); pick(at); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    input.addEventListener('blur', () => setTimeout(close, 100));
    root.append(box);
    draw();
    input.focus();
  }
  return { menu, closeMenu, dialog, confirm, prompt, choose, quickOpen };
}

export const ICONS = {
  newFile: '<svg viewBox="0 0 16 16"><path d="M9.5 1.1l3.4 3.5.1.4v2h-1V6H8V2H3v11h4v1H2.5l-.5-.5v-12l.5-.5h6.7l.3.1zM9 2v3h2.9L9 2zm4 14h-1v-3H9v-1h3V9h1v3h3v1h-3v3z"/></svg>',
  newFolder: '<svg viewBox="0 0 16 16"><path d="M14 4H9.6l-1-1-.4-.1H2.5l-.5.5v10l.5.5H7v-1H3V7h4.5l.4-.1 1-1H14v3h1V4.5l-.5-.5zm-.5 1h-4l-.4.1-1 1H3V4h5l1 1 .4.1h4.1V5zM13 16h-1v-3H9v-1h3V9h1v3h3v1h-3v3z"/></svg>',
  upload: '<svg viewBox="0 0 16 16"><path d="M8 1l.4.1 4 4-.8.8L8.5 2.8V11h-1V2.8L4.4 5.9l-.8-.8 4-4L8 1zM2 13h12v1H2v-1z"/></svg>',
  collapse: '<svg viewBox="0 0 16 16"><path d="M9 9H4v1h5V9z"/><path d="M5 3l1-1h7l1 1v7l-1 1h-2v2l-1 1H3l-1-1V6l1-1h2V3zm1 2h4l1 1v4h2V3H6v2zm4 1H3v7h7V6z"/></svg>',
  more: '<svg viewBox="0 0 16 16"><path d="M4 8a1 1 0 11-2 0 1 1 0 012 0zm5 0a1 1 0 11-2 0 1 1 0 012 0zm5 0a1 1 0 11-2 0 1 1 0 012 0z"/></svg>',
};
