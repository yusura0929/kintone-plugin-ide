// dist/index.js         … npm で配る ES モジュール(fflate と、署名・esbuild の部品は依存として外に出す)
// dist/kintone-plugin-ide.iife.js … 1ファイル版(fflate も中に入れる。window.KintonePluginIDE.setup(...) で使う)
// 画面まわりのライブラリは、どちらも実行時に CDN から読む(src/deps.js)
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
// sandbox の iframe の中で動くビルド係(src/sandbox/runner.js)。先に1ファイルにして、文字列として本体に入れる
const runner = await esbuild.build({
  entryPoints: ['src/sandbox/runner.js'], bundle: true, write: false, format: 'esm', target: 'es2020',
  minify: true, legalComments: 'none', charset: 'utf8', logLevel: 'warning', external: ['https://*'],
});
const runnerCode = runner.outputFiles[0].text;
// 反映先に入れる中継(src/bridge/runtime.js)を縮めて、文字列として本体に入れる
// (式だけだと「使っていない」として消されるので、変数に入れて export してから、その式だけを取り出す)
const runtimeMin = (await esbuild.transform(`export const __bridgeRuntime = ${readFileSync('src/bridge/runtime.js', 'utf8').replace(/^\/\/.*\n/gm, '').trim().replace(/;$/, '')};`, { minify: true, format: 'esm', target: 'es2015', legalComments: 'none' })).code;
const runtimeCode = /^(?:var|const|let)\s+[\w$]+\s*=\s*([^]*?);\s*export\s*\{[^}]*\};?\s*$/.exec(runtimeMin.trim())?.[1]?.replace(/^\((function[^]*)\)$/, '$1') || '';
if (!/^function/.test(runtimeCode)) throw new Error('bridge runtime: 縮めた結果が関数ではありません');
const virtualRunner = { name: 'sandbox-runner', setup(b) {
  b.onResolve({ filter: /^virtual:bridge-runtime$/ }, () => ({ path: 'bridge-runtime', namespace: 'virtual' }));
  b.onResolve({ filter: /^virtual:sandbox-runner$/ }, () => ({ path: 'runner', namespace: 'virtual' }));
  b.onLoad({ filter: /.*/, namespace: 'virtual' }, (a) => ({ contents: `export default ${JSON.stringify(a.path === 'bridge-runtime' ? runtimeCode : runnerCode)};`, loader: 'js' }));
} };
// テンプレート(templates/<name>/)を1つの JSON にまとめて dist/templates/ に置く。
// IDE は `template <name>` で CDN から一度だけ取ってくる。取ったものは、ここで入れたハッシュと照合する
const TEXT = /\.(json|ts|tsx|js|mjs|css|scss|html|md|svg|txt|svelte|vue|ya?ml)$/i;
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const templates = {};
mkdirSync('dist/templates', { recursive: true });
for (const name of readdirSync('templates')) {
  const dir = join('templates', name);
  const meta = JSON.parse(readFileSync(join(dir, 'template.json'), 'utf8'));
  const files = walk(dir).map((f) => relative(dir, f).split('\\').join('/')).filter((f) => f !== 'template.json').sort()
    .map((f) => [f, TEXT.test(f) ? readFileSync(join(dir, f), 'utf8') : 'base64:' + readFileSync(join(dir, f)).toString('base64')]);
  const json = JSON.stringify({ ...meta, files });
  writeFileSync(`dist/templates/${name}.json`, json);
  templates[name] = { title: meta.title, description: meta.description, kind: meta.kind, integrity: 'sha384-' + createHash('sha384').update(json).digest('base64') };
  console.log(`template ${name}: ${files.length} files, ${(json.length / 1024).toFixed(1)} KB`);
}

const common = {
  entryPoints: ['src/index.js'],
  bundle: true,
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'inline',
  banner: { js: `/* kintone-plugin-ide v${version} (src/ からビルド) */` },
  logLevel: 'info',
  loader: { '.d.ts': 'text' },
  define: { __KPI_VERSION__: JSON.stringify(version), __KPI_TEMPLATES__: JSON.stringify(templates) },
  plugins: [virtualRunner],
};
const builds = [
  { ...common, format: 'esm', outfile: 'dist/index.js', external: ['https://*', 'fflate', 'kintone-plugin-web-signer', 'esbuild-plugin-browser'] },
  { ...common, format: 'iife', globalName: 'KintonePluginIDE', outfile: 'dist/kintone-plugin-ide.iife.js', external: ['https://*'] },
];
if (process.argv.includes('--watch')) for (const b of builds) await (await esbuild.context(b)).watch();
else await Promise.all(builds.map((b) => esbuild.build(b)));
