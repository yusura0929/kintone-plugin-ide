// sandbox の iframe の中で動くビルド係。
// iframe は sandbox="allow-scripts"(別オリジン扱い)で、CSP で通信も止めてある。ここで動くコード
// (esbuild・コンパイラ・manifest の検証)は kintone の API を使えず、外にも送れない。
// ファイル・npm のパッケージ・CDN のモジュールは、親(kintone の画面)が確かめてから渡す。
import { browserPlugin, httpPlugin } from 'esbuild-plugin-browser';

const parent = window.parent;
let seq = 0;
const pending = new Map();
const rpc = (type, payload) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  parent.postMessage({ kind: 'rpc', id, type, payload }, '*');
});
const log = {
  info: (text) => parent.postMessage({ kind: 'log', level: 'info', text }, '*'),
  warn: (text) => parent.postMessage({ kind: 'log', level: 'warn', text }, '*'),
};
// httpPlugin は取りに行くたびに「取得: …」を出す。中身は親が手元に置いているので、ここでは出さない
const quiet = { info: (t) => { if (!/^取得: /.test(t)) log.info(t); }, warn: log.warn };
const blobImport = (text) => import(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
const modules = new Map();
// CDN のモジュール(コンパイラ・検証)は名前で頼む。URL は親が決めて、中身を確かめてから返す
const loadModule = (name, range = '') => {
  const k = `${name}@${range}`;
  if (!modules.has(k)) modules.set(k, rpc('module', { name, range }).then(blobImport).catch((e) => { modules.delete(k); throw e; }));
  return modules.get(k);
};
// http の import は親が取ってくる(版が決まった URL は、初めて読んだときのハッシュと照合される)
const fetchViaParent = async (url) => {
  const r = await rpc('fetch', url);
  return new Response(r.text, { status: r.status });
};

const PRETTIER_PLUGINS = ['babel', 'estree', 'typescript', 'postcss', 'html', 'markdown', 'yaml'];
let es = null;
const sessions = new Map();

const fmt = (list) => (list || []).map((m) => ({ text: m.text, location: m.location ? { file: m.location.file, line: m.location.line, column: m.location.column } : null }));

const handlers = {
  async init({ esbuildText, wasm }) {
    if (es) return true;
    const m = await blobImport(esbuildText);
    const wasmModule = await WebAssembly.compile(wasm);
    try { await m.initialize({ wasmModule, worker: true }); } catch (e) {
      if (/more than once/.test(e.message)) { es = m; return true; }
      await m.initialize({ wasmModule, worker: false });
    }
    es = m;
    return true;
  },
  // ビルドの間に使うファイル一式(path → string | Uint8Array)
  session({ id, files }) { sessions.set(id, new Map(files)); return true; },
  endSession({ id }) { sessions.delete(id); return true; },

  async bundle({ session, entry, out, prod, dependencies, cdn }) {
    const files = sessions.get(session);
    if (!files) throw new Error('ビルドの準備ができていません');
    const resolvePackage = async (name, sub) => {
      const r = await rpc('resolvePackage', { session, name, sub });
      if (!r) return null;
      files.set(r.path, r.text);
      return r.path;
    };
    const plugin = browserPlugin({
      files, esbuild: es, prod, cdn, resolvePackage, dependencies,
      transform: { load: loadModule }, fetch: fetchViaParent, log: quiet,
    });
    const r = await es.build({
      entryPoints: [entry], bundle: true, write: false, outfile: out,
      format: 'iife', target: 'es2020', charset: 'utf8', logLevel: 'silent',
      // ソースマップは別に作って返す(親が、反映先のエラーを元の行に戻すのに使う。開発用のビルドでは JS にも埋め込む)
      minify: prod, sourcemap: 'external', legalComments: prod ? 'none' : 'inline',
      define: {
        'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development'),
        __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
      },
      plugins: [plugin],
    }).catch((e) => e);
    if (r.errors && r.errors.length) return { errors: fmt(r.errors), warnings: fmt(r.warnings) };
    const isCss = out.endsWith('.css');
    const file = r.outputFiles.find((f) => f.path.endsWith(isCss ? '.css' : '.js'));
    const css = isCss ? null : r.outputFiles.find((f) => f.path.endsWith('.css') && f.contents.length);
    const map = isCss ? null : r.outputFiles.find((f) => f.path.endsWith('.js.map'));
    // esbuild は外部のソースマップを指すコメントを最後に付けるので、外す(親が必要なら埋め込み直す)
    const contents = isCss ? file.contents : new TextEncoder().encode(file.text.replace(/\n?\/\/# sourceMappingURL=[^\n]*\s*$/, '\n'));
    return { warnings: fmt(r.warnings), contents, css: css ? css.contents : null, map: map ? map.text : null };
  },

  // URL のモジュール(esm.sh)を1ファイルの ES モジュールにする(npm install)
  async bundleUrl({ url }) {
    const r = await es.build({
      entryPoints: [url], bundle: true, write: false, format: 'esm', target: 'es2020',
      logLevel: 'silent', legalComments: 'inline', plugins: [httpPlugin({ log: quiet, fetch: fetchViaParent })],
    }).catch((e) => e);
    if (r.errors && r.errors.length) throw new Error(r.errors.map((m) => m.text).join('\n'));
    return r.outputFiles[0].text;
  },

  // Prettier で整形する(画面の側では Prettier を動かさない)
  async format({ text, options }) {
    const names = ['prettier', ...PRETTIER_PLUGINS.map((n) => `prettier:${n}`)];
    const [p, ...plugins] = await Promise.all(names.map((n) => loadModule(n)));
    const prettier = p.default || p;
    return prettier.format(text, { ...options, plugins: plugins.map((x) => x.default || x) });
  },

  // manifest.json の検証(@kintone/plugin-manifest-validator)。sizes: できあがったファイル → バイト数
  async validate({ manifest, sizes }) {
    const m = await loadModule('validator');
    const validate = m.default || m;
    const has = (p) => Object.prototype.hasOwnProperty.call(sizes, p.replace(/^\.?\//, ''));
    const r = validate(manifest, {
      relativePath: (p) => has(p),
      maxFileSize: (max, p) => !has(p) || sizes[p.replace(/^\.?\//, '')] <= max,
      fileExists: (p) => has(p),
    });
    const plain = (list) => (list || []).map((e) => ({ message: e.message, instancePath: e.instancePath || '' }));
    return { valid: !!r.valid, errors: plain(r.errors), warnings: plain(r.warnings) };
  },
};

window.addEventListener('message', async (e) => {
  if (e.source !== parent) return;
  const m = e.data || {};
  if (m.kind === 'reply') {
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error)) : p.resolve(m.result);
    return;
  }
  if (m.kind !== 'call' || !handlers[m.type]) return;
  try {
    const result = await handlers[m.type](m.payload);
    parent.postMessage({ kind: 'result', id: m.id, result }, '*');
  } catch (err) {
    parent.postMessage({ kind: 'result', id: m.id, error: String(err && err.message || err) }, '*');
  }
});
parent.postMessage({ kind: 'ready' }, '*');
