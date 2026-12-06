// 外部ライブラリの読み込みは全部ここに集める。
// どれも中身のハッシュを照合してから使う(secure/fetch.js)。決めておいたハッシュが無いものは、初めて読んだときのものを覚えて照合する。
// esbuild・コンパイラ・manifest の検証は、kintone の画面ではなく sandbox の iframe の中で動かす(sandbox/host.js)。
import { CONFIG } from './config.js';
import { importVerified, fetchTextVerified, prefetchVerified } from './secure/fetch.js';

const once = (fn) => { let p; return () => (p ??= fn().catch((e) => { p = undefined; throw e; })); };
const integrityOf = (url) => {
  const v = CONFIG.INTEGRITY[url];
  return v && !/HASH$/.test(v) ? v : undefined; // まだ決まっていない(…HASH)ものは、初回のハッシュを覚える
};

// 画面(web-ide-kit)。1ファイル版を照合して blob から読む。base はワーカー・CSS の置き場所
export const kitBase = () => new URL('.', CONFIG.CDN.kit).href;
export const loadKit = once(async () => {
  const url = CONFIG.CDN.kit;
  if (!/\/bundle\.js(\?|$)/.test(url)) return import(/* @vite-ignore */ url); // 分割版(古い指定)はそのまま
  return importVerified(url, { integrity: integrityOf(url) });
});

// kintone の型(データ)
export const loadKintoneDts = () => fetchTextVerified(CONFIG.CDN.kintoneDts, { integrity: integrityOf(CONFIG.CDN.kintoneDts) });

export { integrityOf };

// 先読み: 詳細画面を開いた時点で、画面・型・esbuild を手元に置いておく(「IDEで開く」を押してからの待ちを減らす)
let prefetched = false;
export function prefetch() {
  if (prefetched || typeof caches === 'undefined' || CONFIG.ASSETS?.app) return; // アセットを使うなら先読みは要らない
  prefetched = true;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
  idle(async () => {
    for (const url of [CONFIG.CDN.kit, CONFIG.CDN.kintoneDts, CONFIG.CDN.esbuild, CONFIG.CDN.esbuildWasm]) {
      if (/\/bundle\.js(\?|$)/.test(url) || url !== CONFIG.CDN.kit) await prefetchVerified(url, { integrity: integrityOf(url) }).catch(() => {});
    }
  });
}

// 古い版のキャッシュを消す(画面・esbuild・型。版が変わったら前の版は要らない)。esm.sh のものはプロジェクトをまたいで使うので残す
export async function cleanupCaches() {
  if (typeof caches === 'undefined') return 0;
  const dirOf = (u) => u.slice(0, u.lastIndexOf('/') + 1);
  const families = [/\/web-ide-kit@[^/]+\//, /\/esbuild-wasm@[^/]+\//, /\/@kintone\/dts-gen@[^/]+\//];
  const current = [kitBase(), dirOf(CONFIG.CDN.esbuild).replace(/\/esm\/$/, '/'), dirOf(CONFIG.CDN.kintoneDts)];
  const kept = (url) => !families.some((f) => f.test(url)) || current.some((c) => url.startsWith(c));
  let n = 0;
  for (const name of ['kintone-plugin-ide:cdn:v1', 'web-ide-kit:cdn:v1']) {
    const cache = await caches.open(name).catch(() => null);
    if (!cache) continue;
    for (const req of await cache.keys().catch(() => [])) if (!kept(req.url)) { await cache.delete(req).catch(() => {}); n++; }
  }
  return n;
}
