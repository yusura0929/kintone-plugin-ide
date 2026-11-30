// IDE が持つ状態。ファイルは path → text の Map(バイナリは "base64:...")
// レコードには、ソース一式を zip にして添付ファイルのフィールドに保存する。
import { F } from '../config.js';
import { zipSync, unzipSync } from 'fflate';
import { downloadFile } from '../kintone/api.js';
import { fromBytes, toBytes } from '../util/bytes.js';
import { normalize, isVendor } from '../util/path.js';

export async function readSources(record) {
  const files = new Map(), dirs = new Set();
  const f = record[F.source]?.value?.[0];
  if (f) {
    const entries = unzipSync(await downloadFile(f.fileKey));
    for (const [raw, bytes] of Object.entries(entries)) {
      const p = normalize(raw);
      if (!p || isVendor(p)) continue;
      if (raw.endsWith('/')) dirs.add(p); else files.set(p, fromBytes(bytes));
    }
    return { files, dirs, from: 'zip', name: f.name };
  }
  // 前の版(サブテーブル)からの引っ越し
  const L = F.legacy;
  for (const row of record[L?.files]?.value || []) {
    const raw = row.value[L.path].value || '';
    const p = normalize(raw);
    if (!p || isVendor(p)) continue;
    if (raw.endsWith('/')) dirs.add(p); else files.set(p, row.value[L.content].value || '');
  }
  return { files, dirs, from: files.size || dirs.size ? 'legacy' : 'empty' };
}

export function createState({ files: loaded, dirs: loadedDirs, from }) {
  const files = new Map(loaded); // 今の内容(node_modules も含む)
  const saved = from === 'legacy' ? new Map() : new Map(loaded); // 引っ越し前は「全部未保存」扱いにして、保存で zip に移す
  const dirs = new Set(loadedDirs); // 空でも残すフォルダ(zip には "foo/" として入れる)
  const savedDirs = new Set(from === 'legacy' ? [] : loadedDirs);
  const sourcePaths = () => [...files.keys()].filter((p) => !isVendor(p));
  const dirty = () => {
    const changed = sourcePaths().filter((p) => files.get(p) !== saved.get(p));
    const removed = [...saved.keys()].filter((p) => !files.has(p));
    const dirChanged = [...dirs].filter((d) => !savedDirs.has(d)).concat([...savedDirs].filter((d) => !dirs.has(d))).map((d) => d + '/');
    return changed.concat(removed, dirChanged);
  };
  // 中にファイルがあるフォルダは、わざわざ覚えておかなくていい
  const pruneDirs = () => { for (const d of dirs) if ([...files.keys()].some((f) => f.startsWith(d + '/'))) dirs.delete(d); };
  async function toZip() {
    pruneDirs();
    const entries = {};
    for (const p of sourcePaths().sort()) entries[p] = toBytes(files.get(p));
    for (const d of dirs) entries[d + '/'] = new Uint8Array(0);
    return zipSync(entries, { level: 9 });
  }
  const markSaved = () => {
    saved.clear(); for (const p of sourcePaths()) saved.set(p, files.get(p));
    savedDirs.clear(); for (const d of dirs) savedDirs.add(d);
  };
  return { files, saved, dirs, from, sourcePaths, dirty, toZip, markSaved, pruneDirs };
}
