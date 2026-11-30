// A small in-memory file system for the browser.
// - paths are relative and use "/" ("src/main.ts"), the root is ""
// - file contents are strings (text) or Uint8Array (binary)
// - folders are real entries: they stay after their last file is removed, until rmdir
// - a parent → children index keeps listing a folder O(children), not O(all files)
// - changes are reported in batches (one microtask), so a 10,000-file import is one event
import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate';

export const normalize = (p) => {
  const out = [];
  for (const s of String(p).replace(/\\/g, '/').split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') out.pop(); else out.push(s);
  }
  return out.join('/');
};
export const dirname = (p) => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
export const basename = (p) => p.slice(p.lastIndexOf('/') + 1);
export const join = (...a) => normalize(a.filter(Boolean).join('/'));
const within = (p, dir) => !dir || p === dir || p.startsWith(dir + '/');

// zip entries that are text: everything that decodes as UTF-8 without replacement characters and has no NUL
const looksBinary = (u8) => {
  const n = Math.min(u8.length, 8000);
  for (let i = 0; i < n; i++) if (u8[i] === 0) return true;
  return false;
};
export const decode = (u8) => {
  if (looksBinary(u8)) return u8;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return u8; }
};

export class VFS {
  /** @param {Iterable<[string, string|Uint8Array]>} [entries] */
  constructor(entries = []) {
    this.files = new Map();
    this.children = new Map([['', new Set()]]); // folder → child names (files and folders)
    this._listeners = new Set();
    this._queue = [];
    this._quiet = 0;
    for (const [p, v] of entries) this.write(p, v);
    this._queue = [];
  }

