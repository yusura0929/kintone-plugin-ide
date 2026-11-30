// esbuild に渡す前に変換するファイル(コンパイラは使う時に CDN から読む)
//   .svelte              Svelte 5 のコンポーネント(CSS は JS に入れて実行時に差し込む)
//   .svelte.ts/.svelte.js Svelte 5 のルーン入りモジュール
//   .vue                 Vue 3 の SFC(<script setup> / TS / scoped CSS / <style lang="scss">)
//   .scss / .sass / .less  CSS に
//   .yaml / .yml         export default のオブジェクトに
// svelte と vue のコンパイラは、package.json に書いたランタイムと同じバージョンを使う。

// 既定のコンパイラの読み込み先(:range は package.json のバージョン範囲)
export const DEFAULT_COMPILERS = {
  svelte: 'https://esm.sh/svelte@:range/compiler?target=es2020&bundle',
  vue: 'https://esm.sh/@vue/compiler-sfc@:range?target=es2020&bundle',
  sass: 'https://esm.sh/sass@1?target=es2020&bundle',
  less: 'https://esm.sh/less@4?target=es2020&bundle',
  yaml: 'https://esm.sh/js-yaml@4?target=es2020&bundle',
};
const loaded = new Map();
/** URL のひな形からコンパイラを読む関数を作る(同じ URL は1回だけ読む) */
export function compilerLoader(templates = DEFAULT_COMPILERS) {
  return (name, range = '') => {
    const url = (templates[name] || DEFAULT_COMPILERS[name]).replace(':range', range);
    if (!loaded.has(url)) loaded.set(url, import(/* @vite-ignore */ url).catch((e) => { loaded.delete(url); throw new Error(`${name} のコンパイラを読めませんでした: ${e.message}`); }));
    return loaded.get(url);
  };
}
import { dirname, normalize } from './path.js';

export const TRANSFORM_EXT = /\.(svelte|svelte\.[jt]s|vue|s[ac]ss|less|ya?ml)$/;

const lineCol = (text, offset) => {
  const before = text.slice(0, offset).split('\n');
  return { line: before.length, column: before[before.length - 1].length };
};
const fail = (path, message, loc) => ({ errors: [{ text: message, location: loc ? { file: path, line: loc.line, column: loc.column ?? 0 } : { file: path } }] });
const injectCss = (css, id) => css.trim()
  ? `\n;(()=>{if(typeof document==='undefined'||document.getElementById(${JSON.stringify(id)}))return;const s=document.createElement('style');s.id=${JSON.stringify(id)};s.textContent=${JSON.stringify(css)};document.head.appendChild(s)})();\n`
  : '';
const hashId = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

/**
 * @param {object} o
 * @param {{ has(path: string): boolean, get(path: string): string|Uint8Array|undefined }} o.files
 *   ファイルを読む口(Map でいい)。@use / @import の解決に使う
 * @param {object} o.esbuild   esbuild(.svelte.ts の TS を剥がすのに使う)
 * @param {Record<string,string>} [o.deps]  package.json の dependencies(svelte / vue のバージョン合わせ)
 * @param {(name:string, range?:string)=>Promise<any>} [o.load]  コンパイラを読む(既定: esm.sh から)
 * @param {boolean} [o.prod]
 * @param {{ warn?(t: string): void }} [o.log]
 */
