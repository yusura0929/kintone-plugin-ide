// 既定値。環境ごとの値は setup({ ... }) で渡す(このファイルは書き換えない)
export const CONFIG = {
  FIELDS: {
    source: 'source_zip', // 添付ファイル: ソース一式の zip(node_modules は入れない)
    key: 'private_key', zip: 'plugin_zip', id: 'plugin_id', testApp: 'test_app',
    // 前の版(サブテーブルにソースを展開していた頃)のフィールド。あれば最初の1回だけ読んで zip に移す
    legacy: { files: 'files', path: 'path', content: 'content' },
  },
  INSTALL_HOSTS: [], // インストールしてよい環境(setup の installHosts で渡す)。空ならインストールしない
  THEME: 'vitesse-dark',
  CDN: {
    monaco: 'https://esm.sh/modern-monaco@0.3.8', // 0.4 系は言語サービスが動かない(kintone 上で確認)
    trees: 'https://esm.sh/@pierre/trees@1.0.0',
    xterm: 'https://esm.sh/@xterm/xterm@5.5.0',
    xtermCss: 'https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/css/xterm.css',
    xtermFit: 'https://esm.sh/@xterm/addon-fit@0.10.0',
    xtermReadline: 'https://esm.sh/xterm-readline@1.1.2',
    esbuild: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esm/browser.min.js',
    esbuildWasm: 'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm',
    validator: 'https://esm.sh/@kintone/plugin-manifest-validator@12.0.1',
    prettier: 'https://esm.sh/prettier@3/standalone',
    prettierPlugins: ['babel', 'estree', 'typescript', 'postcss', 'html', 'markdown', 'yaml'].map((p) => `https://esm.sh/prettier@3/plugins/${p}`),
    // kintone の型(@kintone/dts-gen)。tsconfig.json の types に URL のまま書ける
    kintoneDts: 'https://cdn.jsdelivr.net/npm/@kintone/dts-gen@10.0.0/kintone.d.ts',
    // .svelte / .vue のコンパイラは package.json のバージョン(:range)に合わせる
    compilers: {
      svelte: 'https://esm.sh/svelte@:range/compiler?target=es2020&bundle',
      vue: 'https://esm.sh/@vue/compiler-sfc@:range?target=es2020&bundle',
      sass: 'https://esm.sh/sass@1?target=es2020&bundle',
      less: 'https://esm.sh/less@4?target=es2020&bundle',
      yaml: 'https://esm.sh/js-yaml@4?target=es2020&bundle',
    },
    npm: 'https://esm.sh',
    registry: 'https://registry.npmjs.org',
  },
};
export const F = CONFIG.FIELDS;
export const BINARY_PREFIX = 'base64:';
export const SETTINGS_KEY = 'kintone-plugin-ide:settings';
export const NODE_MODULES = 'node_modules/';
// 状態をモジュールで共有するランタイム。サブパスごとに丸ごと抱え込むと二重に入って壊れるので、
// esm.sh の分割されたモジュールをそのまま読んで esbuild にまとめさせる(node_modules には印だけ置く)
export const SHARED_RUNTIMES = /^(svelte|vue|@vue\/.+|react|react-dom|preact|solid-js|lit|@lit\/.+)$/;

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
export function configure({ installHosts, fields, theme, cdn } = {}) {
  merge(CONFIG, { INSTALL_HOSTS: installHosts, FIELDS: fields, THEME: theme, CDN: cdn });
  return CONFIG;
}
