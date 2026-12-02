// IDE が持つ状態。ファイルは path → text の Map(バイナリは "base64:...")
// レコードには、ソース一式を zip にして添付ファイルのフィールドに保存する。
import { F } from '../config.js';
import { readArchive, archiveRoot } from '../util/archive.js';
import { downloadFile } from '../kintone/api.js';
import { fromBytes, toBytes, isBinary } from '../util/bytes.js';
import { normalize, isVendor } from '../util/path.js';

export async function readSources(record) {
  const files = new Map(), dirs = new Set();
  const f = record[F.source]?.value?.[0];
  if (f) {
    // 保存は zip。移行用に tar / tar.gz も読める(次に保存すると zip になる)
    const entries = readArchive(await downloadFile(f.fileKey), f.name);
    const root = /\.zip$/i.test(f.name) ? '' : archiveRoot(Object.keys(entries));
    for (const [raw, bytes] of Object.entries(entries)) {
      if (!raw.startsWith(root) || /(^|\/)\._|(^|\/)\.DS_Store$|^__MACOSX\//.test(raw)) continue;
      const p = normalize(raw.slice(root.length));
      if (!p || isVendor(p)) continue;
      if (raw.endsWith('/')) dirs.add(p); else files.set(p, fromBytes(bytes));
    }
    return { files, dirs, from: /\.zip$/i.test(f.name) ? 'zip' : 'archive', name: f.name };
  }
  return { files, dirs, from: 'empty' };
}

// IDE の部品(build / npm / save など)は、ファイルを path → text の Map として読み書きする(バイナリは "base64:...")。
// 本体は web-ide-kit の VFS(バイナリは Uint8Array)なので、その上に同じ形の窓口をかぶせる。
export const toVfs = (t) => (typeof t === 'string' && isBinary(t) ? toBytes(t) : t);
export const fromVfs = (v) => (v instanceof Uint8Array ? fromBytes(v) : v);

export function createState(vfs, ide, from) {
  const files = {
    has: (p) => vfs.isFile(p),
    get: (p) => { const v = vfs.read(p); return v === undefined ? undefined : fromVfs(v); },
    set: (p, t) => { vfs.write(p, toVfs(t)); return files; },
    delete: (p) => vfs.remove(p) > 0,
    keys: () => vfs.paths()[Symbol.iterator](),
    *entries() { for (const [p, v] of vfs.walk()) yield [p, fromVfs(v)]; },
    [Symbol.iterator]() { return files.entries(); },
    get size() { return vfs.size; },
  };
  const sourcePaths = () => vfs.paths('', (p) => !isVendor(p));
  return {
    files, from,
    sourcePaths,
    dirty: () => ide.dirty(),
    // 空のフォルダ(zip には "foo/" として入れる)
    get dirs() { return new Set(vfs.folders().filter((d) => !isVendor(d) && !vfs.list(d).length)); },
    toZip: async () => vfs.toZip({ filter: (p) => !isVendor(p), level: 9 }),
    markSaved: () => ide.markSaved(),
  };
}
