// Monaco (the plain monaco-editor, bundled into this package) and its workers.
// Workers are separate files next to this one. A page can't start a worker from another origin (a CDN),
// so each worker is started from a tiny blob that imports the real file.
import * as monaco from 'monaco-editor';

const WORKERS = {
  typescript: 'ts', javascript: 'ts', css: 'css', scss: 'css', less: 'css',
  html: 'html', handlebars: 'html', razor: 'html', json: 'json',
};
let installed = false;
export function installMonacoEnvironment(base) {
  if (installed) return monaco;
  installed = true;
  const previous = globalThis.MonacoEnvironment;
  globalThis.MonacoEnvironment = {
    ...previous,
    getWorker(_moduleId, label) {
      const url = new URL(`./workers/${WORKERS[label] || 'editor'}.worker.js`, base).href;
      const blob = new Blob([`importScripts(${JSON.stringify(url)});`], { type: 'text/javascript' });
      return new Worker(URL.createObjectURL(blob), { name: label });
    },
  };
  return monaco;
}

export { languageOf } from './lang.js';

export const DEFAULT_COMPILER_OPTIONS = {
  target: monaco.typescript.ScriptTarget.ES2022,
  module: monaco.typescript.ModuleKind.ESNext,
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
  lib: ['es2022', 'dom', 'dom.iterable'],
};

// types for imports a bundler understands but TypeScript doesn't
export const ENV_DTS = `
declare module '*.svelte' { const component: any; export default component; }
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
`;

export { monaco };
