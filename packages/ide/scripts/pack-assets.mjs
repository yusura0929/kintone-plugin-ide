// アセットの zip を作る: IDE が CDN から読む固定のファイル(版が決まっているもの)を、元の URL ごとに写して1つにまとめる。
// kintone のアプリに添付して setup({ assets: { app, field } }) で使う(src/assets.js)。
//
//   node scripts/pack-assets.mjs [出力先 = release/]
//     → release/kintone-plugin-ide-assets-<版>.zip   アセット(アプリに添付する)
//     → release/kintone-plugin-ide-<版>.zip          IDE 本体(1ファイル版)・設定の例・アセット・説明をまとめたもの
//
// 入らないもの(プロジェクトごとに版が変わる): npm のパッケージ、Svelte / Vue のコンパイラ、型の自動取得、アイコン検索。
// これらは今まで通り CDN から読む。
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { CONFIG } from '../src/config.js';

const here = new URL('..', import.meta.url).pathname;
const kitDir = join(here, '../web-ide-kit');
const out = process.argv[2] || join(here, 'release');
const { version } = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const sri = (buf) => 'sha384-' + createHash('sha384').update(buf).digest('base64');
const files = new Map(); // URL → Uint8Array

async function get(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'user-agent': UA } }).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
    if (i === 2) throw new Error(`${url}: ${r.status}`);
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
}
async function pool(items, n, fn) {
  const q = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); }));
}

// esm.sh の入口(版を解決するだけの短いファイル)は、その先の本体も入れる(src/secure/fetch.js の stubTarget と同じ判定)
const STUB = /^(\s*(\/\*[^]*?\*\/|\/\/[^\n]*)\s*)*(export\s+(\*|\{\s*default\s*\})\s+from\s+"(\/[^"]+)";\s*)+$/;
async function addModule(url) {
  if (files.has(url)) return;
  const buf = await get(url);
  files.set(url, buf);
  const text = new TextDecoder().decode(buf);
  if (text.length <= 4096 && STUB.test(text)) {
    for (const m of text.matchAll(/from\s+"(\/[^"]+)"/g)) await addModule(new URL(m[1], url).href);
  } else if (/(?:from|import)\s*\(?\s*"\/[^"]+"/.test(text)) {
    console.warn(`注意: ${url} は他のファイルを import している(1ファイルで完結していない)`);
  }
}

// 1. 画面(web-ide-kit): 手元でビルドしたもの。決めておいたハッシュと合うことを確かめる
const kitBase = new URL('.', CONFIG.CDN.kit).href;
const bundle = readFileSync(join(kitDir, 'dist/bundle.js'));
if (sri(bundle) !== CONFIG.INTEGRITY[CONFIG.CDN.kit]) throw new Error('web-ide-kit/dist/bundle.js のハッシュが config.js と違う(先に build と pin-kit を)');
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
for (const f of walk(join(kitDir, 'dist'))) {
  const rel = relative(join(kitDir, 'dist'), f).split('\\').join('/');
  if (rel === 'bundle.js' || rel === 'index.css' || rel.startsWith('workers/') || /\.(ttf|woff2?)$/.test(rel)) files.set(kitBase + rel, readFileSync(f));
}
const kitIntegrity = JSON.parse(readFileSync(join(kitDir, 'dist/integrity.json'), 'utf8'));
if (kitIntegrity.ts?.url) files.set(kitIntegrity.ts.url, await get(kitIntegrity.ts.url)); // TypeScript(ワーカーの中で読む)

// 2. esbuild・型・manifest の検証・整形・版が決まっているコンパイラ
const C = CONFIG.CDN;
for (const u of [C.esbuild, C.esbuildWasm, C.kintoneDts]) files.set(u, await get(u));
for (const u of [C.validator, C.prettier, ...Object.values(C.prettierPlugins), ...Object.values(C.compilers).filter((x) => !x.includes(':range'))]) await addModule(u);

// 3. テンプレート(手元でビルドしたもの)
const templatesUrl = `https://cdn.jsdelivr.net/npm/kintone-plugin-ide@${version}/dist/templates/`;
for (const n of readdirSync(join(here, 'dist/templates'))) files.set(templatesUrl + n, readFileSync(join(here, 'dist/templates', n)));

