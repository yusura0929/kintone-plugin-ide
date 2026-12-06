// manifest.json を読んで、必要なファイルをビルドし、contents.zip を作る
import { zipSync } from 'fflate';
import { getSandbox } from '../sandbox/host.js';
import { wrapBundle, shiftSourceMap, inlineSourceMap } from '../bridge/wrap.js';
import { readPackageJson, dependencyClosure, isLocalDep } from '../npm/registry.js';
import { kb, toBytes } from '../util/bytes.js';
import { normalize, isVendor } from '../util/path.js';
import { pkgDir, subFile } from '../npm/vendor.js';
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
    // 検証のライブラリも sandbox の中で動かす。渡すのはできあがったファイルの名前と大きさだけ
    const sandbox = await getSandbox({ log });
    const sizes = {}; for (const [k, v] of outputs) sizes[normalize(k)] = v.length;
    const r = await sandbox.call('validate', { manifest, sizes });
    // homepage_url は任意なので、無いという警告は出さない
    for (const w of r.warnings || []) if (!/homepage_url/.test(w.message)) log.warn(`manifest.json: ${w.message}`);
    if (!r.valid) {
      for (const e of r.errors || []) log.error(`manifest.json${e.instancePath || ''}: ${e.message}`);
      throw new Error('manifest.json の検証に失敗しました');
    }
    log.ok('manifest.json の検証: OK');
  } catch (e) {
    if (/検証に失敗/.test(e.message) || e.name === 'IntegrityError' || /照合|違うので/.test(e.message)) throw e;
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
// esbuild とコンパイラは sandbox の iframe の中で動く。ファイルはその時点の写しを渡し、
// npm のパッケージは node_modules/ に置いたものを使う(無ければ取ってきて置く: vendor)
let sessionSeq = 0;
async function createBundler(files, log, { prod = false, vendor, lock, bridge } = {}) {
  const resolvePackage = async (name, sub) => {
    const target = sub ? subFile(name, sub) : `${pkgDir(name)}index.mjs`;
    let path = files.has(target) ? target : vendor ? await vendor(name, sub) : null;
    if (!path) return null;
    const t = files.get(path);
    return { path, text: t !== undefined && isBinary(t) ? toBytes(t) : t };
  };
  const sandbox = await getSandbox({
    log: { info: log.info, warn: (t) => log.warn(/package\.json にありません/.test(t) ? t.replace(/(最新版を CDN から読みます)/, 'このままでは読めません。npm install で入れてください') : t) },
  });
  // IDE のファイルは文字列(バイナリは "base64:...")。sandbox には Uint8Array で渡す。node_modules は使うときに頼まれて渡す
  const snapshot = [];
  for (const p of files.keys()) {
    if (isVendor(p)) continue;
    const t = files.get(p);
    snapshot.push([p, t !== undefined && isBinary(t) ? toBytes(t) : t]);
  }
  for (const p of files.keys()) if (isVendor(p) && /\/package\.json$/.test(p)) snapshot.push([p, files.get(p)]);
  // kpi-lock.json に版の記録があれば、範囲ではなくその版でビルドする(コンパイラ・ランタイムの版が毎回同じになる)
  const dependencies = Object.fromEntries(Object.entries(readPackageJson(files).dependencies).map(([n, r]) => [n, isLocalDep(r) ? r : lock?.pkg(n, r)?.version || r]));
  // sandbox から取ってよいのは、依存(と、その依存)のパッケージだけ
  sandbox.allow(await dependencyClosure(Object.entries(dependencies)));
  const session = `s${++sessionSeq}`;
  sandbox.resolvers.set(session, resolvePackage);
  await sandbox.call('session', { id: session, files: snapshot });
  const bundle = async function bundle(entry, out) {
    const t = performance.now();
    const r = await sandbox.call('bundle', { session, entry, out, prod, dependencies, cdn: CONFIG.CDN.npm });
    for (const w of r.warnings || []) log.warn(fmtMsg(w));
    if (r.errors && r.errors.length) { r.errors.forEach((er) => log.error(fmtMsg(er))); throw new Error(`${entry} のビルドに失敗しました`); }
    let contents = r.contents;
    if (!out.endsWith('.css')) contents = await finishJs(contents, r.map, { prod, bridge });
    log.ok(`${entry} → ${out} (${kb(contents.length)}, ${Math.round(performance.now() - t)} ms${prod ? ', 本番' : ''})`);
    return { contents, css: r.css };
  };
  bundle.end = () => { sandbox.resolvers.delete(session); sandbox.call('endSession', { id: session }).catch(() => {}); };
  return bundle;
}

// JS の仕上げ: 反映先のエラーとログを IDE に届ける中継で包み(bridge)、ソースマップを残す。開発用のビルドではソースマップを埋め込む
async function finishJs(bytes, mapText, { prod, bridge }) {
  let code = new TextDecoder().decode(bytes);
  let map = mapText ? JSON.parse(mapText) : null;
  if (bridge) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const build = [...digest.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const w = wrapBundle(code, { project: bridge.project, name: bridge.name, build });
    code = w.code;
    if (map) { map = shiftSourceMap(JSON.stringify(map), w.lineOffset); await bridge.saveMap(build, map); }
  }
  if (!prod && map) code += inlineSourceMap(map);
  return new TextEncoder().encode(code);
}

/**
 * プラグイン: manifest.json に書いたファイルを作って contents.zip にする。
 * npm のパッケージは esbuild がバンドルするので、js/*.js の中に入る(node_modules/ そのものは入らない)。
 */
export async function buildPlugin(files, log, opts = {}) {
  let manifest = readManifest(files);
  const outputs = new Map(), importedCss = [];
  const bundle = await createBundler(files, log, opts);
  try {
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
  } finally { bundle.end(); }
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
  try {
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
  } finally { bundle.end(); }
  if (!outputs.size && !Object.values(list).some((w) => w.js.length || w.css.length)) throw new Error(`${CUSTOMIZE_JSON} に入口がありません`);
  return { config, outputs, list };
}
