// modern-monaco の言語サービスに見せるファイルシステム。
// 中身は IDE の files(Map)そのもの。加えて、ファイルに無ければ次の2つを「あることに」する:
//   tsconfig.json … kintone の型(@kintone/dts-gen)を読む設定
//   index.html    … import map。npm の依存(esm.sh の型)と、拡張子を省いた相対 import("./lib/banner")の解決
// modern-monaco は import に拡張子が要るので、拡張子なしの import は import map の scopes で .ts に向ける。
import { CONFIG } from '../config.js';
import { readPackageJson } from '../npm/registry.js';
import { toBytes, enc, isBinary } from '../util/bytes.js';
import { dirname, normalize } from '../util/path.js';

const FILE = 1, DIR = 2;
class NotFound extends Error { constructor(p) { super(`見つかりません: ${p}`); this.FS_ERROR = 'NOT_FOUND'; this.name = 'NotFoundError'; } }
const strip = (f) => normalize(String(f).replace(/^file:\/\/\//, '').replace(/[?#].*$/, ''));
// 型が `declare module 'svelte' { ... }` の形で配られているパッケージ。
// import map で URL に向けると「モジュールではない」と言われるので、型ファイルを丸ごと環境の型に足す
// (esm.sh はこの形の型を書き換えて壊すので、jsDelivr からそのまま取る)
const AMBIENT_TYPES = { svelte: (range) => `https://cdn.jsdelivr.net/npm/svelte@${encodeURIComponent(range)}/types/index.d.ts` };
const SCRIPT = /\.(m?tsx?|m?jsx?)$/;
const EXTS = ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.d.ts', '/index.ts', '/index.tsx', '/index.js'];

export const DEFAULT_TSCONFIG = JSON.stringify({
  compilerOptions: { target: 'ES2020', strict: true, types: [CONFIG.CDN.kintoneDts, 'kintone-plugin-ide-env'] },
}, null, 2) + '\n';

function importMap(files) {
  const imports = {};
  let deps = {};
  try { deps = readPackageJson(files).dependencies; } catch {}
  for (const [name, range] of Object.entries(deps)) {
    if (AMBIENT_TYPES[name]) continue;
    imports[name] = `${CONFIG.CDN.npm}/${name}@${range}`;
    imports[`${name}/`] = `${CONFIG.CDN.npm}/${name}@${range}/`;
  }
  const scopes = {};
  for (const [p, text] of files) {
    if (!SCRIPT.test(p) || p.startsWith('node_modules/') || isBinary(text)) continue;
    const map = {};
    for (const m of text.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const spec = m[1];
      if (/\.(m?[tj]sx?|json|css)$/.test(spec)) continue;
      const base = normalize(`${dirname(p)}/${spec}`);
      const hit = EXTS.map((e) => base + e).find((c) => files.has(c));
      if (hit) map[spec] = `/${hit}`;
    }
    if (Object.keys(map).length) scopes[`/${p}`] = map;
  }
  return { imports, scopes };
}
// .svelte / .vue などを TS から import できるようにする型と、Svelte 5 のルーン(.svelte.ts 用)
export const ENV_DTS = `// kintone Plugin IDE が用意する型(仮のファイル)
declare module '*.svelte' { const component: any; export default component; }
declare module '*.vue' { const component: any; export default component; }
declare module '*.yaml' { const data: any; export default data; }
declare module '*.yml' { const data: any; export default data; }
declare module '*.css'; declare module '*.scss'; declare module '*.sass'; declare module '*.less';
declare function $state<T>(initial: T): T;
declare function $state<T>(): T | undefined;
declare namespace $state { function raw<T>(initial: T): T; function snapshot<T>(value: T): T; }
declare function $derived<T>(expression: T): T;
declare namespace $derived { function by<T>(fn: () => T): T; }
declare function $effect(fn: () => void | (() => void)): void;
declare namespace $effect { function pre(fn: () => void | (() => void)): void; function root(fn: () => void | (() => void)): () => void; function tracking(): boolean; }
declare function $props(): any;
declare function $bindable<T>(fallback?: T): T;
declare function $inspect(...values: any[]): { with(fn: (type: 'init' | 'update', ...values: any[]) => void): void };
declare function $host<T extends HTMLElement = HTMLElement>(): T;
`;
const indexHtml = (files) => `<!-- kintone Plugin IDE が作る仮のファイル(言語サービス用) -->\n<script type="importmap">\n${JSON.stringify(importMap(files), null, 2)}\n</script>\n`;

class MapFS {
  files = new Map();
  dirs = new Set();
  watchers = new Set();
  onWrite = null;
  last = {};
  ambient = new Map(); // "svelte@^5" → 型ファイルの中身
  attach(files, dirs, onWrite) { this.files = files; this.dirs = dirs; this.onWrite = onWrite; this.last = {}; this.ambient = new Map(); this.sync(); }
  // package.json の依存に合わせて、まとめて配られている型を取ってくる
  loadAmbient() {
    let deps = {};
    try { deps = readPackageJson(this.files).dependencies; } catch {}
    for (const [name, url] of Object.entries(AMBIENT_TYPES)) {
      const key = deps[name] && `${name}@${deps[name]}`;
      if (!key || this.ambient.has(key)) continue;
      for (const k of this.ambient.keys()) if (k.startsWith(name + '@')) this.ambient.delete(k);
      this.ambient.set(key, '');
      fetch(url(deps[name])).then((r) => (r.ok ? r.text() : '')).then((t) => {
        if (!t || this.ambient.get(key) !== '') return;
        this.ambient.set(key, `\n// ---- ${key} ----\n${t.replace(/^\/\/\/ <reference types=.*$/gm, '')}`);
        this.emit('modify', 'kintone-plugin-ide-env.d.ts');
        this.emit('modify', 'tsconfig.json'); // 型の読み直し
      }).catch(() => {});
    }
  }
  virtual(p) {
    if (p === 'tsconfig.json' && !this.files.has(p)) return DEFAULT_TSCONFIG;
    if (p === 'index.html' && !this.files.has(p)) return indexHtml(this.files);
    if (p === 'kintone-plugin-ide-env.d.ts') {
      const extra = [...this.ambient.values()].filter(Boolean);
      // svelte の型が来たら、こちらの仮の '*.svelte' は外す(本物が同じものを持っている)
      const base = extra.some((t) => t.includes("declare module '*.svelte'")) ? ENV_DTS.replace(/^declare module '\*\.svelte'.*\n/m, '') : ENV_DTS;
      return base + extra.join('\n');
    }
    return undefined;
  }
  text(p) {
    const v = this.virtual(p);
    if (v !== undefined) return v;
    if (!this.files.has(p)) throw new NotFound(p);
    return this.files.get(p);
  }
  isDir(p) { return p === '' || this.dirs.has(p) || [...this.files.keys()].some((f) => f.startsWith(p + '/')); }
  async readFile(f) { const t = this.text(strip(f)); return isBinary(t) ? toBytes(t) : enc.encode(t); }
  async readTextFile(f) { const t = this.text(strip(f)); if (isBinary(t)) throw new Error('バイナリです'); return t; }
  async stat(f) {
    const p = strip(f);
    const isFile = this.files.has(p) || this.virtual(p) !== undefined;
    if (!isFile && !this.isDir(p)) throw new NotFound(p);
    const size = isFile ? this.text(p).length : 0;
    return { type: isFile ? FILE : DIR, ctime: 0, mtime: Date.now(), version: 1, size };
  }
  async readDirectory(f) {
    const p = strip(f), prefix = p ? p + '/' : '';
    const out = new Map();
    for (const k of [...this.files.keys(), ...[...this.dirs].map((d) => d + '/x')]) {
      if (!k.startsWith(prefix)) continue;
      const [head, ...rest] = k.slice(prefix.length).split('/');
      if (head) out.set(head, rest.length ? DIR : FILE);
    }
    return [...out];
  }
  async writeFile(f, content, context) {
    const p = strip(f);
    const text = typeof content === 'string' ? content : new TextDecoder().decode(content);
    const created = !this.files.has(p);
    this.files.set(p, text);
    this.onWrite?.(p);
    this.emit(created ? 'create' : 'modify', p, context);
  }
  async createDirectory(f) { this.dirs.add(strip(f)); }
  async delete(f) { const p = strip(f); this.files.delete(p); this.emit('remove', p); }
  async rename(a, b) { const t = this.text(strip(a)); this.files.delete(strip(a)); this.files.set(strip(b), t); this.emit('remove', strip(a)); this.emit('create', strip(b)); }
  async copy(a, b) { this.files.set(strip(b), this.text(strip(a))); this.emit('create', strip(b)); }
  watch(f, a, b) {
    const handle = typeof a === 'function' ? a : b;
    const w = { path: strip(f), recursive: !!(a && a.recursive), handle };
    this.watchers.add(w);
    return () => this.watchers.delete(w);
  }
  emit(kind, p, context) {
    for (const w of this.watchers) {
      if (w.path === p || (w.recursive && (w.path === '' || p.startsWith(w.path + '/')))) {
        try { w.handle(kind, `file:///${p}`, FILE, context); } catch (e) { console.warn(e); }
      }
    }
  }
  // IDE 側でファイルが変わった時に呼ぶ。仮のファイルが変わっていれば言語サービスに知らせる
  sync() {
    this.loadAmbient();
    for (const p of ['tsconfig.json', 'index.html']) {
      let t; try { t = this.text(p); } catch { t = ''; }
      if (this.last[p] !== undefined && this.last[p] !== t) this.emit('modify', p);
      this.last[p] = t;
    }
    const keys = new Set(this.files.keys());
    if (this.last.keys) {
      for (const k of keys) if (!this.last.keys.has(k)) this.emit('create', k);
      for (const k of this.last.keys) if (!keys.has(k)) this.emit('remove', k);
    }
    this.last.keys = keys;
  }
}
export const workspaceFS = new MapFS();
