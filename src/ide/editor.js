// エディタ(modern-monaco)・差分・型チェック・整形
import { CONFIG } from '../config.js';
import { loadMonaco, loadPrettier } from '../deps.js';
import { el } from '../util/dom.js';
import { ext, langOf, normalize, isVendor } from '../util/path.js';
import { isBinary, kb, toBytes, b64 } from '../util/bytes.js';
import { downloadBlob } from '../util/dom.js';
import { workspaceFS } from './workspace-fs.js';

export async function setupEditor(ctx) {
  const { log, ui } = ctx;
  const { files, saved } = ctx.state;
  log.info('エディタを読み込んでいます...');
  // 言語サービスが読むファイルシステムを、このレコードのファイルにつなぐ
  workspaceFS.attach(files, ctx.state.dirs, (p) => { if (!ctx.tree.getItem(p)) ctx.tree.add(p); ctx.refreshStatus(); });
  const monaco = await loadMonaco();
  const editor = monaco.editor.create(ui.editorEl, {
    automaticLayout: true, fontSize: 13, minimap: { enabled: false }, tabSize: 2,
    scrollBeyondLastLine: false, theme: CONFIG.THEME, stickyScroll: { enabled: true },
  });
  editor.setModel(null);
  const models = new Map();
  ctx.current = null;
  const badge = el('div', { className: 'kpi-readonly', textContent: '読み取り専用(npm が置いたファイル)' });

  const K = monaco.KeyMod, C = monaco.KeyCode;
  editor.addCommand(K.CtrlCmd | C.KeyS, () => ctx.run(ctx.save));
  editor.addCommand(K.CtrlCmd | C.Enter, () => ctx.run(ctx.buildAndInstall));
  editor.addCommand(K.CtrlCmd | C.KeyB, () => ctx.run(() => ctx.buildOnly()));
  editor.addCommand(K.CtrlCmd | K.Shift | C.KeyF, () => { ctx.term.focus(); ctx.rl.print?.('grep '); });
  editor.addCommand(K.Alt | K.Shift | C.KeyF, () => ctx.current && ctx.run(() => formatFiles([ctx.current])));
  editor.addCommand(K.CtrlCmd | C.KeyP, () => ctx.tree.openSearch?.(''));

  function modelFor(p) {
    if (!models.has(p)) {
      const uri = monaco.Uri.parse(`file:///${p}`);
      monaco.editor.getModel(uri)?.dispose(); // 前に開いた IDE の残り
      const m = monaco.editor.createModel(files.get(p), langOf(p), uri);
      if (!isVendor(p)) m.onDidChangeContent(() => { files.set(p, m.getValue()); ctx.refreshStatus(); });
      models.set(p, m);
    }
    return models.get(p);
  }
  const disposeModel = (p) => { models.get(p)?.dispose(); models.delete(p); };
  // TypeScript の補完と型チェックがファイルをまたいで効くように、ts/js は先にモデルを作っておく
  const preloadModels = () => { for (const p of files.keys()) if (!isVendor(p) && /\.(m?tsx?|m?jsx?)$/.test(p) && !isBinary(files.get(p))) modelFor(p); };

  // ---- バイナリ(画像など)はプレビュー ----
  let preview = null;
  const closePreview = () => { preview?.remove(); preview = null; };
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', bmp: 'image/bmp', avif: 'image/avif' };
  function showBinary(p) {
    closeDiff(); closePreview();
    const bytes = toBytes(files.get(p));
    const mime = MIME[ext(p)];
    const dl = el('button', { className: 'kpi-btn', textContent: 'ダウンロード' });
    dl.onclick = () => downloadBlob(bytes, p.split('/').pop(), mime || 'application/octet-stream');
    preview = el('div', { className: 'kpi-preview' },
      mime ? el('img', { src: `data:${mime};base64,${b64(bytes)}`, alt: p }) : el('div', { textContent: 'バイナリファイル' }),
      el('div', {}, `${p}  ・  ${kb(bytes.length)}`), dl);
    if (mime) preview.querySelector('img').onload = (e) => { preview?.children[1].append(`  ・  ${e.target.naturalWidth}×${e.target.naturalHeight}`); };
    ui.editorEl.querySelector('.kpi-empty')?.remove();
    ui.editorEl.append(preview);
    ctx.current = p;
    badge.remove();
    ctx.updateStatus();
  }

  function openFile(p, line, column) {
    if (!files.has(p)) { log.warn(`${p} はありません`); return; }
    if (isBinary(files.get(p))) { showBinary(p); return; }
    closeDiff(); closePreview();
    ui.editorEl.querySelector('.kpi-empty')?.remove();
    ctx.current = p;
    const ro = isVendor(p);
    editor.updateOptions({ readOnly: ro });
    if (ro) ui.editorEl.append(badge); else badge.remove();
    editor.setModel(modelFor(p));
    if (line) { editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: column || 1 }); }
    editor.focus();
    ctx.updateStatus();
  }
  function closeEditor() { closePreview(); ctx.current = null; editor.setModel(null); badge.remove(); ctx.updateStatus(); }

  // ---- 差分 ----
  let diffEditor = null;
  function closeDiff() {
    if (!diffEditor) return;
    diffEditor.dispose(); diffEditor = null;
    ui.editorEl.querySelector('.kpi-diff')?.remove();
    for (const c of ui.editorEl.children) c.style.display = '';
  }
  function showDiff(p = ctx.current) {
    if (!p || !files.has(p)) { log.warn('比べるファイルを選んでください'); return; }
    closeDiff();
    const host = el('div', { className: 'kpi-diff', style: 'position:absolute;inset:0' });
    for (const c of ui.editorEl.children) c.style.display = 'none';
    ui.editorEl.append(host);
    diffEditor = monaco.editor.createDiffEditor(host, { automaticLayout: true, readOnly: true, renderSideBySide: true, theme: CONFIG.THEME });
    diffEditor.setModel({
      original: monaco.editor.createModel(saved.get(p) ?? '', langOf(p)),
      modified: monaco.editor.createModel(files.get(p), langOf(p)),
    });
    log.info(`${p}: 左が保存済み、右が今の内容です(閉じるには diff off か、ファイルを開き直す)`);
  }

  // ---- 型チェック(エディタの TypeScript の結果を使う) ----
  // 言語サービスは非同期に結果を出すので、マーカーの更新が 700ms 止まるまで待つ(最初は型の取得で時間がかかる)
  let firstCheck = true;
  function markersSettled() {
    const max = firstCheck ? 15000 : 5000, quiet = firstCheck ? 1500 : 700;
    firstCheck = false;
    return new Promise((resolve) => {
      let t = setTimeout(done, quiet);
      const sub = monaco.editor.onDidChangeMarkers(() => { clearTimeout(t); t = setTimeout(done, quiet); });
      const hard = setTimeout(done, max);
      function done() { clearTimeout(t); clearTimeout(hard); sub.dispose(); resolve(); }
    });
  }
  async function typecheck({ quiet = false } = {}) {
    preloadModels();
    workspaceFS.sync(); // import map などを今の内容にしてから
    await markersSettled();
    const markers = monaco.editor.getModelMarkers({}).filter((m) => { const p = normalize(m.resource.path); return models.has(p) && !isVendor(p); });
    const errs = markers.filter((m) => m.severity >= 8);
    const warns = markers.filter((m) => m.severity === 4);
    ctx.problems = { errors: errs.length, warnings: warns.length };
    ctx.updateStatus();
    if (!quiet || errs.length) {
      for (const m of [...errs, ...warns]) (m.severity >= 8 ? log.error : log.warn)(`${normalize(m.resource.path)}:${m.startLineNumber}:${m.startColumn} ${m.message.split('\n')[0]}`);
      if (!markers.length) log.ok('型チェック: 問題なし');
    }
    return errs.length;
  }

  // ---- 整形 ----
  const PARSERS = { ts: 'typescript', tsx: 'typescript', mts: 'typescript', js: 'babel', jsx: 'babel', mjs: 'babel', json: 'json', css: 'css', html: 'html', md: 'markdown', vue: 'vue', scss: 'scss', less: 'less', yaml: 'yaml', yml: 'yaml' };
  async function formatFiles(paths) {
    const { prettier, plugins } = await loadPrettier();
    let n = 0;
    for (const p of paths) {
      const parser = PARSERS[ext(p)];
      if (!parser || isVendor(p) || isBinary(files.get(p))) continue;
      const out = await prettier.format(files.get(p), { parser, plugins, singleQuote: true, printWidth: 100 });
      if (out !== files.get(p)) { ctx.addFiles([[p, out]]); n++; }
    }
    log.ok(`整形しました(${n} ファイルを変更)`);
  }

  const disposeEditor = () => { closeDiff(); editor.dispose(); for (const m of models.values()) m.dispose(); };
  Object.assign(ctx, {
    monaco, editor, models, modelFor, disposeModel, preloadModels, openFile, closeEditor,
    showDiff, closeDiff, isDiffOpen: () => !!diffEditor, typecheck, formatFiles, disposeEditor,
  });
}
