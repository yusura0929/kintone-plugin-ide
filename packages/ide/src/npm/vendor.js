// npm のパッケージを esm.sh から取ってきて、1ファイルの ES モジュールにして node_modules/ に置く。
//   node_modules/<name>/package.json   { name, version, module: "index.mjs" }
//   node_modules/<name>/index.mjs      本体(依存も全部入り)
//   node_modules/<name>/<sub>.mjs      "dayjs/plugin/utc" のようなサブパス(使った時に取ってくる)
// 取ってきたものは IndexedDB に name@version 単位でキャッシュするので、2回目からは通信しない。
import { NODE_MODULES } from '../config.js';
import { httpPlugin, SHARED_RUNTIMES } from 'esbuild-plugin-browser';
import { loadEsbuild } from '../deps.js';
import { idbGet, idbSet } from '../util/idb.js';
import { npmUrl } from './registry.js';

export const pkgDir = (name) => `${NODE_MODULES}${name}/`;
export const subFile = (name, sub) => `${pkgDir(name)}${sub.slice(1)}${/\.(css|mjs|js)$/.test(sub) ? '' : '.mjs'}`;

// range("^1.11.0")を esm.sh に解決させて、実際のバージョンを知る
async function exactVersion(name, range) {
  const res = await fetch(npmUrl(name, range));
  if (!res.ok) throw new Error(`${name}@${range || 'latest'} を取得できません (${res.status})`);
  const text = await res.text();
  const m = text.match(new RegExp(`/${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}@([^/]+)/`));
  return m ? m[1] : range;
}

async function bundle(url, log) {
  const es = await loadEsbuild();
  const r = await es.build({
    entryPoints: [url], bundle: true, write: false, format: 'esm', target: 'es2020',
    logLevel: 'silent', legalComments: 'inline', plugins: [httpPlugin({ log, cache: { get: idbGet, set: idbSet } })],
  });
  return r.outputFiles[0].text;
}

// → [[path, text], ...]
export async function fetchPackage(name, range, log, { force = false } = {}) {
  const version = await exactVersion(name, range);
  if (SHARED_RUNTIMES.test(name)) {
    // 印だけ置く。中身はビルドの時に esm.sh から分割されたまま読み、ブラウザにキャッシュする
    return { version, entries: [[`${pkgDir(name)}package.json`, JSON.stringify({ name, version, _range: range, _from: `esm.sh/${name}@${version}`, _note: 'ランタイムを共有するパッケージなので、ここには置かずビルド時に esm.sh から読みます' }, null, 2) + '\n']] };
  }
  const key = `npm:${name}@${version}`;
  let main = force ? undefined : await idbGet(key);
  if (main === undefined) {
    log.info(`${name}@${version} を取得しています...`);
    main = await bundle(npmUrl(name, version), log);
    await idbSet(key, main);
  }
  return {
    version,
    entries: [
      [`${pkgDir(name)}package.json`, JSON.stringify({ name, version, type: 'module', module: 'index.mjs', _range: range, _from: `esm.sh/${name}@${version}` }, null, 2) + '\n'],
      [`${pkgDir(name)}index.mjs`, main],
    ],
  };
}

export async function fetchSubpath(name, version, sub, log) {
  const key = `npm:${name}@${version}${sub}`;
  let text = await idbGet(key);
  if (text === undefined) {
    log.info(`${name}${sub} を取得しています...`);
    if (/\.css$/.test(sub)) {
      const res = await fetch(npmUrl(name, version, sub));
      if (!res.ok) throw new Error(`${name}${sub} を取得できません (${res.status})`);
      text = await res.text();
    } else text = await bundle(npmUrl(name, version, sub), log);
    await idbSet(key, text);
  }
  return [subFile(name, sub), text];
}
