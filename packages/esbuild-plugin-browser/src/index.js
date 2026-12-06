// esbuild-plugin-browser
// esbuild-wasm をブラウザで動かすためのプラグイン。ファイルシステムが無い環境で、
//   - 手元のファイル(Map など)を読む
//   - npm のパッケージを esm.sh から読む(package.json のバージョンに合わせる)
//   - svelte / vue / react などの「ランタイムを共有するパッケージ」を二重に入れない
//   - .svelte / .svelte.ts / .vue / .scss / .sass / .less / .yaml を変換する(コンパイラは使う時に CDN から)
import { dirname, ext, normalize } from './path.js';
import { parseSpecifier, esmShUrl, SHARED_RUNTIMES } from './npm.js';
import { httpPlugin } from './http.js';
import { createTransformer, compilerLoader, DEFAULT_COMPILERS, TRANSFORM_EXT } from './transformers.js';

export { httpPlugin, createTransformer, compilerLoader, DEFAULT_COMPILERS, TRANSFORM_EXT, parseSpecifier, esmShUrl, SHARED_RUNTIMES };

const LOADERS = { ts: 'ts', mts: 'ts', cts: 'ts', tsx: 'tsx', js: 'js', mjs: 'js', cjs: 'js', jsx: 'jsx', json: 'json', css: 'css', svg: 'text', html: 'text', txt: 'text', md: 'text', py: 'text', sql: 'text', csv: 'text', tsv: 'text', xml: 'text', wasm: 'binary' };
// import の後ろに付ける指定(Vite と同じ書き方)
//   ?worker … そのファイルを別に束ねて、Web Worker のクラスにする(blob から起動するので、どこに置いても動く)
//   ?raw    … 中身をそのまま文字列で(バイナリなら Uint8Array)
//   ?url    … data URL で
//   ?bundle … そのファイルを別に束ねて(ES モジュール)、できたコードを文字列で(iframe や blob で動かすコードを埋め込む)
const QUERY = /\?(worker|raw|url|bundle)$/;
const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.json', '.css', '.svelte.ts', '.svelte.js', '/index.ts', '/index.tsx', '/index.js'];

function readDeps(files) {
  if (!files.has('package.json')) return {};
  try {
    const v = files.get('package.json');
    return JSON.parse(typeof v === 'string' ? v : new TextDecoder().decode(v)).dependencies || {};
  } catch { return {}; }
}

/**
 * @param {object} o
 * @param {{ has(path: string): boolean, get(path: string): string|Uint8Array|undefined }} o.files
 *   ファイル(パスは "src/main.ts" のように先頭の / なし)。Map をそのまま渡せる。Uint8Array はバイナリとして data URL で読む
 * @param {object} [o.esbuild]   esbuild 本体。transform を使うときに要る(.svelte.ts の TS を剥がす)
 * @param {Record<string,string>} [o.dependencies]  省くと files の package.json から読む
 * @param {string} [o.cdn]        npm の配信元(既定: https://esm.sh)
 * @param {RegExp} [o.sharedRuntimes]
 * @param {boolean|object} [o.transform]  .svelte などの変換(既定: 有効)。{ load } でコンパイラの読み方を変えられる
 * @param {boolean} [o.prod]
 * @param {(name: string, sub: string, range: string) => Promise<string|null>|string|null} [o.resolvePackage]
 *   npm のパッケージを手元のファイルで解決したいとき(node_modules に置いたものなど)。files のパスを返す。null なら CDN から
 * @param {{ get(key: string): any, set(key: string, value: string): any }} [o.cache]  CDN から取ったものの永続キャッシュ
 * @param {{ info?(t: string): void, warn?(t: string): void }} [o.log]
 * @param {typeof fetch} [o.fetch]  CDN から取るときの fetch(中身を確かめる fetch に差し替えるなど)
 */
