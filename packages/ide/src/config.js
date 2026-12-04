// 既定値。環境ごとの値は setup({ ... }) で渡す(このファイルは書き換えない)
export const CONFIG = {
  FIELDS: {
    kind: 'kind', // ラジオボタン: プラグイン / カスタマイズ(KIND の値)
    name: 'name', // 文字列(1行): プロジェクト名。ファイル名にも使う
    source: 'source_zip', // 添付ファイル: ソース一式の zip(node_modules は入れない)
    archive: 'archive', // 添付ファイル: できあがり(プラグインの zip / カスタマイズの JS・CSS)
    id: 'plugin_id', // 文字列(1行): プラグインID(プラグインのとき)
    key: 'private_key', // 添付ファイル: 秘密鍵(プラグインのとき。閲覧権限をしぼる)
    targetApp: 'target_app', // 数値: 反映先のアプリ(任意)
  },
  // kind のラジオボタンの選択肢
  KIND: { plugin: 'プラグイン', customize: 'カスタマイズ' },
  INSTALL_HOSTS: [], // インストールしてよい環境(setup の installHosts で渡す)。空ならインストールしない
  CDN: {
    // 画面(ツリー・エディタ・ターミナル)。jsDelivr の素のファイルを読む(ワーカーとフォントが隣にあるため)
    kit: 'https://cdn.jsdelivr.net/npm/web-ide-kit@0.3.0/dist/index.js',
    esbuild: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esm/browser.min.js',
    esbuildWasm: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm',
    validator: 'https://esm.sh/@kintone/plugin-manifest-validator@12.0.1',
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
    npm: 'https://esm.sh',
    registry: 'https://registry.npmjs.org',
  },
};
export const F = CONFIG.FIELDS;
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
export function configure({ installHosts, fields, kind, cdn } = {}) {
  merge(CONFIG, { INSTALL_HOSTS: installHosts, FIELDS: fields, KIND: kind, CDN: cdn });
  return CONFIG;
}
