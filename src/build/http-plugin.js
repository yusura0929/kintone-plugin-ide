// esbuild: http(s) の import を fetch で読む
import { CONFIG } from '../config.js';
import { idbGet, idbSet } from '../util/idb.js';

// バージョンが確定した URL(/pkg@1.2.3/...)は中身が変わらないので、ブラウザに残しておく
const immutable = (u) => /@\d+\.\d+\.\d+(-[\w.]+)?\//.test(u) && !/[\^~*]/.test(decodeURIComponent(u));

export function httpPlugin(log, cache = new Map()) {
  return {
    name: 'http',
    setup(b) {
      b.onResolve({ filter: /^https?:\/\// }, (a) => ({ path: a.path, namespace: 'http' }));
      // esm.sh から読んだモジュールの中の "/pkg@1.0.0/..." や相対パス
      b.onResolve({ filter: /.*/, namespace: 'http' }, (a) => ({ path: new URL(a.path, a.importer).href, namespace: 'http' }));
      b.onLoad({ filter: /.*/, namespace: 'http' }, async (a) => {
        if (!cache.has(a.path)) {
          const keep = immutable(a.path);
          let text = keep ? await idbGet(`http:${a.path}`) : undefined;
          if (text === undefined) {
            log?.info(`取得: ${a.path.replace(CONFIG.CDN.npm, 'esm.sh')}`);
            const res = await fetch(a.path);
            if (!res.ok) throw new Error(`${res.status} ${a.path}`);
            text = await res.text();
            if (keep) await idbSet(`http:${a.path}`, text);
          }
          cache.set(a.path, text);
        }
        return { contents: cache.get(a.path), loader: /\.css(\?|$)/.test(a.path) ? 'css' : 'js' };
      });
    },
  };
}
