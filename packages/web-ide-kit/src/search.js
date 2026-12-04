// Search (and replace) across all files, like VS Code's search view. Ctrl/Cmd+Shift+F.
// Reads the files from the VFS (open editors keep it up to date), skips read-only (vendor) and binary files.
import { h } from './ui.js';

const MAX_MATCHES = 2000;
const MAX_FILE = 1024 * 1024;

/** build the matcher. Returns null for an empty query, or { error } for a bad regular expression */
export function makePattern(query, { caseSensitive = false, wholeWord = false, regex = false } = {}) {
  if (!query) return null;
  let src = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (wholeWord) src = `(?<![\\p{L}\\p{N}_$])(?:${src})(?![\\p{L}\\p{N}_$])`;
  try { return new RegExp(src, `gu${caseSensitive ? '' : 'i'}`); } catch (e) { return { error: e.message }; }
}

/** simple include filter: comma separated; "*" matches within a name, "**" across folders; no "*" = part of the path */
export function makeInclude(text) {
  const parts = (text || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return () => true;
  const tests = parts.map((p) => {
    if (!p.includes('*')) return (path) => path.includes(p);
    const re = new RegExp(`^${p.split('**').map((s) => s.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')}$`);
    return (path) => re.test(path);
  });
  return (path) => tests.some((t) => t(path));
}

/** search the files. Returns [{ path, matches: [{ line, column, length, text }] }] and whether it stopped at the limit */
export function searchFiles(vfs, pattern, { include = () => true, isVendor = () => false } = {}) {
  const results = [];
  let total = 0, truncated = false;
  for (const [path, value] of vfs.walk('', (p) => !isVendor(p))) {
    if (typeof value !== 'string' || value.length > MAX_FILE || !include(path)) continue;
    const matches = [];
    const lines = value.split('\n');
    for (let i = 0; i < lines.length && !truncated; i++) {
      pattern.lastIndex = 0;
      let m;
      while ((m = pattern.exec(lines[i]))) {
        if (m[0] === '') { pattern.lastIndex++; continue; }
        matches.push({ line: i + 1, column: m.index + 1, length: m[0].length, text: lines[i] });
        if (++total >= MAX_MATCHES) { truncated = true; break; }
      }
    }
    if (matches.length) results.push({ path, matches });
    if (truncated) break;
  }
  return { results, total, truncated };
}

/** replace in every file that matches. Returns [path, count][] */
export function replaceInFiles(vfs, pattern, replacement, { include = () => true, isVendor = () => false, regex = false } = {}) {
  const changed = [];
  vfs.batch(() => {
    for (const [path, value] of [...vfs.walk('', (p) => !isVendor(p))]) {
      if (typeof value !== 'string' || value.length > MAX_FILE || !include(path)) continue;
      let n = 0;
      pattern.lastIndex = 0;
      const next = value.replace(pattern, (...args) => {
        n++;
        if (!regex) return replacement;
        // $1 / $& / $<name> like String.prototype.replace
        const m = args[0], groups = typeof args[args.length - 1] === 'object' ? args[args.length - 1] : undefined;
        const caps = args.slice(1, groups ? -3 : -2);
        return replacement.replace(/\$(\$|&|\d{1,2}|<([^>]+)>)/g, (all, k, name) => (k === '$' ? '$' : k === '&' ? m : name ? (groups?.[name] ?? '') : (caps[Number(k) - 1] ?? all)));
      });
      if (n && next !== value) { vfs.write(path, next); changed.push([path, n]); }
    }
  });
  return changed;
}

/** the search view (a tab). state survives re-renders */
export function createSearchView({ vfs, isVendor, open, icons, ui, T, log }) {
  const state = { query: '', replace: '', include: '', caseSensitive: false, wholeWord: false, regex: false, collapsed: new Set() };
  let rerun = null;
  vfs.onChange?.(() => { if (rerun) { clearTimeout(rerun.t); rerun.t = setTimeout(rerun.fn, 300); } });

  function render(root) {
    const query = h('input', { className: 'wik-input wik-search-input', placeholder: T.search, value: state.query, spellcheck: false });
    const replace = h('input', { className: 'wik-input wik-search-input', placeholder: T.replace, value: state.replace, spellcheck: false });
    const include = h('input', { className: 'wik-input wik-search-input', placeholder: T.filesToInclude, value: state.include, spellcheck: false });
    const toggle = (key, label, title) => {
      const b = h('button', { className: `wik-search-toggle${state[key] ? ' on' : ''}`, title, textContent: label, type: 'button' });
      b.onclick = () => { state[key] = !state[key]; b.classList.toggle('on', state[key]); run(); };
      return b;
    };
    const summary = h('div', { className: 'wik-search-summary' });
    const list = h('div', { className: 'wik-search-results' });
    const replaceAll = h('button', { className: 'wik-btn', textContent: T.replaceAll, type: 'button' });

    function run() {
      state.query = query.value; state.replace = replace.value; state.include = include.value;
      list.replaceChildren();
      const pattern = makePattern(state.query, state);
      if (!pattern) { summary.textContent = ''; replaceAll.disabled = true; return; }
      if (pattern.error) { summary.textContent = pattern.error; replaceAll.disabled = true; return; }
      const { results, total, truncated } = searchFiles(vfs, pattern, { include: makeInclude(state.include), isVendor });
      summary.textContent = results.length ? T.searchResults(total, results.length) + (truncated ? ` ${T.searchTruncated(MAX_MATCHES)}` : '') : T.noSearchResults;
      replaceAll.disabled = !results.length;
      for (const r of results) {
        const items = h('div', { className: 'wik-search-lines', style: state.collapsed.has(r.path) ? { display: 'none' } : {} });
        const head = h('div', { className: 'wik-search-file', title: r.path },
          h('img', { src: icons.file(r.path.split('/').pop()) || '', alt: '', width: 16, height: 16 }),
          h('span', { className: 'name', textContent: r.path.split('/').pop() }),
          h('span', { className: 'dir', textContent: r.path.includes('/') ? r.path.slice(0, r.path.lastIndexOf('/')) : '' }),
          h('span', { className: 'count', textContent: String(r.matches.length) }));
        head.onclick = () => {
          const hide = items.style.display !== 'none';
          items.style.display = hide ? 'none' : '';
          hide ? state.collapsed.add(r.path) : state.collapsed.delete(r.path);
        };
        for (const m of r.matches) {
          // a window of the line around the match
          const start = Math.max(0, m.column - 1 - 40);
          const before = (start ? '…' : '') + m.text.slice(start, m.column - 1).trimStart();
          const hit = m.text.slice(m.column - 1, m.column - 1 + m.length);
          const after = m.text.slice(m.column - 1 + m.length, m.column - 1 + m.length + 120);
          const row = h('div', { className: 'wik-search-line', title: `${r.path}:${m.line}:${m.column}` },
            h('span', { className: 'ln', textContent: String(m.line) }),
            h('span', { className: 'txt' }, before, h('mark', { textContent: hit }), after));
          row.onclick = () => open(r.path, { pinned: true, line: m.line, column: m.column, selectLength: m.length });
          items.append(row);
        }
        list.append(head, items);
      }
    }
    rerun = { fn: () => { if (root.isConnected) run(); else rerun = null; }, t: 0 };
    let timer;
    for (const el of [query, include]) el.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });
    replace.addEventListener('input', () => { state.replace = replace.value; });
    query.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    replaceAll.onclick = async () => {
      const pattern = makePattern(state.query, state);
      if (!pattern || pattern.error) return;
      const inc = makeInclude(state.include);
      const { total, results } = searchFiles(vfs, pattern, { include: inc, isVendor });
      if (!(await ui.confirm(T.replaceConfirm(total, results.length, state.replace), '', { ok: T.replaceAll, danger: true }))) return;
      const changed = replaceInFiles(vfs, makePattern(state.query, state), state.replace, { include: inc, isVendor, regex: state.regex });
      log?.ok?.(T.replaced(changed.reduce((a, [, n]) => a + n, 0), changed.length));
      run();
    };

    root.replaceChildren(h('div', { className: 'wik-search' },
      h('div', { className: 'wik-search-row' }, query, toggle('caseSensitive', 'Aa', T.matchCase), toggle('wholeWord', 'ab', T.wholeWord), toggle('regex', '.*', T.useRegex)),
      h('div', { className: 'wik-search-row' }, replace, replaceAll),
      h('div', { className: 'wik-search-row' }, include),
      summary, list));
    setTimeout(() => { query.focus(); query.select(); }, 30);
    if (state.query) run();
  }
  return { render, setQuery: (q) => { state.query = q; } };
}
