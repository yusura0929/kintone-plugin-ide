// IDE を組み立てる。画面(ツリー・エディタ・ターミナル)は web-ide-kit。
// ここでは kintone のレコードとのやりとり(読み込み・保存・パッケージ・インストール)をつなぐ。
import { CONFIG, F, NODE_MODULES } from '../config.js';
import { loadKit } from '../deps.js';
import { api, canInstall } from '../kintone/api.js';
import { loadSettings, saveSettings } from '../util/settings.js';
import { downloadBlob } from '../util/dom.js';
import { isVendor, dirname } from '../util/path.js';
import { createState, readSources, toVfs } from './state.js';
import { setupSave } from './actions/save.js';
import { setupRelease } from './actions/release.js';
import { setupZip } from './actions/zip.js';
import { setupNpm } from './actions/npm.js';
import { setupMisc } from './actions/misc.js';
import { commandsFor } from './commands.js';
import { setupPluginViews } from '../plugin/views.js';

let opened = null;

export function openIDE() {
  opened ??= start().catch((e) => { opened = null; throw e; });
  return opened;
}

async function start() {
  const appId = kintone.app.getId();
  const recordId = kintone.app.record.getId();
  const { createIDE, VFS } = await loadKit();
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
  ctx.testApp = () => Number(ctx.record[F.testApp] && ctx.record[F.testApp].value) || 0;
  ctx.pluginIdValue = () => ctx.record[F.id] && ctx.record[F.id].value;
  ctx.manifestInfo = () => { try { const m = JSON.parse(vfs.readText('manifest.json')); return { name: m.name.ja || m.name.en, version: m.version }; } catch { return null; } };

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
    locale: 'ja',
    isVendor,
    title: () => {
      const m = ctx.manifestInfo();
      return `${m ? `${m.name} v${m.version}` : '(manifest.json なし)'}  ・  レコード ${recordId}`;
    },
    typescript: {
      // kintone の型(@kintone/dts-gen)
      extraLibs: [{ url: CONFIG.CDN.kintoneDts, path: 'node_modules/@types/kintone/index.d.ts' }],
    },
    actions: [
      { id: 'settings', label: 'プラグインの設定', exclusive: false, run: () => ctx.openSettings() },
      { id: 'save', label: '保存', keys: 'Mod+S', run: () => ctx.save() },
      { id: 'build', label: 'ビルド', keys: 'Mod+B', run: () => ctx.buildOnly() },
      { id: 'download', label: 'ダウンロード', title: 'プラグインの zip をダウンロード', run: async () => { const r = await ctx.buildAndPack(); downloadBlob(r.plugin, r.zipName); } },
      ...(canInstall() ? [{ id: 'install', label: 'インストール', keys: 'Mod+Enter', primary: true, title: '保存 → ビルド → 反映(プラグイン or JS / CSS カスタマイズ)', run: () => ctx.buildAndInstall() }] : []),
      { id: 'close', label: '閉じる', exclusive: false, run: () => ide.close() },
    ],
    status: () => {
      const testApp = ctx.testApp();
      const pid = ctx.pluginIdValue();
      const b = (t) => { const e = document.createElement('b'); e.textContent = t; return e; };
      const span = (...c) => { const e = document.createElement('span'); e.append(...c); return e; };
      const target = ctx.getTarget?.() || 'plugin';
      const tb = document.createElement('button');
      tb.textContent = `反映: ${target === 'customize' ? 'JS/CSS カスタマイズ' : 'プラグイン'}`;
      tb.title = 'クリックで切り替え。プラグインとしてインストールするか、テスト用アプリの JS / CSS カスタマイズに直接入れるか';
      tb.onclick = () => ctx.setTarget(target === 'customize' ? 'plugin' : 'customize');
      return [
        tb,
        toggle('prod', '本番ビルド'), toggle('typecheck', '型チェック'), toggle('format', '保存時に整形'), toggle('watch', '保存でインストール'),
        span('テスト用アプリ: ', b(testApp ? `#${testApp}` : '未設定')),
        span('ID: ', b(pid ? pid.slice(0, 8) + '…' : '未作成')),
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
  // 反映のしかたに合わせて、ボタンの名前を変える
  ctx.onTargetChange = (t) => {
    const btn = ide.root.querySelector('.wik-bar .wik-btn.primary');
    if (btn) btn.textContent = t === 'customize' ? 'カスタマイズに反映' : 'インストール';
    ide.log.info(`反映のしかた: ${t === 'customize' ? `JS / CSS カスタマイズ(アプリ ${ctx.testApp() || '未設定'})` : 'プラグイン'}`);
    ide.refresh();
  };
  setupSave(ctx);
  setupRelease(ctx);
  { const btn = ide.root.querySelector('.wik-bar .wik-btn.primary'); if (btn && ctx.getTarget() === 'customize') btn.textContent = 'カスタマイズに反映'; }
  setupZip(ctx);
  setupNpm(ctx);
  setupMisc(ctx);
  setupPluginViews(ctx);

  // ---- 最初の表示 ----
  const { log } = ide;
  const empty = !ctx.state.sourcePaths().length;
  await ctx.restoreDraft();
  ide.editors.preload();
  const first = ['src/desktop.ts', 'src/desktop.js', 'manifest.json'].find((p) => vfs.isFile(p)) || ctx.state.sourcePaths()[0];
  if (first) ide.open(first);
  // まだ何も無いレコードなら、名前とひな形を選ぶところから
  if (empty) { log.info('ファイルがありません。「新しいプラグイン」で名前とひな形を選んでください(sample でサンプルも入れられます)'); ctx.openWizard(); }
  log.ok('準備ができました。help でコマンド一覧。Ctrl/Cmd+S 保存 / Ctrl/Cmd+B ビルド / Ctrl/Cmd+Enter インストール / Ctrl/Cmd+P ファイルへ移動');
  if (!canInstall()) log.warn(`${location.hostname} は INSTALL_HOSTS に無いので、インストールはできません(パッケージとダウンロードはできます)`);
  // package.json の通りに node_modules をそろえる(2回目からはブラウザのキャッシュから)
  ide.run(() => ctx.npmRestore({ quiet: true }));
  window.__kintonePluginIDE = ctx;
  return ctx;
}
