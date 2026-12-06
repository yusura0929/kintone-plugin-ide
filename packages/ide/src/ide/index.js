// IDE を組み立てる。画面(ツリー・エディタ・ターミナル)は web-ide-kit。
// ここでは kintone のレコードとのやりとり(読み込み・保存・パッケージ・インストール)をつなぐ。
import { CONFIG, F, NODE_MODULES } from '../config.js';
import KINTONE_EXTRA_DTS from '../kintone/extra.d.ts';
import KINTONE_EVENTS_DTS from '../kintone/events.d.ts';
import { loadKit, kitBase, loadKintoneDts, cleanupCaches } from '../deps.js';
import { assetBlobUrl, assetsInfo } from '../assets.js';
import { api, canInstall } from '../kintone/api.js';
import { loadSettings, saveSettings } from '../util/settings.js';
import { downloadBlob } from '../util/dom.js';
import { isVendor, dirname } from '../util/path.js';
import { createState, readSources, toVfs } from './state.js';
import { setupRecord } from './record.js';
import { registerSnippets } from './snippets.js';
import { setupBridge } from '../bridge/host.js';
import { createLock, LOCK_FILE } from '../lock/lock.js';
import { setLock, getSandbox, warmSandbox } from '../sandbox/host.js';
import { setupSave } from './actions/save.js';
import { setupRelease } from './actions/release.js';
import { setupZip } from './actions/zip.js';
import { setupNpm } from './actions/npm.js';
import { setupMisc } from './actions/misc.js';
import { commandsFor } from './commands.js';
import { setupPluginViews } from '../plugin/views.js';
import { scaffold } from '../plugin/scaffold.js';
import { letterIcon } from '../plugin/icon.js';

let opened = null;

export function openIDE() {
  opened ??= start().catch((e) => { opened = null; throw e; });
  return opened;
}

