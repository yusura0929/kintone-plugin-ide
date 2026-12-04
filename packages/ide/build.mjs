// dist/index.js         … npm で配る ES モジュール(fflate と、署名・esbuild の部品は依存として外に出す)
// dist/kintone-plugin-ide.iife.js … 1ファイル版(fflate も中に入れる。window.KintonePluginIDE.setup(...) で使う)
// 画面まわりのライブラリは、どちらも実行時に CDN から読む(src/deps.js)
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const common = {
  entryPoints: ['src/index.js'],
  bundle: true,
  target: 'es2020',
  charset: 'utf8',
  legalComments: 'inline',
  banner: { js: `/* kintone-plugin-ide v${version} (src/ からビルド) */` },
  logLevel: 'info',
  loader: { '.d.ts': 'text' },
};
const builds = [
  { ...common, format: 'esm', outfile: 'dist/index.js', external: ['https://*', 'fflate', 'kintone-plugin-web-signer', 'esbuild-plugin-browser'] },
  { ...common, format: 'iife', globalName: 'KintonePluginIDE', outfile: 'dist/kintone-plugin-ide.iife.js', external: ['https://*'] },
];
if (process.argv.includes('--watch')) for (const b of builds) await (await esbuild.context(b)).watch();
else await Promise.all(builds.map((b) => esbuild.build(b)));
