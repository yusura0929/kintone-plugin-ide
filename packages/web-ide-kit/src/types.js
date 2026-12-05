// Automatic type acquisition: for each dependency in package.json, fetch its .d.ts files from jsDelivr
// (or @types/<name> when the package has none) and give them to the TypeScript worker as node_modules/… files.
// Subpath imports ("lit-element/lit-element.js", "dayjs/plugin/utc") are followed too: the package's "exports"
// map is kept in the package.json we write, so TypeScript maps them the same way, and their files are fetched.
const RESOLVE = 'https://data.jsdelivr.com/v1/packages/npm';

const DTS = /\.d\.[mc]?ts$/;
const CONDITIONS = ['types', 'typings', 'import', 'module', 'browser', 'default', 'require', 'node'];

/** first target of an "exports" value, preferring the "types" condition at every level */
function pickTarget(v) {
  if (v == null) return null;
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) { for (const x of v) { const t = pickTarget(x); if (t) return t; } return null; }
  for (const c of CONDITIONS) if (c in v) { const t = pickTarget(v[c]); if (t) return t; }
  for (const [k, x] of Object.entries(v)) if (!CONDITIONS.includes(k)) { const t = pickTarget(x); if (t) return t; }
  return null;
}

/** resolve "./sub" (or ".") through an "exports" map. → a path inside the package, or null */
export function resolveExports(exports, sub) {
  if (exports == null) return null;
  const map = typeof exports === 'string' || Array.isArray(exports) || !Object.keys(exports).some((k) => k.startsWith('.')) ? { '.': exports } : exports;
  if (sub in map) return pickTarget(map[sub])?.replace(/^\.\//, '') ?? null;
  // "./lib/*": "./lib/*/index.d.ts" — the longest matching prefix wins
  let best = null;
  for (const [k, v] of Object.entries(map)) {
    const star = k.indexOf('*');
    if (star < 0) continue;
    const pre = k.slice(0, star), post = k.slice(star + 1);
    if (sub.startsWith(pre) && sub.endsWith(post) && sub.length >= k.length - 1 && (!best || pre.length > best.pre.length)) {
      best = { pre, v, mid: sub.slice(pre.length, sub.length - post.length) };
    }
  }
  if (!best) return null;
  const t = pickTarget(best.v);
  return t ? t.replace(/\*/g, best.mid).replace(/^\.\//, '') : null;
}

/** "typesVersions": { "*": { "*": ["types/*"] } } (only the "*" range) */
function resolveTypesVersions(tv, sub) {
  const map = tv?.['*'] || (tv && Object.values(tv)[0]);
  if (!map) return null;
  const rel = sub === '.' ? 'index' : sub.replace(/^\.\//, '');
  for (const [k, list] of Object.entries(map)) {
    const star = k.indexOf('*');
    const target = Array.isArray(list) ? list[0] : list;
    if (!target) continue;
    if (star < 0) { if (k === rel) return target.replace(/^\.\//, ''); continue; }
    const pre = k.slice(0, star), post = k.slice(star + 1);
    if (rel.startsWith(pre) && rel.endsWith(post)) return target.replace('*', rel.slice(pre.length, rel.length - post.length)).replace(/^\.\//, '');
  }
  return null;
}

function typesEntry(pkg) {
  const e = resolveExports(pkg.exports, '.');
  if (e && DTS.test(e)) return e;
  const t = pkg.types || pkg.typings;
  return t ? t.replace(/^\.\//, '') : null;
}
const typesPackage = (name) => `@types/${name.startsWith('@') ? name.slice(1).replace('/', '__') : name}`;
/** "a/b/c" → ["a", "./b/c"] / "@s/a/b" → ["@s/a", "./b"] / "a" → ["a", "."] */
export function splitSpecifier(spec) {
  const p = spec.split('/');
  const n = spec.startsWith('@') ? 2 : 1;
  const rest = p.slice(n).join('/');
  return [p.slice(0, n).join('/'), rest ? `./${rest}` : '.'];
}
const isBare = (spec) => !!spec && !/^(\.{1,2}\/|\/|[a-z][\w+.-]*:)/i.test(spec) && !spec.startsWith('#');

export function createTypeAcquirer({ addLib, cdn = 'https://cdn.jsdelivr.net/npm', log = {}, fetch: f = globalThis.fetch.bind(globalThis), maxFiles = 4000 } = {}) {
  const packages = new Map(); // `${name}@${range}` → Promise<state | null>
  const added = new Set();
  let count = 0;
  const get = async (url, as = 'text') => { const r = await f(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return as === 'json' ? r.json() : r.text(); };
  const add = (path, text) => { if (added.has(path)) return; added.add(path); addLib(text, `file:///node_modules/${path}`); };

  async function resolve(name, range) {
    const v = await get(`${RESOLVE}/${name}/resolved?specifier=${encodeURIComponent(range || 'latest')}`, 'json');
    if (!v.version) throw new Error(`${name}@${range} not found`);
    return v.version;
  }
  async function listing(name, version) {
    const d = await get(`${RESOLVE}/${name}@${version}?structure=flat`, 'json');
    return new Set((d.files || []).map((x) => x.name.replace(/^\//, '')));
  }

  // one fetched package: its file list and a crawler that follows imports from given .d.ts files
  function packageState(name, version, pkg, files) {
    const deps = { ...pkg.peerDependencies, ...pkg.dependencies };
    const seen = new Set();
    // "./add.js" / "./add.ts"(新しい書き方)/ 拡張子なし → 実際の .d.ts
    const toDts = (raw) => [raw, `${raw}.d.ts`, `${raw}/index.d.ts`, raw.replace(/\.[mc]?js$/, '.d.ts'), raw.replace(/\.mjs$/, '.d.mts'), raw.replace(/\.cjs$/, '.d.cts'),
      raw.replace(/(?<!\.d)\.ts$/, '.d.ts'), raw.replace(/(?<!\.d)\.mts$/, '.d.mts'), raw.replace(/(?<!\.d)\.cts$/, '.d.cts'), `${raw}.d.mts`]
      .find((t) => files.has(t) && DTS.test(t));
    const resolveRel = (from, spec) => {
      const base = from.split('/').slice(0, -1).join('/');
      return toDts([...(base ? base.split('/') : []), ...spec.split('/')].reduce((a, s) => (s === '..' ? a.slice(0, -1) : s === '.' || !s ? a : [...a, s]), []).join('/'));
    };
    /** "./sub" → the .d.ts file to start from (exports map, typesVersions, then plain files) */
    const fileOf = (sub) => {
      if (sub === '.') return typesEntry(pkg) && files.has(typesEntry(pkg)) ? typesEntry(pkg) : toDts('index');
      const viaExports = resolveExports(pkg.exports, sub);
      if (viaExports) return toDts(viaExports);
      if (pkg.exports && typeof pkg.exports === 'object' && Object.keys(pkg.exports).some((k) => k.startsWith('.'))) return null; // not exported
      const viaTv = resolveTypesVersions(pkg.typesVersions, sub);
      return (viaTv && toDts(viaTv)) || toDts(sub.slice(2));
    };
    async function crawl(start) {
      const queue = [start];
      while (queue.length && count < maxFiles) {
        const batch = queue.splice(0, 8).filter((p) => !seen.has(p));
        batch.forEach((p) => seen.add(p));
        await Promise.all(batch.map(async (p) => {
          let text;
          try { text = await get(`${cdn}/${name}@${version}/${p}`); } catch { return; }
          count++;
          add(`${name}/${p}`, text);
          const later = [];
          for (const m of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s+|require\s*\(\s*)['"]([^'"\n]+)['"]|\/\/\/\s*<reference\s+(path|types)\s*=\s*['"]([^'"]+)['"]/g)) {
            const spec = m[1] || m[3];
            const isPath = m[2] === 'path' || /^\.{1,2}\//.test(spec);
            if (isPath) { const r = resolveRel(p, m[2] === 'path' && !/^\./.test(spec) ? `./${spec}` : spec); if (r && !seen.has(r)) queue.push(r); }
            else if (isBare(spec) && !spec.startsWith('node:')) {
              const [dep, sub] = splitSpecifier(spec);
              if (dep === name) { const r = fileOf(sub); if (r && !seen.has(r)) queue.push(r); } // own subpath ("lit-html/directive.js" inside lit-html)
              else later.push(acquireSpecifier(spec, deps[dep] || 'latest'));
            }
          }
          later.forEach((pr) => pr.catch(() => {}));
        }));
      }
    }
    return { name, version, files, fileOf, crawl, subs: new Map() };
  }

  async function acquirePackage(name, range, { fallbackToTypes = true } = {}) {
    const version = await resolve(name, range);
    const pkg = await get(`${cdn}/${name}@${version}/package.json`, 'json');
    const files = await listing(name, version);
    const state = packageState(name, version, pkg, files);
    const entry = state.fileOf('.');
    const hasAnyTypes = [...files].some((p) => DTS.test(p));
    if (!entry && !hasAnyTypes) {
      if (!fallbackToTypes || name.startsWith('@types/')) return null;
      return acquirePackage(typesPackage(name), 'latest', { fallbackToTypes: false });
    }
    // what TypeScript needs to map "name" and "name/sub" to the files we add
    const stub = { name, version };
    if (entry) stub.types = entry;
    if (pkg.exports) stub.exports = pkg.exports;
    if (pkg.typesVersions) stub.typesVersions = pkg.typesVersions;
    add(`${name}/package.json`, JSON.stringify(stub));
    if (entry) await state.crawl(entry);
    return state;
  }

  function acquireState(name, range = 'latest') {
    const key = `${name}@${range}`;
    if (!packages.has(key)) {
      packages.set(key, acquirePackage(name, range).then((s) => { if (s) log.info?.(`types: ${s.name}@${s.version}`); return s; }, (e) => { log.warn?.(`types: ${name} (${e.message})`); return null; }));
    }
    return packages.get(key);
  }

  /** @returns {Promise<string|null>} the version whose types were added (null: no types) */
  const acquire = (name, range = 'latest') => acquireState(name, range).then((s) => s?.version ?? null);

  /** "pkg" or "pkg/sub/path": the package's types, plus the files behind that subpath */
  async function acquireSpecifier(spec, range = 'latest') {
    const [name, sub] = splitSpecifier(spec);
    const s = await acquireState(name, range);
    if (!s || sub === '.' || s.name !== name) return s?.version ?? null; // @types/… fallback: subpaths come with the crawl
    if (!s.subs.has(sub)) {
      const file = s.fileOf(sub);
      s.subs.set(sub, file ? s.crawl(file) : Promise.resolve());
    }
    await s.subs.get(sub);
    return s.version;
  }

  /** all dependencies of a package.json */
  const acquireAll = (deps = {}) => Promise.all(Object.entries(deps).map(([n, r]) => acquire(n, r)));
  return { acquire, acquireAll, acquireSpecifier, added };
}