export function browserPlugin(o) {
  const {
    files, esbuild, cdn = 'https://esm.sh', sharedRuntimes = SHARED_RUNTIMES,
    transform = true, prod = false, resolvePackage, cache, log = {},
  } = o;
  if (!files || typeof files.has !== 'function' || typeof files.get !== 'function') throw new Error('files には has / get を持つもの(Map など)を渡してください');
  const deps = o.dependencies || readDeps(files);
  const transformer = transform && esbuild
    ? createTransformer({ files, esbuild, deps, prod, log, ...(typeof transform === 'object' ? transform : {}) })
    : null;
  const http = httpPlugin({ cache, log, fetch: o.fetch });
  const warned = new Set();

  return {
    name: 'browser',
    setup(b) {
      http.setup(b);
      const findLocal = (path, importer) => {
        const base = normalize(path.startsWith('/') ? path : `${dirname(importer)}/${path}`);
        for (const e of EXTS) if (files.has(base + e)) return base + e;
        // ESM の書き方("./foo.js" と書いて foo.ts を指す)
        const ts = base.replace(/\.js$/, '.ts');
        return ts !== base && files.has(ts) ? ts : null;
      };
      // "file:" の依存: package.json の exports(browser / import / module / default の順)、無ければ browser / module / main
      const pickTarget = (v, conds) => {
        if (v == null) return null;
        if (typeof v === 'string') return v;
        if (Array.isArray(v)) { for (const x of v) { const t = pickTarget(x, conds); if (t) return t; } return null; }
        for (const c of conds) if (c in v) { const t = pickTarget(v[c], conds); if (t) return t; }
        return null;
      };
      const resolveLocalPackage = (dir, sub, kind) => {
        dir = normalize(dir).replace(/\/$/, '');
        let pkg = {};
        try { const t = files.get(`${dir}/package.json`); pkg = t ? JSON.parse(typeof t === 'string' ? t : new TextDecoder().decode(t)) : {}; } catch { pkg = {}; }
        const conds = kind === 'require-call' ? ['browser', 'require', 'default'] : ['browser', 'import', 'module', 'default'];
        const key = sub ? `.${sub}` : '.';
        let target = null;
        if (pkg.exports != null) {
          const map = typeof pkg.exports === 'string' || Array.isArray(pkg.exports) || !Object.keys(pkg.exports).some((k) => k.startsWith('.')) ? { '.': pkg.exports } : pkg.exports;
          if (key in map) target = pickTarget(map[key], conds);
          else for (const [k, v] of Object.entries(map)) {
            const star = k.indexOf('*');
            if (star < 0) continue;
            const pre = k.slice(0, star), post = k.slice(star + 1);
            if (key.startsWith(pre) && key.endsWith(post)) { const t = pickTarget(v, conds); target = t && t.replace('*', key.slice(pre.length, key.length - post.length)); break; }
          }
        }
        if (!target) target = sub ? `.${sub}` : (typeof pkg.browser === 'string' && pkg.browser) || pkg.module || pkg.main || './index.js';
        return findLocal(`/${dir}/${target.replace(/^\.\//, '')}`, '');
      };
      // ?worker / ?raw / ?url / ?bundle の付いた相対パス
      b.onResolve({ filter: QUERY }, (a) => {
        if (a.namespace === 'http' || !/^\.{0,2}\//.test(a.path)) return undefined;
        const kind = QUERY.exec(a.path)[1];
        const found = findLocal(a.path.replace(QUERY, ''), a.importer);
        return found ? { path: found, namespace: `vfs-${kind}` } : { errors: [{ text: `ファイルが見つかりません: ${a.path}` }] };
      });
      b.onLoad({ filter: /.*/, namespace: 'vfs-raw' }, (a) => {
        const c = files.get(a.path);
        return c instanceof Uint8Array ? { contents: c, loader: 'binary' } : { contents: c, loader: 'text' };
      });
      b.onLoad({ filter: /.*/, namespace: 'vfs-url' }, (a) => {
        const c = files.get(a.path);
        return { contents: c, loader: 'dataurl' };
      });
      // ?bundle: そのファイルを入口にもう一度束ねて、コードを文字列で
      b.onLoad({ filter: /.*/, namespace: 'vfs-bundle' }, async (a) => {
        const r = await b.esbuild.build({
          entryPoints: [a.path], bundle: true, write: false, outfile: 'bundle.js', format: 'esm', target: b.initialOptions.target || 'es2020',
          minify: !!b.initialOptions.minify, charset: 'utf8', logLevel: 'silent', define: b.initialOptions.define, legalComments: 'none',
          plugins: [browserPlugin(o)],
        }).catch((e) => e);
        if (r.errors?.length) return { errors: r.errors };
        return { contents: `export default ${JSON.stringify(r.outputFiles.find((f) => f.path.endsWith('.js')).text)};\n`, loader: 'js', warnings: r.warnings };
      });
      // Web Worker: そのファイルを入口にもう一度束ねて、blob から起動するクラスにする
      b.onLoad({ filter: /.*/, namespace: 'vfs-worker' }, async (a) => {
        const r = await b.esbuild.build({
          entryPoints: [a.path], bundle: true, write: false, outfile: 'worker.js', format: 'iife', target: b.initialOptions.target || 'es2020',
          minify: !!b.initialOptions.minify, charset: 'utf8', logLevel: 'silent', define: b.initialOptions.define,
          plugins: [browserPlugin(o)],
        }).catch((e) => e);
        if (r.errors?.length) return { errors: r.errors };
        const code = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
        return {
          contents: `const code = ${JSON.stringify(code)};\nlet url = null;\n` +
            `export default class extends Worker { constructor(options) { url ??= URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); super(url, options); } }\n`,
          loader: 'js', warnings: r.warnings,
        };
      });
      // 相対パス・絶対パス
      b.onResolve({ filter: /^(\.{0,2}\/|[^@\w])/ }, (a) => {
        if (a.namespace === 'http') return undefined;
        const found = findLocal(a.path, a.importer);
        return found ? { path: found, namespace: 'vfs' } : { errors: [{ text: `ファイルが見つかりません: ${a.path}` }] };
      });
      // npm のパッケージ
      b.onResolve({ filter: /^[@\w]/ }, async (a) => {
        if (a.kind === 'entry-point') return { path: normalize(a.path), namespace: 'vfs' };
        if (a.namespace === 'http') return undefined;
        const { name, sub } = parseSpecifier(a.path);
        const range = deps[name];
        if (!range) {
          if (!warned.has(name)) { warned.add(name); log.warn?.(`${name} が package.json にありません(最新版を CDN から読みます)`); }
          return { path: esmShUrl(cdn, name, '', sub, { shared: sharedRuntimes.test(name) }), namespace: 'http' };
        }
        // "file:vendor/foo"(npm と同じ書き方): プロジェクトの中のフォルダを、そのパッケージとして読む
        if (/^(file|link):/.test(range)) {
          const found = resolveLocalPackage(range.replace(/^(file|link):(\.\/)?/, ''), sub, a.kind);
          return found ? { path: found, namespace: 'vfs' } : { errors: [{ text: `${a.path} を ${range} の中に見つけられません` }] };
        }
        if (sharedRuntimes.test(name)) return { path: esmShUrl(cdn, name, range, sub, { shared: true }), namespace: 'http' };
        const local = resolvePackage && (await resolvePackage(name, sub, range));
        if (local) return { path: normalize(local), namespace: 'vfs' };
        return { path: esmShUrl(cdn, name, range, sub), namespace: 'http' };
      });
      b.onLoad({ filter: /.*/, namespace: 'vfs' }, async (a) => {
        if (!files.has(a.path)) return { errors: [{ text: `ファイルが見つかりません: ${a.path}` }] };
        const content = files.get(a.path);
        if (transformer) {
          const t = await transformer(a.path, content);
          if (t) return t;
        }
        if (content instanceof Uint8Array) return { contents: content, loader: 'dataurl' };
        return { contents: content, loader: LOADERS[ext(a.path)] || 'text', resolveDir: '/' + dirname(a.path) };
      });
    },
  };
}

export default browserPlugin;
