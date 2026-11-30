// ビルド → パッケージ → インストール → テスト用アプリに反映 → 履歴
import { F } from '../../config.js';
import { api, apiError, downloadFile, uploadFile } from '../../kintone/api.js';
import { install, addToTestApp, deployCustomize } from '../../kintone/plugin.js';
import { buildPlugin } from '../../build/build.js';
import { generateKey, pack } from 'kintone-plugin-web-signer';
import { dec, enc, kb } from '../../util/bytes.js';
import { safeName } from '../../util/path.js';

export function setupRelease(ctx) {
  const { state, log, appId, recordId } = ctx;

  async function buildOnly({ prod = ctx.settings.prod } = {}) {
    if (ctx.settings.typecheck) {
      const n = await ctx.typecheck({ quiet: true });
      if (n) throw new Error(`型エラーが ${n} 件あります(型チェックを OFF にすると無視してビルドできます)`);
    }
    log.info(`ビルドを始めます(${prod ? '本番' : '開発'})`);
    const t = performance.now();
    const r = await buildPlugin(state.files, log, { prod, vendor: ctx.vendorSubpath });
    log.ok(`ビルドしました (${Math.round(performance.now() - t)} ms)`);
    return r;
  }
  async function getKey() {
    ctx.record = await ctx.loadRecord();
    const f = ctx.record[F.key].value[0];
    if (f) return { ppk: dec.decode(await downloadFile(f.fileKey)), isNew: false };
    log.info('秘密鍵が無いので、新しく作ります');
    return { ppk: await generateKey(), isNew: true };
  }
  async function buildAndPack({ skipSave = false, prod } = {}) {
    if (!skipSave && state.dirty().length) await ctx.save();
    const { manifest, contentsZip } = await buildOnly({ prod });
    const { ppk, isNew } = await getKey();
    const { plugin, id } = await pack(contentsZip, ppk);
    const zipName = `${safeName(manifest.name.ja || manifest.name.en)}-${manifest.version}.zip`;
    const update = { [F.zip]: { value: [{ fileKey: await uploadFile(plugin, zipName, 'application/zip') }] }, [F.id]: { value: id } };
    if (isNew) update[F.key] = { value: [{ fileKey: await uploadFile(enc.encode(ppk), `${id}.ppk`) }] };
    await api('/k/v1/record.json', 'PUT', { app: appId, id: recordId, record: update });
    ctx.record = await ctx.loadRecord();
    ctx.updateStatus();
    log.ok(`パッケージしました: ${zipName} (${kb(plugin.length)}, ${id})`);
    return { plugin, id, zipName, manifest };
  }
  // 反映のしかた: プラグインとしてインストール / テスト用アプリの JS・CSS カスタマイズに直接
  const targetKey = `kintone-plugin-ide:target:${location.host}:${appId}:${recordId}`;
  const getTarget = () => { try { return localStorage.getItem(targetKey) === 'customize' ? 'customize' : 'plugin'; } catch { return 'plugin'; } };
  const setTarget = (t) => { try { localStorage.setItem(targetKey, t); } catch {} ctx.onTargetChange?.(t); };

  async function deployAsCustomize({ skipSave = false, prod } = {}) {
    const t = performance.now();
    const app = ctx.testApp();
    if (!app) throw new Error('反映先のアプリがありません。テスト用アプリのフィールドにアプリIDを入れてください(testapp <id>)');
    if (!skipSave && state.dirty().length) await ctx.save();
    const { manifest, outputs } = await buildOnly({ prod });
    if (manifest.config) log.warn('設定画面(config)はカスタマイズでは使えません。kintone.plugin.app.getConfig も動きません');
    const prefix = safeName(manifest.name.en || manifest.name.ja || 'plugin').replace(/\s+/g, '-');
    await deployCustomize(app, { manifest, outputs, prefix }, log);
    try {
      await api('/k/v1/record/comment.json', 'POST', { app: appId, record: recordId, comment: { text: `v${manifest.version} をアプリ #${app} の JS / CSS カスタマイズに反映しました\n${location.hostname}` } });
    } catch (e) { log.warn(`コメントに履歴を残せませんでした: ${apiError(e)}`); }
    log.ok(`完了 (${((performance.now() - t) / 1000).toFixed(1)} 秒)  /k/${app}/`);
  }

  async function buildAndInstall(opts = {}) {
    if (getTarget() === 'customize') return deployAsCustomize(opts);
    const t = performance.now();
    const { plugin, id, zipName, manifest } = await buildAndPack(opts);
    const mode = await install(plugin, id, zipName, log);
    const testApp = ctx.testApp();
    if (testApp) await addToTestApp(testApp, id, log);
    try {
      await api('/k/v1/record/comment.json', 'POST', { app: appId, record: recordId, comment: { text: `v${manifest.version} を${mode}しました${testApp ? `(テスト用アプリ #${testApp} に反映)` : ''}\n${location.hostname} / ${id}` } });
    } catch (e) { log.warn(`コメントに履歴を残せませんでした: ${apiError(e)}`); }
    log.ok(`完了 (${((performance.now() - t) / 1000).toFixed(1)} 秒)${testApp ? `  /k/${testApp}/` : ''}`);
  }
  Object.assign(ctx, { buildOnly, buildAndPack, buildAndInstall, deployAsCustomize, getTarget, setTarget });
}