export function createTransformer({ files, log = {}, prod = false, load = compilerLoader(), esbuild, deps = {} }) {
  const textOf = (p) => { const v = files.get(p); return typeof v === 'string' ? v : new TextDecoder().decode(v); };
  const need = (name) => {
    if (!deps[name]) throw new Error(`${name} が package.json にありません。npm install ${name} してください(ランタイムとコンパイラのバージョンをそろえるため)`);
    return deps[name];
  };

  // ---- Sass ----
  async function compileSass(path, text) {
    const sass = await load('sass');
    const toUrl = (p) => new URL(`file:///${p}`);
    const candidates = (p) => {
      const d = dirname(p), b = p.split('/').pop();
      const bases = /\.(s[ac]ss|css)$/.test(b) ? [p] : [`${p}.scss`, `${p}.sass`, `${p}.css`, `${d ? d + '/' : ''}_${b}.scss`, `${d ? d + '/' : ''}_${b}.sass`, `${p}/index.scss`, `${p}/_index.scss`];
      return bases.map(normalize);
    };
    const importer = {
      canonicalize(url, ctx) {
        const base = ctx && ctx.containingUrl ? ctx.containingUrl.pathname.slice(1) : path;
        const raw = url.startsWith('file:///') ? url.slice(8) : normalize(`${dirname(base)}/${url}`);
        const hit = candidates(raw).find((c) => files.has(c));
        return hit ? toUrl(hit) : null;
      },
      load(u) {
        const p = decodeURIComponent(u.pathname.slice(1));
        return { contents: textOf(p), syntax: p.endsWith('.sass') ? 'indented' : p.endsWith('.css') ? 'css' : 'scss' };
      },
    };
    try {
      const r = sass.compileString(text, { url: toUrl(path), syntax: path.endsWith('.sass') ? 'indented' : 'scss', importers: [importer], style: prod ? 'compressed' : 'expanded', silenceDeprecations: ['import'] });
      return r.css;
    } catch (e) {
      const s = e.span;
      throw Object.assign(new Error(e.sassMessage || e.message), { loc: s ? { line: s.start.line + 1, column: s.start.column } : null, file: s && s.url ? s.url.pathname.slice(1) : path });
    }
  }

  // ---- Less ----
  async function compileLess(path, text) {
    const mod = await load('less');
    const less = mod.default || mod;
    const vfs = {
      install(lessObj, pm) {
        class VfsFileManager extends lessObj.FileManager {
          supports() { return true; }
          supportsSync() { return false; }
          loadFile(filename, currentDirectory) {
            const base = normalize(`${currentDirectory || dirname(path)}/${filename}`);
            const hit = [base, `${base}.less`, `${base}.css`].find((c) => files.has(c));
            return hit ? Promise.resolve({ contents: textOf(hit), filename: hit }) : Promise.reject({ type: 'File', message: `ファイルが見つかりません: ${filename}` });
          }
        }
        pm.addFileManager(new VfsFileManager());
      },
    };
    try {
      return (await less.render(text, { filename: path, plugins: [vfs], compress: prod })).css;
    } catch (e) {
      throw Object.assign(new Error(e.message), { loc: e.line ? { line: e.line, column: e.column || 0 } : null, file: e.filename || path });
    }
  }

  // ---- Svelte ----
  async function compileSvelte(path, text) {
    const svelte = await load('svelte', need('svelte'));
    const warn = (w) => log.warn?.(`${path}${w.start ? `:${w.start.line}:${w.start.column + 1}` : ''} ${w.message}`);
    try {
      if (/\.svelte\.[jt]s$/.test(path)) {
        const js = path.endsWith('.ts') ? (await esbuild.transform(text, { loader: 'ts', sourcefile: path })).code : text;
        const r = svelte.compileModule(js, { filename: path, generate: 'client', dev: !prod });
        r.warnings.forEach(warn);
        return { contents: r.js.code, loader: 'js' };
      }
      const r = svelte.compile(text, { filename: path, generate: 'client', dev: !prod, css: 'injected' });
      r.warnings.forEach(warn);
      return { contents: r.js.code, loader: 'js' };
    } catch (e) {
      throw Object.assign(new Error(e.message), { loc: e.start ? { line: e.start.line, column: e.start.column } : null });
    }
  }

  // ---- Vue ----
  async function compileVue(path, text) {
    const sfc = await load('vue', need('vue'));
    const { descriptor, errors } = sfc.parse(text, { filename: path });
    if (errors.length) {
      const e = errors[0];
      throw Object.assign(new Error(e.message), { loc: e.loc ? { line: e.loc.start.line, column: e.loc.start.column - 1 } : null });
    }
    const id = hashId(path);
    const scoped = descriptor.styles.some((s) => s.scoped);
    let code = '', lang = 'js';
    if (descriptor.script || descriptor.scriptSetup) {
      const s = sfc.compileScript(descriptor, { id, inlineTemplate: true, isProd: prod, genDefaultAs: '__sfc__', templateOptions: { compilerOptions: { scopeId: scoped ? `data-v-${id}` : undefined } } });
      code = s.content;
      lang = /tsx?/.test((descriptor.scriptSetup || descriptor.script).lang || '') ? 'ts' : 'js';
    } else code = 'const __sfc__ = {};';
    if (descriptor.template && !descriptor.scriptSetup) {
      const t = sfc.compileTemplate({ source: descriptor.template.content, filename: path, id, scoped, isProd: prod, compilerOptions: { scopeId: scoped ? `data-v-${id}` : undefined } });
      if (t.errors.length) throw new Error(String(t.errors[0].message || t.errors[0]));
      code += `\n${t.code.replace(/\nexport (function|const) (render|ssrRender)/, '\n$1 $2')}\n__sfc__.render = render;`;
    }
    if (scoped) code += `\n__sfc__.__scopeId = "data-v-${id}";`;
    let css = '';
    for (const st of descriptor.styles) {
      let source = st.content;
      if (/^s[ac]ss$/.test(st.lang || '')) source = await compileSass(`${path}.${st.lang}`, source);
      else if (st.lang === 'less') source = await compileLess(`${path}.less`, source);
      const r = sfc.compileStyle({ source, filename: path, id: `data-v-${id}`, scoped: st.scoped, isProd: prod });
      if (r.errors.length) throw new Error(String(r.errors[0].message || r.errors[0]));
      css += r.code + '\n';
    }
    code += injectCss(css, `vue-${id}`);
    code += '\nexport default __sfc__;\n';
    return { contents: code, loader: lang };
  }

  // ---- YAML ----
  async function compileYaml(path, text) {
    const yaml = await load('yaml');
    try { return { contents: `export default ${JSON.stringify((yaml.load || yaml.default.load)(text))};`, loader: 'js' }; }
    catch (e) { throw Object.assign(new Error(e.reason || e.message), { loc: e.mark ? { line: e.mark.line + 1, column: e.mark.column } : null }); }
  }

  /** @returns {Promise<{contents:string, loader:string, resolveDir:string}|{errors:any[]}|null>} */
  return async function transform(path, text) {
    if (!TRANSFORM_EXT.test(path) || typeof text !== 'string') return null;
    try {
      let r;
      if (/\.svelte(\.[jt]s)?$/.test(path)) r = await compileSvelte(path, text);
      else if (path.endsWith('.vue')) r = await compileVue(path, text);
      else if (/\.s[ac]ss$/.test(path)) r = { contents: await compileSass(path, text), loader: 'css' };
      else if (path.endsWith('.less')) r = { contents: await compileLess(path, text), loader: 'css' };
      else r = await compileYaml(path, text);
      return { ...r, resolveDir: '/' + dirname(path) };
    } catch (e) {
      return fail(e.file || path, e.message.split('\n')[0], e.loc);
    }
  };
}
