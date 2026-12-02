// ビルド → (プラグイン: パッケージ → インストール → 反映先のアプリに追加)/(カスタマイズ: 反映先のアプリに入れる)→ 履歴
import { F } from '../../config.js';
import { api, apiError, downloadFile, uploadFile } from '../../kintone/api.js';
import { install, addToApp, deployCustomize } from '../../kintone/plugin.js';
import { buildPlugin, buildCustomize } from '../../build/build.js';
import { generateKey, pack } from 'kintone-plugin-web-signer';
import { zipSync } from 'fflate';
import { dec, enc, kb } from '../../util/bytes.js';
import { safeName } from '../../util/path.js';

export function setupRelease(ctx) {
  const { state, log, appId, recordId } = ctx;
  const isPlugin = () => ctx.kind() === 'plugin';
  const fileBase = () => safeName(ctx.projectName()).replace(/\s+/g, '-') || 'project';
  const comment = async (text) => {
    try { await api('/k/v1/record/comment.json', 'POST', { app: appId, record: recordId, comment: { text: `${text}\n${location.hostname}` } }); } catch (e) { log.warn(`コメントに履歴を残せませんでした: ${apiError(e)}`); }
  };

  async function buildOnly({ prod = ctx.settings.prod } = {}) {
    if (ctx.settings.typecheck) {
      const n = await ctx.typecheck({ quiet: true });
      if (n) throw new Error(`型エラーが ${n} 件あります(型チェックを OFF にすると無視してビルドできます)`);
    }
    log.info(`ビルドを始めます(${isPlugin() ? 'プラグイン' : 'カスタマイズ'}・${prod ? '本番' : '開発'})`);
    const t = performance.now();
    const r = isPlugin()
      ? await buildPlugin(state.files, log, { prod, vendor: ctx.vendorSubpath })
      : await buildCustomize(state.files, log, { prod, vendor: ctx.vendorSubpath });
    log.ok(`ビルドしました (${Math.round(performance.now() - t)} ms)`);
    return r;
  }

  // ---- プラグイン ----
  async function getKey() {
    ctx.record = await ctx.loadRecord();
    const f = ctx.record[F.key]?.value[0];
    if (f) return { ppk: dec.decode(await downloadFile(f.fileKey)), isNew: false };
    log.info('秘密鍵が無いので、新しく作ります');
    return { ppk: await generateKey(), isNew: true };
  }
  async function buildAndPack({ skipSave = false, prod } = {}) {
    if (!isPlugin()) throw new Error('カスタマイズにはパッケージがありません(build / download / install を使ってください)');
    if (!skipSave && state.dirty().length) await ctx.save({ install: false });
    const { manifest, contentsZip } = await buildOnly({ prod });
    const { ppk, isNew } = await getKey();
    const { plugin, id } = await pack(contentsZip, ppk);
    const zipName = `${fileBase()}-${manifest.version}.zip`;
    const update = { [F.archive]: { value: [{ fileKey: await uploadFile(plugin, zipName, 'application/zip') }] }, [F.id]: { value: id } };
    if (isNew) update[F.key] = { value: [{ fileKey: await uploadFile(enc.encode(ppk), `${id}.ppk`) }] };
    await api('/k/v1/record.json', 'PUT', { app: appId, id: recordId, record: update });
    ctx.record = await ctx.loadRecord();
    ctx.updateStatus();
    log.ok(`パッケージしました: ${zipName} (${kb(plugin.length)}, ${id})`);
    return { plugin, id, zipName, manifest };
  }

  // ---- カスタマイズ ----
  /** ビルドした JS / CSS を、できあがりのフィールドに置く */
  async function buildAndStore({ skipSave = false, prod } = {}) {
    if (!skipSave && state.dirty().length) await ctx.save({ install: false });
    const r = await buildOnly({ prod });
    const value = [];
    for (const [name, bytes] of r.outputs) value.push({ fileKey: await uploadFile(bytes, `${fileBase()}-${name}`, name.endsWith('.css') ? 'text/css' : 'text/javascript') });
    if (F.archive in ctx.record) {
      await api('/k/v1/record.json', 'PUT', { app: appId, id: recordId, record: { [F.archive]: { value } } });
      ctx.record = await ctx.loadRecord();
      log.ok(`できあがりを保存しました: ${[...r.outputs.keys()].map((n) => `${fileBase()}-${n}`).join(', ')}`);
    }
    return r;
  }
  /** ダウンロード用: プラグインは zip、カスタマイズは JS / CSS をまとめた zip */
  async function downloadable() {
    if (isPlugin()) { const r = await buildAndPack(); return { bytes: r.plugin, name: r.zipName }; }
    const r = await buildAndStore();
    const entries = {};
    for (const [n, b] of r.outputs) entries[`${fileBase()}-${n}`] = b;
    return { bytes: zipSync(entries, { level: 9 }), name: `${fileBase()}.zip` };
  }

  async function buildAndInstall(opts = {}) {
    const t = performance.now();
    const app = ctx.targetApp();
    if (isPlugin()) {
      const { plugin, id, zipName, manifest } = await buildAndPack(opts);
      const mode = await install(plugin, id, zipName, log);
      if (app) await addToApp(app, id, log);
      await comment(`v${manifest.version} を${mode}しました${app ? `(アプリ #${app} に反映)` : ''} / ${id}`);
      log.ok(`完了 (${((performance.now() - t) / 1000).toFixed(1)} 秒)${app ? `  /k/${app}/` : ''}`);
      return;
    }
    if (!app) throw new Error('反映先のアプリがありません。反映先アプリのフィールドにアプリIDを入れてください(target <アプリID>)');
    const r = await buildAndStore(opts);
    await deployCustomize(app, { list: r.list, outputs: r.outputs, prefix: fileBase() }, log);
    await comment(`アプリ #${app} の JS / CSS カスタマイズに反映しました`);
    log.ok(`完了 (${((performance.now() - t) / 1000).toFixed(1)} 秒)  /k/${app}/`);
  }
  Object.assign(ctx, { buildOnly, buildAndPack, buildAndStore, buildAndInstall, downloadable });
}
