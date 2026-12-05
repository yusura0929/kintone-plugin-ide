// "Problems" (every error / warning, click to jump) and "Changes" (what differs from the saved state, compare / revert) views.
import { h } from './ui.js';

const SEV = { 8: 'error', 4: 'warning', 2: 'info', 1: 'hint' };

export function createProblemsView({ monaco, vfs, isVendor, pathOf, open, icons, T }) {
  let root = null, timer = null;
  monaco.editor.onDidChangeMarkers(() => { if (root?.isConnected) { clearTimeout(timer); timer = setTimeout(() => draw(), 200); } });
  function draw() {
    const markers = monaco.editor.getModelMarkers({})
      .map((m) => ({ ...m, path: pathOf(m.resource) }))
      .filter((m) => m.severity >= 4 && vfs.isFile(m.path) && !isVendor(m.path))
      .sort((a, b) => b.severity - a.severity || a.path.localeCompare(b.path) || a.startLineNumber - b.startLineNumber);
    const byFile = new Map();
    for (const m of markers) { if (!byFile.has(m.path)) byFile.set(m.path, []); byFile.get(m.path).push(m); }
    const errors = markers.filter((m) => m.severity >= 8).length;
    const list = h('div', { className: 'wik-search-results' });
    for (const [path, ms] of [...byFile].sort(([a], [b]) => a.localeCompare(b))) {
      list.append(h('div', { className: 'wik-search-file', title: path },
        h('img', { src: icons.file(path.split('/').pop()) || '', alt: '', width: 16, height: 16 }),
        h('span', { className: 'name', textContent: path.split('/').pop() }),
        h('span', { className: 'dir', textContent: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '' }),
        h('span', { className: 'count', textContent: String(ms.length) })));
      for (const m of ms) {
        const row = h('div', { className: `wik-search-line wik-problem ${SEV[m.severity]}`, title: m.message },
          h('span', { className: 'sev', textContent: m.severity >= 8 ? '⊗' : '⚠' }),
          h('span', { className: 'txt', textContent: m.message.split('\n')[0] }),
          h('span', { className: 'ln', textContent: `${m.startLineNumber}:${m.startColumn}` }));
        row.onclick = () => open(path, { pinned: true, line: m.startLineNumber, column: m.startColumn, selectLength: m.endLineNumber === m.startLineNumber ? Math.max(0, m.endColumn - m.startColumn) : 0 });
        list.append(row);
      }
    }
    root.replaceChildren(h('div', { className: 'wik-search' },
      h('div', { className: 'wik-search-summary', textContent: markers.length ? T.problemsSummary(errors, markers.length - errors, byFile.size) : T.noProblems }),
      list));
  }
  return { render(el) { root = el; draw(); } };
}

export function createChangesView({ vfs, dirty, savedOf, open, icons, ui, T, log }) {
  let root = null, timer = null;
  vfs.onChange?.(() => { if (root?.isConnected) { clearTimeout(timer); timer = setTimeout(() => draw(), 250); } });
  const stateOf = (p) => (p.endsWith('/') ? (vfs.isDir(p.slice(0, -1)) ? 'added' : 'deleted') : !vfs.isFile(p) ? 'deleted' : savedOf(p) === undefined ? 'added' : 'modified');
  const LABEL = { added: 'U', modified: 'M', deleted: 'D' };
  function revert(p) {
    const st = stateOf(p);
    if (p.endsWith('/')) { const d = p.slice(0, -1); st === 'added' ? vfs.remove(d) : vfs.mkdir(d); return; }
    if (st === 'added') vfs.remove(p); else vfs.write(p, savedOf(p));
  }
  function draw() {
    const items = dirty();
    const list = h('div', { className: 'wik-search-results' });
    for (const p of items) {
      const st = stateOf(p);
      const name = p.replace(/\/$/, '').split('/').pop();
      const back = h('button', { className: 'wik-search-toggle', title: T.revert, textContent: '↶', type: 'button' });
      back.onclick = async (e) => {
        e.stopPropagation();
        if (!(await ui.confirm(T.revertConfirm(p), '', { ok: T.revert, danger: true }))) return;
        revert(p);
      };
      const row = h('div', { className: `wik-search-file wik-change ${st}`, title: p },
        h('img', { src: icons.file(name) || '', alt: '', width: 16, height: 16 }),
        h('span', { className: 'name', textContent: name }),
        h('span', { className: 'dir', textContent: p.includes('/') ? p.replace(/\/$/, '').slice(0, p.replace(/\/$/, '').lastIndexOf('/')) : '' }),
        back,
        h('span', { className: `badge ${st}`, textContent: LABEL[st] }));
      // modified: compare with the saved version / added: open / deleted: nothing to open (revert brings it back)
      if (!p.endsWith('/') && st !== 'deleted') row.onclick = () => open(p, st === 'modified' && typeof savedOf(p) === 'string' ? { kind: 'diff' } : { pinned: true });
      list.append(row);
    }
    const all = h('button', { className: 'wik-btn', textContent: T.revertAll, type: 'button', disabled: !items.length });
    all.onclick = async () => {
      if (!(await ui.confirm(T.revertAllConfirm(items.length), '', { ok: T.revertAll, danger: true }))) return;
      vfs.batch(() => { for (const p of dirty()) revert(p); });
      log?.ok?.(T.reverted(items.length));
    };
    root.replaceChildren(h('div', { className: 'wik-search' },
      h('div', { className: 'wik-search-row' }, h('div', { className: 'wik-search-summary', style: { flex: '1' }, textContent: items.length ? T.changesSummary(items.length) : T.noChanges }), all),
      list));
  }
  return { render(el) { root = el; draw(); } };
}