  // ---- reading ----
  has(p) { p = normalize(p); return this.files.has(p) || this.children.has(p); }
  isFile(p) { return this.files.has(normalize(p)); }
  isDir(p) { return this.children.has(normalize(p)); }
  read(p) { return this.files.get(normalize(p)); }
  readText(p) { const v = this.read(p); return v instanceof Uint8Array ? strFromU8(v) : v; }
  get size() { return this.files.size; }
  /** files under a folder (all of them, or only the ones a filter keeps) */
  *walk(dir = '', filter) {
    dir = normalize(dir);
    for (const [p, v] of this.files) if (within(p, dir) && (!filter || filter(p))) yield [p, v];
  }
  paths(dir = '', filter) { return [...this.walk(dir, filter)].map(([p]) => p); }
  folders() { return [...this.children.keys()].filter(Boolean); }
  /** children of a folder, folders first, then by name (like VS Code) */
  list(dir = '') {
    dir = normalize(dir);
    const names = this.children.get(dir);
    if (!names) return [];
    const out = [];
    for (const name of names) {
      const path = dir ? `${dir}/${name}` : name;
      out.push({ name, path, dir: this.children.has(path) });
    }
    return out.sort((a, b) => (a.dir !== b.dir ? (a.dir ? -1 : 1) : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })));
  }

  // ---- writing ----
  _link(p) {
    // make every parent folder exist and know its child
    let child = p;
    while (child) {
      const parent = dirname(child);
      if (!this.children.has(parent)) { this.children.set(parent, new Set()); this._emit('mkdir', parent); }
      const set = this.children.get(parent);
      if (set.has(basename(child))) break;
      set.add(basename(child));
      child = parent;
    }
  }
  _unlink(p) { this.children.get(dirname(p))?.delete(basename(p)); }

  write(p, value) {
    p = normalize(p);
    if (!p) throw new Error('empty path');
    if (this.children.has(p)) throw new Error(`${p} is a folder`);
    if (typeof value !== 'string' && !(value instanceof Uint8Array)) value = value == null ? '' : String(value);
    const had = this.files.has(p);
    if (had && this.files.get(p) === value) return;
    this.files.set(p, value);
    if (!had) this._link(p);
    this._emit(had ? 'change' : 'add', p);
  }
  mkdir(p) {
    p = normalize(p);
    if (!p || this.children.has(p)) return;
    if (this.files.has(p)) throw new Error(`${p} is a file`);
    this.children.set(p, new Set());
    this._link(p);
    this._emit('mkdir', p);
  }
  /** removes a file, or a folder with everything in it */
  remove(p) {
    p = normalize(p);
    if (this.files.has(p)) { this.files.delete(p); this._unlink(p); this._emit('delete', p); return 1; }
    if (!p || !this.children.has(p)) return 0;
    let n = 0;
    for (const f of this.paths(p)) { this.files.delete(f); this._emit('delete', f); n++; }
    for (const d of [...this.children.keys()]) if (within(d, p)) { this.children.delete(d); this._emit('rmdir', d); }
    this._unlink(p);
    return n;
  }
  /** moves a file or a folder. Overwrites files at the destination */
  rename(from, to) {
    from = normalize(from); to = normalize(to);
    if (!from || !to || from === to) return;
    if (within(to, from)) throw new Error(`cannot move ${from} into itself`);
    this.batch(() => {
      if (this.files.has(from)) {
        const v = this.files.get(from);
        this.remove(from);
        this.write(to, v);
        this._emit('rename', to, from);
        return;
      }
      if (!this.children.has(from)) throw new Error(`${from} does not exist`);
      const moved = this.paths(from).map((f) => [f, to + f.slice(from.length), this.files.get(f)]);
      const dirs = [...this.children.keys()].filter((d) => within(d, from)).map((d) => to + d.slice(from.length));
      this.remove(from);
      for (const d of dirs) this.mkdir(d);
      for (const [a, b, v] of moved) { this.write(b, v); this._emit('rename', b, a); }
    });
  }
  copy(from, to) {
    from = normalize(from); to = normalize(to);
    this.batch(() => {
      if (this.files.has(from)) { this.write(to, this.files.get(from)); return; }
      for (const d of this.folders()) if (within(d, from)) this.mkdir(to + d.slice(from.length));
      for (const [f, v] of this.walk(from)) this.write(to + f.slice(from.length), v);
    });
  }
  /** replaces everything (or everything under a folder) */
  replace(entries, { dir = '', keep } = {}) {
    this.batch(() => {
      for (const p of this.paths(dir)) if (!keep || !keep(p)) this.remove(p);
      for (const [p, v] of entries) this.write(join(dir, p), v);
    });
  }

  // ---- zip ----
  toZip({ filter, level = 6 } = {}) {
    const entries = {};
    for (const [p, v] of this.walk('', filter)) entries[p] = typeof v === 'string' ? strToU8(v) : v;
    // empty folders are kept as "name/"
    for (const d of this.folders()) if (!this.children.get(d).size && (!filter || filter(d + '/'))) entries[d + '/'] = new Uint8Array(0);
    return zipSync(entries, { level });
  }
  static readZip(bytes, { filter } = {}) {
    const files = [], dirs = [];
    for (const [raw, u8] of Object.entries(unzipSync(bytes))) {
      const p = normalize(raw);
      if (!p || (filter && !filter(p))) continue;
      if (raw.endsWith('/')) dirs.push(p); else files.push([p, decode(u8)]);
    }
    return { files, dirs };
  }
  loadZip(bytes, { dir = '', filter, clear = false } = {}) {
    const { files, dirs } = VFS.readZip(bytes, { filter });
    this.batch(() => {
      if (clear) for (const p of this.paths(dir)) this.remove(p);
      for (const d of dirs) this.mkdir(join(dir, d));
      for (const [p, v] of files) this.write(join(dir, p), v);
    });
    return files.length;
  }

  // ---- change events ----
  /** @param {(changes: {type: string, path: string, from?: string}[]) => void} fn */
  onChange(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  batch(fn) { this._quiet++; try { return fn(); } finally { this._quiet--; if (!this._quiet) this._flush(); } }
  _emit(type, path, from) {
    this._queue.push(from ? { type, path, from } : { type, path });
    if (!this._quiet && !this._scheduled) { this._scheduled = true; queueMicrotask(() => this._flush()); }
  }
  _flush() {
    this._scheduled = false;
    if (!this._queue.length || this._quiet) return;
    const q = this._queue; this._queue = [];
    for (const fn of this._listeners) { try { fn(q); } catch (e) { console.error(e); } }
  }
}
