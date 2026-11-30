import { CONFIG } from '../config.js';

export const apiUrl = (p) => kintone.api.url(p, true);
export const api = (p, method, body) => kintone.api(apiUrl(p), method, body);
export const apiError = (e) => {
  const code = e && (e.code || (e.error && e.error.code));
  const msg = (e && (e.message || (e.error && e.error.message))) || String(e);
  return code === 'CB_NO02' ? 'kintoneシステム管理者の権限がありません' : code ? `${msg} (${code})` : msg;
};
export const canInstall = () => CONFIG.INSTALL_HOSTS.includes(location.hostname);

export async function downloadFile(fileKey) {
  const res = await fetch(`${apiUrl('/k/v1/file.json')}?fileKey=${encodeURIComponent(fileKey)}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  if (!res.ok) throw new Error(`ファイルの取得に失敗しました (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
export async function uploadFile(bytes, name, type = 'application/octet-stream') {
  const form = new FormData();
  form.append('__REQUEST_TOKEN__', kintone.getRequestToken());
  form.append('file', new Blob([bytes], { type }), name);
  const res = await fetch(apiUrl('/k/v1/file.json'), { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' }, body: form });
  if (!res.ok) throw new Error(`アップロードに失敗しました (${res.status})`);
  return (await res.json()).fileKey;
}
