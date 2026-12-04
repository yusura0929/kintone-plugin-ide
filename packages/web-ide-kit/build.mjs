// dist/index.js (+ chunks)  ES module. monaco, dockview, xterm are bundled in
// dist/index.css            monaco / xterm styles (+ the codicon font)
// dist/workers/*.worker.js  monaco's workers (classic scripts, started from a blob so a CDN works)
// dist/bundle.js            the same as index.js in one file (no chunks), for hosts that check its hash before running it
// dist/integrity.json       sha384 of every file above. Workers, CSS and TypeScript are also checked at run time (hashes built in)
import * as esbuild from 'esbuild';
import { rmSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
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
// TypeScript first, then the worker (when the host checks hashes, TypeScript is loaded before this file and self.ts is set)
{
  const f = 'dist/workers/volar.worker.js';
  writeFileSync(f, `self.process ??= { env: {}, cwd: () => '/', platform: 'browser', versions: {}, argv: [], nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)) };\nif (!self.ts) importScripts(${JSON.stringify(TS_URL)});\n` + readFileSync(f, 'utf8'));
}
await esbuild.build({
  entryPoints: Object.entries(workers).map(([out, i]) => ({ in: i, out: `${out}.worker` })),
  outdir: 'dist/workers', bundle: true, format: 'iife', minify: true, target: 'es2020', logLevel: 'warning', legalComments: 'none',
});
const sri = (buf) => `sha384-${createHash('sha384').update(buf).digest('base64')}`;
const files = {};
for (const f of readdirSync('dist/workers')) files[`workers/${f}`] = sri(readFileSync(join('dist/workers', f)));
// TypeScript for the Volar worker (from the CDN): its hash, so the worker can check it.
// The same file is in node_modules when the version matches (no network needed); otherwise download it
const tsVersion = /typescript@([^/]+)\//.exec(TS_URL)[1];
let tsBytes;
try {
  const local = require.resolve('typescript/package.json');
  if (JSON.parse(readFileSync(local, 'utf8')).version === tsVersion) tsBytes = readFileSync(join(local, '..', 'lib', 'typescript.js'));
} catch { /* not installed */ }
if (!tsBytes) {
  const tsRes = await fetch(TS_URL);
  if (!tsRes.ok) throw new Error(`${TS_URL}: ${tsRes.status}`);
  tsBytes = Buffer.from(await tsRes.arrayBuffer());
}
const ts = { url: TS_URL, integrity: sri(tsBytes) };

const main = (define) => ({
  entryPoints: ['src/index.js'],
  outdir: 'dist', bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2020',
  chunkNames: 'chunk-[hash]', assetNames: '[name]-[hash]',
  loader: { '.ttf': 'file' }, external: ['https://*'],
  logLevel: 'warning', legalComments: 'none', metafile: true, define,
});
// 1st pass: to get index.css (it doesn't depend on the hashes); 2nd pass: with every hash built in
await esbuild.build(main({ __WIK_INTEGRITY__: JSON.stringify({ files, ts }) }));
files['index.css'] = sri(readFileSync('dist/index.css'));
const define = { __WIK_INTEGRITY__: JSON.stringify({ files, ts }) };
const r = await esbuild.build(main(define));
// one-file version (same code, no chunks). Its CSS is the same as index.css, so only the JS is written
const one = await esbuild.build({
  entryPoints: ['src/index.js'], bundle: true, format: 'esm', minify: true, target: 'es2020',
  outfile: 'dist/bundle.js', write: false, loader: { '.ttf': 'file' }, assetNames: '[name]-[hash]', external: ['https://*'],
  logLevel: 'warning', legalComments: 'none', define,
});
writeFileSync('dist/bundle.js', one.outputFiles.find((f) => f.path.endsWith('bundle.js')).contents);

// integrity.json: every file in dist (for hosts that pin bundle.js or index.js)
const all = {};
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else all[p.slice('dist/'.length)] = sri(readFileSync(p)); } };
walk('dist');
writeFileSync('dist/integrity.json', JSON.stringify({ ts, files: all }, null, 2) + '\n');
const sizes = Object.entries(r.metafile.outputs).filter(([f]) => !f.includes('chunk-')).map(([f, o]) => `${f} ${(o.bytes / 1024).toFixed(0)}KB`);
console.log(sizes.join('\n'));
console.log(`dist/bundle.js ${(statSync('dist/bundle.js').size / 1024).toFixed(0)}KB  ${all['bundle.js']}`);