// 4. テーマとアイコン(画面の既定の CDN)
const { THEMES } = await import('../../web-ide-kit/src/themes.js');
const themesCdn = /cdn = '([^']+)'/.exec(readFileSync(join(kitDir, 'src/themes.js'), 'utf8'))[1];
const iconsCdn = /cdn = '([^']+)'/.exec(readFileSync(join(kitDir, 'src/icons.js'), 'utf8'))[1];
await pool(THEMES.filter((t) => t.file), 8, async (t) => { const u = `${themesCdn}/themes/${encodeURIComponent(t.file)}.json`; files.set(u, await get(u)); });
const iconsJson = `${iconsCdn}/dist/material-icons.json`;
files.set(iconsJson, await get(iconsJson));
const icons = [...new Set(Object.values(JSON.parse(new TextDecoder().decode(files.get(iconsJson))).iconDefinitions).map((d) => d.iconPath.split('/').pop()))];
await pool(icons, 16, async (n) => { const u = `${iconsCdn}/icons/${n}`; files.set(u, await get(u)); });

// まとめる
const zip = { };
const pack = { format: 1, ide: version, created: new Date().toISOString(), files: {} };
let i = 0, total = 0;
for (const [url, buf] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
  const ext = (/\.([a-z0-9]+)(?:$|\?)/i.exec(new URL(url).pathname)?.[1] || (url.includes('esm.sh') ? 'mjs' : 'bin')).toLowerCase();
  const path = `f/${String(i++).padStart(5, '0')}.${ext}`;
  zip[path] = [buf, { level: /\.(png|woff2?|zip)$/.test(path) ? 0 : 6 }];
  pack.files[url] = { path, integrity: sri(buf) };
  total += buf.byteLength;
}
zip['pack.json'] = strToU8(JSON.stringify(pack, null, 1));
mkdirSync(out, { recursive: true });
const assetsName = `kintone-plugin-ide-assets-${version}.zip`;
const assetsZip = zipSync(zip);
writeFileSync(join(out, assetsName), assetsZip);
console.log(`${assetsName}: ${files.size} 個・中身 ${(total / 1048576).toFixed(1)} MB → zip ${(assetsZip.byteLength / 1048576).toFixed(1)} MB`);

// IDE 本体と説明もまとめた配布用
const iife = join(here, 'dist/kintone-plugin-ide.iife.js');
if (!existsSync(iife)) throw new Error('dist/kintone-plugin-ide.iife.js が無い(先に build を)');
const setupExample = `// アプリの「JavaScript / CSS でカスタマイズ」に、kintone-plugin-ide.iife.js のあとに入れる
KintonePluginIDE.setup({
  installHosts: ['example.cybozu.com'], // インストールしてよい環境
  assets: { app: 0, field: 'assets' }, // アセットの zip を添付したアプリとフィールド(record: で固定もできる)
});
`;
const readme = `kintone Plugin IDE ${version}(CDN を使わない配布)

1. アセット用のアプリを用意する(添付ファイルのフィールド: assets)。
   ${assetsName} をレコードに添付する。
   IDE を使う人が閲覧できるようにする(書き込みは管理者だけ)。
2. IDE のアプリの「JavaScript / CSS でカスタマイズ」に、次の順で入れる。
   - kintone-plugin-ide.iife.js
   - setup.example.js を書き換えたもの(installHosts と assets の app)
3. 詳細画面で「IDEで開く」。初回はアセットを取得してブラウザに置く(${(assetsZip.byteLength / 1048576).toFixed(0)} MB ほど)。
   2回目からは、添付が差し替わるまでブラウザに置いたものを使う。

アセットに入っているもの: 画面(web-ide-kit)・TypeScript・esbuild・kintone の型・manifest の検証・Prettier・Sass / Less / YAML・テンプレート・テーマ・アイコン。
入っていないもの(今まで通り CDN から): npm のパッケージ、Svelte / Vue のコンパイラ、npm パッケージの型、アイコン検索。
アセットは IDE と同じ版のものを使う(版が違うと、照合で止まることがある)。
`;
const bundleName = `kintone-plugin-ide-${version}.zip`;
const dir = `kintone-plugin-ide-${version}/`;
writeFileSync(join(out, bundleName), zipSync({
  [`${dir}kintone-plugin-ide.iife.js`]: readFileSync(iife),
  [`${dir}setup.example.js`]: strToU8(setupExample),
  [`${dir}README.txt`]: strToU8(readme),
  [`${dir}${assetsName}`]: [assetsZip, { level: 0 }],
}));
console.log(`${bundleName}: 書き出しました → ${out}`);
