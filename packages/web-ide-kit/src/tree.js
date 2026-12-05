// File tree, VS Code style. Vanilla DOM, virtual scrolling (only the visible rows exist),
// rename and create happen in place (the row turns into a text box), drag and drop moves files.
import { basename, dirname, join, normalize } from './vfs.js';

const INVALID = /[\\:*?"<>|]/;

/**
 * @param {object} o
 * @param {import('./vfs.js').VFS} o.vfs
 * @param {HTMLElement} o.container
 * @param {{file(name:string):string|null, folder(name:string, open:boolean):string|null, ready:Promise<void>}} [o.icons]
 * @param {(path:string, opts:{pinned:boolean}) => void} [o.onOpen]
 * @param {(e:{path:string, dir:boolean, x:number, y:number}) => void} [o.onContextMenu]   path "" = empty space
 * @param {(path:string, dir:boolean) => ({className?:string, badge?:string, title?:string}|null)} [o.decorate]
 * @param {(path:string) => boolean} [o.readonly]
 * @param {(path:string) => boolean} [o.startCollapsed]  folders that stay closed when revealing (e.g. node_modules)
 * @param {(paths:string[]) => void} [o.onDelete]
 * @param {(dir:string, files:File[]) => void} [o.onDropFiles]
 * @param {(from:string, to:string) => void|Promise<void>} [o.onMove]
 * @param {number} [o.rowHeight]
 */
export function createTree(o) {
  const { vfs, container, icons, rowHeight = 22 } = o;
  const T = o.messages || { required: 'A file or folder name must be provided.', invalid: (n) => `"${n}" is not a valid file or folder name.`, exists: (n) => `"${n}" already exists here.` };
  const readonly = o.readonly || (() => false);
  const expanded = new Set();
  let selected = '';
  let rows = [];
  let editing = null; // { kind:'rename'|'file'|'folder', path, dir, input, el, resolve }

  const root = document.createElement('div');
  root.className = 'wik-tree';
  root.tabIndex = 0;
  root.setAttribute('role', 'tree');
  const spacer = document.createElement('div');
  spacer.className = 'wik-tree-spacer';
  root.append(spacer);
  container.append(root);
  const live = new Map(); // key → row element

  // ---- rows ----
  function compute() {
    const out = [];
    const walk = (dir, depth) => {
      if (editing && editing.kind !== 'rename' && editing.dir === dir) out.push({ key: '\0new', path: '', name: '', depth, dir: editing.kind === 'folder', pending: true });
      for (const c of vfs.list(dir)) {
        const open = c.dir && expanded.has(c.path);
        out.push({ key: c.path, path: c.path, name: c.name, depth, dir: c.dir, open });
        if (open) walk(c.path, depth + 1);
      }
    };
    walk('', 0);
    rows = out;
    spacer.style.height = `${rows.length * rowHeight + rowHeight}px`;
  }
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; compute(); render(); }); };
  const now = () => { cancelAnimationFrame(frame); frame = 0; compute(); render(); };

  function render() {
    const top = root.scrollTop, h = root.clientHeight || 600;
    const first = Math.max(0, Math.floor(top / rowHeight) - 8);
    const last = Math.min(rows.length, Math.ceil((top + h) / rowHeight) + 8);
    const keep = new Set();
    for (let i = first; i < last; i++) {
      const r = rows[i];
      keep.add(r.key);
      let el = live.get(r.key);
      if (!el) { el = document.createElement('div'); el.className = 'wik-row'; el.setAttribute('role', 'treeitem'); live.set(r.key, el); root.append(el); }
      paint(el, r, i);
    }
    for (const [k, el] of live) if (!keep.has(k)) { el.remove(); live.delete(k); }
  }
  function paint(el, r, i) {
    el.style.transform = `translateY(${i * rowHeight}px)`;
    el.style.setProperty('--depth', r.depth);
    if (el._sig === sig(r)) return; // nothing changed
    el._sig = sig(r);
    el.dataset.path = r.path;
    el.classList.toggle('dir', r.dir);
    el.classList.toggle('open', !!r.open);
    el.classList.toggle('selected', !r.pending && r.path === selected);
    el.classList.toggle('readonly', !r.pending && readonly(r.path));
    el.setAttribute('aria-level', r.depth + 1);
    if (r.dir) el.setAttribute('aria-expanded', !!r.open); else el.removeAttribute('aria-expanded');
    el.draggable = !r.pending && !readonly(r.path);
    const deco = r.pending ? null : o.decorate?.(r.path, r.dir);
    el.className = `wik-row${r.dir ? ' dir' : ''}${r.open ? ' open' : ''}${!r.pending && r.path === selected ? ' selected' : ''}${!r.pending && readonly(r.path) ? ' readonly' : ''}${deco?.className ? ' ' + deco.className : ''}`;
    el.title = deco?.title || r.path;
    const iconUrl = r.dir ? icons?.folder(r.name, r.open) : icons?.file(r.name || (editing?.kind === 'file' ? editing.input?.value || 'file' : 'file'));
    const isEditing = editing && ((r.pending) || (editing.kind === 'rename' && editing.path === r.path));
    if (isEditing) {
      // keep the text box (don't rebuild it while the user is typing)
      if (editing.el !== el) {
        el.replaceChildren(twistie(r), icon(iconUrl), editing.box);
        editing.el = el;
        queueMicrotask(() => editing?.input.focus());
      }
      return;
    }
    const name = document.createElement('span');
    name.className = 'wik-name';
    name.textContent = r.name;
    const badge = document.createElement('span');
    badge.className = 'wik-badge';
    badge.textContent = deco?.badge || '';
    el.replaceChildren(twistie(r), icon(iconUrl), name, badge);
  }
  const sig = (r) => [r.path, r.dir, r.open, r.path === selected, r.pending, editing?.path === r.path, iconsLoaded, decoKey(r)].join('|');
  const decoKey = (r) => { const d = !r.pending && o.decorate?.(r.path, r.dir); return d ? `${d.className}${d.badge}${d.title}` : ''; };
  const twistie = (r) => { const t = document.createElement('span'); t.className = `wik-twistie${r.dir ? '' : ' none'}`; return t; };
  const icon = (src) => {
    const img = document.createElement('img');
    img.className = 'wik-icon'; img.alt = ''; img.draggable = false; img.loading = 'lazy';
    if (src) img.src = src; else img.style.visibility = 'hidden';
    return img;
  };
  let iconsLoaded = false;
  icons?.ready.then(() => { iconsLoaded = true; schedule(); });

  // ---- expand / select / reveal ----
  function expand(p, on = true) {
    p = normalize(p);
    if (!vfs.isDir(p)) return;
    if (on) expanded.add(p); else expanded.delete(p);
    schedule();
  }
  const toggle = (p) => expand(p, !expanded.has(p));
  function reveal(p, { select: sel = true } = {}) {
    p = normalize(p);
    for (let d = dirname(p); d; d = dirname(d)) expanded.add(d);
    if (sel) selected = p;
    now();
    const i = rows.findIndex((r) => r.path === p);
    if (i >= 0) {
      const y = i * rowHeight;
      if (y < root.scrollTop) root.scrollTop = y;
      else if (y + rowHeight > root.scrollTop + root.clientHeight) root.scrollTop = y + rowHeight - root.clientHeight;
      render();
    }
  }
  function select(p, { open = false, pinned = false } = {}) {
    selected = p;
    schedule();
    if (open && vfs.isFile(p)) o.onOpen?.(p, { pinned });
  }

  // ---- in-place editing ----
  function makeBox(value, check) {
    const box = document.createElement('div');
    box.className = 'wik-edit';
    const input = document.createElement('input');
    input.className = 'wik-input'; input.spellcheck = false; input.value = value;
    const msg = document.createElement('div');
    msg.className = 'wik-edit-msg';
    box.append(input, msg);
    const validate = () => { const m = check(input.value); msg.textContent = m || ''; box.classList.toggle('invalid', !!m); return !m; };
    input.addEventListener('input', () => { validate(); if (editing?.kind === 'file') { const img = editing.el?.querySelector('.wik-icon'); const u = icons?.file(basename(input.value) || 'file'); if (img && u) img.src = u; } });
    return { box, input, validate };
  }
  function edit(state) {
    cancelEdit();
    return new Promise((resolve) => {
      const { box, input, validate } = makeBox(state.value, state.check);
      editing = { ...state, box, input, resolve, el: null };
      let done = false;
      const finish = (commit) => {
        if (done) return;
        if (commit && !validate()) { if (commit === 'blur') { finish(false); } return; }
        done = true;
        const value = input.value;
        const was = editing; editing = null;
        for (const [, el] of live) el._sig = null;
        now();
        root.focus({ preventScroll: true });
        was.resolve(commit ? value : null);
      };
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      input.addEventListener('blur', () => setTimeout(() => finish('blur'), 0));
      editing.finish = finish;
      now();
      validate();
      const i = rows.findIndex((r) => (state.kind === 'rename' ? r.path === state.path : r.pending));
      if (i >= 0) { const y = i * rowHeight; if (y < root.scrollTop || y > root.scrollTop + root.clientHeight - rowHeight) root.scrollTop = Math.max(0, y - root.clientHeight / 2); render(); }
      requestAnimationFrame(() => {
        input.focus();
        const [a, b] = state.selection || [0, input.value.length];
        input.setSelectionRange(a, b);
      });
    });
  }
  function cancelEdit() { editing?.finish?.(false); }
  const checkName = (dir, current) => (v) => {
    const name = v.trim();
    if (!name) return T.required;
    if (INVALID.test(name) || name.split('/').some((s) => s === '.' || s === '..')) return T.invalid(name);
    const p = join(dir, name);
    if (p !== current && vfs.has(p)) return T.exists(name);
    return null;
  };
  /** turns the row into a text box. Resolves with the new path (or null) */
  async function startRename(p) {
    p = normalize(p);
    if (!vfs.has(p) || readonly(p)) return null;
    reveal(p, { select: true });
    const name = basename(p), dir = dirname(p);
    const dot = vfs.isDir(p) ? -1 : name.lastIndexOf('.');
    const v = await edit({ kind: 'rename', path: p, dir, value: name, selection: [0, dot > 0 ? dot : name.length], check: checkName(dir, p) });
    if (v == null || v.trim() === name) return null;
    const to = join(dir, v.trim());
    await (o.onMove || ((a, b) => vfs.rename(a, b)))(p, to);
    selected = to;
    reveal(to);
    return to;
  }
  /** a new row with a text box at the top of the folder. "a/b.ts" makes the folders too */
  async function startCreate(dir = '', kind = 'file') {
    dir = normalize(dir);
    if (dir && !vfs.isDir(dir)) dir = dirname(dir);
    if (readonly(dir || '.')) return null;
    if (dir) { for (let d = dir; d; d = dirname(d)) expanded.add(d); }
    const v = await edit({ kind, dir, value: '', check: checkName(dir, null) });
    if (v == null) return null;
    const p = join(dir, v.trim());
    if (kind === 'folder' || v.trim().endsWith('/')) vfs.mkdir(p); else vfs.write(p, '');
    reveal(p);
    if (vfs.isFile(p)) o.onOpen?.(p, { pinned: true });
    return p;
  }

  // ---- mouse ----
  const rowOf = (e) => e.target.closest?.('.wik-row');
  root.addEventListener('click', (e) => {
    const el = rowOf(e);
    if (!el || editing?.el === el) return;
    const p = el.dataset.path;
    if (!p) return;
    if (vfs.isDir(p)) { selected = p; toggle(p); }
    else select(p, { open: true, pinned: false });
  });
  root.addEventListener('dblclick', (e) => { const el = rowOf(e); const p = el?.dataset.path; if (p && vfs.isFile(p)) o.onOpen?.(p, { pinned: true }); });
  root.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const el = rowOf(e);
    const p = el?.dataset.path || '';
    if (p) { selected = p; schedule(); }
    o.onContextMenu?.({ path: p, dir: p ? vfs.isDir(p) : true, x: e.clientX, y: e.clientY });
  });
  root.addEventListener('scroll', () => render(), { passive: true });
  new ResizeObserver(() => render()).observe(root);

  // ---- keyboard ----
  root.addEventListener('keydown', (e) => {
    if (editing) return;
    const i = rows.findIndex((r) => r.path === selected);
    const r = rows[i];
    const go = (j) => { const t = rows[Math.max(0, Math.min(rows.length - 1, j))]; if (t) reveal(t.path); };
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); go(i + 1); break;
      case 'ArrowUp': e.preventDefault(); go(i < 0 ? 0 : i - 1); break;
      case 'Home': e.preventDefault(); go(0); break;
      case 'End': e.preventDefault(); go(rows.length - 1); break;
      case 'PageDown': e.preventDefault(); go(i + Math.floor(root.clientHeight / rowHeight)); break;
      case 'PageUp': e.preventDefault(); go(i - Math.floor(root.clientHeight / rowHeight)); break;
      case 'ArrowRight':
        e.preventDefault();
        if (r?.dir) { if (!r.open) expand(r.path); else go(i + 1); }
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (r?.dir && r.open) expand(r.path, false);
        else if (r && dirname(r.path)) reveal(dirname(r.path));
        break;
      case 'Enter': case ' ':
        e.preventDefault();
        if (r?.dir) toggle(r.path); else if (r) o.onOpen?.(r.path, { pinned: e.key === 'Enter' });
        break;
      case 'F2': e.preventDefault(); if (r) startRename(r.path); break;
      case 'Delete': case 'Backspace':
        if (e.key === 'Backspace' && !e.metaKey) break;
        e.preventDefault(); if (r && !readonly(r.path)) o.onDelete?.([r.path]); break;
      default:
    }
  });

  // ---- drag and drop ----
  let dragFrom = null, hoverTimer = 0, hoverDir = null;
  const targetDir = (e) => {
    const el = rowOf(e);
    const p = el?.dataset.path;
    if (!p) return '';
    return vfs.isDir(p) ? p : dirname(p);
  };
  const mark = (dir) => {
    root.classList.toggle('drop-root', dir === '');
    for (const [, el] of live) {
      const p = el.dataset.path;
      el.classList.toggle('drop', dir !== null && dir !== '' && (p === dir || p?.startsWith(dir + '/')));
    }
  };
  root.addEventListener('dragstart', (e) => {
    const p = rowOf(e)?.dataset.path;
    if (!p || readonly(p)) { e.preventDefault(); return; }
    dragFrom = p;
    e.dataTransfer.setData('text/plain', p);
    e.dataTransfer.effectAllowed = 'move';
  });
  root.addEventListener('dragover', (e) => {
    const dir = targetDir(e);
    const files = [...(e.dataTransfer?.types || [])].includes('Files');
    const ok = files ? !readonly(dir || '.') : dragFrom && !readonly(dir || '.') && dir !== dirname(dragFrom) && !(dir === dragFrom || dir.startsWith(dragFrom + '/'));
    if (!ok) { mark(null); return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = files ? 'copy' : 'move';
    mark(dir);
    if (dir !== hoverDir) {
      clearTimeout(hoverTimer); hoverDir = dir;
      if (dir && !expanded.has(dir)) hoverTimer = setTimeout(() => expand(dir), 600);
    }
  });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) mark(null); });
  root.addEventListener('drop', (e) => {
    e.preventDefault();
    const dir = targetDir(e);
    mark(null); clearTimeout(hoverTimer); hoverDir = null;
    if (e.dataTransfer.files?.length && !dragFrom) { o.onDropFiles?.(dir, [...e.dataTransfer.files]); return; }
    const from = dragFrom; dragFrom = null;
    if (!from) return;
    const to = join(dir, basename(from));
    if (to === from || vfs.has(to)) return;
    Promise.resolve((o.onMove || ((a, b) => vfs.rename(a, b)))(from, to)).then(() => reveal(to));
  });
  root.addEventListener('dragend', () => { dragFrom = null; mark(null); });

  // ---- follow the file system ----
  const off = vfs.onChange((changes) => {
    for (const c of changes) {
      if (c.type === 'rename') {
        if (selected === c.from) selected = c.path;
      }
      if (c.type === 'rmdir') expanded.delete(c.path);
    }
    for (const [, el] of live) el._sig = null;
    schedule();
  });

  now();
  return {
    element: root,
    reveal, select, expand, collapse: (p) => expand(p, false), toggle,
    startRename, startCreate, cancelEdit,
    selected: () => selected,
    expandedPaths: () => [...expanded],
    refresh: () => { for (const [, el] of live) el._sig = null; schedule(); },
    focus: () => root.focus(),
    dispose: () => { off(); root.remove(); },
  };
}
