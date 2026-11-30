// IDE を組み立てる。各部品は ctx(共有の入れ物)に自分の関数を足していく
import { F } from '../config.js';
import { api } from '../kintone/api.js';
import { canInstall } from '../kintone/api.js';
import { loadSettings } from '../util/settings.js';
import { createState, readSources } from './state.js';
import { setupDialog } from './dialog.js';
import { setupLayout } from './layout.js';
import { setupTerminal } from './terminal.js';
import { setupTree } from './tree.js';
import { setupEditor } from './editor.js';
import { setupSave } from './actions/save.js';
import { setupRelease } from './actions/release.js';
import { setupZip } from './actions/zip.js';
import { setupNpm } from './actions/npm.js';
import { setupMisc } from './actions/misc.js';
import { setupCommands } from './commands.js';
import { SAMPLE } from './sample.js';

export async function openIDE() {
  if (document.querySelector('.kpi-root')) return;
  const appId = kintone.app.getId();
  const recordId = kintone.app.record.getId();
  const ctx = {
    appId, recordId,
    draftKey: `kintone-plugin-ide:draft:${location.host}:${appId}:${recordId}`,
    settings: loadSettings(),
    problems: { errors: 0, warnings: 0 },
    savedOnce: false,
    current: null,
    // ターミナルができるまではコンソールに出す
    log: Object.fromEntries(['info', 'ok', 'warn', 'error', 'plain'].map((k) => [k, (t) => console.log(`[IDE ${k}]`, t)])),
  };
  ctx.loadRecord = async () => (await api('/k/v1/record.json', 'GET', { app: appId, id: recordId })).record;
  ctx.record = await ctx.loadRecord();
  const sources = await readSources(ctx.record);
  ctx.state = createState(sources);
  ctx.testApp = () => Number(ctx.record[F.testApp] && ctx.record[F.testApp].value) || 0;
  ctx.pluginIdValue = () => ctx.record[F.id] && ctx.record[F.id].value;
  ctx.manifestInfo = () => { try { const m = JSON.parse(ctx.state.files.get('manifest.json')); return { name: m.name.ja || m.name.en, version: m.version }; } catch { return null; } };

  setupLayout(ctx);
  setupDialog(ctx);
  setupCommands(ctx);
  await setupTerminal(ctx);
  await setupTree(ctx);
  setupSave(ctx);
  await setupEditor(ctx);
  setupRelease(ctx);
  setupZip(ctx);
  setupNpm(ctx);
  setupMisc(ctx);

  // ---- 閉じる ----
  const onKey = (e) => {
    if (e.key === 'Escape' && !document.querySelector('.kpi-menu, .kpi-dialog') && !ctx.ui.termEl.contains(document.activeElement) && !ctx.isDiffOpen()) ctx.close();
  };
  const guard = (e) => { if (ctx.state.dirty().length) { e.preventDefault(); e.returnValue = ''; } };
  ctx.close = async () => {
    if (ctx.state.dirty().length && !(await ctx.confirm('保存していない変更があります', '閉じても、下書きはこのブラウザに残ります', { ok: '閉じる' }))) return;
    ctx.disposeTerminal(); ctx.disposeEditor(); ctx.closeMenu();
    ctx.tree.cleanUp?.();
    window.removeEventListener('beforeunload', guard);
    document.removeEventListener('keydown', onKey);
    ctx.ui.root.remove();
    document.body.style.overflow = '';
    // URL に ide=1 が残っていると、読み込み直した時にまた開いてしまう
    const clean = location.href.replace(/([?&#])ide=1(&|$)/, (_, a, b) => (b ? a : '')).replace(/[?&#]$/, '');
    if (clean !== location.href) history.replaceState(history.state, '', clean);
    // 保存した時だけ、詳細画面を新しい内容にするために読み込み直す
    if (ctx.savedOnce) location.reload();
  };
  window.addEventListener('beforeunload', guard);
  document.addEventListener('keydown', onKey);

  // ---- 最初の表示 ----
  const { files } = ctx.state;
  if (!ctx.state.sourcePaths().length) {
    ctx.log.info('ファイルがありません。サンプル(TypeScript + npm + 設定画面)を入れました。保存すると残ります');
    ctx.addFiles(Object.entries(SAMPLE));
  }
  if (sources.from === 'legacy') ctx.log.warn('ソースは前の形式(サブテーブル)です。保存すると zip のフィールドに移ります');
  await ctx.restoreDraft();
  ctx.preloadModels();
  ctx.refreshStatus();
  ctx.openFile(['src/desktop.ts', 'src/desktop.js', 'manifest.json'].find((p) => files.has(p)) || ctx.state.sourcePaths()[0]);
  ctx.log.ok('準備ができました。help でコマンド一覧。Ctrl/Cmd+S 保存 / Ctrl/Cmd+B ビルド / Ctrl/Cmd+Enter インストール');
  if (!canInstall()) ctx.log.warn(`${location.hostname} は INSTALL_HOSTS に無いので、インストールはできません(パッケージとダウンロードはできます)`);
  ctx.startRepl();
  // package.json の通りに node_modules をそろえる(2回目からはブラウザのキャッシュから)
  ctx.run(() => ctx.npmRestore({ quiet: true }));
  window.__kintonePluginIDE = ctx;
  return ctx;
}
