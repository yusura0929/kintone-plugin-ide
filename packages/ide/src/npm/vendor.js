// npm のパッケージを esm.sh から取ってきて、1ファイルの ES モジュールにして node_modules/ に置く。
//   node_modules/<name>/package.json   { name, version, module: "index.mjs" }
//   node_modules/<name>/index.mjs      本体(依存も全部入り)
//   node_modules/<name>/<sub>.mjs      "dayjs/plugin/utc" のようなサブパス(使った時に取ってくる)
// 取ってきたものは IndexedDB に name@version 単位でキャッシュするので、2回目からは通信しない。
import { NODE_MODULES } from '../config.js';
import { SHARED_RUNTIMES } from 'esbuild-plugin-browser';
import { getSandbox } from '../sandbox/host.js';
import { fetchTextVerified } from '../secure/fetch.js';
import { idbGet, idbSet, idbDel, idbKeys } from '../util/idb.js';
import { npmUrl, dependencyClosure } from './registry.js';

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

// esm.sh のモジュールを1ファイルにまとめる(esbuild は sandbox の中。取ってくる中身は版が決まった URL ごとに照合)
async function bundle(url, log, name, version) {
  const sandbox = await getSandbox({ log });
  sandbox.allow(await dependencyClosure([[name, version]])); // 取ってよいのは、そのパッケージ(と、その依存)だけ
  return sandbox.call('bundleUrl', { url });
}

// → { version, fresh, entries: [[path, text], ...] }
// lock(kpi-lock.json)があれば、記録した版を使い(範囲を解決し直さない)、中身も記録と照合する。
export async function fetchPackage(name, range, log, { force = false, lock = null } = {}) {
  const locked = lock?.pkg(name, range);
  const version = locked?.version || await exactVersion(name, range);
  const fresh = !locked;
  if (SHARED_RUNTIMES.test(name)) {
    lock?.setPkg(name, range, version, true);
    // 印だけ置く。中身はビルドの時に esm.sh から分割されたまま読む(版が決まった URL ごとに kpi-lock.json で照合)
    return { version, fresh, entries: [[`${pkgDir(name)}package.json`, JSON.stringify({ name, version, _range: range, _from: `esm.sh/${name}@${version}`, _note: 'ランタイムを共有するパッケージなので、ここには置かずビルド時に esm.sh から読みます' }, null, 2) + '\n']] };
  }
  lock?.setPkg(name, range, version);
  const key = `npm:${name}@${version}`;
  let main = force ? undefined : await idbGet(key);
  // ブラウザに置いたものも、記録と照合してから使う(違えば取り直す)
  if (main !== undefined && lock) {
    try { await lock.checkFile(name, 'index.mjs', main); } catch { main = undefined; }
  }
  if (main === undefined) {
    log.info(`${name}@${version} を取得しています...`);
    main = await bundle(npmUrl(name, version), log, name, version);
    await lock?.checkFile(name, 'index.mjs', main);
    await idbSet(key, main);
  }
  return {
    version, fresh,
    entries: [
      [`${pkgDir(name)}package.json`, JSON.stringify({ name, version, type: 'module', module: 'index.mjs', _range: range, _from: `esm.sh/${name}@${version}` }, null, 2) + '\n'],
      [`${pkgDir(name)}index.mjs`, main],
    ],
  };
}

export async function fetchSubpath(name, version, sub, log, { lock = null } = {}) {
  const key = `npm:${name}@${version}${sub}`;
  let text = await idbGet(key);
  if (text !== undefined && lock) {
    try { await lock.checkFile(name, sub, text); } catch { text = undefined; }
  }
  if (text === undefined) {
    log.info(`${name}${sub} を取得しています...`);
    if (/\.css$/.test(sub)) {
      text = await fetchTextVerified(npmUrl(name, version, sub), { pin: !lock }); // lock があれば下で照合する
    } else text = await bundle(npmUrl(name, version, sub), log, name, version);
    await lock?.checkFile(name, sub, text);
    await idbSet(key, text);
  }
  return [subFile(name, sub), text];
}

/** その版のパッケージをブラウザから消す(trust で取り直すとき) */
export async function dropCachedPackage(name, version) {
  for (const k of await idbKeys(`npm:${name}@${version}`)) await idbDel(k);
}
