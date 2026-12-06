// 外から読むファイルを、中身のハッシュで確かめてから使う。
//   integrity あり … 決めておいたハッシュ(sha384-...)と照合する。違えば使わない
//   integrity なし … 初めて読んだときのハッシュを覚えて(IndexedDB)、次からはそれと照合する(TOFU)
// 確かめた中身は Cache Storage に置き、次からは通信しない(開くのが速くなる)。置いたものも毎回照合する。
import { idbGet, idbSet } from '../util/idb.js';
import { assetsReady, assetEntry } from '../assets.js';

const CACHE = 'kintone-plugin-ide:cdn:v1';
const PIN = (url) => `pin:${url}`;

export class IntegrityError extends Error {
  constructor(url, expected, actual, pinned, locked = false) {
    super(`${url} の中身が${locked ? ' kpi-lock.json の記録と' : pinned ? '前に読んだときと' : '決めておいたものと'}違うので、読み込みを止めました。${pinned ? '配信元で作り直されただけのこともあります。中身を確かめて問題なければ、ターミナルで trust ' + url + ' と打つと記録し直します' : 'CDN の中身がすり替わっている可能性があります'}`);
    this.name = 'IntegrityError';
    Object.assign(this, { url, expected, actual, pinned });
  }
}

const b64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export async function sha384(buf) {
  return `sha384-${b64(await crypto.subtle.digest('SHA-384', buf))}`;
}

const openCache = () => (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(CACHE).catch(() => null));
const inflight = new Map();

/**
 * @param {string} url
 * @param {{ integrity?: string, pin?: boolean, cache?: boolean, lookup?: (url: string) => string|undefined, record?: (url: string, hash: string) => void }} [o]
 *   pin: integrity が無いとき、初回のハッシュを覚えて照合する(既定 true)
 *   cache: Cache Storage に置く(既定 true)
 *   lookup / record: プロジェクトの記録(kpi-lock.json)から期待するハッシュを引く / 確かめたハッシュを書き込む
 * @returns {Promise<ArrayBuffer>}
 */
export function fetchVerified(url, o = {}) {
  const key = `${url}#${o.integrity || ''}`;
  if (!inflight.has(key)) inflight.set(key, load(url, o).finally(() => inflight.delete(key)));
  return inflight.get(key);
}

async function load(url, { integrity, pin = true, cache: useCache = true, lookup, record } = {}) {
  // 0. アセット(kintone に添付した写し)にあれば、そこから。照合は IDE に決めてあるハッシュ、無ければアセットの記録と
  await assetsReady();
  const packed = assetEntry(url);
  if (packed) {
    const buf = packed.data.slice().buffer;
    const want = integrity || packed.integrity;
    const actual = await sha384(buf);
    if (want && actual !== want) {
      const e = new IntegrityError(url, want, actual, false, false);
      e.message = `${url} のアセットの中身が決めておいたものと違うので、読み込みを止めました(アセットの zip がこの IDE の版と合っていないか、書き換えられています)`;
      throw e;
    }
    return buf;
  }
  const locked = !integrity && pin ? lookup?.(url) : undefined;
  const pinned = integrity || locked ? undefined : pin ? await idbGet(PIN(url)) : undefined;
  const expected = integrity || locked || pinned;
  const cache = useCache ? await openCache() : null;
  // 1. 手元に置いたもの(これも照合する)
  if (cache && expected) {
    const hit = await cache.match(url).catch(() => null);
    if (hit) {
      const buf = await hit.arrayBuffer();
      if ((await sha384(buf)) === expected) { if (!integrity && pin) record?.(url, expected); return buf; }
      await cache.delete(url).catch(() => {});
    }
  }
  // 2. 取ってくる(integrity があればブラウザも照合する)
  const res = await fetch(url, integrity ? { integrity, credentials: 'omit' } : { credentials: 'omit' }).catch((e) => {
    if (integrity && /integrity|SRI/i.test(String(e))) throw new IntegrityError(url, integrity, '(ブラウザが拒否)', false);
    // ブラウザはハッシュの不一致を「Failed to fetch」としか返さないことがある
    throw new Error(`${url} を読めませんでした: ${e.message}${integrity ? '(通信の失敗か、中身が決めておいたハッシュと違うか)' : ''}`);
  });
  if (!res.ok) throw new Error(`${url} を読めませんでした (${res.status})`);
  const buf = await res.arrayBuffer();
  const actual = await sha384(buf);
  if (expected && actual !== expected) throw new IntegrityError(url, expected, actual, !integrity, !!locked);
  if (!integrity && pin) {
    if (!pinned) await idbSet(PIN(url), actual); // 初めて読んだもの: ハッシュを覚える(次からはこれと照合)
    record?.(url, actual);
  }
  if (cache) await cache.put(url, new Response(buf.slice(0), { headers: { 'content-type': res.headers.get('content-type') || 'application/octet-stream' } })).catch(() => {});
  return buf;
}

