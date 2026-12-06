import { CONFIG } from '../config.js';
import { idbGet, idbSet } from '../util/idb.js';

// "@scope/name/sub/path" → { name: "@scope/name", sub: "/sub/path" }
export function parseSpecifier(spec) {
  const parts = spec.split('/');
  const n = spec.startsWith('@') ? 2 : 1;
  return { name: parts.slice(0, n).join('/'), sub: parts.length > n ? '/' + parts.slice(n).join('/') : '' };
}
// "dayjs@^1.11" / "@kintone/rest-api-client" → { name, range }
export function parseInstallArg(arg) {
  const at = arg.lastIndexOf('@');
  return at > 0 ? { name: arg.slice(0, at), range: arg.slice(at + 1) } : { name: arg, range: '' };
}
export function readPackageJson(files) {
  if (!files.has('package.json')) return { name: 'kintone-plugin', private: true, dependencies: {} };
  try { const j = JSON.parse(files.get('package.json')); j.dependencies ??= {}; return j; } catch (e) { throw new Error('package.json がJSONとして読めません: ' + e.message); }
}
export async function registryInfo(name, tag = 'latest') {
  const res = await fetch(`${CONFIG.CDN.registry}/${name.replace('/', '%2f')}/${encodeURIComponent(tag)}`);
  if (res.status === 404) throw new Error(`npm に ${name}${tag !== 'latest' ? '@' + tag : ''} が見つかりません`);
  if (!res.ok) throw new Error(`npm registry: ${res.status}`);
  return res.json();
}
// dist-tag か完全なバージョンなら registry に聞いて "^x.y.z" にする。範囲指定(^1.2 など)はそのまま
export async function resolveRange(name, range) {
  if (range && /[\^~><=*x| ]/.test(range)) return range;
  const { version } = await registryInfo(name, range || 'latest');
  return range ? version : `^${version}`;
}
// shared: 依存を抱え込まない版(esm.sh が分けたモジュールを URL で共有する)
export const npmUrl = (name, range, sub = '', { shared = false } = {}) =>
  `${CONFIG.CDN.npm}/${name}${range ? '@' + range : ''}${sub}${/\.css$/.test(sub) ? '' : shared ? '?target=es2020' : '?target=es2020&bundle'}`;

// 公開されてからの日数(registry の time を見る)。乗っ取られた版は数日で取り下げられることが多いので、新しすぎる版は警告する
export const MIN_RELEASE_AGE_DAYS = 3;
const ageCache = new Map();
export async function releaseAgeDays(name, version) {
  const key = `${name}@${version}`;
  if (ageCache.has(key)) return ageCache.get(key);
  const p = (async () => {
    const res = await fetch(`${CONFIG.CDN.registry}/${name.replace('/', '%2f')}`);
    if (!res.ok) return null;
    const t = (await res.json()).time?.[version];
    return t ? (Date.now() - new Date(t).getTime()) / 86400000 : null;
  })().catch(() => null);
  ageCache.set(key, p);
  return p;
}

// パッケージの依存の名前を、依存の依存までたどって集める(sandbox から取ってよいものの一覧に使う)。
// entries: [[name, version または範囲]]。直接の依存は記録した版で、その先は latest の情報で名前だけ見る
const depCache = new Map();
// 決まった版の依存は変わらないので、ブラウザに覚えておく(latest は1日)
async function depsOf(name, version) {
  const exact = /^\d+\.\d+\.\d+/.test(version || '');
  const v = exact ? version : 'latest';
  const key = `deps:${name}@${v}`;
  if (!depCache.has(key)) {
    depCache.set(key, (async () => {
      const kept = await idbGet(key);
      if (kept && (exact || Date.now() - kept.at < 86400000)) return kept.names;
      const res = await fetch(`${CONFIG.CDN.registry}/${name.replace('/', '%2f')}/${encodeURIComponent(v)}`);
      if (!res.ok) return [];
      const j = await res.json();
      const names = Object.keys({ ...(j.dependencies || {}), ...(j.peerDependencies || {}) });
      await idbSet(key, { at: Date.now(), names });
      return names;
    })().catch(() => []));
  }
  return depCache.get(key);
}
/** "file:vendor/foo" のようにプロジェクトの中を指す依存(取ってこない) */
export const isLocalDep = (range) => /^(file|link):/.test(String(range || ''));
/** CDN から取ってくる依存だけ */
export const remoteDeps = (deps = {}) => Object.fromEntries(Object.entries(deps).filter(([, r]) => !isLocalDep(r)));

export async function dependencyClosure(entries, { depth = 4, max = 300 } = {}) {
  entries = entries.filter(([, r]) => !isLocalDep(r));
  const seen = new Set(entries.map(([n]) => n));
  let level = entries;
  for (let d = 0; d < depth && level.length && seen.size < max; d++) {
    const next = [];
    for (const names of await Promise.all(level.map(([n, v]) => depsOf(n, v)))) {
      for (const n of names) if (!seen.has(n) && seen.size < max) { seen.add(n); next.push([n, 'latest']); }
    }
    level = next;
  }
  return [...seen];
}
