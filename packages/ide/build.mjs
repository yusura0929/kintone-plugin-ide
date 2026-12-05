// dist/index.js         … npm で配る ES モジュール(fflate と、署名・esbuild の部品は依存として外に出す)
// dist/kintone-plugin-ide.iife.js … 1ファイル版(fflate も中に入れる。window.KintonePluginIDE.setup(...) で使う)
// 画面まわりのライブラリは、どちらも実行時に CDN から読む(src/deps.js)
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';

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
const common = {
  entryPoints: ['src/index.js'],
  bundle: true,
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'inline',
  banner: { js: `/* kintone-plugin-ide v${version} (src/ からビルド) */` },
  logLevel: 'info',
  loader: { '.d.ts': 'text' },
  plugins: [virtualRunner],
};
const builds = [
  { ...common, format: 'esm', outfile: 'dist/index.js', external: ['https://*', 'fflate', 'kintone-plugin-web-signer', 'esbuild-plugin-browser'] },
  { ...common, format: 'iife', globalName: 'KintonePluginIDE', outfile: 'dist/kintone-plugin-ide.iife.js', external: ['https://*'] },
];
if (process.argv.includes('--watch')) for (const b of builds) await (await esbuild.context(b)).watch();
else await Promise.all(builds.map((b) => esbuild.build(b)));
