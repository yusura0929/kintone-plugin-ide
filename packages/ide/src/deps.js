// 外部ライブラリの読み込みは全部ここに集める。
// どれも中身のハッシュを照合してから使う(secure/fetch.js)。決めておいたハッシュが無いものは、初めて読んだときのものを覚えて照合する。
// esbuild・コンパイラ・manifest の検証は、kintone の画面ではなく sandbox の iframe の中で動かす(sandbox/host.js)。
import { CONFIG } from './config.js';
import { importVerified, fetchTextVerified } from './secure/fetch.js';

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

// Prettier など、画面の側で使う CDN のモジュール(初回のハッシュを覚えて照合)
export const importModule = (url) => importVerified(url, { integrity: integrityOf(url) });

export { integrityOf };
