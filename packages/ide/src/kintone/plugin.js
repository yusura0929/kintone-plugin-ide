// プラグインのインストール・反映先のアプリへの反映
import { api, apiError, canInstall, uploadFile } from './api.js';

export async function install(plugin, id, zipName, log) {
  if (!canInstall()) throw new Error(`${location.hostname} は INSTALL_HOSTS に入っていないので、インストールしません`);
  let installed;
  try { installed = (await api('/k/v1/plugins.json', 'GET', { ids: [id] })).plugins.some((p) => p.id === id); } catch (e) { throw new Error(apiError(e)); }
  const fileKey = await uploadFile(plugin, zipName, 'application/zip');
  try {
    const r = await api('/k/v1/plugin.json', installed ? 'PUT' : 'POST', installed ? { id, fileKey } : { fileKey });
    log.ok(`プラグインを${installed ? '更新' : '読み込み'}しました (v${r.version})`);
    return installed ? '更新' : '読み込み';
  } catch (e) { throw new Error(`プラグインの${installed ? '更新' : '読み込み'}に失敗しました: ${apiError(e)}`); }
}

export async function deployApp(app) {
  await api('/k/v1/preview/app/deploy.json', 'POST', { apps: [{ app }] });
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const st = (await api('/k/v1/preview/app/deploy.json', 'GET', { apps: [app] })).apps[0].status;
    if (st === 'SUCCESS') return;
    if (st !== 'PROCESSING') throw new Error(`反映の状態: ${st}`);
  }
  throw new Error('反映が終わりませんでした');
}

// アプリの設定に、まだ本番に出していない変更があるか(preview と本番の revision を比べる)。
// 「アプリを更新」はそれも一緒に本番に出すので、先に聞くために使う。
export async function hasPendingChanges(app) {
  try {
    const [live, preview] = await Promise.all([
      api('/k/v1/app/settings.json', 'GET', { app }),
      api('/k/v1/preview/app/settings.json', 'GET', { app }),
    ]);
    return String(live.revision) !== String(preview.revision);
  } catch { return false; }
}
const pendingMessage = (app) => [`アプリ ${app} に、本番に出していない変更があります`, 'アプリの設定で保存しただけの変更(フォームや一覧など)も、一緒に本番に出ます。続けますか?'];

// プラグインをアプリに入れる。もう入っていれば何もしない(プラグインの更新は、アプリを更新しなくても効く)
export async function addToApp(app, id, log, { confirm } = {}) {
  try {
    const { plugins } = await api('/k/v1/preview/app/plugins.json', 'GET', { app });
    if (plugins.some((p) => p.id === id)) { log.info(`アプリ ${app} にはもう入っています(更新はそのまま効きます)  /k/${app}/`); return; }
    if (confirm && (await hasPendingChanges(app)) && !(await confirm(...pendingMessage(app)))) { log.warn(`アプリ ${app} への追加はやめました`); return; }
    await api('/k/v1/preview/app/plugins.json', 'POST', { app, ids: [id] });
    log.info(`アプリ ${app} にプラグインを追加しました`);
    await deployApp(app);
    log.ok(`反映先のアプリに反映しました  /k/${app}/`);
  } catch (e) { throw new Error(`反映先のアプリ(${app})への反映に失敗しました: ${apiError(e)}`); }
}

// JS / CSS カスタマイズとして反映する。list は buildCustomize の結果({ url } か { name })。
// アプリにほかのファイルや URL が入っていれば、それは残して前に置く(ライブラリが先に読まれるように)。
const MIME = { js: 'text/javascript', css: 'text/css' };
export async function deployCustomize(app, { list, outputs, prefix }, log, { confirm } = {}) {
  if (confirm && (await hasPendingChanges(app)) && !(await confirm(...pendingMessage(app)))) { log.warn(`アプリ ${app} への反映はやめました`); return false; }
  const cur = await api('/k/v1/preview/app/customize.json', 'GET', { app });
  const ours = new Set();
  const next = { desktop: { js: [], css: [] }, mobile: { js: [], css: [] } };
  const uploads = [];
  for (const where of ['desktop', 'mobile']) {
    for (const kind of ['js', 'css']) {
      for (const item of list[where][kind]) {
        if (item.url) { ours.add(item.url); next[where][kind].push({ type: 'URL', url: item.url }); continue; }
        const name = `${prefix}-${item.name}`;
        ours.add(name);
        const entry = { type: 'FILE', file: { fileKey: null } };
        uploads.push(uploadFile(outputs.get(item.name), name, MIME[kind]).then((k) => { entry.file.fileKey = k; }));
        next[where][kind].push(entry);
      }
    }
  }
  await Promise.all(uploads);
  const keep = (e) => (e.type === 'URL' ? !ours.has(e.url) : !ours.has(e.file.name));
  const plain = (e) => (e.type === 'URL' ? { type: 'URL', url: e.url } : { type: 'FILE', file: { fileKey: e.file.fileKey } });
  const body = { app, scope: cur.scope, desktop: {}, mobile: {} };
  for (const where of ['desktop', 'mobile']) {
    for (const kind of ['js', 'css']) body[where][kind] = [...(cur[where]?.[kind] || []).filter(keep).map(plain), ...next[where][kind]];
  }
  try { await api('/k/v1/preview/app/customize.json', 'PUT', body); } catch (e) { throw new Error(`カスタマイズの設定に失敗しました: ${apiError(e)}`); }
  const n = Object.values(next).reduce((a, w) => a + w.js.length + w.css.length, 0);
  log.info(`アプリ ${app} の JS / CSS を置き換えました(${n} 個。ほかのファイルはそのまま)`);
  await deployApp(app);
  log.ok(`アプリに反映しました  /k/${app}/`);
  return true;
}
