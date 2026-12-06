// Monaco (the plain monaco-editor, bundled into this package) and its workers.
// Workers are separate files next to this one. A page can't start a worker from another origin (a CDN),
// so each worker is started from a tiny blob that imports the real file.
import * as monaco from 'monaco-editor';
import { workerBootstrap, assetUrl } from './verify.js';

const WORKERS = {
  typescript: 'ts', javascript: 'ts', css: 'css', scss: 'css', less: 'css',
  html: 'html', handlebars: 'html', razor: 'html', json: 'json', yaml: 'yaml', volar: 'volar',
};
let installed = false;
/**
 * @param {string} base  where the worker files are
 * @param {{ files?: Record<string,string>, ts?: { url: string, integrity: string } }} [integrity]
 *   hashes fixed at build time. With them, each worker checks its code (and TypeScript for the Volar worker) before running it
 */
export function installMonacoEnvironment(base, integrity = {}) {
  if (installed) return monaco;
  installed = true;
  const previous = globalThis.MonacoEnvironment;
  globalThis.MonacoEnvironment = {
    ...previous,
    getWorker(_moduleId, label) {
      const file = `workers/${WORKERS[label] || 'editor'}.worker.js`;
      const url = new URL(`./${file}`, base).href;
      const hash = integrity.files?.[file];
      let code;
      if (hash) {
        const files = [[url, hash]];
        if (label === 'volar' && integrity.ts) files.unshift([integrity.ts.url, integrity.ts.integrity]);
        code = workerBootstrap(files);
      } else code = `importScripts(${JSON.stringify(assetUrl(url))});`;
      return new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), { name: label });
    },
  };
  return monaco;
}

export { languageOf } from './lang.js';

export const DEFAULT_COMPILER_OPTIONS = {
  target: 9, // ES2022 (monaco's enum doesn't list every value)
  module: 99, // ESNext
  moduleResolution: 100, // Bundler: extensionless relative imports, package.json "types"
  allowImportingTsExtensions: true,
  allowNonTsExtensions: true,
  allowJs: true,
  checkJs: false,
  strict: true,
  noEmit: true,
  esModuleInterop: true,
  skipLibCheck: true,
  resolveJsonModule: true,
  jsx: monaco.typescript.JsxEmit.ReactJSX,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], // file names, as the compiler wants them (tsconfig: "es2022")
};

// types for imports a bundler understands but TypeScript doesn't
// (.svelte is declared by the svelte package itself)
export const ENV_DTS = `
declare module '*.vue' { const component: any; export default component; }
declare module '*.css' { const css: string; export default css; }
declare module '*.scss' { const css: string; export default css; }
declare module '*.sass' { const css: string; export default css; }
declare module '*.less' { const css: string; export default css; }
declare module '*.yaml' { const data: any; export default data; }
declare module '*.yml' { const data: any; export default data; }
declare module '*.svg' { const url: string; export default url; }
declare module '*.png' { const url: string; export default url; }
declare module '*.jpg' { const url: string; export default url; }
declare module '*.gif' { const url: string; export default url; }
declare module '*.webp' { const url: string; export default url; }
declare module '*.py' { const source: string; export default source; }
declare module '*.sql' { const text: string; export default text; }
declare module '*.csv' { const text: string; export default text; }
declare module '*.tsv' { const text: string; export default text; }
declare module '*.xml' { const text: string; export default text; }
declare module '*.txt' { const text: string; export default text; }
declare module '*.md' { const text: string; export default text; }
declare module '*.html' { const text: string; export default text; }
declare module '*.wasm' { const bytes: Uint8Array; export default bytes; }
declare module '*?worker' { const WorkerClass: { new (options?: WorkerOptions): Worker }; export default WorkerClass; }
declare module '*?raw' { const text: string; export default text; }
declare module '*?url' { const url: string; export default url; }
`;

export { monaco };

// tsconfig.json → monaco's compiler options (names as in tsconfig, values as monaco wants them)
export function stripJsonComments(text) {
  let out = '', i = 0, inStr = false;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (inStr) { out += c; if (c === '\\') { out += n ?? ''; i += 2; continue; } if (c === '"') inStr = false; i++; continue; }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++; i += 2; continue; }
    out += c; i++;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}
const ENUMS = {
  target: () => ({ es3: 0, es5: 1, es6: 2, es2015: 2, es2016: 3, es2017: 4, es2018: 5, es2019: 6, es2020: 7, es2021: 8, es2022: 9, es2023: 10, es2024: 11, esnext: 99 }),
  module: () => ({ none: 0, commonjs: 1, amd: 2, umd: 3, system: 4, es6: 5, es2015: 5, es2020: 6, es2022: 7, esnext: 99, node16: 100, node18: 101, nodenext: 199, preserve: 200 }),
  jsx: () => ({ preserve: 1, react: 2, 'react-native': 3, 'react-jsx': 4, 'react-jsxdev': 5 }),
  moduleResolution: () => ({ classic: 1, node: 2, node10: 2, node16: 3, nodenext: 99, bundler: 100 }),
  newLine: () => ({ crlf: 0, lf: 1 }),
  moduleDetection: () => ({ legacy: 1, auto: 2, force: 3 }),
};
export function compilerOptionsFromJson(json = {}) {
  const out = {};
  for (const [k, v] of Object.entries(json || {})) {
    if (ENUMS[k] && typeof v === 'string') {
      const table = ENUMS[k]();
      const hit = Object.entries(table).find(([name]) => name.toLowerCase() === v.toLowerCase());
      if (hit) out[k] = hit[1];
    } else if (k === 'lib' && Array.isArray(v)) out.lib = v.map((x) => `lib.${String(x).toLowerCase()}.d.ts`);
    // URLs in types (written for other editors) can't be resolved here
    else if (k === 'types' && Array.isArray(v)) { const t = v.filter((x) => !/^https?:/.test(x)); if (t.length) out.types = t; }
    else out[k] = v;
  }
  return out;
}
