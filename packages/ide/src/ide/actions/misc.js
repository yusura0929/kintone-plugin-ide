// バージョン・検索・プラグイン管理・反映先のアプリ・履歴
import { F } from '../../config.js';
import { api } from '../../kintone/api.js';
import { readPackageJson } from '../../npm/registry.js';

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
  async function setTargetApp(n) {
    const app = n === '' || n == null ? null : Number(n);
    if (app !== null && !app) throw new Error('target <アプリID>');
    if (!(F.targetApp in ctx.record)) throw new Error(`フィールド「${F.targetApp}」がありません`);
    await api('/k/v1/record.json', 'PUT', { app: appId, id: recordId, record: { [F.targetApp]: { value: app ? String(app) : '' } } });
    ctx.record = await ctx.loadRecord();
    ctx.updateStatus();
    log.ok(app ? `反映先のアプリを #${app} にしました  /k/${app}/` : '反映先のアプリを外しました');
  }
  async function history() {
    const { comments } = await api('/k/v1/record/comments.json', 'GET', { app: appId, record: recordId, order: 'desc', limit: 10 });
    if (!comments.length) log.info('履歴はまだありません');
    for (const c of comments) log.plain(`${new Date(c.createdAt).toLocaleString()}  ${c.text.split('\n')[0]}`);
  }
  Object.assign(ctx, { bumpVersion, pluginList, pluginApps, pluginUninstall, setTargetApp, history });
}
