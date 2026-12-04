// manifest.json を読んで、必要なファイルをビルドし、contents.zip を作る
import { zipSync } from 'fflate';
import { loadEsbuild, loadValidator, loadCompiler } from '../deps.js';
import { browserPlugin } from 'esbuild-plugin-browser';
import { readPackageJson } from '../npm/registry.js';
import { kb, toBytes } from '../util/bytes.js';
import { normalize, isVendor } from '../util/path.js';
import { pkgDir, subFile } from '../npm/vendor.js';
import { idbGet, idbSet } from '../util/idb.js';
import { CONFIG } from '../config.js';
import { isBinary } from '../util/bytes.js';

export function sourceList(manifest) {
  const list = [];
  for (const [k, t] of [['desktop', 'js'], ['desktop', 'css'], ['mobile', 'js'], ['mobile', 'css'], ['config', 'js'], ['config', 'css']]) {
    for (const f of (manifest[k] && manifest[k][t]) || []) if (!/^https?:\/\//.test(f)) list.push(normalize(f));
  }
  if (manifest.config && manifest.config.html) list.push(normalize(manifest.config.html));
  list.push('manifest.json', normalize(manifest.icon));
  return [...new Set(list)];
}
// "js/desktop.js" → src/desktop.ts など / "css/desktop.css" → src/desktop.css
export const entryCandidates = (out) => {
  const base = out.replace(/^(js|css)\//, '').replace(/\.(js|css)$/, '');
  return out.endsWith('.css') ? ['css', 'scss', 'sass', 'less'].map((e) => `src/${base}.${e}`) : ['ts', 'tsx', 'js', 'jsx'].map((e) => `src/${base}.${e}`);
};
const fmtMsg = (m) => (m.location ? `${m.location.file.replace(/^vfs:/, '')}:${m.location.line}:${m.location.column + 1} ` : '') + m.text;

export async function validateManifest(manifest, outputs, log) {
  try {
    const validate = await loadValidator();
    const r = validate(manifest, {
      relativePath: (p) => outputs.has(normalize(p)),
      maxFileSize: (max, p) => !outputs.has(normalize(p)) || outputs.get(normalize(p)).length <= max,
      fileExists: (p) => outputs.has(normalize(p)),
    });
    // homepage_url は任意なので、無いという警告は出さない
    for (const w of r.warnings || []) if (!/homepage_url/.test(w.message)) log.warn(`manifest.json: ${w.message}`);
    if (!r.valid) {
      for (const e of r.errors || []) log.error(`manifest.json${e.instancePath || ''}: ${e.message}`);
      throw new Error('manifest.json の検証に失敗しました');
    }
    log.ok('manifest.json の検証: OK');
  } catch (e) {
    if (/検証に失敗/.test(e.message)) throw e;
    log.warn(`manifest.json の検証をスキップしました (${e.message})`);
  }
}

export function readManifest(files) {
  if (!files.has('manifest.json')) throw new Error('manifest.json がありません');
  let manifest;
  try { manifest = JSON.parse(files.get('manifest.json')); } catch (e) { throw new Error('manifest.json がJSONとして読めません: ' + e.message); }
  for (const k of ['manifest_version', 'version', 'type', 'name', 'icon']) if (manifest[k] === undefined) throw new Error(`manifest.json に "${k}" がありません`);
  return manifest;
}

// esbuild で1つずつ束ねる道具。entry(src/...)→ out(js/... / css/...)
async function createBundler(files, log, { prod = false, vendor } = {}) {
  const es = await loadEsbuild();
  // IDE のファイルは文字列(バイナリは "base64:...")。プラグインには Uint8Array で見せる
  const source = { has: (p) => files.has(p), get: (p) => { const t = files.get(p); return t !== undefined && isBinary(t) ? toBytes(t) : t; } };
  // npm のパッケージは node_modules/ に置いたものを使う。無ければ取ってきて置く(vendor)
  const resolvePackage = async (name, sub) => {
    const target = sub ? subFile(name, sub) : `${pkgDir(name)}index.mjs`;
    if (files.has(target)) return target;
    return vendor ? vendor(name, sub) : null;
  };
  const plugin = () => browserPlugin({
    files: source, esbuild: es, prod, cdn: CONFIG.CDN.npm, resolvePackage,
    dependencies: readPackageJson(files).dependencies,
    transform: { load: loadCompiler },
    cache: { get: idbGet, set: idbSet },
    log: { info: log.info, warn: (t) => log.warn(/package\.json にありません/.test(t) ? `${t}。npm install で node_modules に入ります` : t) },
  });
  return async function bundle(entry, out) {
    const t = performance.now();
    const r = await es.build({
      entryPoints: [entry], bundle: true, write: false, outfile: out,
      format: 'iife', target: 'es2020', charset: 'utf8', logLevel: 'silent',
      minify: prod, sourcemap: prod ? false : 'inline', legalComments: prod ? 'none' : 'inline',
      define: {
        'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development'),
        __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
      },
      plugins: [plugin()],
    }).catch((e) => e);
    for (const w of r.warnings || []) log.warn(fmtMsg(w));
    if (r.errors && r.errors.length) { r.errors.forEach((er) => log.error(fmtMsg(er))); throw new Error(`${entry} のビルドに失敗しました`); }
    const isCss = out.endsWith('.css');
    const file = r.outputFiles.find((f) => f.path.endsWith(isCss ? '.css' : '.js'));
    // JS から import した CSS は、esbuild が別ファイルとして出す
    const css = isCss ? null : r.outputFiles.find((f) => f.path.endsWith('.css') && f.contents.length);
    log.ok(`${entry} → ${out} (${kb(file.contents.length)}, ${Math.round(performance.now() - t)} ms${prod ? ', 本番' : ''})`);
    return { contents: file.contents, css: css ? css.contents : null };
  };
}

/**
 * プラグイン: manifest.json に書いたファイルを作って contents.zip にする。
 * npm のパッケージは esbuild がバンドルするので、js/*.js の中に入る(node_modules/ そのものは入らない)。
 */
export async function buildPlugin(files, log, opts = {}) {
  let manifest = readManifest(files);
  const outputs = new Map(), importedCss = [];
  const bundle = await createBundler(files, log, opts);
  for (const out of sourceList(manifest)) {
    if (files.has(out) && !isVendor(out)) { outputs.set(out, toBytes(files.get(out))); continue; }
    const entry = (out.endsWith('.js') || out.endsWith('.css')) && entryCandidates(out).find((p) => files.has(p));
    if (!entry) throw new Error(`manifest.json の "${out}" がありません${/\.(js|css)$/.test(out) ? `(${entryCandidates(out).join(' / ')} も無し)` : ''}`);
    const b = await bundle(entry, out);
    outputs.set(out, b.contents);
    if (b.css) importedCss.push([out, b.css]);
  }
  // JS から import した CSS: css/<名前>.css に置いて、manifest の同じ場所の css に足す(ソースの manifest.json は変えない)
  if (importedCss.length) {
    const m = structuredClone(manifest);
    for (const [out, css] of importedCss) {
      const name = `css/${out.split('/').pop().replace(/\.js$/, '')}.css`;
      let cssName = name;
      for (let i = 2; outputs.has(cssName); i++) cssName = name.replace(/\.css$/, `-${i}.css`);
      outputs.set(cssName, css);
      for (const where of ['desktop', 'mobile', 'config']) {
        if (!(m[where]?.js || []).some((f) => normalize(f) === out)) continue;
        m[where].css = [...(m[where].css || []), cssName];
      }
      log.info(`${out} が import した CSS を ${cssName} に出しました`);
    }
    outputs.set('manifest.json', new TextEncoder().encode(JSON.stringify(m, null, 2)));
    manifest = m;
  }
  await validateManifest(manifest, outputs, log);
  const entries = {}; for (const [k, v] of outputs) entries[k] = v;
  return { manifest, contentsZip: zipSync(entries, { level: 9 }), outputs };
}

// ---- JS / CSS カスタマイズ ----
// customize.json: どのファイルを入口にするか(URL も書ける)
//   { "desktop": { "js": ["src/desktop.ts"], "css": ["src/desktop.css"] }, "mobile": { "js": [], "css": [] } }
export const CUSTOMIZE_JSON = 'customize.json';
export const DEFAULT_CUSTOMIZE = { desktop: { js: ['src/desktop.ts'], css: [] }, mobile: { js: [], css: [] } };
export function readCustomize(files) {
  if (!files.has(CUSTOMIZE_JSON)) return structuredClone(DEFAULT_CUSTOMIZE);
  let c;
  try { c = JSON.parse(files.get(CUSTOMIZE_JSON)); } catch (e) { throw new Error(`${CUSTOMIZE_JSON} がJSONとして読めません: ${e.message}`); }
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : []);
  return { desktop: { js: list(c.desktop?.js), css: list(c.desktop?.css) }, mobile: { js: list(c.mobile?.js), css: list(c.mobile?.css) } };
}
/**
 * カスタマイズ: 入口ごとに JS / CSS を作る。
 * 返り値の list は、アプリのカスタマイズに入れる順番(URL はそのまま、ファイルは outputs の名前)
 */
