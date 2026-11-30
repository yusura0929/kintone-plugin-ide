// http(s) の import を fetch で読む esbuild プラグイン
// バージョンが確定した URL(/pkg@1.2.3/...)は中身が変わらないので、cache があればそこに残す
const immutable = (u) => /@\d+\.\d+\.\d+(-[\w.]+)?\//.test(u) && !/[\^~*]/.test(decodeURIComponent(u));

/**
 * @param {object} [o]
 * @param {{ get(key: string): any, set(key: string, value: string): any }} [o.cache] 永続キャッシュ(IndexedDB など)。非同期でもいい
 * @param {{ info?(t: string): void }} [o.log]
 * @param {typeof fetch} [o.fetch]
 */
export function httpPlugin({ cache, log, fetch: f = globalThis.fetch.bind(globalThis) } = {}) {
  const memo = new Map();
  return {
    name: 'http',
    setup(b) {
      b.onResolve({ filter: /^https?:\/\// }, (a) => ({ path: a.path, namespace: 'http' }));
      // 取ってきたモジュールの中の "/pkg@1.0.0/..." や相対パス
      b.onResolve({ filter: /.*/, namespace: 'http' }, (a) => ({ path: new URL(a.path, a.importer).href, namespace: 'http' }));
      b.onLoad({ filter: /.*/, namespace: 'http' }, async (a) => {
        if (!memo.has(a.path)) {
          const keep = cache && immutable(a.path);
          let text = keep ? await cache.get(`http:${a.path}`) : undefined;
          if (text === undefined || text === null) {
            log?.info?.(`取得: ${a.path}`);
            const res = await f(a.path);
            if (!res.ok) throw new Error(`${res.status} ${a.path}`);
            text = await res.text();
            if (keep) await cache.set(`http:${a.path}`, text);
          }
          memo.set(a.path, text);
        }
        return { contents: memo.get(a.path), loader: /\.css(\?|$)/.test(a.path) ? 'css' : 'js' };
      });
    },
  };
}
