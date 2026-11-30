// 外部ライブラリの読み込みは全部ここに集める。
// 自分のプロジェクトでバンドルするときは、ここの import(CONFIG.CDN.xxx) を
// import('modern-monaco') のような素の指定に変えれば、npm のパッケージがそのまま入る。
import { CONFIG } from './config.js';
import { workspaceFS } from './ide/workspace-fs.js';

const once = (fn) => { let p; return () => (p ??= fn()); };

export const loadTrees = once(() => import(CONFIG.CDN.trees));
export const loadValidator = once(() => import(CONFIG.CDN.validator).then((m) => m.default || m));
export const loadXterm = once(async () => {
  const [{ Terminal }, { FitAddon }, { Readline }] = await Promise.all([
    import(CONFIG.CDN.xterm), import(CONFIG.CDN.xtermFit), import(CONFIG.CDN.xtermReadline),
  ]);
  return { Terminal, FitAddon, Readline, css: CONFIG.CDN.xtermCss };
});
export const loadPrettier = once(async () => {
  const [prettier, ...plugins] = await Promise.all([import(CONFIG.CDN.prettier), ...CONFIG.CDN.prettierPlugins.map((u) => import(u))]);
  return { prettier, plugins: plugins.map((p) => p.default || p) };
});
export const loadEsbuild = once(async () => {
  const es = await import(CONFIG.CDN.esbuild);
  try { await es.initialize({ wasmURL: CONFIG.CDN.esbuildWasm }); } catch (e) {
    if (!/more than once/.test(e.message)) throw e; // 同じページで2回目に開いた時は初期化済み
  }
  return es;
});
// modern-monaco はページに1回しか init できないので、ファイルシステムは差し替えのきく1つを渡す
export const loadMonaco = once(async () => {
  const m = await import(CONFIG.CDN.monaco);
  const workspace = new m.Workspace({ name: 'kintone-plugin-ide', customFS: workspaceFS });
  return m.init({ defaultTheme: CONFIG.THEME, workspace });
});

// .svelte / .vue / .scss / .less / .yaml のコンパイラ
const compilers = new Map();
export function loadCompiler(name, range = '') {
  const url = CONFIG.CDN.compilers[name].replace(':range', range);
  if (!compilers.has(url)) compilers.set(url, import(url).catch((e) => { compilers.delete(url); throw new Error(`${name} のコンパイラを読めませんでした: ${e.message}`); }));
  return compilers.get(url);
}
