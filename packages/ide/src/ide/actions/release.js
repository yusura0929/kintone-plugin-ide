// ビルド → (プラグイン: パッケージ → インストール → 反映先のアプリに追加)/(カスタマイズ: 反映先のアプリに入れる)→ 履歴
import { F } from '../../config.js';
import { downloadFile, uploadFile } from '../../kintone/api.js';
import { install, addToApp, deployCustomize } from '../../kintone/plugin.js';
import { buildPlugin, buildCustomize } from '../../build/build.js';
import { generateKey, pack } from 'kintone-plugin-web-signer';
import { zipSync } from 'fflate';
import { dec, enc, kb } from '../../util/bytes.js';
import { safeName } from '../../util/path.js';

export function setupRelease(ctx) {
  const { state, log } = ctx;
  const isPlugin = () => ctx.kind() === 'plugin';
  const fileBase = () => safeName(ctx.projectName()).replace(/\s+/g, '-') || 'project';

  async function buildOnly({ prod = ctx.settings.prod } = {}) {
    if (ctx.settings.typecheck) {
      const n = await ctx.typecheck({ quiet: true });
      if (n) throw new Error(`型エラーが ${n} 件あります(型チェックを OFF にすると無視してビルドできます)`);
    }
    log.info(`ビルドを始めます(${isPlugin() ? 'プラグイン' : 'カスタマイズ'}・${prod ? '本番' : '開発'})`);
    const t = performance.now();
    const r = isPlugin()
      ? await buildPlugin(state.files, log, { prod, vendor: ctx.vendorSubpath, lock: ctx.lock, bridge: bridgeOpts() })
      : await buildCustomize(state.files, log, { prod, vendor: ctx.vendorSubpath, lock: ctx.lock, bridge: bridgeOpts() });
    log.ok(`ビルドしました (${Math.round(performance.now() - t)} ms)`);
    return r;
  }

  // 反映先のエラーとログを IDE に届ける中継(set bridge off で外せる)
  const bridgeOpts = () => (ctx.settings.bridge !== false && ctx.bridge ? { project: ctx.bridge.project, name: ctx.projectName(), saveMap: ctx.bridge.saveMap } : null);

  // 最後に反映した日時と先を、フィールドがあれば残す(一覧で見られるように)
  async function recordDeploy(to) {
    const rec = {};
    if (F.deployedAt in ctx.record) rec[F.deployedAt] = { value: new Date().toISOString() };
    if (F.deployedTo in ctx.record) rec[F.deployedTo] = { value: to };
    if (!Object.keys(rec).length) return;
    try { await ctx.updateRecord(rec); } catch (e) { log.warn(`反映の記録を残せませんでした: ${e.message}`); }
  }

  // ---- プラグイン ----
  async function getKey() {
    // 鍵だけ読む(手元のレコードは置き換えない: ほかで保存されたことを見落とさないため)
    const fresh = await ctx.loadRecord();
    const f = fresh[F.key]?.value[0];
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
    await ctx.updateRecord(update);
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
      await ctx.updateRecord({ [F.archive]: { value } });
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
      await install(plugin, id, zipName, log);
      if (app) await addToApp(app, id, log, { confirm: (t, m) => ctx.confirm(t, m, { ok: '本番に出す', danger: true }) });
      ctx.bridge?.reload(); // 開いている反映先のタブを新しい版にする
      await recordDeploy(`v${manifest.version}${app ? ` → アプリ #${app}` : '(インストールのみ)'}`);
      log.ok(`完了 (${((performance.now() - t) / 1000).toFixed(1)} 秒)${app ? `  /k/${app}/` : ''}`);
      return;
    }
    if (!app) throw new Error('反映先のアプリがありません。反映先アプリのフィールドにアプリIDを入れてください(target <アプリID>)');
    const r = await buildAndStore(opts);
    if (!(await deployCustomize(app, { list: r.list, outputs: r.outputs, prefix: fileBase() }, log, { confirm: (t, m) => ctx.confirm(t, m, { ok: '本番に出す', danger: true }) }))) return;
    ctx.bridge?.reload(); // 開いている反映先のタブを新しい版にする
    await recordDeploy(`アプリ #${app}`);
    log.ok(`完了 (${((performance.now() - t) / 1000).toFixed(1)} 秒)  /k/${app}/`);
  }
  Object.assign(ctx, { buildOnly, buildAndPack, buildAndStore, buildAndInstall, downloadable });
}
