// IDE 自体のソースを、IDE の中でビルドできるプロジェクトの zip にする(カスタマイズとして開く)。
// 依存は束ねずに vendor/ に置き、package.json から "file:vendor/..." で指す(CDN から取らない)。
// 画面(web-ide-kit・monaco)・esbuild・TypeScript などはビルド済みのものを使う(CDN か、アセットの zip から)。
//
//   node scripts/pack-source.mjs [出力先 = release/]
//     → release/kintone-plugin-ide-src-<版>.zip
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { zipSync, strToU8 } from 'fflate';

const here = new URL('..', import.meta.url).pathname;
const pkgs = join(here, '..');
const out = process.argv[2] || join(here, 'release');
const ide = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
const files = {};
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const add = (path, data) => { files[path] = typeof data === 'string' ? strToU8(data) : new Uint8Array(data); };
const addDir = (from, to, filter = () => true) => { for (const f of walk(from)) { const rel = relative(from, f).split('\\').join('/'); if (filter(rel)) add(`${to}${rel}`, readFileSync(f)); } };

// 1. IDE のソース
addDir(join(here, 'src'), 'src/');
addDir(join(here, 'types'), 'types/');
addDir(join(here, 'templates'), 'templates/');
for (const f of ['LICENSE']) if (existsSync(join(here, f))) add(f, readFileSync(join(here, f)));

// 2. 依存(束ねずに): 自分たちのパッケージはソースのまま、fflate は npm のパッケージのうちブラウザ用の ES モジュール
const vendorPkg = (dir, name) => {
  const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  addDir(dir, `vendor/${name}/`, (rel) => rel === 'package.json' || rel === 'LICENSE' || rel === 'README.md' || rel.startsWith('src/'));
  return pj.version;
};
const versions = {
  'kintone-plugin-web-signer': vendorPkg(join(pkgs, 'web-signer'), 'kintone-plugin-web-signer'),
  'esbuild-plugin-browser': vendorPkg(join(pkgs, 'esbuild-plugin-browser'), 'esbuild-plugin-browser'),
};
const fflateDir = join(createRequire(join(here, 'package.json')).resolve('fflate/package.json'), '..');
versions.fflate = JSON.parse(readFileSync(join(fflateDir, 'package.json'), 'utf8')).version;
addDir(fflateDir, 'vendor/fflate/', (rel) => rel === 'package.json' || rel === 'LICENSE' || rel.startsWith('esm/') || rel === 'lib/index.d.ts');

// 3. プロジェクトの設定と入口
add('package.json', JSON.stringify({
  name: 'kintone-plugin-ide', version: ide.version, private: true, type: 'module',
  description: `kintone Plugin IDE ${ide.version} のソース(IDE の中でビルドする)`,
  dependencies: Object.fromEntries(Object.keys(versions).sort().map((n) => [n, `file:vendor/${n}`])),
  vendored: versions,
}, null, 2) + '\n');
add('customize.json', JSON.stringify({ desktop: { js: ['src/desktop.js'], css: [] }, mobile: { js: [], css: [] } }, null, 2) + '\n');
add('src/desktop.js', `// IDE を自分でビルドしたときの入口。ビルドした desktop.js を、IDE のアプリのカスタマイズに入れる
// (今の IDE のアプリにいきなり入れず、まずアプリを複製して試すのが安全)
import { setup } from './index.js';

setup({
  installHosts: [], // インストールしてよい環境(例: ['example.cybozu.com'])
  // assets: { app: 0, field: 'assets' }, // CDN を使わないとき(アセットの zip を添付したアプリ)
});
`);
add('README.md', `# kintone Plugin IDE ${ide.version}(ソース)

IDE 自体のソース。IDE の中でカスタマイズとしてビルドできる。

- \`src/\` … IDE 本体。\`src/desktop.js\` が入口(setup の設定をここに書く)
- \`vendor/\` … 依存(束ねていない)。package.json から \`file:vendor/...\` で指していて、CDN からは取らない
  - kintone-plugin-web-signer ${versions['kintone-plugin-web-signer']} … プラグインの署名
  - esbuild-plugin-browser ${versions['esbuild-plugin-browser']} … ブラウザでのビルド(sandbox の中で動く)
  - fflate ${versions.fflate} … zip
- \`templates/\` … \`template\` コマンドのテンプレートの元(このビルドには入らない。npm 版の IDE だけが持つ)
- \`types/\` … setup の型

画面(web-ide-kit と monaco)・esbuild・TypeScript・Prettier などはビルド済みのものを使う。
読む先は config.js の CDN、または setup の assets(アセットの zip)。

## ビルドして使う
1. このレコードの反映先を、IDE のアプリの複製にする(target <アプリID>)
2. src/desktop.js の installHosts などを書き換える
3. Ctrl/Cmd+Enter で反映。複製したアプリで「IDEで開く」を試す
`);

mkdirSync(out, { recursive: true });
const name = `kintone-plugin-ide-src-${ide.version}.zip`;
const zip = zipSync(files);
writeFileSync(join(out, name), zip);
console.log(`${name}: ${Object.keys(files).length} 個・${(zip.byteLength / 1024).toFixed(0)} KB → ${out}`);
