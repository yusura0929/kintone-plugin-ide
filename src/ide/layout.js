// 画面の骨組み・大きさの調整・状態バー・処理の直列化
import { canInstall } from '../kintone/api.js';
import { el, downloadBlob } from '../util/dom.js';
import { saveSettings } from '../util/settings.js';
import { CSS, DIALOG_CSS } from './css.js';

export function setupLayout(ctx) {
  const { log, settings, recordId } = ctx;
  if (!document.getElementById('kpi-style')) document.head.append(el('style', { id: 'kpi-style', textContent: CSS + DIALOG_CSS }));

  const btn = (label, title, onClick, cls = '') => { const b = el('button', { className: `kpi-btn ${cls}`, textContent: label, title }); b.onclick = onClick; return b; };
  const sideBtn = (label, title, fn) => { const b = el('button', { textContent: label, title }); b.onclick = fn; return b; };
  const titleEl = el('div', { className: 'kpi-title' });
  const editorEl = el('div', { className: 'kpi-editor' }, el('div', { className: 'kpi-empty', innerHTML: '左のファイルを選んでください<br><small>zip をここにドロップすると取り込めます</small>' }));
  const treeEl = el('div', { className: 'kpi-tree' });
  const side = el('div', { className: 'kpi-side' },
    el('div', { className: 'kpi-side-head' }, el('span', { textContent: 'エクスプローラー' }),
      sideBtn('＋', '新しいファイル', () => ctx.newFile('')),
      sideBtn('⊞', '新しいフォルダ', () => ctx.newFolder('')),
      sideBtn('⤒', 'ファイルをアップロード(画像など)', () => ctx.uploadFiles('')),
      sideBtn('⇩', 'zip を取り込む', () => run(ctx.importZip)),
      sideBtn('⇧', 'ソースを zip で書き出す', () => run(ctx.exportZip))),
    treeEl);
  const split = el('div', { className: 'kpi-split' });
  const termEl = el('div', { className: 'kpi-term' });
  const termSplit = el('div', { className: 'kpi-term-split' });
  const termWrap = el('div', { className: 'kpi-term-wrap' }, termSplit, termEl);
  const statusEl = el('div', { className: 'kpi-status' });
  const buttons = {
    save: btn('保存', 'Ctrl/Cmd+S', () => run(ctx.save)),
    build: btn('ビルド', 'Ctrl/Cmd+B', () => run(() => ctx.buildOnly())),
    zip: btn('ダウンロード', 'プラグインの zip をダウンロード', () => run(async () => { const r = await ctx.buildAndPack(); downloadBlob(r.plugin, r.zipName); })),
    install: btn('インストール', 'Ctrl/Cmd+Enter: 保存 → ビルド → パッケージ → インストール → テスト用アプリに反映', () => run(ctx.buildAndInstall), 'primary'),
    close: btn('閉じる', 'Esc', () => ctx.close()),
  };
  if (!canInstall()) buttons.install.style.display = 'none';
  const root = el('div', { className: 'kpi-root' },
    el('div', { className: 'kpi-bar' }, titleEl, ...Object.values(buttons)),
    side, split, editorEl, termWrap, statusEl);
  document.body.append(root);
  document.body.style.overflow = 'hidden';

  const drag = (handle, onMove) => {
    handle.onpointerdown = (e) => {
      handle.setPointerCapture(e.pointerId); handle.classList.add('on');
      handle.onpointermove = (ev) => onMove(ev);
      handle.onpointerup = () => { handle.onpointermove = null; handle.classList.remove('on'); };
    };
  };
  drag(split, (ev) => root.style.setProperty('--kpi-side', `${Math.min(600, Math.max(140, ev.clientX))}px`));
  drag(termSplit, (ev) => root.style.setProperty('--kpi-term', `${Math.min(innerHeight - 200, Math.max(80, innerHeight - 24 - ev.clientY))}px`));

  // ---- 状態バー ----
  const toggle = (key, label) => {
    const b = el('button', { textContent: `${label}: ${settings[key] ? 'ON' : 'OFF'}`, title: `クリックで切り替え(${key})` });
    b.onclick = () => { settings[key] = !settings[key]; saveSettings(settings); updateStatus(); };
    return b;
  };
  function updateStatus() {
    const m = ctx.manifestInfo();
    const n = ctx.state.dirty().length;
    titleEl.replaceChildren(m ? `${m.name} v${m.version}` : '(manifest.json なし)', el('small', { textContent: `レコード ${recordId}${n ? ` ・ 未保存 ${n}` : ''}` }));
    const testApp = ctx.testApp();
    const pid = ctx.pluginIdValue();
    const probBtn = el('button', { textContent: `⨂ ${ctx.problems.errors}  ⚠ ${ctx.problems.warnings}`, title: '型チェックの結果(クリックで一覧)' });
    probBtn.onclick = () => run(() => ctx.command('check'));
    statusEl.replaceChildren(
      el('span', {}, ctx.current || ''),
      probBtn,
      el('span', { className: 'sp' }),
      toggle('prod', '本番ビルド'), toggle('typecheck', '型チェック'), toggle('format', '保存時に整形'), toggle('watch', '保存でインストール'),
      el('span', {}, 'テスト用アプリ: ', el('b', { textContent: testApp ? `#${testApp}` : '未設定' })),
      el('span', {}, 'ID: ', el('b', { textContent: pid ? pid.slice(0, 8) + '…' : '未作成' })),
    );
  }

  // ---- 重い処理を1つずつ ----
  let busy = false;
  async function run(fn) {
    if (busy) { log.warn('ほかの処理が終わるまで待ってください'); return; }
    busy = true;
    Object.values(buttons).forEach((b) => { b.disabled = b !== buttons.close; });
    try { await fn(); } catch (e) { console.error(e); log.error(e.message || String(e)); }
    finally { busy = false; Object.values(buttons).forEach((b) => { b.disabled = false; }); }
  }

  ctx.ui = { root, editorEl, treeEl, termEl, statusEl, buttons };
  Object.assign(ctx, { run, updateStatus });
}
