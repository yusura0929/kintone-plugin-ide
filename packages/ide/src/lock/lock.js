// kpi-lock.json: このプロジェクトが使う外のコードの「版」と「中身のハッシュ」の記録。ソースと一緒にレコードに保存する。
//   packages: npm のパッケージ(package.json の範囲 → 実際の版、node_modules に置いた中身のハッシュ)
//   cdn:      CDN のモジュール(コンパイラ・Svelte などのランタイム・Prettier・manifest の検証)の URL → ハッシュ
// 照合の基準がブラウザ(誰でも書き換えられる)ではなくレコードになるので、チームで同じものを使え、変わったら差分に出る。
import { sha384 } from '../secure/fetch.js';

export const LOCK_FILE = 'kpi-lock.json';
const enc = new TextEncoder();
export const hashText = (text) => sha384(typeof text === 'string' ? enc.encode(text) : text);

export class LockMismatchError extends Error {
  constructor(what, expected, actual) {
    super(`${what} の中身が ${LOCK_FILE} の記録と違うので止めました。配信元で作り直されただけのこともあります。中身を確かめて問題なければ trust ${what} で記録し直せます`);
    this.name = 'LockMismatchError';
    Object.assign(this, { what, expected, actual });
  }
}

/**
 * @param {{ read(): string|undefined, write(text: string): void, log: { info(t: string): void, warn(t: string): void } }} io
 */
export function createLock(io) {
  let data, broken, lastText;
  // ファイルを手で直したり、下書きを戻したりしたときに読み直す
  const parse = (text) => {
    data = { lockfileVersion: 1, packages: {}, cdn: {} };
    broken = false;
    lastText = text;
    if (!text) return;
    try {
      const j = JSON.parse(text);
      data = { lockfileVersion: 1, packages: j.packages || {}, cdn: j.cdn || {} };
    } catch (e) {
      broken = true;
      io.log.warn(`${LOCK_FILE} が JSON として読めません(${e.message})。直すまで、記録は書き足さず、照合はブラウザの記録だけで行います`);
    }
  };
  parse(io.read());
  let dirty = false, timer = null, told = false;
  const sync = () => { if (!dirty) { const t = io.read(); if (t !== lastText) parse(t); } };
  const flush = () => {
    timer = null;
    if (!dirty || broken) return;
    dirty = false;
    const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
    const text = JSON.stringify({ lockfileVersion: 1, packages: sorted(data.packages), cdn: sorted(data.cdn) }, null, 2) + '\n';
    lastText = text;
    io.write(text);
    if (!told) { told = true; io.log.info(`${LOCK_FILE} を更新しました(保存すると残ります)`); }
  };
  const changed = () => { dirty = true; timer ??= setTimeout(flush, 0); };

  return {
    get broken() { return broken; },
    /** その名前の記録(range が違えば null: package.json が変わった) */
    pkg(name, range) { sync();
      const p = data.packages[name];
      return p && (range === undefined || p.range === (range || '')) ? p : null;
    },
    setPkg(name, range, version, shared = false) { sync();
      const old = data.packages[name];
      if (old && old.range === (range || '') && old.version === version) return old;
      data.packages[name] = { version, range: range || '', ...(shared ? { shared: true } : {}), files: {} };
      changed();
      return data.packages[name];
    },
    removePkg(name) { sync(); if (data.packages[name]) { delete data.packages[name]; changed(); } },
    /** node_modules に置く中身の照合。記録が無ければ覚える */
    async checkFile(name, file, text) { sync();
      const p = data.packages[name];
      if (!p) return;
      const actual = await hashText(text);
      const expected = p.files?.[file];
      if (expected && expected !== actual) throw new LockMismatchError(name, expected, actual);
      if (!expected && !broken) { p.files = { ...(p.files || {}), [file]: actual }; changed(); }
    },
    fileHash(name, file) { sync(); return data.packages[name]?.files?.[file]; },
    forgetPkgFiles(name) { sync(); if (data.packages[name]) { data.packages[name].files = {}; changed(); return true; } return false; },
    url(u) { sync(); return data.cdn[u]; },
    setUrl(u, hash) { sync(); if (!broken && data.cdn[u] !== hash) { data.cdn[u] = hash; changed(); } },
    forgetUrl(u) { sync(); if (data.cdn[u]) { delete data.cdn[u]; changed(); return true; } return false; },
    /** 使われていない記録を消す(package.json に無いパッケージ) */
    prune(names) { sync();
      for (const n of Object.keys(data.packages)) if (!names.includes(n)) { delete data.packages[n]; changed(); }
    },
    flush,
  };
}
