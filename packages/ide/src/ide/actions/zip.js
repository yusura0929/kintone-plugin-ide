// zip の取り込み・書き出し・ドラッグ&ドロップ
import { zipSync } from 'fflate';
import { readArchive, archiveRoot, isArchiveName, ARCHIVE_ACCEPT } from '../../util/archive.js';
import { unpack } from 'kintone-plugin-web-signer';
import { fromBytes, toBytes } from '../../util/bytes.js';
import { downloadBlob, pickFile } from '../../util/dom.js';
import { dirname, normalize, safeName, isVendor } from '../../util/path.js';

export function setupZip(ctx) {
  const { state, log } = ctx;

  async function importZipBytes(bytes, name) {
    const unpacked = /\.zip$/i.test(name) || !/\.(tar|tgz|gz)$/i.test(name) ? await unpack(bytes).catch(() => null) : null;
    let entries;
    if (unpacked) {
      log.info(`${name} はプラグインです(署名 ${unpacked.verified ? 'OK' : 'NG'}, ID ${unpacked.id})。中身を取り込みます`);
      entries = unpacked.contents;
    } else entries = readArchive(bytes, name);
    const paths = Object.keys(entries).filter((p) => !p.endsWith('/') && !p.startsWith('__MACOSX/') && !/(^|\/)\.DS_Store$/.test(p) && !/(^|\/)\._/.test(p) && !/\.ppk$/.test(p));
    // フォルダごと固めたもの("my-plugin/manifest.json" など)なら、そのフォルダを根にする
    const root = archiveRoot(paths);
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
    const file = await pickFile(ARCHIVE_ACCEPT);
    if (file) await importZipBytes(new Uint8Array(await file.arrayBuffer()), file.name);
  }
  async function exportZip() {
    const entries = {}; for (const p of state.sourcePaths()) entries[p] = toBytes(state.files.get(p));
    const name = `${safeName(ctx.projectName()).replace(/\s+/g, '-') || 'project'}-src.zip`;
    downloadBlob(zipSync(entries, { level: 9 }), name);
    log.ok(`ソースを書き出しました: ${name}(node_modules は入れていません)`);
  }
  // zip をエディタの側にドロップすると取り込む(エクスプローラーにドロップしたものは、そのままファイルとして置く)
  const root = ctx.ide.root;
  root.addEventListener('dragover', (e) => { if (!e.target.closest('.wik-tree') && [...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) e.preventDefault(); });
  root.addEventListener('drop', (e) => {
    if (e.target.closest('.wik-tree')) return;
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault(); e.stopPropagation();
    ctx.run(async () => {
      if (isArchiveName(f.name)) await importZipBytes(new Uint8Array(await f.arrayBuffer()), f.name);
      else await ctx.uploadFiles(ctx.current && !isVendor(ctx.current) ? dirname(ctx.current) : '', [...e.dataTransfer.files]);
    });
  }, true);
  Object.assign(ctx, { importZip, exportZip });
}
