// "@scope/name/sub/path" → { name: "@scope/name", sub: "/sub/path" }
export function parseSpecifier(spec) {
  const parts = spec.split('/');
  const n = spec.startsWith('@') ? 2 : 1;
  return { name: parts.slice(0, n).join('/'), sub: parts.length > n ? '/' + parts.slice(n).join('/') : '' };
}

/**
 * 状態をモジュールで共有するランタイム。サブパスごとに依存を抱え込んだ(?bundle)版を読むと、
 * 同じランタイムが二重に入って壊れる。これらは esm.sh が分けて配るモジュールのまま読む。
 */
export const SHARED_RUNTIMES = /^(svelte|vue|@vue\/.+|react|react-dom|preact|solid-js|lit|@lit\/.+)$/;

/**
 * esm.sh の URL を作る
 * @param {{ shared?: boolean, target?: string }} [o] shared: 依存を抱え込まない版
 */
export function esmShUrl(cdn, name, range, sub = '', { shared = false, target = 'es2020' } = {}) {
  const base = `${cdn}/${name}${range ? '@' + range : ''}${sub}`;
  if (/\.css$/.test(sub)) return base;
  return `${base}?target=${target}${shared ? '' : '&bundle'}`;
}
