// npm install / uninstall / ls / outdated / view
// パッケージは node_modules/ に置いてツリーに出す。ビルドすると esbuild が js にバンドルするので、
// プラグインにはそれで入る。node_modules そのものはレコードに保存しない(package.json から入れ直せる)。
import { NODE_MODULES } from '../../config.js';
import { parseInstallArg, readPackageJson, registryInfo, resolveRange, releaseAgeDays, MIN_RELEASE_AGE_DAYS, isLocalDep, remoteDeps } from '../../npm/registry.js';
import { fetchPackage, fetchSubpath, pkgDir } from '../../npm/vendor.js';
import { kb } from '../../util/bytes.js';

export function setupNpm(ctx) {
  const { state, log } = ctx;
  const { files } = state;
  const writeJson = (path, obj) => ctx.addFiles([[path, JSON.stringify(obj, null, 2) + '\n']]);
  const vendored = (name) => { try { return JSON.parse(files.get(`${pkgDir(name)}package.json`)); } catch { return null; } };
  const installedNames = () => [...new Set([...files.keys()].filter((p) => p.startsWith(NODE_MODULES) && p.endsWith('/package.json'))
    .map((p) => p.slice(NODE_MODULES.length, -'/package.json'.length)).filter((n) => !n.includes('/') || (n.startsWith('@') && n.split('/').length === 2)))];
  const filesOf = (name) => [...files.keys()].filter((p) => p.startsWith(pkgDir(name)));

  async function put(name, range, opts = {}) {
    const { version, entries, fresh } = await fetchPackage(name, range, log, { ...opts, lock: ctx.lock });
    // バージョンが変わったら、前のサブパスは捨てる
    const old = vendored(name);
    if (old && old.version !== version) ctx.dropFiles(filesOf(name));
    ctx.addFiles(entries, { collapseNew: true });
    const size = entries.reduce((s, [, t]) => s + t.length, 0);
    log.ok(`+ ${name}@${version}  → ${pkgDir(name)} (${kb(size)})`);
    if (fresh) await warnIfFresh(name, version); // 記録した版を使うときは、もう確かめてある
    return version;
  }

  // 公開から日が浅い版なら警告する(ビルドは止めない)
  async function warnIfFresh(name, version) {
    const days = await releaseAgeDays(name, version);
    if (days !== null && days < MIN_RELEASE_AGE_DAYS) {
      log.warn(`${name}@${version} は公開から ${days < 1 ? `${Math.max(1, Math.round(days * 24))} 時間` : `${Math.floor(days)} 日`}しか経っていません。乗っ取られた版はたいてい数日で取り下げられるので、急がないなら少し前の版にしておくのが安全です(例: npm install ${name}@<前の版>)`);
    }
  }

  // package.json の通りに node_modules をそろえる(npm ci 相当)
  async function npmRestore({ force = false, quiet = false } = {}) {
    const deps = remoteDeps(readPackageJson(files).dependencies); // file: の依存はプロジェクトの中にある
    const names = Object.keys(deps);
    for (const n of installedNames()) if (!deps[n]) { ctx.dropFiles(filesOf(n)); log.info(`- ${n}(package.json に無いので外しました)`); }
    let fetched = 0;
    for (const n of names) {
      const v = vendored(n);
      if (!force && v && v._range === deps[n]) continue;
      await put(n, deps[n], { force });
      fetched++;
    }
    ctx.lock?.prune(names);
    if (!quiet || fetched) log.ok(names.length ? `node_modules: ${names.length} パッケージ${fetched ? `(${fetched} 個を取得)` : '(そろっています)'}` : 'dependencies は空です');
  }

  async function npmInstall(args, flags = []) {
    if (!args.length) return npmRestore({ force: flags.includes('--force') });
    const pkg = readPackageJson(files);
    for (const a of args) {
      const { name, range } = parseInstallArg(a);
      const r = await resolveRange(name, range);
      ctx.lock?.removePkg(name); // 名前を指定した install は、範囲の中の最新を取り直す
      await put(name, r);
      pkg.dependencies[name] = r;
    }
    pkg.dependencies = Object.fromEntries(Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)));
    writeJson('package.json', pkg);
    log.info('package.json を更新しました(保存すると残ります)');
  }
  function npmUninstall(args) {
    const pkg = readPackageJson(files);
    for (const n of args) {
      const had = !!pkg.dependencies[n] || filesOf(n).length;
      delete pkg.dependencies[n];
      ctx.dropFiles(filesOf(n));
      ctx.lock?.removePkg(n);
      had ? log.ok(`- ${n}`) : log.warn(`${n} は入っていません`);
    }
    writeJson('package.json', pkg);
  }
  function npmLs() {
    const d = readPackageJson(files).dependencies;
    if (!Object.keys(d).length) return log.info('(なし)');
    for (const [n, r] of Object.entries(d)) {
      if (isLocalDep(r)) { log.plain(`${n}@${r}  \x1b[36mプロジェクトの中\x1b[0m`); continue; }
      const v = vendored(n);
      log.plain(`${n}@${r}  ${v ? `\x1b[32m${v.version}\x1b[0m` : '\x1b[31m未取得(npm install)\x1b[0m'}`);
    }
  }
  async function npmOutdated() {
    const d = readPackageJson(files).dependencies;
    if (!Object.keys(d).length) { log.info('dependencies は空です'); return; }
    for (const [n, r] of Object.entries(d)) {
      if (isLocalDep(r)) continue;
      const { version } = await registryInfo(n);
      const cur = vendored(n)?.version || r;
      (cur === version ? log.info : log.warn)(`${n}: ${cur} → 最新 ${version}`);
    }
  }
  async function npmView(name) {
    if (!name) { log.warn('npm view <pkg>'); return; }
    const info = await registryInfo(name);
    log.plain(`\x1b[1m${info.name}@${info.version}\x1b[0m ${info.description || ''}`);
    if (info.homepage) log.plain(info.homepage);
    log.plain(`license: ${info.license || '-'}  deps: ${Object.keys(info.dependencies || {}).length}`);
  }
  // ビルド中に "dayjs/plugin/utc" のようなサブパスや、まだ取ってきていないパッケージが出てきた時
  async function vendorSubpath(name, sub) {
    const deps = readPackageJson(files).dependencies;
    let v = vendored(name);
    if (!v || v._range !== deps[name]) { await put(name, deps[name]); v = vendored(name); }
    if (!sub) return `${pkgDir(name)}index.mjs`;
    const [path, text] = await fetchSubpath(name, v.version, sub, log, { lock: ctx.lock });
    ctx.addFiles([[path, text]], { collapseNew: true });
    log.ok(`+ ${name}${sub} → ${path}`);
    return path;
  }
  Object.assign(ctx, { npmInstall, npmUninstall, npmRestore, npmLs, npmOutdated, npmView, vendorSubpath });
}
