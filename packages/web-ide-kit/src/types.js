// Automatic type acquisition: for each dependency in package.json, fetch its .d.ts files from jsDelivr
// (or @types/<name> when the package has none) and give them to the TypeScript worker as node_modules/… files.
const RESOLVE = 'https://data.jsdelivr.com/v1/packages/npm';

function typesEntry(pkg) {
  const pick = (v) => {
    if (!v) return null;
    if (typeof v === 'string') return /\.d\.[mc]?ts$/.test(v) ? v : null;
    return pick(v.types) || pick(v.import) || pick(v.default) || pick(v.require) || pick(v['.']);
  };
  return pick(pkg.exports?.['.'] ?? pkg.exports) || pkg.types || pkg.typings || null;
}
const typesPackage = (name) => `@types/${name.startsWith('@') ? name.slice(1).replace('/', '__') : name}`;
const bareName = (spec) => { const p = spec.split('/'); return spec.startsWith('@') ? p.slice(0, 2).join('/') : p[0]; };

export function createTypeAcquirer({ addLib, cdn = 'https://cdn.jsdelivr.net/npm', log = {}, fetch: f = globalThis.fetch.bind(globalThis), maxFiles = 4000 } = {}) {
  const packages = new Map(); // name → Promise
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

  async function acquirePackage(name, range, { fallbackToTypes = true } = {}) {
    const version = await resolve(name, range);
    const pkg = await get(`${cdn}/${name}@${version}/package.json`, 'json');
    const files = await listing(name, version);
    let entry = typesEntry(pkg)?.replace(/^\.\//, '');
    if (!entry && files.has('index.d.ts')) entry = 'index.d.ts';
    if (!entry || !files.has(entry)) {
      if (!fallbackToTypes || name.startsWith('@types/')) return null;
      return acquirePackage(typesPackage(name), 'latest', { fallbackToTypes: false });
    }
    // a simple package.json is enough for TypeScript to find the entry
    add(`${name}/package.json`, JSON.stringify({ name, version, types: entry }));
    const deps = { ...pkg.peerDependencies, ...pkg.dependencies };
    const seen = new Set();
    const queue = [entry];
    const resolveRel = (from, spec) => {
      const base = from.split('/').slice(0, -1).join('/');
      const raw = [...(base ? base.split('/') : []), ...spec.split('/')].reduce((a, s) => (s === '..' ? a.slice(0, -1) : s === '.' || !s ? a : [...a, s]), []).join('/');
      const tries = [raw, `${raw}.d.ts`, `${raw}/index.d.ts`, raw.replace(/\.[mc]?js$/, '.d.ts'), raw.replace(/\.mjs$/, '.d.mts'), raw.replace(/\.cjs$/, '.d.cts'), `${raw}.d.mts`];
      return tries.find((t) => files.has(t) && /\.d\.[mc]?ts$/.test(t));
    };
    while (queue.length && count < maxFiles) {
      const batch = queue.splice(0, 8).filter((p) => !seen.has(p));
      batch.forEach((p) => seen.add(p));
      await Promise.all(batch.map(async (p) => {
        let text;
        try { text = await get(`${cdn}/${name}@${version}/${p}`); } catch { return; }
        count++;
        add(`${name}/${p}`, text);
        for (const m of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s+|require\s*\(\s*)['"]([^'"\n]+)['"]|\/\/\/\s*<reference\s+(path|types)\s*=\s*['"]([^'"]+)['"]/g)) {
          const spec = m[1] || m[3];
          const isPath = m[2] === 'path' || /^\.{1,2}\//.test(spec);
          if (isPath) { const r = resolveRel(p, m[2] === 'path' && !/^\./.test(spec) ? `./${spec}` : spec); if (r && !seen.has(r)) queue.push(r); }
          else if (!spec.startsWith('node:')) {
            const dep = bareName(spec);
            if (dep !== name) acquire(dep, deps[dep] || 'latest').catch(() => {});
          }
        }
      }));
    }
    return version;
  }

  /** @returns {Promise<string|null>} the version whose types were added (null: no types) */
  function acquire(name, range = 'latest') {
    const key = `${name}@${range}`;
    if (!packages.has(key)) {
      packages.set(key, acquirePackage(name, range).then((v) => { if (v) log.info?.(`types: ${name}@${v}`); return v; }, (e) => { log.warn?.(`types: ${name} (${e.message})`); return null; }));
    }
    return packages.get(key);
  }
  /** all dependencies of a package.json */
  const acquireAll = (deps = {}) => Promise.all(Object.entries(deps).map(([n, r]) => acquire(n, r)));
  return { acquire, acquireAll, added };
}
