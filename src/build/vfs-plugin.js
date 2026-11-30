// esbuild: IDE の中のファイル(Map)を読む。npm のパッケージは node_modules/ から
import { dirname, ext, normalize } from '../util/path.js';
import { isBinary, toBytes } from '../util/bytes.js';
import { parseSpecifier, readPackageJson, npmUrl } from '../npm/registry.js';
import { pkgDir, subFile } from '../npm/vendor.js';
import { httpPlugin } from './http-plugin.js';
import { SHARED_RUNTIMES } from '../config.js';

const LOADERS = { ts: 'ts', mts: 'ts', tsx: 'tsx', js: 'js', mjs: 'js', jsx: 'jsx', json: 'json', css: 'css', svg: 'text', html: 'text', txt: 'text', md: 'text' };
const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.json', '.css', '.svelte.ts', '.svelte.js', '/index.ts', '/index.tsx', '/index.js'];

/**
 * @param {Map<string,string>} files
 * @param {{ vendor?: (name: string, sub: string) => Promise<string|null>, transform?: Function }} opts
 *   vendor: node_modules に無いものを取ってきて置き、そのパスを返す(IDE から渡す)
 *   transform: .svelte / .vue などを変換する(transformers.js)
 */
export function vfsPlugin(files, log, { vendor, transform } = {}) {
  const deps = readPackageJson(files).dependencies;
  const warned = new Set();
  const http = httpPlugin(log);
  return {
    name: 'kintone-vfs',
    setup(b) {
      http.setup(b);
      b.onResolve({ filter: /^(\.{0,2}\/|[^@\w])/ }, (a) => {
        if (a.namespace === 'http') return undefined;
        const base = normalize(a.path.startsWith('/') ? a.path : `${dirname(a.importer)}/${a.path}`);
        for (const e of EXTS) if (files.has(base + e)) return { path: base + e, namespace: 'vfs' };
        // ESM の書き方("./foo.js" と書いて foo.ts を指す)
        const ts = base.replace(/\.js$/, '.ts');
        if (ts !== base && files.has(ts)) return { path: ts, namespace: 'vfs' };
        return { errors: [{ text: `ファイルが見つかりません: ${a.path}` }] };
      });
      b.onResolve({ filter: /^[@\w]/ }, async (a) => {
        if (a.kind === 'entry-point') return { path: normalize(a.path), namespace: 'vfs' };
        if (a.namespace === 'http') return undefined;
        const { name, sub } = parseSpecifier(a.path);
        if (!deps[name]) {
          if (!warned.has(name)) { warned.add(name); log.warn(`${name} が package.json にありません(最新版を CDN から直接使います)。npm install ${name} で node_modules に入ります`); }
          return { path: npmUrl(name, '', sub), namespace: 'http' };
        }
        if (SHARED_RUNTIMES.test(name)) return { path: npmUrl(name, deps[name], sub, { shared: true }), namespace: 'http' };
        const target = sub ? subFile(name, sub) : `${pkgDir(name)}index.mjs`;
        if (files.has(target)) return { path: target, namespace: 'vfs' };
        const got = vendor && (await vendor(name, sub));
        if (got) return { path: got, namespace: 'vfs' };
        return { path: npmUrl(name, deps[name], sub), namespace: 'http' };
      });
      b.onLoad({ filter: /.*/, namespace: 'vfs' }, async (a) => {
        if (!files.has(a.path)) return { errors: [{ text: `ファイルが見つかりません: ${a.path}` }] };
        const text = files.get(a.path);
        const t = transform && (await transform(a.path, text));
        if (t) return t;
        if (isBinary(text)) return { contents: toBytes(text), loader: 'dataurl' };
        return { contents: text, loader: LOADERS[ext(a.path)] || 'text', resolveDir: '/' + dirname(a.path) };
      });
    },
  };
}