async function start() {
  const t0 = performance.now();
  const appId = kintone.app.getId();
  const recordId = kintone.app.record.getId();
  // 画面と kintone の型を、ハッシュを照合してから読む
  const [{ createIDE, VFS }, kintoneDts] = await Promise.all([loadKit(), loadKintoneDts()]);
  const ctx = {
    appId, recordId,
    draftKey: `kintone-plugin-ide:draft:${location.host}:${appId}:${recordId}`,
    settings: loadSettings(),
    savedOnce: false,
    log: Object.fromEntries(['info', 'ok', 'warn', 'error', 'plain'].map((k) => [k, (t) => console.log(`[IDE ${k}]`, t)])),
  };
  ctx.loadRecord = async () => (await api('/k/v1/record.json', 'GET', { app: appId, id: recordId })).record;
  ctx.record = await ctx.loadRecord();
  const sources = await readSources(ctx.record);
  const vfs = new VFS();
  vfs.batch(() => {
    for (const d of sources.dirs) vfs.mkdir(d);
    for (const [p, t] of sources.files) vfs.write(p, toVfs(t));
  });
  const val = (code) => ctx.record[code]?.value;
  // プラグインかカスタマイズか(レコードのラジオボタン。フィールドが無ければプラグイン)
  const kind = val(F.kind) === CONFIG.KIND.customize ? 'customize' : 'plugin';
  ctx.kind = () => kind;
  ctx.targetApp = () => Number(val(F.targetApp)) || 0;
  ctx.pluginIdValue = () => val(F.id) || '';
  ctx.manifestInfo = () => { try { const m = JSON.parse(vfs.readText('manifest.json')); return { name: m.name.ja || m.name.en, version: m.version }; } catch { return null; } };
  // プロジェクト名(レコードのフィールド)。ファイル名にも使う
  ctx.projectName = () => (val(F.name) || '').trim() || ctx.manifestInfo()?.name || (kind === 'plugin' ? 'plugin' : 'customize');
  const KIND_LABEL = kind === 'plugin' ? 'プラグイン' : 'カスタマイズ';

  const { settings } = ctx;
  const toggle = (key, label) => {
    const b = document.createElement('button');
    b.textContent = `${label}: ${settings[key] ? 'ON' : 'OFF'}`;
    b.title = `クリックで切り替え(set ${key} on/off)`;
    b.onclick = () => { settings[key] = !settings[key]; saveSettings(settings); ctx.updateStatus(); };
    return b;
  };
  const vendorPkg = (path) => {
    const rest = path.slice(NODE_MODULES.length).split('/');
    return rest[0] && (rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0]);
  };

  const ide = await createIDE({
    vfs,
    base: kitBase(),
    // アセットを使う設定なら、ワーカー・CSS・フォント・テーマ・アイコンもそこから
    assetUrl: (u) => assetBlobUrl(u),
    // 整形は sandbox の中の Prettier で(画面の側では外のコードを動かさない)
    formatter: async (text, options) => (await getSandbox({ log: ctx.log })).call('format', { text, options }),
    locale: 'ja',
    isVendor,
    title: () => {
      const m = kind === 'plugin' ? ctx.manifestInfo() : null;
      return `${ctx.projectName()}${m ? ` v${m.version}` : ''}  ・  ${KIND_LABEL}  ・  レコード ${recordId}`;
    },
    typescript: {
      // kintone の型(@kintone/dts-gen)
      extraLibs: [
        // events.on だけは events.d.ts の型(イベント名の補完・event の型)にするので、元の宣言を外す
        { content: kintoneDts.replace(/\n\s*function on\(event: string \| string\[\], handler: \(event: any\) => any\): void;/, ''), path: 'node_modules/@types/kintone/index.d.ts' },
        { content: KINTONE_EVENTS_DTS, path: 'node_modules/@types/kintone/events.d.ts' },
        // dts-gen にまだ無い新しい API
        { content: KINTONE_EXTRA_DTS, path: 'node_modules/@types/kintone/extra.d.ts' },
      ],
    },
    actions: [
      { id: 'settings', label: `${KIND_LABEL}の設定`, exclusive: false, run: () => ctx.openSettings() },
      { id: 'save', label: '保存', keys: 'Mod+S', run: () => ctx.save() },
      { id: 'build', label: 'ビルド', keys: 'Mod+B', run: () => ctx.buildOnly() },
      { id: 'download', label: 'ダウンロード', title: kind === 'plugin' ? 'プラグインの zip をダウンロード' : 'JS / CSS をまとめた zip をダウンロード', run: async () => { const r = await ctx.downloadable(); downloadBlob(r.bytes, r.name); } },
      ...(canInstall() ? [{
        id: 'install', label: kind === 'plugin' ? 'インストール' : 'アプリに反映', keys: 'Mod+Enter', primary: true,
        title: kind === 'plugin' ? '保存 → ビルド → パッケージ → インストール → 反映先のアプリに追加' : '保存 → ビルド → 反映先のアプリの JS / CSS カスタマイズに入れる',
        run: () => ctx.buildAndInstall(),
      }] : []),
      { id: 'close', label: '閉じる', exclusive: false, run: () => ide.close() },
    ],
    status: () => {
      const app = ctx.targetApp();
      const pid = ctx.pluginIdValue();
      const b = (t) => { const e = document.createElement('b'); e.textContent = t; return e; };
      const span = (...c) => { const e = document.createElement('span'); e.append(...c); return e; };
      return [
        span(b(KIND_LABEL)),
        toggle('prod', '本番ビルド'), toggle('typecheck', '型チェック'), toggle('format', '保存時に整形'), toggle('watch', kind === 'plugin' ? '保存でインストール' : '保存で反映'),
        span('反映先: ', b(app ? `#${app}` : 'なし')),
        ...(kind === 'plugin' ? [span('ID: ', b(pid ? pid.slice(0, 8) + '…' : '未作成'))] : []),
      ];
    },
    contextMenu: ({ path, readonly }) => {
      if (readonly && path.startsWith(NODE_MODULES)) {
        const pkg = vendorPkg(path);
        return pkg ? [{ label: `npm uninstall ${pkg}`, run: () => ide.run(() => ctx.npmUninstall([pkg])) }] : [];
      }
      return [];
    },
    commands: commandsFor(ctx),
    onChange: () => ctx.saveDraft?.(),
    beforeClose: async () => !ide.dirty().length || ide.ui.confirm('保存していない変更があります', '閉じても、下書きはこのブラウザに残ります', { ok: '閉じる' }),
    onClose: () => {
      window.removeEventListener('beforeunload', guard);
      opened = null;
      delete window.__kintonePluginIDE;
      // URL に ide=1 が残っていると、読み込み直した時にまた開いてしまう
      const clean = location.href.replace(/([?&#])ide=1(&|$)/, (_, a, b) => (b ? a : '')).replace(/[?&#]$/, '');
      if (clean !== location.href) history.replaceState(history.state, '', clean);
      // 保存した時だけ、詳細画面を新しい内容にするために読み込み直す
      if (ctx.savedOnce) location.reload();
    },
  });
  const guard = (e) => { if (ide.dirty().length) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', guard);

  // ---- IDE の部品が使う窓口 ----
  ctx.state = createState(vfs, ide, sources.from);
  Object.assign(ctx, {
    ide,
    log: ide.log,
    run: ide.run,
    confirm: (title, message, opts) => ide.ui.confirm(title, message, opts),
    ask: (o) => ide.ui.dialog(o),
    updateStatus: () => ide.refresh(),
    refreshStatus: () => ide.refresh(),
    openFile: (p, line, column) => ide.open(p, { line, column }),
    get current() { return ide.current; },
    addFiles: (entries) => vfs.batch(() => { for (const [p, t] of entries) vfs.write(p, toVfs(t)); }),
    dropFiles: (paths) => vfs.batch(() => {
      for (const p of paths) vfs.remove(p);
      // node_modules の空になったフォルダも消す
      for (const p of paths) for (let d = dirname(p); d && isVendor(d); d = dirname(d)) if (vfs.isDir(d) && !vfs.list(d).length) vfs.remove(d);
    }),
    makeFolder: (p) => vfs.mkdir(p),
    preloadModels: () => ide.editors.preload(),
    typecheck: (o) => ide.typecheck(o),
    formatFiles: async (paths) => { const n = await ide.format(paths); ide.log.ok(`整形しました(${n} ファイルを変更)`); },
    uploadFiles: (dir, list) => ide.upload(dir, list),
    pickAndUpload: (dir) => {
      const input = document.createElement('input');
      input.type = 'file'; input.multiple = true;
      input.onchange = () => ide.run(() => ide.upload(dir, [...input.files]));
      input.click();
    },
    showDiff: (p) => ide.editors.open(p, { kind: 'diff' }),
  });
  registerSnippets(ide.monaco, vfs);
  // kpi-lock.json(外のコードの版とハッシュの記録)
  ctx.lock = createLock({
    read: () => (vfs.isFile(LOCK_FILE) ? vfs.readText(LOCK_FILE) : undefined),
    write: (text) => vfs.write(LOCK_FILE, text),
    log: ide.log,
  });
  setLock(ctx.lock);
  setupRecord(ctx);
  setupBridge(ctx);
  setupSave(ctx);
  setupRelease(ctx);
  setupZip(ctx);
  setupNpm(ctx);
  setupMisc(ctx);
  setupPluginViews(ctx);

  // ---- 最初の表示 ----
  const { log } = ide;
  // 空のレコードなら、最小限のファイルだけ置く(中身はほぼ空)
  const fresh = !ctx.state.sourcePaths().length;
  if (fresh) {
    vfs.batch(() => { for (const [p, t] of Object.entries(scaffold(kind, ctx.projectName()))) vfs.write(p, t); });
    if (kind === 'plugin') vfs.write('image/icon.png', await letterIcon(ctx.projectName()));
    log.info(`${KIND_LABEL}の最小限のファイルを置きました。保存すると残ります(サンプルは sample、テンプレートは template で)`);
  }
  await ctx.restoreDraft();
  ide.editors.preload();
  const first = ['src/desktop.ts', 'src/desktop.js', 'manifest.json'].find((p) => vfs.isFile(p)) || ctx.state.sourcePaths()[0];
  if (first) ide.open(first);
  // 新しいプラグインなら、まずアイコンを作る画面を前に出す
  if (fresh && kind === 'plugin') ctx.openIconMaker();
  if (!(F.kind in ctx.record)) log.warn(`フィールド「${F.kind}」(プラグイン / カスタマイズ)が無いので、プラグインとして開きました`);
  if (sources.from === 'archive') log.info(`${sources.name} を読み込みました。次に保存すると zip で保存し直します`);
  const ai = assetsInfo();
  if (ai) {
    log.info(`アセット: ${ai.name}(レコード ${ai.record}・${ai.count} 個・${(ai.size / 1048576).toFixed(1)} MB${ai.fresh ? '・取得' : '・手元'} ${ai.ms} ms)`);
    if (ai.ide && typeof __KPI_VERSION__ !== 'undefined' && ai.ide !== __KPI_VERSION__) log.warn(`アセットは IDE ${ai.ide} 用です(この IDE は ${__KPI_VERSION__})。合う版のアセットを添付してください`);
  }
  log.ok(`準備ができました(${KIND_LABEL}・${((performance.now() - t0) / 1000).toFixed(1)} 秒)。help でコマンド一覧。Ctrl/Cmd+S 保存 / Ctrl/Cmd+B ビルド / Ctrl/Cmd+Enter ${kind === 'plugin' ? 'インストール' : 'アプリに反映'} / Ctrl/Cmd+P ファイルへ移動`);
  if (!canInstall()) log.warn(`${location.hostname} は INSTALL_HOSTS に無いので、インストールはできません(パッケージとダウンロードはできます)`);
  // package.json の通りに node_modules をそろえる(2回目からはブラウザのキャッシュから)
  ide.run(() => ctx.npmRestore({ quiet: true }));
  ctx.checkFieldsFresh();
  setTimeout(() => cleanupCaches().catch(() => {}), 5000); // 古い版のキャッシュを消す
  // ビルドの準備(esbuild の wasm)を、手が空いたときに先に始めておく。整形を使うなら Prettier も
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 800));
  idle(async () => {
    try {
      const ms = await warmSandbox({ log: ctx.log });
      if (ms !== undefined) ctx.log.info(`ビルドの準備ができました(${(ms / 1000).toFixed(1)} 秒)`);
      if (ctx.settings.format) await (await getSandbox({ log: ctx.log })).call('format', { text: '', options: { parser: 'typescript' } }).catch(() => {});
    } catch (e) { ctx.log.warn(`ビルドの準備に失敗しました: ${e.message}`); }
  });
  window.__kintonePluginIDE = ctx;
  return ctx;
}
