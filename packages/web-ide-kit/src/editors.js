// Editor area: a dockview with one tab per open file (split, drag, VS Code style preview tabs).
// Text models follow the VFS both ways.
import { createDockview, themeDark } from 'dockview-core';
import 'dockview/dist/styles/dockview.css';
import { languageOf } from './monaco.js';
import { h } from './ui.js';
import { basename, dirname } from './vfs.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml' };
const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function createEditors({ monaco, vfs, container, icons, T, isVendor, isDirty, savedText, editorOptions = {}, onActive, onEditorCreated, onOpenRequest }) {
  // ---- models ----
  const models = new Map();
  let applying = false; // a model edit is being written to the VFS
  const uriOf = (p) => monaco.Uri.parse(`file:///${p.split('/').map(encodeURIComponent).join('/')}`);
  const pathOf = (uri) => decodeURIComponent(uri.path.replace(/^\//, ''));
  function modelFor(p) {
    let m = models.get(p);
    if (m && !m.isDisposed()) return m;
    const uri = uriOf(p);
    monaco.editor.getModel(uri)?.dispose();
    m = monaco.editor.createModel(vfs.readText(p) ?? '', languageOf(p), uri);
    m.onDidChangeContent(() => {
      if (isVendor(p)) return;
      applying = true;
      try { vfs.write(p, m.getValue()); } finally { applying = false; }
    });
    models.set(p, m);
    return m;
  }
  const disposeModel = (p) => { models.get(p)?.dispose(); models.delete(p); };
  // TS/JS files need models so imports between them resolve
  const wantsModel = (p) => !isVendor(p) && /\.((m|c)?(t|j)sx?|vue|svelte)$/.test(p) && typeof vfs.read(p) === 'string';
  const preload = () => { for (const p of vfs.paths()) if (wantsModel(p)) modelFor(p); };

  vfs.onChange((changes) => {
    const renamed = new Map(changes.filter((c) => c.type === 'rename').map((c) => [c.from, c.path]));
    for (const c of changes) {
      if (c.type === 'delete') {
        if (vfs.isFile(c.path)) continue;
        if (renamed.has(c.path)) {
          // keep the tab, point it at the new path
          const to = renamed.get(c.path);
          disposeModel(c.path);
          for (const panel of api.panels) if (state.get(panel.id)?.path === c.path) retarget(panel, to);
        } else { closePath(c.path); disposeModel(c.path); }
      }
      else if (c.type === 'add' || c.type === 'change') {
        const m = models.get(c.path);
        if (m && !applying) {
          const text = vfs.readText(c.path);
          if (m.getValue() !== text) m.pushEditOperations([], [{ range: m.getFullModelRange(), text }], () => null);
        } else if (!m && wantsModel(c.path)) modelFor(c.path);
      }
    }
    refreshTabs();
  });

  // ---- dockview ----
  const state = new Map(); // panel id → { path, kind, preview, renderer }
  let previewId = null;
  const panelIdFor = (path, kind = 'text') => `${kind}:${path}`;
  let seq = 0;

  // views: any UI in a tab (forms, previews). id → { title, icon?, render(element, panelApi) → dispose? }
  const views = new Map();
  class ViewPanel {
    constructor() { this.element = h('div', { className: 'wik-view' }); }
    init({ params, api: papi }) {
      this.papi = papi;
      state.set(papi.id, { path: `view:${params.view}`, kind: 'view', renderer: this, view: params.view });
      const v = views.get(params.view);
      try { this.cleanup = v?.render(this.element, papi); } catch (e) { this.element.textContent = String(e?.message || e); }
    }
    focus() { this.element.querySelector('input,select,textarea,button')?.focus(); }
    dispose() { try { typeof this.cleanup === 'function' && this.cleanup(); } catch {} state.delete(this.papi?.id); }
  }
  class TextPanel {
    constructor(kind) { this.kind = kind; this.element = h('div', { className: 'wik-editor monaco-component' }); }
    init({ params, api: papi }) {
      this.papi = papi;
      this.path = params.path;
      const s = state.get(papi.id) || {};
      state.set(papi.id, { ...s, path: this.path, kind: this.kind, renderer: this });
      if (this.kind === 'diff') return this.initDiff();
      if (this.kind === 'binary') return this.initBinary();
      this.editor = monaco.editor.create(this.element, {
        automaticLayout: true, fontSize: 13, tabSize: 2, minimap: { enabled: false }, scrollBeyondLastLine: false,
        stickyScroll: { enabled: true }, fixedOverflowWidgets: true, ...editorOptions,
      });
      this.setPath(this.path);
      // typing in a preview tab keeps it
      this.editor.onDidChangeModelContent(() => { if (previewId === papi.id) pin(papi.id); });
      this.editor.onDidFocusEditorText(() => onActive?.(this.path, this.editor));
      this.editor.onDidChangeCursorPosition(() => onActive?.(this.path, this.editor));
      onEditorCreated?.(this.editor, this);
    }
    setPath(p) {
      this.path = p;
      if (!this.editor) return;
      const ro = isVendor(p);
      this.editor.updateOptions({ readOnly: ro });
      this.editor.setModel(modelFor(p));
      this.element.querySelector('.wik-badge-ro')?.remove();
      if (ro) this.element.append(h('div', { className: 'wik-badge-ro', textContent: T.readOnly }));
    }
    initDiff() {
      const p = this.path;
      this.diff = monaco.editor.createDiffEditor(this.element, { automaticLayout: true, readOnly: true, renderSideBySide: true, minimap: { enabled: false } });
      this.original = monaco.editor.createModel(savedText(p) ?? '', languageOf(p));
      this.diff.setModel({ original: this.original, modified: modelFor(p) });
    }
    initBinary() {
      const p = this.path;
      const bytes = vfs.read(p);
      const mime = MIME[p.split('.').pop().toLowerCase()];
      const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
      this.url = URL.createObjectURL(blob);
      const info = h('div', { textContent: `${p}  ・  ${kb(bytes.length)}` });
      const img = mime ? h('img', { src: this.url, alt: p, onload: (e) => info.append(`  ・  ${e.target.naturalWidth}×${e.target.naturalHeight}`) }) : h('div', { textContent: T.binary });
      const dl = h('button', { className: 'wik-btn', textContent: T.download, onclick: () => { const a = h('a', { href: this.url, download: basename(p) }); a.click(); } });
      this.element.append(h('div', { className: 'wik-preview' }, img, info, dl));
    }
    update({ params }) { if (params.path && params.path !== this.path) { this.setPath(params.path); } }
    focus() { this.editor?.focus(); }
    dispose() {
      this.editor?.dispose(); this.diff?.dispose(); this.original?.dispose();
      if (this.url) URL.revokeObjectURL(this.url);
      state.delete(this.papi?.id);
    }
  }

  class Tab {
    constructor() { this.element = h('div', { className: 'wik-tab' }); }
    init({ api: papi, params }) {
      this.papi = papi;
      this.path = params.path;
      this.kind = params.kind || 'text';
      this.view = params.view;
      this.icon = h('img', { alt: '' });
      this.name = h('span', { className: 'wik-tab-name' });
      this.dir = h('span', { className: 'wik-tab-dir' });
      this.close = h('button', { className: 'wik-tab-close', title: 'Close', onclick: (e) => { e.stopPropagation(); papi.close(); } });
      this.element.append(this.icon, this.name, this.dir, this.close);
      this.element.addEventListener('dblclick', () => pin(papi.id));
      this.element.addEventListener('mousedown', (e) => { if (e.button === 1) { e.preventDefault(); papi.close(); } });
      tabs.add(this);
      this.paint();
    }
    update({ params }) { if (params.path) this.path = params.path; this.paint(); }
    paint() {
      if (this.kind === 'view') {
        const v = views.get(this.view);
        this.name.textContent = v?.title || this.view;
        if (v?.icon) this.icon.src = v.icon; else this.icon.style.display = 'none';
        this.element.title = v?.title || '';
        return;
      }
      const p = state.get(this.papi.id)?.path || this.path;
      const name = basename(p);
      this.name.textContent = this.kind === 'diff' ? T.savedVsCurrent(name) : name;
      // same name open twice → show the folder too
      const twins = [...tabs].filter((t) => t !== this && basename(state.get(t.papi.id)?.path || t.path) === name);
      this.dir.textContent = twins.length ? dirname(p) : '';
      const src = icons?.file(name);
      if (src) this.icon.src = src;
      this.element.title = p;
      this.element.classList.toggle('preview', previewId === this.papi.id);
      this.element.classList.toggle('dirty', this.kind === 'text' && isDirty(p));
    }
    dispose() { tabs.delete(this); }
  }
  const tabs = new Set();
  icons?.ready.then(() => refreshTabs());
  const refreshTabs = () => { for (const t of tabs) t.paint(); };

  const watermark = () => {
    const element = h('div', { className: 'wik-empty' }, h('div', {}, T.empty, h('small', { textContent: T.emptyHint })));
    return { element, init() {} };
  };
  const api = createDockview(container, {
    theme: { ...themeDark, className: `${themeDark.className} wik-dock-theme` },
    createComponent: ({ name }) => (name === 'view' ? new ViewPanel() : new TextPanel(name)),
    createTabComponent: () => new Tab(),
    createWatermarkComponent: watermark,
    disableFloatingGroups: true,
  });

  function pin(id) {
    if (previewId === id) { previewId = null; refreshTabs(); }
  }
  function retarget(panel, path) {
    const s = state.get(panel.id);
    s.path = path;
    s.renderer?.setPath?.(path);
    panel.api.updateParameters({ path });
    if (api.activePanel === panel) onActive?.(path, s.renderer?.editor || null);
    panel.api.setTitle(basename(path));
    refreshTabs();
  }
  /** opens a file in the active group. preview tabs are replaced by the next single click */
  function open(path, { pinned = true, line, column, selectLength = 0, side = false, kind, focus = true } = {}) {
    if (!vfs.isFile(path)) return null;
    kind = kind || (typeof vfs.read(path) === 'string' ? 'text' : 'binary');
    let panel = side ? null : api.panels.find((x) => { const st = state.get(x.id); return st?.path === path && st.kind === kind; });
    const id = panel?.id || `${panelIdFor(path, kind)}:${++seq}`;
    if (panel) {
      panel.api.setActive();
      if (pinned) pin(id);
    } else {
      const prev = !side && previewId && api.getPanel(previewId);
      if (prev && !pinned && kind !== 'diff') {
        // reuse the preview tab
        const old = previewId;
        prev.api.close();
        if (previewId === old) previewId = null;
      }
      const ref = api.activePanel;
      panel = api.addPanel({
        id, component: kind, tabComponent: 'tab', title: basename(path), params: { path, kind },
        position: side && ref ? { referencePanel: ref.id, direction: 'right' } : ref ? { referenceGroup: ref.group } : undefined,
      });
      if (!pinned && kind !== 'diff') previewId = id;
      refreshTabs();
    }
    const r = state.get(id)?.renderer;
    if (r?.editor && line) {
      r.editor.revealLineInCenter(line);
      r.editor.setPosition({ lineNumber: line, column: column || 1 });
      if (selectLength) r.editor.setSelection({ startLineNumber: line, startColumn: column || 1, endLineNumber: line, endColumn: (column || 1) + selectLength });
    }
    if (focus) setTimeout(() => r?.editor?.focus());
    return panel;
  }
  /** opens (or focuses) a view tab. render(element, panelApi) may return a cleanup function */
  function openView({ id, title, icon, render, side = false }) {
    views.set(id, { title, icon, render });
    const existing = api.panels.find((x) => state.get(x.id)?.view === id);
    if (existing) { existing.api.setActive(); return existing; }
    const ref = api.activePanel;
    return api.addPanel({
      id: `view:${id}:${++seq}`, component: 'view', tabComponent: 'tab', title, params: { view: id, kind: 'view' },
      position: side && ref ? { referencePanel: ref.id, direction: 'right' } : ref ? { referenceGroup: ref.group } : undefined,
    });
  }
  const closeView = (id) => { for (const p of [...api.panels]) if (state.get(p.id)?.view === id) p.api.close(); };
  function closePath(path) {
    for (const panel of [...api.panels]) if (state.get(panel.id)?.path === path) panel.api.close();
  }
  api.onDidRemovePanel((panel) => { if (previewId === panel.id) previewId = null; state.delete(panel.id); });
  api.onDidActivePanelChange(({ panel }) => {
    const s = panel && state.get(panel.id);
    onActive?.(s && s.kind !== 'view' ? s.path : null, s?.renderer?.editor || null);
  });
  // "Go to Definition" and friends into another file: open it in a tab (standalone monaco can't by itself)
  const opener = monaco.editor.registerEditorOpener?.({
    openCodeEditor(_source, resource, selectionOrPosition) {
      const p = pathOf(resource);
      if (!vfs.isFile(p) && !models.has(p)) return false;
      const pos = selectionOrPosition && ('startLineNumber' in selectionOrPosition
        ? { line: selectionOrPosition.startLineNumber, column: selectionOrPosition.startColumn }
        : { line: selectionOrPosition.lineNumber, column: selectionOrPosition.column });
      onOpenRequest ? onOpenRequest(p, pos || {}) : open(p, { pinned: true, ...(pos || {}) });
      return true;
    },
  });
  const activeEditor = () => { const p = api.activePanel; return p ? state.get(p.id)?.renderer?.editor || null : null; };
  const activePath = () => { const p = api.activePanel; return p ? state.get(p.id)?.path || null : null; };
  const openPaths = () => [...new Set([...state.values()].filter((s) => s.kind !== 'view').map((s) => s.path))];

  return {
    api, models, modelFor, disposeModel, preload, open, openView, closeView, closePath, activeEditor, activePath, openPaths, refreshTabs, pathOf,
    dispose: () => { opener?.dispose(); api.dispose(); for (const m of models.values()) m.dispose(); models.clear(); },
  };
}
