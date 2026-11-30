// dist/index.js (+ chunks)  ES module. monaco, dockview, xterm are bundled in
// dist/index.css            monaco / xterm styles (+ the codicon font)
// dist/workers/*.worker.js  monaco's workers (classic scripts, started from a blob so a CDN works)
import * as esbuild from 'esbuild';
import { rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
const M = '../../node_modules/monaco-editor/esm/vs';
const workers = {
  editor: `${M}/editor/editor.worker.js`,
  ts: `${M}/languages/features/typescript/ts.worker.js`,
  css: `${M}/languages/features/css/css.worker.js`,
  html: `${M}/languages/features/html/html.worker.js`,
  json: `${M}/languages/features/json/json.worker.js`,
};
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