export async function fetchTextVerified(url, o) {
  return new TextDecoder().decode(await fetchVerified(url, o));
}

/** 覚えたハッシュを捨てる(次に読んだときのものを覚え直す) */
export async function forgetPin(url) {
  await idbSet(PIN(url), undefined);
  const cache = await openCache();
  if (cache) await cache.delete(url).catch(() => {});
}

/** 手元に置いたもの(Cache Storage)を全部消す。覚えたハッシュは残す */
export async function clearCdnCache() {
  if (typeof caches !== 'undefined') await caches.delete(CACHE).catch(() => {});
}

// esm.sh の入口("export * from "/pkg@1.2.3/es2020/x.bundle.mjs"")は、版を解決するだけの短いファイル。
// 中身(ハッシュを覚えるもの)は、その先の版が決まった URL の方。
const STUB = /^(\s*(\/\*[^]*?\*\/|\/\/[^\n]*)\s*)*(export\s+(\*|\{\s*default\s*\})\s+from\s+"(\/[^"]+)";\s*)+$/;
export function stubTarget(text, base) {
  if (text.length > 4096 || !STUB.test(text)) return null;
  const m = /from\s+"(\/[^"]+)"/.exec(text);
  return m ? new URL(m[1], base).href : null;
}

/**
 * ES モジュールのテキストを、確かめてから返す。esm.sh の入口なら、その先の本体を返す。
 * 本体は1ファイルで完結している(?bundle)ことが前提。中にほかの URL の import があれば、読み込む時に失敗する。
 */
export async function moduleTextVerified(url, o = {}) {
  // 入口は版の範囲("@5")で中身が変わるので、入口そのものは覚えない
  const head = await fetchVerified(url, { ...o, pin: false, cache: !!o.integrity, lookup: undefined, record: undefined });
  const text = new TextDecoder().decode(head);
  if (o.integrity) return text;
  const target = stubTarget(text, url);
  if (target) return fetchTextVerified(target, o);
  await checkPin(url, head, o); // 入口でなければ、それ自体を覚えて照合する
  return text;
}

async function checkPin(url, buf, { lookup, record } = {}) {
  const locked = lookup?.(url);
  const expected = locked || await idbGet(PIN(url));
  const actual = await sha384(buf);
  if (expected && expected !== actual) throw new IntegrityError(url, expected, actual, true, !!locked);
  if (!expected) await idbSet(PIN(url), actual);
  record?.(url, actual);
}

/** 確かめたテキストを blob URL から import する */
export async function importVerified(url, o = {}) {
  const text = await moduleTextVerified(url, o);
  const blobUrl = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  try { return await import(/* @vite-ignore */ blobUrl); } finally { setTimeout(() => URL.revokeObjectURL(blobUrl), 60000); }
}

/** 先読み: 手元に無ければ取ってきて照合して置く(あれば何もしない。使うときにまた照合する) */
export async function prefetchVerified(url, o = {}) {
  const cache = await openCache();
  if (cache && (await cache.match(url).catch(() => null))) return false;
  await fetchVerified(url, o);
  return true;
}
