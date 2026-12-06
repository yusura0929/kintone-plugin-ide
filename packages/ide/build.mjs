// dist/index.js         … npm で配る ES モジュール(fflate と、署名・esbuild の部品は依存として外に出す)
// dist/kintone-plugin-ide.iife.js … 1ファイル版(fflate も中に入れる。window.KintonePluginIDE.setup(...) で使う)
// 画面まわりのライブラリは、どちらも実行時に CDN から読む(src/deps.js)
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
// IDE の中でもビルドできるように、特別な読み込みは import の書き方(?raw / ?bundle)で表す。
// esbuild-plugin-browser と同じ意味になるよう、node のビルドでも同じものを扱う
//   ?raw    … 中身を文字列で(kintone の型、反映先に入れる中継)
//   ?bundle … そのファイルを別に束ねて、コードを文字列で(sandbox の iframe の中で動くビルド係)
const queries = { name: 'queries', setup(b) {
  b.onResolve({ filter: /\?(raw|bundle)$/ }, (a) => {
    const [file, kind] = a.path.split('?');
    return { path: join(a.resolveDir, file), namespace: `q-${kind}` };
  });
  b.onLoad({ filter: /.*/, namespace: 'q-raw' }, (a) => ({ contents: `export default ${JSON.stringify(readFileSync(a.path, 'utf8'))};`, loader: 'js' }));
  b.onLoad({ filter: /.*/, namespace: 'q-bundle' }, async (a) => {
    const r = await esbuild.build({ entryPoints: [a.path], bundle: true, write: false, format: 'esm', target: 'es2020', minify: true, legalComments: 'none', charset: 'utf8', logLevel: 'warning', external: ['https://*'] });
    return { contents: `export default ${JSON.stringify(r.outputFiles[0].text)};`, loader: 'js', watchFiles: Object.keys(r.metafile?.inputs || {}) };
  });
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
  define: { __KPI_TEMPLATES__: JSON.stringify(templates) },
  plugins: [queries],
};
const builds = [
  { ...common, format: 'esm', outfile: 'dist/index.js', external: ['https://*', 'fflate', 'kintone-plugin-web-signer', 'esbuild-plugin-browser'] },
  { ...common, format: 'iife', globalName: 'KintonePluginIDE', outfile: 'dist/kintone-plugin-ide.iife.js', external: ['https://*'] },
];
if (process.argv.includes('--watch')) for (const b of builds) await (await esbuild.context(b)).watch();
else await Promise.all(builds.map((b) => esbuild.build(b)));
