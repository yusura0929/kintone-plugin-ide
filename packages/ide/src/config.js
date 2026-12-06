// 既定値。環境ごとの値は setup({ ... }) で渡す(このファイルは書き換えない)
import pkg from '../package.json' with { type: 'json' };

export const VERSION = pkg.version;
export const CONFIG = {
  FIELDS: {
    kind: 'kind', // ラジオボタン: プラグイン / カスタマイズ(KIND の値)
    name: 'name', // 文字列(1行): プロジェクト名。ファイル名にも使う
    source: 'source_zip', // 添付ファイル: ソース一式の zip(node_modules は入れない)
    archive: 'archive', // 添付ファイル: できあがり(プラグインの zip / カスタマイズの JS・CSS)
    id: 'plugin_id', // 文字列(1行): プラグインID(プラグインのとき)
    key: 'private_key', // 添付ファイル: 秘密鍵(プラグインのとき。閲覧権限をしぼる)
    targetApp: 'target_app', // 数値: 反映先のアプリ(任意)
    deployedAt: 'deployed_at', // 日時: 最後に反映した日時(任意。あれば書く)
    deployedTo: 'deployed_to', // 文字列(1行): 最後に反映した先と版(任意。あれば書く)
  },
  // kind のラジオボタンの選択肢
  KIND: { plugin: 'プラグイン', customize: 'カスタマイズ' },
  INSTALL_HOSTS: [], // インストールしてよい環境(setup の installHosts で渡す)。空ならインストールしない
  // CDN の代わりに使うアセット(kintone のアプリに添付した zip)。{ app, field = 'assets', record? }。null なら CDN から(src/assets.js)
  ASSETS: null,
  CDN: {
    // 画面(ツリー・エディタ・ターミナル)。1ファイル版(bundle.js)を、ハッシュを照合してから読む。
    // ワーカー・CSS・TypeScript は、web-ide-kit が中に持っているハッシュで照合する
    kit: 'https://cdn.jsdelivr.net/npm/web-ide-kit@0.5.0/dist/bundle.js',
    esbuild: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esm/browser.min.js',
    esbuildWasm: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm',
    validator: 'https://esm.sh/@kintone/plugin-manifest-validator@12.0.1?bundle',
    // kintone の型(@kintone/dts-gen)。tsconfig.json の types に URL のまま書ける
    kintoneDts: 'https://cdn.jsdelivr.net/npm/@kintone/dts-gen@10.0.0/kintone.d.ts',
    // .svelte / .vue のコンパイラは package.json のバージョン(:range)に合わせる
    compilers: {
      svelte: 'https://esm.sh/svelte@:range/compiler?target=es2020&bundle',
      vue: 'https://esm.sh/@vue/compiler-sfc@:range?target=es2020&bundle',
      sass: 'https://esm.sh/sass@1.108.2?target=es2020&bundle',
      less: 'https://esm.sh/less@4.9.1?target=es2020&bundle',
      yaml: 'https://esm.sh/js-yaml@4.3.2?target=es2020&bundle',
    },
    // 整形(sandbox の中で動かす)
    prettier: 'https://esm.sh/prettier@3.10.1/standalone',
    prettierPlugins: Object.fromEntries(['babel', 'estree', 'typescript', 'postcss', 'html', 'markdown', 'yaml'].map((p) => [p, `https://esm.sh/prettier@3.10.1/plugins/${p}`])),
    // `template <name>` で取ってくるテンプレート(この IDE と同じ版の npm パッケージの中)
    templates: `https://cdn.jsdelivr.net/npm/kintone-plugin-ide@${VERSION}/dist/templates/`,
    npm: 'https://esm.sh',
    registry: 'https://registry.npmjs.org',
  },
  // 決めておいたハッシュ(npm の tarball の中身と同じ)。ここに無い CDN のファイルは、初めて読んだときのハッシュを覚えて照合する
  INTEGRITY: {
    'https://cdn.jsdelivr.net/npm/web-ide-kit@0.5.0/dist/bundle.js': 'sha384-pHva3FBpDTnlGoNoBP+tqVFl7F6ncPpDS/zIylzHZqV+sY+WMXjWOkLEmVZ11Za5',
    'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esm/browser.min.js': 'sha384-+CyMCJ4nZ9j/iZ/jSUxUA0b1Lvk3ZgaROZEf+qwIYmpR93mFuB3CD/I+IlVtVZX1',
    'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm': 'sha384-LXWlRoaOEeKSTpaBIIIPakNu0LfqVAepfsBdBq2CVyQzlcNsk6F71JAjtmHHoIm4',
    'https://cdn.jsdelivr.net/npm/@kintone/dts-gen@10.0.0/kintone.d.ts': 'sha384-wUZhLtVsiIruEv4mSf4Su1WpFiNi547QSG8kNA1ATN1HO10NBlbTyRUVZfhhCDHh',
  },
};
export const F = CONFIG.FIELDS;
// テンプレートの一覧とハッシュ(ビルドで入れる)。取ってくる場所を変えても、中身はこのハッシュで照合する
export const TEMPLATES = typeof __KPI_TEMPLATES__ !== 'undefined' ? __KPI_TEMPLATES__ : {};
export const BINARY_PREFIX = 'base64:';
export const SETTINGS_KEY = 'kintone-plugin-ide:settings';
export const NODE_MODULES = 'node_modules/';
export { SHARED_RUNTIMES } from 'esbuild-plugin-browser';

// setup() の引数を CONFIG に重ねる。オブジェクトは差し替えずに中身を書き換える
// (ほかのモジュールが CONFIG.FIELDS などを直接つかんでいるため)
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(target, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v === undefined) continue;
    if (isObj(v) && isObj(target[k])) merge(target[k], v);
    else target[k] = v;
  }
}
// integrity: { URL: 'sha384-...' }。cdn で URL を変えたときに、そのハッシュを足す(無ければ初めて読んだときのものを覚える)
export function configure({ installHosts, fields, kind, cdn, integrity, assets } = {}) {
  merge(CONFIG, { INSTALL_HOSTS: installHosts, FIELDS: fields, KIND: kind, CDN: cdn, INTEGRITY: integrity });
  if (assets !== undefined) CONFIG.ASSETS = assets && { field: 'assets', ...assets };
  return CONFIG;
}
