// アセット(CDN の代わりに kintone のアプリに添付したファイル一式)。
//   setup({ assets: { app: 12, field: 'assets' } }) で使う。record を省くと、添付のある一番新しいレコード。
// 中身は「CDN の URL ごとの写し」(scripts/pack-assets.mjs で作る zip)。
//   pack.json: { format: 1, ide: '0.8.1', files: { '<元の URL>': { path, integrity, type } } }
// 読むときは元の URL で引き、照合するハッシュも元のまま(IDE に決めてあるもの、無ければ pack.json のもの)。
// 一度落としたものは IndexedDB に置き、添付が差し替わる(fileKey が変わる)まで使い回す。
import { unzipSync, strFromU8 } from 'fflate';
import { CONFIG } from './config.js';
import { api, downloadFile } from './kintone/api.js';
import { idbGet, idbSet, idbDel, idbKeys } from './util/idb.js';

const KEY = 'assets:';
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', ttf: 'font/ttf', woff: 'font/woff', woff2: 'font/woff2', ts: 'text/plain' };

let entries = null; // URL → { data, integrity, type }
let info = null;
const blobs = new Map();
let loading = null;

/** 添付のあるレコードを探す */
async function locate({ app, field = 'assets', record }) {
  const pick = (rec) => {
    const files = rec?.[field]?.value;
    return Array.isArray(files) && files.length ? { record: rec.$id.value, ...files[files.length - 1] } : null;
  };
  if (record) return pick((await api('/k/v1/record.json', 'GET', { app, id: record })).record);
  const r = await api('/k/v1/records.json', 'GET', { app, query: 'order by $id desc limit 20', fields: ['$id', field] });
  for (const rec of r.records) { const f = pick(rec); if (f) return f; }
  return null;
}

async function load() {
  const a = CONFIG.ASSETS;
  if (!a?.app) return null;
  const t = performance.now();
  const file = await locate(a);
  if (!file) throw new Error(`アセットが見つかりません(アプリ ${a.app} の ${a.field || 'assets'} に zip を添付してください)`);
  const key = `${KEY}${a.app}:${file.fileKey}`;
  let bytes = await idbGet(key);
  let fresh = false;
  if (!bytes) {
    bytes = await downloadFile(file.fileKey);
    fresh = true;
    for (const k of await idbKeys(KEY)) if (k !== key) await idbDel(k); // 前のアセットは要らない
    await idbSet(key, bytes);
  }
  const files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  if (!files['pack.json']) throw new Error(`${file.name} はアセットの zip ではありません(pack.json がない)`);
  const meta = JSON.parse(strFromU8(files['pack.json']));
  entries = new Map();
  for (const [url, f] of Object.entries(meta.files || {})) {
    if (!files[f.path]) continue;
    const ext = f.path.split('.').pop().toLowerCase();
    entries.set(url, { data: files[f.path], integrity: f.integrity, type: f.type || TYPES[ext] || 'application/octet-stream' });
  }
  info = { name: file.name, record: file.record, ide: meta.ide, count: entries.size, size: bytes.byteLength, fresh, ms: Math.round(performance.now() - t) };
  return info;
}

/** アセットを使う設定なら読み込む(何度呼んでも1回だけ)。使わない設定なら null */
export function assetsReady() {
  if (!CONFIG.ASSETS?.app) return Promise.resolve(null);
  return (loading ??= load().catch((e) => { loading = null; throw e; }));
}
export const assetsInfo = () => info;

/** 元の URL のファイルがアセットにあれば、その中身とハッシュ */
export function assetEntry(url) {
  return entries?.get(url) ?? null;
}

/** 元の URL に対応する blob: URL(ワーカー・CSS・フォント・アイコンなど、URL で渡すもの用)。無ければ undefined */
export function assetBlobUrl(url) {
  const e = entries?.get(url);
  if (!e) return undefined;
  if (!blobs.has(url)) blobs.set(url, URL.createObjectURL(new Blob([e.data], { type: e.type })));
  return blobs.get(url);
}
