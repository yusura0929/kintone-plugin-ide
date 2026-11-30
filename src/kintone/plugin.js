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
