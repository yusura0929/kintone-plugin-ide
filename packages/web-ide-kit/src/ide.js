// createIDE: puts the pieces together (explorer, editors, terminal, status bar) and returns the API.
import { CSS } from './css.js';
import { messages } from './i18n.js';
import { createIcons } from './icons.js';
import { fetchVerifiedText, assetUrl, setAssetResolver } from './verify.js';
import { installMonacoEnvironment, DEFAULT_COMPILER_OPTIONS, ENV_DTS, compilerOptionsFromJson, stripJsonComments } from './monaco.js';
import { setupLanguages } from './frameworks.js';
import { createEditors } from './editors.js';
import { createExtras } from './languages.js';
import { createTerminal, parseArgs } from './terminal.js';
import { createTree } from './tree.js';
import { createTypeAcquirer } from './types.js';
import { createThemes } from './themes.js';
import { createSearchView } from './search.js';
import { setupTsExtras, applyTextChanges } from './tsextras.js';
import { createProblemsView, createChangesView } from './panels.js';
import { createUI, h, ICONS } from './ui.js';
import { VFS, basename, decode, dirname, join, normalize } from './vfs.js';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const keyLabel = (k) => k.replace('Mod', isMac ? '⌘' : 'Ctrl').replace(/\+/g, isMac ? '' : '+');
function matchKeys(e, spec) {
  if (!spec) return false;
  const parts = spec.split('+');
  const key = parts.pop().toLowerCase();
  const want = { mod: parts.includes('Mod'), shift: parts.includes('Shift'), alt: parts.includes('Alt') };
  const mod = isMac ? e.metaKey : e.ctrlKey;
  const k = e.key.toLowerCase() === ' ' ? 'space' : e.key.toLowerCase();
  return mod === want.mod && e.shiftKey === want.shift && e.altKey === want.alt && (k === key || e.code.toLowerCase() === `key${key}`);
}

/**
 * @param {import('./index.d.ts').IDEOptions} o
 */
