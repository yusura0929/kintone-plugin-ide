// 小さな IndexedDB の key-value(npm のパッケージのキャッシュに使う)
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open('kintone-plugin-ide', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction('kv', mode);
    const req = fn(t.objectStore('kv'));
    t.oncomplete = () => { resolve(req && req.result); db.close(); };
    t.onerror = () => { reject(t.error); db.close(); };
  });
};
export const idbGet = (key) => tx('readonly', (s) => s.get(key)).catch(() => undefined);
export const idbSet = (key, value) => tx('readwrite', (s) => s.put(value, key)).catch(() => {});
export const idbDel = (key) => tx('readwrite', (s) => s.delete(key)).catch(() => {});
/** prefix で始まるキーの一覧 */
export const idbKeys = (prefix = '') => tx('readonly', (s) => s.getAllKeys()).then((ks) => (ks || []).filter((k) => typeof k === 'string' && k.startsWith(prefix))).catch(() => []);