export async function buildCustomize(files, log, opts = {}) {
  const config = readCustomize(files);
  const bundle = await createBundler(files, log, opts);
  const outputs = new Map();
  const list = { desktop: { js: [], css: [] }, mobile: { js: [], css: [] } };
  const used = new Set();
  for (const where of ['desktop', 'mobile']) {
    for (const kind of ['js', 'css']) {
      for (const item of config[where][kind]) {
        if (/^https?:\/\//.test(item)) { list[where][kind].push({ url: item }); continue; }
        const entry = item.replace(/^\.?\//, '');
        if (!files.has(entry)) throw new Error(`${CUSTOMIZE_JSON} の "${entry}" がありません`);
        // 名前: src/desktop.ts → desktop.js(モバイルは mobile- を付ける。かぶったら番号)
        let base = `${where === 'mobile' ? 'mobile-' : ''}${entry.split('/').pop().replace(/\.[^.]+$/, '')}`;
        let name = `${base}.${kind}`;
        for (let i = 2; used.has(name); i++) name = `${base}-${i}.${kind}`;
        used.add(name);
        const b = await bundle(entry, `${kind}/${name}`);
        outputs.set(name, b.contents);
        list[where][kind].push({ name });
        // JS から import した CSS は、同じ名前の .css にしてアプリの CSS に足す
        if (b.css) {
          let cssName = `${base}.css`;
          for (let i = 2; used.has(cssName); i++) cssName = `${base}-${i}.css`;
          used.add(cssName);
          outputs.set(cssName, b.css);
          list[where].css.push({ name: cssName });
          log.info(`${entry} が import した CSS を ${cssName} に出しました`);
        }
      }
    }
  }
  if (!outputs.size && !Object.values(list).some((w) => w.js.length || w.css.length)) throw new Error(`${CUSTOMIZE_JSON} に入口がありません`);
  return { config, outputs, list };
}