export async function createIDE(o = {}) {
  const base = o.base;
  if (o.assetUrl) setAssetResolver(o.assetUrl); // CDN の代わりに手元のファイルを使う(ワーカー・CSS・フォント・テーマ・アイコン)
  const T = messages(o.locale, o.messages);
  const vfs = o.vfs instanceof VFS ? o.vfs : new VFS(o.files || []);
  const isVendor = o.isVendor || (() => false);

  // ---- saved state (for dirty marks) ----
  const saved = new Map();
  let savedDirs = new Set();
  // entries: use these as the saved state instead of the current files (e.g. what someone else saved, to compare against)
  const snapshot = (entries) => {
    saved.clear();
    if (entries) {
      for (const [p, v] of entries) if (!isVendor(p)) saved.set(p, v);
      savedDirs = new Set(vfs.folders().filter((d) => !isVendor(d)));
      return;
    }
    for (const [p, v] of vfs.walk('', (p) => !isVendor(p))) saved.set(p, v);
    savedDirs = new Set(vfs.folders().filter((d) => !isVendor(d)));
  };
  if (o.saved) { for (const [p, v] of o.saved) saved.set(p, v); savedDirs = new Set(vfs.folders()); } else snapshot();
  const same = (a, b) => a === b || (a instanceof Uint8Array && b instanceof Uint8Array && a.length === b.length && a.every((x, i) => x === b[i]));
  const fileState = (p) => (isVendor(p) ? null : !saved.has(p) ? 'added' : same(saved.get(p), vfs.read(p)) ? null : 'modified');
  function dirty() {
    const out = [];
    for (const [p] of vfs.walk('', (p) => !isVendor(p))) if (fileState(p)) out.push(p);
    for (const p of saved.keys()) if (!vfs.isFile(p)) out.push(p);
    for (const d of vfs.folders()) if (!isVendor(d) && !savedDirs.has(d) && !vfs.list(d).length) out.push(d + '/');
    for (const d of savedDirs) if (!vfs.isDir(d)) out.push(d + '/');
    return out;
  }

  // ---- styles ----
  // monaco / xterm / dockview styles (and the icon font: fonts only work when declared in the page itself)
  const cssUrl = base && new URL('./index.css', base).href;
  const integrity = o.integrity || {};
  if (cssUrl && !document.getElementById('wik-css')) {
    const cssHash = integrity.files?.['index.css'];
    if (cssHash) {
      // checked against the hash fixed at build time. url(...) inside are made absolute (fonts are next to the CSS)
      const text = (await fetchVerifiedText(cssUrl, cssHash)).replace(/url\((['"]?)(?!data:|https?:|\/)([^'")]+)\1\)/g, (_, q, u) => `url(${q}${assetUrl(new URL(u, cssUrl).href)}${q})`);
      if (!document.getElementById('wik-css')) document.head.append(h('style', { id: 'wik-css', textContent: text }));
    } else document.head.append(h('link', { id: 'wik-css', rel: 'stylesheet', href: assetUrl(cssUrl) }));
  }
  // shadow: the IDE lives in a shadow root, so the page's CSS can't reach it (and ours stays inside).
  // Off by default: monaco's mouse hover (types, error messages) does not work inside a shadow root.
  const shadow = o.shadow === true && typeof Element.prototype.attachShadow === 'function';
  if (!shadow && !document.getElementById('wik-style')) document.head.append(h('style', { id: 'wik-style', textContent: CSS }));

  // ---- skeleton ----
  const titleEl = h('div', { className: 'wik-title' });
  const actionsEl = h('div', { style: { display: 'flex', gap: '6px' } });
  const bar = h('div', { className: 'wik-bar' }, titleEl, actionsEl);
  const treeHost = h('div', { style: { flex: '1', minHeight: '0', display: 'flex', flexDirection: 'column' } });
  const headButtons = h('div', { style: { display: 'flex' } });
  const explorer = h('div', { className: 'wik-explorer' }, h('div', { className: 'wik-explorer-head' }, h('span', { textContent: o.explorerTitle || T.explorer }), headButtons), treeHost);
  const side = h('div', { style: { position: 'relative', minWidth: '0', borderRight: '1px solid var(--wik-border)' } }, explorer);
  const editorsHost = h('div', { style: { position: 'relative', minWidth: '0', minHeight: '0' } });
  const termHost = h('div', { className: 'wik-term' });
  const termWrap = h('div', { style: { position: 'relative', minHeight: '0', borderTop: '1px solid var(--wik-border)' } }, termHost);
  const sashV = h('div', { style: { cursor: 'col-resize', zIndex: 3, margin: '0 -2px', width: '4px' } });
  const sashH = h('div', { style: { cursor: 'row-resize', zIndex: 3, margin: '-2px 0', height: '4px' } });
  const main = h('div', { className: 'wik-dock', style: { display: 'grid', gridTemplateColumns: 'var(--wik-side-w,260px) 0 1fr', gridTemplateRows: '1fr 0 var(--wik-term-h,220px)' } });
  side.style.gridRow = '1 / 4'; sashV.style.gridRow = '1 / 4'; sashV.style.gridColumn = '2';
  editorsHost.style.gridColumn = '3'; sashH.style.gridColumn = '3'; termWrap.style.gridColumn = '3';
  main.append(side, sashV, editorsHost, sashH, termWrap);
  const statusEl = h('div', { className: 'wik-status' });
  const root = h('div', { className: `wik-root${o.mount ? ' wik-inline' : ''}` }, bar, main, statusEl);
  let host = root;
  if (shadow) {
    host = h('div', { className: 'wik-host', style: o.mount ? { display: 'block', height: '100%' } : { all: 'initial' } });
    const sr = host.attachShadow({ mode: 'open' });
    sr.append(h('style', { textContent: CSS }), ...(cssUrl ? [h('link', { rel: 'stylesheet', href: cssUrl })] : []), root);
  }
  (o.mount || document.body).append(host);
  const prevOverflow = document.body.style.overflow;
  if (!o.mount) document.body.style.overflow = 'hidden';
  const drag = (handle, onMove) => {
    handle.addEventListener('pointerdown', (e) => {
      handle.setPointerCapture(e.pointerId);
      const move = (ev) => onMove(ev, main.getBoundingClientRect());
      const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); };
      handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
    });
  };
  drag(sashV, (e, r) => root.style.setProperty('--wik-side-w', `${Math.min(r.width - 300, Math.max(160, e.clientX - r.left))}px`));
  drag(sashH, (e, r) => root.style.setProperty('--wik-term-h', `${Math.min(r.height - 120, Math.max(60, r.bottom - e.clientY))}px`));
  const ui = createUI(root, T);
  let closed = false;
  let started = false; // the status bar can be drawn

  // ---- terminal (first, so logs have a place) ----
  const term = createTerminal(termHost, { onLink: (p, line, col) => open(normalize(p), { line, column: col }) });
  const log = term.log;

  // ---- one heavy task at a time ----
  let busy = false;
  const actionButtons = [];
  async function run(fn) {
    if (busy) { log.warn(T.busy); return undefined; }
    busy = true;
    for (const b of actionButtons) if (!b.dataset.always) b.disabled = true;
    try { return await fn(); } catch (e) { console.error(e); log.error(e?.message || String(e)); return undefined; } finally {
      busy = false;
      for (const b of actionButtons) b.disabled = false;
    }
  }

  // ---- icons, tree ----
  const icons = createIcons({ cdn: o.cdn?.icons });
  // changed files and the folders that contain them, computed once per change
  let marks = null;
  const getMarks = () => {
    if (marks) return marks;
    const files = new Map(), dirs = new Map();
    for (const [p] of vfs.walk('', (x) => !isVendor(x))) {
      const st = fileState(p);
      if (!st) continue;
      files.set(p, st);
      for (let d = dirname(p); d; d = dirname(d)) { if (st === 'modified') dirs.set(d, 'modified'); else if (!dirs.has(d)) dirs.set(d, 'added'); }
    }
    return (marks = { files, dirs });
  };
  vfs.onChange(() => { marks = null; });
  const decorate = (p, isDir) => {
    if (isVendor(p)) return { className: 'ignored' };
    const st = isDir ? getMarks().dirs.get(p) : getMarks().files.get(p);
    if (!st) return null;
    return isDir ? { className: st, badge: '•' } : { className: st, badge: st === 'added' ? 'U' : 'M', title: `${p} — ${st === 'added' ? 'Untracked' : 'Modified'}` };
  };
  const tree = createTree({
    vfs, container: treeHost, icons, messages: T.tree, decorate,
    readonly: (p) => isVendor(p),
    onOpen: (p, { pinned }) => open(p, { pinned, focus: pinned }),
    onContextMenu: ({ path, dir, x, y }) => contextMenu(path, dir, x, y),
    onDelete: (paths) => removePaths(paths),
    onDropFiles: (dir, files) => run(() => upload(dir, files)),
    onMove: (from, to) => run(() => moveWithImports(from, to)),
  });
  const headBtn = (svg, title, fn) => { const b = h('button', { className: 'wik-icon-btn', title, onclick: fn }); b.innerHTML = svg; return b; };
  headButtons.append(
    headBtn(ICONS.newFile, T.newFile, () => tree.startCreate(selectedDir(), 'file')),
    headBtn(ICONS.newFolder, T.newFolder, () => tree.startCreate(selectedDir(), 'folder')),
    headBtn(ICONS.upload, T.upload, () => pickAndUpload(selectedDir())),
    headBtn(ICONS.collapse, T.collapseAll, () => { for (const d of tree.expandedPaths()) tree.collapse(d); }),
  );
  const selectedDir = () => { const s = tree.selected(); return !s ? '' : vfs.isDir(s) ? s : dirname(s); };

  // rename / move a file or folder, and fix the imports that point at it (TypeScript / JavaScript)
  let tsx = null;
  async function moveWithImports(from, to) {
    const isDir = vfs.isDir(from);
    let edits = [];
    try { edits = tsx ? await tsx.fileRenameEdits(from, to, isDir) : []; } catch { edits = []; }
    vfs.rename(from, to);
    const mapPath = (p) => (p === from ? to : p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
    let n = 0;
    vfs.batch(() => {
      for (const e of edits) {
        const p = mapPath(e.path);
        if (!vfs.isFile(p) || isVendor(p) || !e.changes.length) continue;
        const text = vfs.readText(p);
        const next = applyTextChanges(text, e.changes);
        if (next !== text) { vfs.write(p, next); n++; }
      }
    });
    if (n) log.info(T.importsUpdated(n));
  }

  // ---- monaco ----
  log.info(T.loadingEditor);
  const monaco = installMonacoEnvironment(base, integrity);
  if (shadow) {
    // monaco puts its theme styles (token colors, menu colors) where its first editor lives.
    // An editor made inside our shadow root right away makes that the shadow root.
    const probe = h('div', { style: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', opacity: '0', pointerEvents: 'none' } });
    root.append(probe);
    monaco.editor.create(probe, { value: '', automaticLayout: false, minimap: { enabled: false } });
  }
  const ts = monaco.typescript;
  // compiler options: defaults < createIDE({ typescript: { compilerOptions } }) < tsconfig.json in the project
  const tsconfigJson = () => { try { const t = vfs.readText('tsconfig.json'); return t ? JSON.parse(stripJsonComments(t)) : null; } catch { return null; } };
  let tsconfigText; // undefined: not applied yet
  function applyTsconfig() {
    const text = vfs.readText('tsconfig.json') ?? null;
    if (text === tsconfigText) return;
    tsconfigText = text;
    const json = tsconfigJson();
    if (text && !json) { log.warn('tsconfig.json: JSON として読めませんでした'); return; }
    const options = { ...DEFAULT_COMPILER_OPTIONS, ...o.typescript?.compilerOptions, ...compilerOptionsFromJson(json?.compilerOptions) };
    ts.typescriptDefaults.setCompilerOptions(options);
    ts.javascriptDefaults.setCompilerOptions(options);
  }
  applyTsconfig();
  ts.typescriptDefaults.setEagerModelSync(true);
  const addLib = (content, path) => { ts.typescriptDefaults.addExtraLib(content, path); ts.javascriptDefaults.addExtraLib(content, path); };
  addLib(ENV_DTS + (o.typescript?.env || ''), 'file:///node_modules/@types/web-ide-kit-env/index.d.ts');
  // auto-import completions, Organize Imports, fixing imports on rename (see tsextras.js)
  const uriOfPath = (p) => monaco.Uri.parse(`file:///${p.split('/').map(encodeURIComponent).join('/')}`);
  tsx = setupTsExtras(monaco, { T, uriOf: uriOfPath, pathOf: (u) => decodeURIComponent(u.path.replace(/^\//, '')) });
  // extra declaration files (kintone.d.ts, ...). Kept here too, for the Vue / Svelte worker
  const extraFiles = {};
  const extraLibsReady = Promise.all((o.typescript?.extraLibs || []).map(async (lib) => {
    const p = normalize(lib.path);
    try {
      const text = lib.content ?? (await fetch(lib.url).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }));
      addLib(text, `file:///${p}`);
      extraFiles[p] = text;
    } catch (e) { log.warn(`types: ${lib.url || p} (${e.message})`); }
  }));
  const typer = createTypeAcquirer({ addLib: (c, p) => addLib(c, p), cdn: o.cdn?.types, log: { info: () => {}, warn: (t) => console.warn(t) } });
  // "file:vendor/foo" のようにプロジェクトの中を指す依存は、CDN から型を取らない
  const depsOf = () => { try { const pkg = JSON.parse(vfs.readText('package.json') || '{}'); return Object.fromEntries(Object.entries({ ...pkg.devDependencies, ...pkg.dependencies }).filter(([, r]) => !/^(file|link):/.test(String(r)))); } catch { return {}; } };
  // コードに書いたサブパス("dayjs/plugin/utc" など)の型も取る。パッケージの入口からは辿れないことがある
  const SOURCE = /\.(m|c)?(t|j)sx?$|\.vue$|\.svelte$/;
  const IMPORT_SPEC = /(?:from\s*|import\s*\(\s*|import\s+)['"]([^'".\/][^'"\n]*)['"]/g;
  const acquireSubpaths = (paths) => {
    if (o.typescript?.acquireTypes === false) return;
    const deps = depsOf();
    for (const p of paths) {
      if (!SOURCE.test(p) || isVendor(p) || p.startsWith('node_modules/')) continue;
      const text = vfs.readText(p);
      if (typeof text !== 'string') continue;
      for (const m of text.matchAll(IMPORT_SPEC)) {
        const spec = m[1];
        const name = spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/');
        if (spec !== name && name in deps) typer.acquireSpecifier(spec, deps[name]).catch(() => {});
      }
    }
  };
  const acquireTypes = () => {
    if (o.typescript?.acquireTypes === false) return;
    typer.acquireAll(depsOf()).catch(() => {});
    acquireSubpaths(vfs.paths());
  };
  const extras = createExtras(monaco, o.cdn?.extras, o.prettier, o.importModule, o.formatter);
  // .vue / .svelte (Volar) and .yaml
  const langs = setupLanguages(monaco, { log, yamlSchemas: o.yamlSchemas });
  langs.enableYaml();
  const SVELTE_SHIMS = 'https://cdn.jsdelivr.net/npm/svelte2tsx@0.7.63';
  // what the Volar worker sees: the project's scripts and components, and the Svelte declarations
  const syncUris = () => monaco.editor.getModels().map((m) => m.uri)
    .filter((u) => u.scheme === 'file' && /\.(m|c)?(t|j)sx?$|\.vue$|\.svelte$/.test(u.path) && (!u.path.startsWith('/node_modules/') || u.path.startsWith('/node_modules/@types/web-ide-kit-') || /\/(svelte2tsx|svelte)\/[^/]+\.d\.ts$/.test(u.path)));
  // "^5.0.0" → "5.59.2" (the npm file system of the worker wants exact versions)
  const exact = async (name, range) => {
    if (/^\d+\.\d+\.\d+/.test(range)) return range;
    try { const r = await fetch(`https://data.jsdelivr.com/v1/packages/npm/${name}/resolved?specifier=${encodeURIComponent(range || 'latest')}`); return (await r.json()).version || null; } catch { return null; }
  };
  const addTypesModel = async (url, path) => {
    const uri = monaco.Uri.parse(`file:///${path}`);
    if (monaco.editor.getModel(uri)) return;
    try { const r = await fetch(url); if (r.ok && !monaco.editor.getModel(uri)) monaco.editor.createModel(await r.text(), 'typescript', uri); } catch {}
  };
  let volarStarting = false;
  async function maybeVolar() {
    if (volarStarting || langs.volar) return;
    const has = (re) => vfs.paths('', (p) => !isVendor(p) && re.test(p)).length > 0;
    const vue = has(/\.vue$/), svelte = has(/\.svelte$/);
    if (!vue && !svelte) return;
    let pkg = {};
    try { pkg = JSON.parse(vfs.readText('package.json') || '{}'); } catch {}
    volarStarting = true;
    const ranges = { ...pkg.devDependencies, ...pkg.dependencies };
    const deps = {};
    await Promise.all(Object.entries(ranges).map(async ([n, r]) => { const v = await exact(n, r); if (v) deps[n] = v; }));
    if (svelte) {
      deps.svelte ||= (await exact('svelte', '5')) || '5.0.0';
      await Promise.all([
        addTypesModel(`${SVELTE_SHIMS}/svelte-shims-v4.d.ts`, 'node_modules/svelte2tsx/svelte-shims-v4.d.ts'),
        addTypesModel(`https://cdn.jsdelivr.net/npm/svelte@${deps.svelte}/svelte-html.d.ts`, 'node_modules/svelte/svelte-html.d.ts'),
      ]);
      // the runes ($state, $props, ...) are declared by the svelte package
      const uri = monaco.Uri.parse('file:///node_modules/@types/web-ide-kit-svelte/index.d.ts');
      if (!monaco.editor.getModel(uri)) monaco.editor.createModel('/// <reference types="svelte" />\n', 'typescript', uri);
    }
    await extraLibsReady;
    langs.enableVolar({
      extraFiles,
      compilerOptions: tsconfigJson()?.compilerOptions || {},
      dependencies: { typescript: '5.9.3', '@vue/language-core': '3.3.14', ...deps },
      syncUris,
    });
    volarStarting = false;
  }
  const THEME_KEY = 'web-ide-kit:theme';
  const themes = createThemes({
    monaco, root, cdn: o.cdn?.themes,
    onChange: (t, c) => {
      term.term.options.theme = { background: c.bg, foreground: c.fg, cursor: c.fg, selectionBackground: c.scheme === 'dark' ? '#264f78' : '#add6ff' };
      try { localStorage.setItem(THEME_KEY, t.id); } catch {}
      if (started) updateStatus();
    },
  });
  let savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch {}
  await themes.set(savedTheme || o.theme || 'dark').catch(() => themes.set('dark'));
  const pickTheme = () => ui.quickOpen(themes.list().map((t) => t.label), {
    placeholder: T.themePick, current: themes.current?.label,
    onPick: (label) => themes.set(label).catch((e) => log.error(e.message)),
  });

  let current = null, currentEditor = null;
  const editors = createEditors({
    monaco, vfs, container: editorsHost, icons, T, isVendor,
    isDirty: (p) => getMarks().files.has(p),
    savedText: (p) => { const v = saved.get(p); return typeof v === 'string' ? v : ''; },
    editorOptions: o.editorOptions,
    onOpenRequest: (p, { line, column }) => open(p, { pinned: true, line, column }),
    onActive: (p, ed) => { current = p; currentEditor = ed; if (p && o.followActive !== false) tree.reveal(p, { select: true }); updateStatus(); },
    onEditorCreated: (ed) => {
      extras.enableEmmet();
      // ide actions with keys also work while typing, and show in the F1 palette
      for (const a of actions) addEditorAction(ed, a);
      addEditorMenu(ed);
    },
  });
  editors.preload();
  acquireTypes();
  maybeVolar();

  function open(path, opts = {}) {
    path = normalize(path);
    if (!vfs.isFile(path)) { log.warn(`${path}: not found`); return null; }
    tree.reveal(path);
    return editors.open(path, opts);
  }

  // ---- the editor's right-click menu ----
  function addEditorMenu(ed) {
    const pathOfEd = () => (ed.getModel() ? editors.pathOf(ed.getModel().uri) : null);
    const items = [
      { id: 'comment', label: T.toggleComment, group: '1_modification', order: 9, keys: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Slash], run: () => ed.trigger('menu', 'editor.action.commentLine', null) },
      { id: 'compare', label: T.compare, group: 'z_file', order: 1, run: () => { const p = pathOfEd(); if (p) editors.open(p, { kind: 'diff' }); } },
      { id: 'reveal', label: T.revealInTree, group: 'z_file', order: 2, run: () => { const p = pathOfEd(); if (p) { tree.reveal(p); tree.focus(); } } },
      { id: 'copyPath', label: T.copyPath, group: 'z_file', order: 3, run: () => { const p = pathOfEd(); if (p) navigator.clipboard?.writeText(p); } },
      { id: 'download', label: T.downloadFile, group: 'z_file', order: 4, run: () => { const p = pathOfEd(); if (p) download(p); } },
      { id: 'wrap', label: T.wordWrap, group: 'z_view', order: 1, keys: [monaco.KeyMod.Alt | monaco.KeyCode.KeyZ], run: () => ed.updateOptions({ wordWrap: ed.getOption(monaco.editor.EditorOption.wordWrap) === 'off' ? 'on' : 'off' }) },
      { id: 'theme', label: T.theme, group: 'z_view', order: 2, run: () => pickTheme() },
    ];
    for (const it of items) ed.addAction({ id: `wik.menu.${it.id}`, label: it.label, contextMenuGroupId: it.group, contextMenuOrder: it.order, keybindings: it.keys || [], run: it.run });
  }

  // ---- file operations ----
  function saveAs(bytes, name, type = 'application/octet-stream') {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = h('a', { href: url, download: name });
    root.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  /** a file as it is, a folder as a zip */
  function download(p) {
    p = normalize(p);
    if (vfs.isFile(p)) { const v = vfs.read(p); saveAs(typeof v === 'string' ? new TextEncoder().encode(v) : v, basename(p)); return; }
    if (!vfs.isDir(p) && p) return;
    const sub = new VFS();
    sub.batch(() => {
      for (const d of vfs.folders()) if (!p || d.startsWith(p + '/')) sub.mkdir(p ? d.slice(p.length + 1) : d);
      for (const [f, v] of vfs.walk(p, (x) => !isVendor(x))) sub.write(p ? f.slice(p.length + 1) : f, v);
    });
    saveAs(sub.toZip({ filter: (x) => !isVendor(x) }), `${p ? basename(p) : 'project'}.zip`, 'application/zip');
  }
  async function removePaths(paths) {
    paths = paths.filter((p) => !isVendor(p));
    if (!paths.length) return;
    const count = paths.reduce((n, p) => n + (vfs.isDir(p) ? vfs.paths(p).length || 1 : 1), 0);
    if (!(await ui.confirm(T.deleteTitle(count, basename(paths[0])), paths.join('\n'), { ok: T.deleteOk, danger: true }))) return;
    vfs.batch(() => { for (const p of paths) vfs.remove(p); });
  }
  function pickAndUpload(dir) {
    const input = h('input', { type: 'file', multiple: true });
    input.onchange = () => run(() => upload(dir, [...input.files]));
    input.click();
  }
  async function upload(dir, files) {
    if (!files.length || isVendor(dir || '.')) return;
    const targets = files.map((f) => [join(dir, f.name), f]);
    const exists = targets.filter(([p]) => vfs.has(p)).map(([p]) => p);
    if (exists.length && !(await ui.confirm(T.overwriteTitle, exists.join('\n'), { ok: T.overwrite, danger: true }))) return;
    for (const [p, f] of targets) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const v = /^(image|audio|video|font)\//.test(f.type) || /\.(png|jpe?g|gif|webp|ico|bmp|avif|woff2?|ttf|otf|pdf|zip)$/i.test(p) ? bytes : decode(bytes);
      vfs.write(p, v);
      log.ok(`${p} (${f.size.toLocaleString()} bytes)`);
    }
    if (targets.length === 1) open(targets[0][0]);
  }
  async function format(paths) {
    let n = 0;
    for (const p of paths) {
      const text = vfs.read(p);
      if (typeof text !== 'string' || isVendor(p)) continue;
      try {
        const out = await extras.format(p, text);
        if (out != null && out !== text) { vfs.write(p, out); n++; }
      } catch (e) { log.error(`${p}: ${e.message.split('\n')[0]}`); }
    }
    return n;
  }
  function contextMenu(path, isDir, x, y) {
    const ro = path && isVendor(path);
    const dir = !path ? '' : isDir ? path : dirname(path);
    const items = [
      { label: T.newFile, run: () => tree.startCreate(dir, 'file'), disabled: ro },
      { label: T.newFolder, run: () => tree.startCreate(dir, 'folder'), disabled: ro },
      { label: T.upload, run: () => pickAndUpload(dir), disabled: ro },
    ];
    if (path) {
      items.push('-');
      if (!isDir) items.push({ label: T.openToSide, run: () => editors.open(path, { side: true }) });
      if (!isDir && !ro && typeof vfs.read(path) === 'string') items.push({ label: T.compare, run: () => editors.open(path, { kind: 'diff' }) });
      items.push('-',
        { label: T.rename, keys: 'F2', run: () => tree.startRename(path), disabled: ro },
        { label: T.duplicate, run: () => duplicate(path), disabled: ro },
        { label: T.delete, keys: isMac ? '⌘⌫' : 'Delete', run: () => removePaths([path]), disabled: ro },
        '-',
        { label: isDir ? T.downloadFolder : T.downloadFile, run: () => download(path) },
        { label: T.copyPath, run: () => navigator.clipboard?.writeText(path) });
      if (!isDir && !ro) items.push({ label: T.format, run: () => run(() => format([path])) });
    }
    const more = o.contextMenu?.({ path, dir: isDir, readonly: !!ro, ide }) || [];
    if (more.length) items.push('-', ...more);
    ui.menu(items, x, y);
  }
  function duplicate(p) {
    const isDir = vfs.isDir(p);
    let to;
    for (let i = 1; ; i++) {
      to = isDir ? `${p}-copy${i > 1 ? i : ''}` : p.replace(/(\.[^./]+)?$/, `-copy${i > 1 ? i : ''}$1`);
      if (!vfs.has(to)) break;
    }
    vfs.copy(p, to);
    tree.reveal(to);
    return to;
  }

  // ---- actions (top bar buttons + keys + F1) ----
  const actions = [];
  function addEditorAction(ed, a) {
    if (!a.keys && !a.palette) return;
    const K = monaco.KeyMod, C = monaco.KeyCode;
    const parts = a.keys ? a.keys.split('+') : [];
    const key = parts.pop();
    let kb = 0;
    if (parts.includes('Mod')) kb |= K.CtrlCmd;
    if (parts.includes('Shift')) kb |= K.Shift;
    if (parts.includes('Alt')) kb |= K.Alt;
    const code = key && (C[`Key${key.toUpperCase()}`] ?? C[key] ?? C[`Digit${key}`]);
    ed.addAction({ id: `wik.${a.id}`, label: a.label, keybindings: code != null ? [kb | code] : [], run: () => runAction(a) });
  }
  const runAction = (a) => (a.exclusive === false ? a.run(ide) : run(() => a.run(ide)));
  function addAction(a) {
    actions.push(a);
    if (a.button !== false) {
      const b = h('button', { className: `wik-btn${a.primary ? ' primary' : ''}`, textContent: a.label, title: a.keys ? `${a.title || a.label} (${keyLabel(a.keys)})` : a.title || '', onclick: () => runAction(a) });
      if (a.exclusive === false) b.dataset.always = '1';
      actionButtons.push(b);
      actionsEl.append(b);
      a.element = b;
    }
    if (currentEditor) addEditorAction(currentEditor, a);
  }
  for (const a of o.actions || []) addAction(a);

  // keys work wherever the focus is while the IDE covers the page (inside the IDE when it is mounted in an element)
  const onKey = (e) => {
    if (e.isComposing || closed) return;
    if (o.mount && !e.composedPath().includes(root)) return;
    if (matchKeys(e, 'Mod+Shift+F')) { e.preventDefault(); e.stopPropagation(); search(); return; }
    if (matchKeys(e, 'Mod+Shift+M')) { e.preventDefault(); e.stopPropagation(); showProblems(); return; }
    if (matchKeys(e, 'Mod+Shift+G')) { e.preventDefault(); e.stopPropagation(); showChanges(); return; }
    if (matchKeys(e, 'Mod+P')) { e.preventDefault(); e.stopPropagation(); quickOpen(); return; }
    if (matchKeys(e, 'Mod+`') || (e.ctrlKey && e.code === 'Backquote')) { e.preventDefault(); term.focus(); return; }
    for (const a of actions) {
      if (a.keys && matchKeys(e, a.keys)) { e.preventDefault(); e.stopPropagation(); runAction(a); return; }
    }
  };
  document.addEventListener('keydown', onKey, true);
  // search across files (Ctrl/Cmd+Shift+F)
  const searchView = createSearchView({ vfs, isVendor, open: (p, opts) => open(p, opts), icons, ui, T, log });
  const search = (query) => {
    let sel = query;
    if (sel === undefined) {
      const ed = editors.activeEditor?.(), sl = ed?.getSelection?.();
      if (ed?.getModel() && sl && !sl.isEmpty()) sel = ed.getModel().getValueInRange(sl);
    }
    if (sel && !sel.includes('\n')) searchView.setQuery(sel);
    editors.openView({ id: 'search', title: T.search, render: (el) => searchView.render(el) });
  };
  // problems (Ctrl/Cmd+Shift+M) and changes (Ctrl/Cmd+Shift+G)
  const problemsView = createProblemsView({ monaco, vfs, isVendor, pathOf: editors.pathOf, open: (p, opts) => open(p, opts), icons, T });
  const changesView = createChangesView({ vfs, dirty, savedOf: (p) => saved.get(p), open: (p, opts) => (opts.kind === 'diff' ? editors.open(p, opts) : open(p, opts)), icons, ui, T, log });
  const showProblems = () => editors.openView({ id: 'problems', title: T.problems, render: (el) => problemsView.render(el) });
  const showChanges = () => editors.openView({ id: 'changes', title: T.changes, render: (el) => changesView.render(el) });
  const quickOpen = () => ui.quickOpen(vfs.paths('', (p) => !isVendor(p)).sort(), { iconOf: (p) => icons.file(basename(p)), onPick: (p) => open(p) });

  // ---- commands ----
  const commands = new Map();
  const register = (name, def) => { commands.set(name, typeof def === 'function' ? { run: def } : def); };
  async function exec(line) {
    const { args, flags, all } = parseArgs(line);
    if (!args.length) return;
    const [name, ...rest] = args;
    const cmd = commands.get(name);
    if (!cmd) { log.error(T.unknownCommand(name)); return; }
    return cmd.exclusive === false ? cmd.run(rest, { flags, all, line, ide }) : run(() => cmd.run(rest, { flags, all, line, ide }));
  }
  const p0 = (a) => normalize(a || '');
  register('help', { exclusive: false, help: 'list commands', run: () => {
    for (const [n, c] of [...commands].sort()) log.plain(`  \x1b[36m${(c.usage || n).padEnd(36)}\x1b[0m ${c.help || ''}`);
  } });
  register('clear', { exclusive: false, help: 'clear the terminal', run: () => term.clear() });
  register('ls', { exclusive: false, usage: 'ls [dir]', help: 'list a folder', run: ([d]) => {
    for (const c of vfs.list(p0(d))) log.plain(c.dir ? `\x1b[34m${c.name}/\x1b[0m` : c.name);
  } });
  register('cat', { exclusive: false, usage: 'cat <file>', help: 'print a file', run: ([f]) => { const t = vfs.read(p0(f)); if (t == null) throw new Error(`${f}: not found`); log.plain(typeof t === 'string' ? t : `(binary, ${t.length} bytes)`); } });
  register('search', { exclusive: false, usage: 'search [text]', help: 'search (and replace) across files (Ctrl/Cmd+Shift+F)', run: (args) => search(args.length ? args.join(' ') : undefined) });
  register('open', { exclusive: false, usage: 'open <file>', help: 'open a file (Ctrl/Cmd+P to search)', run: ([f]) => (f ? open(p0(f)) : quickOpen()) });
  register('touch', { exclusive: false, usage: 'touch <file>', help: 'create a file', run: ([f]) => { const p = p0(f); if (!p) throw new Error('touch <file>'); if (!vfs.has(p)) vfs.write(p, ''); open(p); } });
  register('mkdir', { exclusive: false, usage: 'mkdir <dir>', help: 'create a folder', run: ([d]) => { const p = p0(d); if (!p) throw new Error('mkdir <dir>'); vfs.mkdir(p); tree.reveal(p); } });
  register('rm', { usage: 'rm <path>...', help: 'delete files or folders', run: (ps) => removePaths(ps.map(p0)) });
  register('mv', { exclusive: false, usage: 'mv <from> <to>', help: 'move or rename (imports that point at it are fixed)', run: async ([a, b]) => { if (!a || !b) throw new Error('mv <from> <to>'); let to = p0(b); if (vfs.isDir(to)) to = join(to, basename(p0(a))); await moveWithImports(p0(a), to); tree.reveal(to); } });
  register('cp', { exclusive: false, usage: 'cp <from> <to>', help: 'copy', run: ([a, b]) => { if (!a || !b) throw new Error('cp <from> <to>'); vfs.copy(p0(a), p0(b)); tree.reveal(p0(b)); } });
  register('grep', { exclusive: false, usage: 'grep <text|/regex/> [--all]', help: 'search file contents', run: (rest, { flags }) => {
    const pattern = rest.join(' ');
    if (!pattern) throw new Error('grep <text|/regex/>');
    const re = /^\/.+\/[gimsuy]*$/.test(pattern)
      ? new RegExp(pattern.slice(1, pattern.lastIndexOf('/')), pattern.slice(pattern.lastIndexOf('/') + 1).replace('g', '') + 'g')
      : new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let n = 0;
    for (const [p, text] of [...vfs.walk('', (p) => flags.includes('--all') || !isVendor(p))].sort()) {
      if (typeof text !== 'string') continue;
      text.split('\n').forEach((line, i) => { for (const m of line.matchAll(re)) if (n++ < 300) log.plain(`${p}:${i + 1}:${m.index + 1}  ${line.trim().slice(0, 140)}`); });
    }
    log.info(n ? `${n} matches${n > 300 ? ' (first 300 shown)' : ''}` : 'no matches');
  } });
  register('format', { usage: 'format [path]', help: 'format with Prettier (Alt+Shift+F in the editor)', run: async ([p]) => {
    const n = await format(p ? [p0(p)] : vfs.paths('', (x) => !isVendor(x)));
    log.ok(`formatted ${n} file(s)`);
  } });
  register('theme', { exclusive: false, usage: 'theme [name]', help: 'pick a color theme', run: (a) => (a.length ? themes.set(a.join(' ')) : pickTheme()) });
  register('download', { exclusive: false, usage: 'download [path]', help: 'download a file (a folder as zip)', run: ([p]) => download(p0(p || current || '')) });
  register('problems', { exclusive: false, help: 'list every error and warning (Ctrl/Cmd+Shift+M)', run: () => showProblems() });
  register('changes', { exclusive: false, help: 'what differs from the saved state; compare or revert (Ctrl/Cmd+Shift+G)', run: () => showChanges() });
  register('diff', { exclusive: false, usage: 'diff [file]', help: 'compare with the saved version', run: ([p]) => { const f = p ? p0(p) : current; if (f) editors.open(f, { kind: 'diff' }); } });
  for (const [n, c] of Object.entries(o.commands || {})) register(n, c);

  // ---- status bar ----
  let problems = { errors: 0, warnings: 0 };
  const countProblems = () => {
    const ms = monaco.editor.getModelMarkers({}).filter((m) => { const p = editors.pathOf(m.resource); return vfs.isFile(p) && !isVendor(p); });
    problems = { errors: ms.filter((m) => m.severity >= 8).length, warnings: ms.filter((m) => m.severity === 4).length, markers: ms.filter((m) => m.severity >= 4) };
    updateStatus();
  };
  let markerTimer;
  monaco.editor.onDidChangeMarkers(() => { clearTimeout(markerTimer); markerTimer = setTimeout(countProblems, 200); });
  function updateStatus() {
    const n = dirty().length;
    const t = typeof o.title === 'function' ? o.title(ide) : o.title || '';
    titleEl.replaceChildren(t, n ? h('small', { textContent: `● ${n}` }) : '');
    const pos = currentEditor?.getPosition();
    const probBtn = h('button', { title: `${T.problems} (Ctrl/Cmd+Shift+M)`, textContent: `⊗ ${problems.errors}  ⚠ ${problems.warnings}`, onclick: () => showProblems() });
    const changesBtn = n ? h('button', { title: `${T.changes} (Ctrl/Cmd+Shift+G)`, textContent: `● ${T.changesCount(n)}`, onclick: () => showChanges() }) : '';
    const extra = o.status?.(ide) || [];
    statusEl.replaceChildren(
      probBtn,
      changesBtn,
      h('span', { textContent: current || '' }),
      h('span', { className: 'sp' }),
      ...extra.map((x) => (typeof x === 'string' ? h('span', { textContent: x }) : x)),
      h('button', { title: T.theme, textContent: `◐ ${themes?.current?.label || ''}`, onclick: () => pickTheme() }),
      pos ? h('span', { textContent: `Ln ${pos.lineNumber}, Col ${pos.column}` }) : '',
    );
  }
  function printProblems() {
    countProblems();
    for (const m of problems.markers || []) (m.severity >= 8 ? log.error : log.warn)(`${editors.pathOf(m.resource)}:${m.startLineNumber}:${m.startColumn} ${m.message.split('\n')[0]}`);
    if (!problems.markers?.length) log.ok('no problems');
  }
  /** waits until the TypeScript worker has stopped updating markers, then counts */
  async function typecheck({ quiet = false, first = false } = {}) {
    editors.preload();
    await new Promise((resolve) => {
      const quietMs = first ? 1500 : 700;
      let t = setTimeout(done, quietMs);
      const sub = monaco.editor.onDidChangeMarkers(() => { clearTimeout(t); t = setTimeout(done, quietMs); });
      const hard = setTimeout(done, first ? 15000 : 6000);
      function done() { clearTimeout(t); clearTimeout(hard); sub.dispose(); resolve(); }
    });
    countProblems();
    if (!quiet || problems.errors) printProblems();
    return problems.errors;
  }

  // ---- follow the VFS ----
  let refreshTimer;
  vfs.onChange((changes) => {
    if (changes.some((c) => c.path === 'package.json')) acquireTypes();
    else acquireSubpaths(changes.filter((c) => c.type !== 'delete').map((c) => c.path));
    if (changes.some((c) => c.path === 'tsconfig.json')) applyTsconfig();
    if (!langs.volar && changes.some((c) => c.type === 'add' && /\.(vue|svelte)$/.test(c.path))) maybeVolar();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => { tree.refresh(); editors.refreshTabs(); updateStatus(); o.onChange?.(ide, changes); }, 60);
  });

  // ---- close ----
  async function close({ force = false } = {}) {
    if (closed) return true;
    if (!force && o.beforeClose && (await o.beforeClose(ide)) === false) return false;
    closed = true;
    ui.closeMenu();
    document.removeEventListener('keydown', onKey, true);
    term.dispose(); editors.dispose(); tree.dispose();
    host.remove();
    if (!o.mount) document.body.style.overflow = prevOverflow;
    o.onClose?.(ide);
    return true;
  }

  const ide = {
    vfs, monaco, root, log, ui, tree, editors, terminal: term, icons, typer, themes,
    open, run, close, dirty, typecheck, format, upload, duplicate, quickOpen, search, showProblems, showChanges, download, pickTheme,
    openView: (v) => editors.openView(v), closeView: (id) => editors.closeView(id),
    markSaved: (entries) => { snapshot(entries); marks = null; tree.refresh(); editors.refreshTabs(); updateStatus(); },
    savedText: (p) => saved.get(p),
    fileState,
    commands: { register, exec, list: () => [...commands.keys()] },
    addAction,
    refresh: () => { tree.refresh(); editors.refreshTabs(); updateStatus(); },
    get current() { return current; },
    get editor() { return currentEditor; },
    get problems() { return problems; },
    get busy() { return busy; },
  };
  started = true;
  updateStatus();
  term.repl(exec);
  if (o.open) open(o.open);
  return ide;
}
