// 外部ライブラリの読み込みは全部ここに集める(CDN から使う時に読む)
import { CONFIG } from './config.js';

const once = (fn) => { let p; return () => (p ??= fn()); };

export const loadKit = once(() => import(/* @vite-ignore */ CONFIG.CDN.kit));
export const loadValidator = once(() => import(CONFIG.CDN.validator).then((m) => m.default || m));
export const loadEsbuild = once(async () => {
  const es = await import(CONFIG.CDN.esbuild);
  try { await es.initialize({ wasmURL: CONFIG.CDN.esbuildWasm }); } catch (e) {
    if (!/more than once/.test(e.message)) throw e; // 同じページで2回目に開いた時は初期化済み
  }
  return es;
});

// .svelte / .vue / .scss / .less / .yaml のコンパイラ
const compilers = new Map();
export function loadCompiler(name, range = '') {
  const url = CONFIG.CDN.compilers[name].replace(':range', range);
  if (!compilers.has(url)) compilers.set(url, import(url).catch((e) => { compilers.delete(url); throw new Error(`${name} のコンパイラを読めませんでした: ${e.message}`); }));
  return compilers.get(url);
}
