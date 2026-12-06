// Load files from the CDN only if their content matches a hash fixed at build time (sha384, like SRI).
// Verified files are kept in Cache Storage, so the next start doesn't download them again (they are re-checked every time).
// The same logic runs inside workers (workerBootstrap), so worker code and TypeScript are checked too.

const CACHE = 'web-ide-kit:cdn:v1';

// 置き換え先: ホストが CDN の代わりに持っているファイル(例: kintone に添付したアセットの blob: URL)。
// 元の URL を渡すと、使う URL を返す。照合するハッシュは元の URL のまま
let resolver = null;
export function setAssetResolver(fn) { resolver = typeof fn === 'function' ? fn : null; }
export const assetUrl = (url) => (resolver && url ? resolver(url) || url : url);

// shared by the page and the worker bootstrap (keep it self-contained: it is stringified)
async function verifiedText(url, integrity) {
  const b64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
  const hash = async (buf) => `sha384-${b64(await crypto.subtle.digest('SHA-384', buf))}`;
  const name = 'web-ide-kit:cdn:v1';
  let cache = null;
  const local = /^blob:/.test(url); // 手元のファイル(置き換え先)はキャッシュしない
  try { cache = integrity && !local && typeof caches !== 'undefined' ? await caches.open(name) : null; } catch { cache = null; }
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        const buf = await hit.arrayBuffer();
        if ((await hash(buf)) === integrity) return new TextDecoder().decode(buf);
        await cache.delete(url);
      }
    } catch { /* ignore */ }
  }
  const res = await fetch(url, integrity && !local ? { integrity, credentials: 'omit' } : { credentials: 'omit' }).catch((e) => { throw new Error(`${url}: ${integrity ? 'could not load it, or its content does not match its hash (it may have been tampered with)' : e.message}`); });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  if (integrity && (await hash(buf)) !== integrity) throw new Error(`${url}: the content does not match its hash (it may have been tampered with)`);
  if (cache) { try { await cache.put(url, new Response(buf.slice(0))); } catch { /* ignore */ } }
  return new TextDecoder().decode(buf);
}

export const fetchVerifiedText = (url, integrity) => verifiedText(assetUrl(url), integrity);

/**
 * Code for a classic worker that loads `files` (in order) after checking their hashes, then runs them.
 * Messages that arrive while loading are kept and replayed once the real worker code is running.
 * @param {[url: string, integrity?: string][]} files
 */
export function workerBootstrap(files) {
  return `"use strict";
const __q = []; self.onmessage = (e) => { __q.push(e); };
const verifiedText = (${verifiedText.toString()});
(async () => {
  const files = ${JSON.stringify(files.map(([u, i]) => [assetUrl(u), i]))};
  const texts = [];
  for (const [url, integrity] of files) texts.push(await verifiedText(url, integrity));
  self.onmessage = null;
  for (const t of texts) importScripts(URL.createObjectURL(new Blob([t], { type: 'text/javascript' })));
  for (const e of __q) self.dispatchEvent(new MessageEvent('message', { data: e.data, ports: [...e.ports] }));
})().catch((e) => { console.error('[web-ide-kit] worker: ' + e.message); self.close(); });
`;
}

export { CACHE as VERIFY_CACHE };
