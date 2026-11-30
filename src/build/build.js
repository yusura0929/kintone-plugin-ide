// manifest.json を読んで、必要なファイルをビルドし、contents.zip を作る
import { zipSync } from 'fflate';
import { loadEsbuild, loadValidator, loadCompiler } from '../deps.js';
import { createTransformer } from './transformers.js';
import { readPackageJson } from '../npm/registry.js';
import { kb, toBytes } from '../util/bytes.js';
import { normalize, isVendor } from '../util/path.js';
import { vfsPlugin } from './vfs-plugin.js';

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
    for (const w of r.warnings || []) log.warn(`manifest.json: ${w.message}`);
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

/**
 * npm のパッケージは esbuild がバンドルするので、js/*.js の中に入る。
 * node_modules/ そのものは contents.zip には入らない(manifest に書いたファイルだけが入る)。
 */
export async function buildPlugin(files, log, { prod = false, vendor } = {}) {
  const manifest = readManifest(files);
  const outputs = new Map();
  const es = await loadEsbuild();
  const transform = createTransformer({ files, log, prod, load: loadCompiler, esbuild: es, deps: readPackageJson(files).dependencies });
  for (const out of sourceList(manifest)) {
    if (files.has(out) && !isVendor(out)) { outputs.set(out, toBytes(files.get(out))); continue; }
    const entry = (out.endsWith('.js') || out.endsWith('.css')) && entryCandidates(out).find((p) => files.has(p));
    if (!entry) throw new Error(`manifest.json の "${out}" がありません${/\.(js|css)$/.test(out) ? `(${entryCandidates(out).join(' / ')} も無し)` : ''}`);
    const t = performance.now();
    const r = await es.build({
      entryPoints: [entry], bundle: true, write: false, outfile: out,
      format: 'iife', target: 'es2020', charset: 'utf8', logLevel: 'silent',
      minify: prod, sourcemap: prod ? false : 'inline', legalComments: prod ? 'none' : 'inline',
      define: {
        'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development'),
        __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
      },
      plugins: [vfsPlugin(files, log, { vendor, transform })],
    }).catch((e) => e);
    for (const w of r.warnings || []) log.warn(fmtMsg(w));
    if (r.errors && r.errors.length) { r.errors.forEach((er) => log.error(fmtMsg(er))); throw new Error(`${entry} のビルドに失敗しました`); }
    const file = r.outputFiles.find((f) => f.path.endsWith(out.endsWith('.css') ? '.css' : '.js'));
    outputs.set(out, file.contents);
    log.ok(`${entry} → ${out} (${kb(file.contents.length)}, ${Math.round(performance.now() - t)} ms${prod ? ', 本番' : ''})`);
  }
  await validateManifest(manifest, outputs, log);
  const entries = {}; for (const [k, v] of outputs) entries[k] = v;
  return { manifest, contentsZip: zipSync(entries, { level: 9 }), outputs };
}
