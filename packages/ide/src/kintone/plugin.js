// プラグインのインストール・テスト用アプリへの反映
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

export async function addToTestApp(app, id, log) {
  try {
    const { plugins } = await api('/k/v1/preview/app/plugins.json', 'GET', { app });
    if (!plugins.some((p) => p.id === id)) {
      await api('/k/v1/preview/app/plugins.json', 'POST', { app, ids: [id] });
      log.info(`アプリ ${app} にプラグインを追加しました`);
    }
    await deployApp(app);
    log.ok(`テスト用アプリに反映しました  /k/${app}/`);
  } catch (e) { throw new Error(`テスト用アプリ(${app})への反映に失敗しました: ${apiError(e)}`); }
}

// JS / CSS カスタマイズとして反映する。manifest.json の desktop / mobile の js・css を、そのままアプリのカスタマイズにする。
// アプリにほかのファイルや URL が入っていれば、それは残して前に置く(ライブラリが先に読まれるように)。
const MIME = { js: 'text/javascript', css: 'text/css' };
export async function deployCustomize(app, { manifest, outputs, prefix }, log) {
  const cur = await api('/k/v1/preview/app/customize.json', 'GET', { app });
  const ours = new Set();
  const next = { desktop: { js: [], css: [] }, mobile: { js: [], css: [] } };
  const uploads = [];
  for (const where of ['desktop', 'mobile']) {
    for (const kind of ['js', 'css']) {
      const list = (manifest[where] && manifest[where][kind]) || [];
      for (const f of list) {
        if (/^https?:\/\//.test(f)) { ours.add(f); next[where][kind].push({ type: 'URL', url: f }); continue; }
        const path = f.replace(/^\.?\//, '');
        const bytes = outputs.get(path);
        if (!bytes) throw new Error(`${path} がビルドの結果にありません`);
        const name = `${prefix}-${path.split('/').pop()}`;
        ours.add(name);
        const entry = { type: 'FILE', file: { fileKey: null } };
        uploads.push(uploadFile(bytes, name, MIME[kind]).then((k) => { entry.file.fileKey = k; }));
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
}
