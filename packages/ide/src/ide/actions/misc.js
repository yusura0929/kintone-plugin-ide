// バージョン・検索・プラグイン管理・テスト用アプリ・履歴
import { F } from '../../config.js';
import { api } from '../../kintone/api.js';
import { readPackageJson } from '../../npm/registry.js';
import { isBinary } from '../../util/bytes.js';
import { isVendor } from '../../util/path.js';

export function setupMisc(ctx) {
  const { state, log, appId, recordId } = ctx;
  const { files } = state;
  const writeJson = (path, obj) => ctx.addFiles([[path, JSON.stringify(obj, null, 2) + '\n']]);

  function bumpVersion(kind) {
    let manifest;
    try { manifest = JSON.parse(files.get('manifest.json')); } catch { throw new Error('manifest.json が読めません'); }
    const [a, b, c] = String(manifest.version).split('.').map((x) => parseInt(x, 10) || 0);
    const next = /^\d+(\.\d+){0,2}$/.test(kind) ? kind
      : kind === 'major' ? `${a + 1}.0.0` : kind === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
    manifest.version = /^\d+$/.test(String(manifest.version)) && !/\./.test(next) ? Number(next) : next;
    writeJson('manifest.json', manifest);
    if (files.has('package.json')) { const pkg = readPackageJson(files); pkg.version = String(next); writeJson('package.json', pkg); }
    log.ok(`バージョン: ${a}.${b}.${c} → ${next}`);
  }

  function grep(pattern, { all = false } = {}) {
    if (!pattern) { log.warn('grep <文字列 または /正規表現/> [--all で node_modules も]'); return; }
    const re = /^\/.+\/[gimsuy]*$/.test(pattern)
      ? new RegExp(pattern.slice(1, pattern.lastIndexOf('/')), pattern.slice(pattern.lastIndexOf('/') + 1).replace('g', '') + 'g')
      : new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let n = 0;
    for (const [p, text] of [...files].sort()) {
      if (isBinary(text) || (!all && isVendor(p))) continue;
      text.split('\n').forEach((line, i) => {
        for (const m of line.matchAll(re)) { if (n++ < 200) log.plain(`${p}:${i + 1}:${m.index + 1}  ${line.trim().slice(0, 120)}`); }
      });
    }
    log.info(n ? `${n} 件${n > 200 ? '(先頭200件を表示)' : ''}` : '見つかりませんでした');
  }

  const pluginId = () => ctx.record[F.id] && ctx.record[F.id].value;
  async function pluginList() {
    const { plugins } = await api('/k/v1/plugins.json', 'GET', { limit: 100 });
    if (!plugins.length) { log.info('インストール済みのプラグインはありません'); return; }
    for (const p of plugins) log.plain(`${p.id === pluginId() ? '\x1b[32m*' : ' '} ${p.id}  v${p.version}  ${p.name}\x1b[0m`);
  }
  async function pluginApps() {
    const id = pluginId();
    if (!id) { log.warn('まだパッケージしていません'); return; }
    const { apps } = await api('/k/v1/plugin/apps.json', 'GET', { id, limit: 100 });
    if (!apps.length) log.info('このプラグインを追加しているアプリはありません');
    for (const a of apps) log.plain(`#${a.id}  ${a.name}  /k/${a.id}/`);
  }
  async function pluginUninstall() {
    const id = pluginId();
    if (!id) { log.warn('まだパッケージしていません'); return; }
    if (!(await ctx.confirm('プラグインをアンインストールします', `${location.hostname} から ${id} を外します。追加しているアプリからも外れます`, { ok: 'アンインストール', danger: true }))) return;
    await api('/k/v1/plugin.json', 'DELETE', { id });
    log.ok('アンインストールしました');
  }
  async function setTestApp(n) {
    const app = Number(n);
    if (!app) throw new Error('testapp <アプリID>');
    await api('/k/v1/record.json', 'PUT', { app: appId, id: recordId, record: { [F.testApp]: { value: String(app) } } });
    ctx.record = await ctx.loadRecord();
    ctx.updateStatus();
    log.ok(`テスト用アプリを #${app} にしました  /k/${app}/`);
  }
  async function history() {
    const { comments } = await api('/k/v1/record/comments.json', 'GET', { app: appId, record: recordId, order: 'desc', limit: 10 });
    if (!comments.length) log.info('履歴はまだありません');
    for (const c of comments) log.plain(`${new Date(c.createdAt).toLocaleString()}  ${c.text.split('\n')[0]}`);
  }
  Object.assign(ctx, { bumpVersion, grep, pluginList, pluginApps, pluginUninstall, setTestApp, history });
}
