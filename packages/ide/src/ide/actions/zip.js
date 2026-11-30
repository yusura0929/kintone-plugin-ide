// zip の取り込み・書き出し・ドラッグ&ドロップ
import { zipSync, unzipSync } from 'fflate';
import { unpack } from 'kintone-plugin-web-signer';
import { fromBytes, toBytes } from '../../util/bytes.js';
import { downloadBlob, pickFile } from '../../util/dom.js';
import { dirname, normalize, safeName, isVendor } from '../../util/path.js';

export function setupZip(ctx) {
  const { state, log, ui } = ctx;

  async function importZipBytes(bytes, name) {
    const unpacked = await unpack(bytes).catch(() => null);
    let entries;
    if (unpacked) {
      log.info(`${name} はプラグインです(署名 ${unpacked.verified ? 'OK' : 'NG'}, ID ${unpacked.id})。中身を取り込みます`);
      entries = unpacked.contents;
    } else entries = unzipSync(bytes);
    const paths = Object.keys(entries).filter((p) => !p.endsWith('/') && !p.startsWith('__MACOSX/') && !/(^|\/)\.DS_Store$/.test(p) && !/\.ppk$/.test(p));
    // フォルダごと固めた zip("my-plugin/manifest.json")なら、そのフォルダを根にする
    const mf = paths.filter((p) => /(^|\/)manifest\.json$/.test(p) && !p.includes('node_modules/')).sort((a, b) => a.length - b.length)[0];
    const root = mf ? mf.slice(0, -'manifest.json'.length) : '';
    const list = paths.filter((p) => p.startsWith(root)).map((p) => [normalize(p.slice(root.length)), entries[p]])
      .filter(([p]) => !isVendor(p)).map(([p, b]) => [p, fromBytes(b)]);
    if (!list.length) throw new Error('取り込めるファイルがありませんでした');
    if (state.sourcePaths().length && !(await ctx.confirm(`${list.length} 個のファイルを取り込みます`, '同じパスのファイルは上書きされます', { ok: '取り込む' }))) return;
    ctx.addFiles(list);
    ctx.preloadModels();
    log.ok(`${list.length} 個のファイルを取り込みました(保存すると残ります。node_modules は npm install で入れ直します)`);
    if (entries.PUBKEY) log.warn('秘密鍵はプラグインの zip には入っていません。同じIDのまま更新するには、元の .ppk を秘密鍵のフィールドに添付してください');
    if (list.some(([p]) => p === 'package.json')) await ctx.npmRestore();
  }
  async function importZip() {
    const file = await pickFile('.zip');
    if (file) await importZipBytes(new Uint8Array(await file.arrayBuffer()), file.name);
  }
  async function exportZip() {
    const entries = {}; for (const p of state.sourcePaths()) entries[p] = toBytes(state.files.get(p));
    const m = ctx.manifestInfo();
    const name = `${m ? safeName(m.name) : 'plugin'}-${m ? m.version : '0'}-src.zip`;
    downloadBlob(zipSync(entries, { level: 9 }), name);
    log.ok(`ソースを書き出しました: ${name}(node_modules は入れていません)`);
  }
  for (const target of [ui.editorEl, ui.treeEl]) {
    target.addEventListener('dragover', (e) => { if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) { e.preventDefault(); ui.editorEl.classList.add('drop'); } });
    target.addEventListener('dragleave', () => ui.editorEl.classList.remove('drop'));
    target.addEventListener('drop', (e) => {
      const list = [...e.dataTransfer.files];
      const f = list[0];
      ui.editorEl.classList.remove('drop');
      if (!f) return;
      e.preventDefault();
      ctx.run(async () => {
        if (/\.zip$/i.test(f.name)) await importZipBytes(new Uint8Array(await f.arrayBuffer()), f.name);
        else await ctx.uploadFiles(ctx.current && !isVendor(ctx.current) ? dirname(ctx.current) : '', list);
      });
    }, true);
  }
  Object.assign(ctx, { importZip, exportZip });
}
