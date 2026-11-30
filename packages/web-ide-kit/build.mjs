// dist/index.js (+ chunks)  ES module. monaco, dockview, xterm are bundled in
// dist/index.css            monaco / xterm styles (+ the codicon font)
// dist/workers/*.worker.js  monaco's workers (classic scripts, started from a blob so a CDN works)
import * as esbuild from 'esbuild';
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

rmSync('dist', { recursive: true, force: true });
const M = '../../node_modules/monaco-editor/esm/vs';
const workers = {
  editor: `${M}/editor/editor.worker.js`,
  ts: `${M}/languages/features/typescript/ts.worker.js`,
  css: `${M}/languages/features/css/css.worker.js`,
  html: `${M}/languages/features/html/html.worker.js`,
  json: `${M}/languages/features/json/json.worker.js`,
};
// language workers for .vue / .svelte (Volar) and .yaml. TypeScript is loaded from a CDN in the worker (not bundled)
const TS_URL = 'https://cdn.jsdelivr.net/npm/typescript@5.9.3/lib/typescript.js';
const nodeShims = { name: 'node-shims', setup(b) {
  b.onResolve({ filter: /^typescript$/ }, () => ({ path: 'typescript', namespace: 'shim' }));
  b.onResolve({ filter: /^monaco-editor\/esm\// }, (a) => ({ path: require.resolve('../../node_modules/' + a.path) }));
  b.onResolve({ filter: /^(path|node:path)$/ }, () => ({ path: require.resolve('path-browserify') }));
  b.onResolve({ filter: /^(fs|os|module|url|node:fs|node:os|node:module|node:url|perf_hooks|crypto|inspector)$/ }, () => ({ path: 'empty', namespace: 'shim' }));
  b.onLoad({ filter: /^typescript$/, namespace: 'shim' }, () => ({ contents: 'module.exports = self.ts;', loader: 'js' }));
  b.onLoad({ filter: /^empty$/, namespace: 'shim' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
} };
await esbuild.build({
  entryPoints: [{ in: 'src/workers/volar.worker.js', out: 'volar.worker' }, { in: '../../node_modules/monaco-yaml/yaml.worker.js', out: 'yaml.worker' }],
  outdir: 'dist/workers', bundle: true, format: 'iife', minify: !process.env.DEBUG, target: 'es2020', logLevel: 'warning', legalComments: 'none',
  plugins: [nodeShims], define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}', global: 'self', __dirname: 'undefined' },
  mainFields: ['browser', 'module', 'main'],
});
// TypeScript first, then the worker
{
  const { readFileSync, writeFileSync } = await import('node:fs');
  const f = 'dist/workers/volar.worker.js';
  writeFileSync(f, `self.process ??= { env: {}, cwd: () => '/', platform: 'browser', versions: {}, argv: [], nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)) };\nimportScripts(${JSON.stringify(TS_URL)});\n` + readFileSync(f, 'utf8'));
}
await esbuild.build({
  entryPoints: Object.entries(workers).map(([out, i]) => ({ in: i, out: `${out}.worker` })),
  outdir: 'dist/workers', bundle: true, format: 'iife', minify: true, target: 'es2020', logLevel: 'warning', legalComments: 'none',
});
await esbuild.build({
  entryPoints: ['src/index.js'],
  outdir: 'dist', bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2020',
  chunkNames: 'chunk-[hash]', assetNames: '[name]-[hash]',
  loader: { '.ttf': 'file' }, external: ['https://*'],
  logLevel: 'warning', legalComments: 'none', metafile: true,
}).then((r) => {
  const sizes = Object.entries(r.metafile.outputs).filter(([f]) => !f.includes('chunk-')).map(([f, o]) => `${f} ${(o.bytes / 1024).toFixed(0)}KB`);
  console.log(sizes.join('\n'));
});
