// ファイルツリー(@pierre/trees)と、ファイル・フォルダの操作
import { NODE_MODULES } from '../config.js';
import { loadTrees } from '../deps.js';
import { el } from '../util/dom.js';
import { fromBytes, kb } from '../util/bytes.js';
import { dirname, normalize, isVendor } from '../util/path.js';
import { TREE_CSS } from './css.js';
import { workspaceFS } from './workspace-fs.js';

export async function setupTree(ctx) {
  const { log, ui } = ctx;
  const { files, saved, dirs } = ctx.state;
  const { FileTree } = await loadTrees();
  const treePaths = () => [...files.keys(), ...[...dirs].map((d) => d + '/')].sort();

  // ---- 右クリック / ⋯ のメニュー ----
  // ツリーの中(行の右端)に出すと、右のエディタの下に潜ってしまうので、IDE の一番上に出す
  let portal = null;
  const closePortal = () => { portal?.remove(); portal = null; };
  function menu(item, c) {
    closePortal();
    const m = el('div', { className: 'kpi-menu' });
    m.dataset.fileTreeContextMenuRoot = 'true';
    const isDir = item.kind === 'directory';
    const path = normalize(item.path);
    const vendor = isVendor(path);
    const add = (label, fn, disabled = false) => {
      const b = el('button', { textContent: label, disabled });
      b.onclick = () => { c.close({ restoreFocus: false }); closePortal(); fn(); };
      m.append(b);
    };
    const dir = isDir ? path : dirname(path);
    add('新しいファイル', () => newFile(dir), vendor);
    add('新しいフォルダ', () => newFolder(dir), vendor);
    add('ファイルをアップロード…', () => uploadFiles(dir), vendor);
    m.append(el('hr'));
    add('名前を変更', () => tree.startRenaming(item.path), vendor);
    add('複製', () => duplicate(path, isDir), vendor);
    if (!isDir) {
      m.append(el('hr'));
      add('保存した内容と比べる', () => ctx.showDiff(path), vendor);
      add('整形(prettier)', () => ctx.run(() => ctx.formatFiles([path])), vendor);
    }
    add('パスをコピー', () => navigator.clipboard.writeText(path));
    m.append(el('hr'));
    if (vendor) {
      const rest = path.slice(NODE_MODULES.length).split('/');
      const pkg = rest[0] && (rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0]);
      add(pkg ? `npm uninstall ${pkg}` : 'npm uninstall', () => ctx.run(() => ctx.command(`npm uninstall ${pkg}`)), !pkg);
    }
    else add('削除', () => removePath(path, isDir));

    ui.root.append(m);
    const r = c.anchorRect;
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(4, Math.min(r.left, innerWidth - w - 8))}px`;
    m.style.top = `${r.bottom + h + 8 > innerHeight ? Math.max(4, r.top - h) : r.bottom}px`;
    portal = m;
    return el('span'); // ツリーに渡すのは空の印だけ
  }

  const vendorGuard = (paths) => !paths.some((p) => isVendor(normalize(p)));
  const tree = new FileTree({
    paths: treePaths(),
    initialExpansion: 'open',
    flattenEmptyDirectories: false, // node_modules/dayjs のように1行にまとめない
    search: true,
    renaming: { canRename: ({ path }) => !isVendor(normalize(path)) },
    dragAndDrop: {
      canDrag: vendorGuard,
      canDrop: ({ target }) => !JSON.stringify(target ?? '').includes(NODE_MODULES),
    },
    composition: {
      contextMenu: { enabled: true, triggerMode: 'both', buttonVisibility: 'when-needed', render: menu, onClose: closePortal },
    },
    onSelectionChange: (paths) => { const p = paths[0] && normalize(paths[0]); if (p && files.has(p)) ctx.openFile(p); },
    unsafeCSS: TREE_CSS,
  });
  // 名前の変更もドラッグ&ドロップでの移動も、ツリーの "move" を受けて反映する
  tree.onMutation('move', ({ from, to }) => {
    const f = normalize(from), t = normalize(to);
    const isFolder = from.endsWith('/') || dirs.has(f) || (!files.has(f) && [...files.keys()].some((k) => k.startsWith(f + '/')));
    movePath(f, t, isFolder);
  });
  tree.render({ containerWrapper: ui.treeEl });
  const collapse = (p) => { try { (tree.getItem(p + '/') || tree.getItem(p))?.collapse(); } catch {} };
  collapse('node_modules');

  // ---- 変更の印(git status の見た目を借りる) ----
  let lastStatus = [];
  let syncTimer;
  function refreshStatus() {
    const set = [];
    for (const p of files.keys()) {
      if (isVendor(p)) continue;
      if (!saved.has(p)) set.push({ path: p, status: 'added' });
      else if (files.get(p) !== saved.get(p)) set.push({ path: p, status: 'modified' });
    }
    if ([...files.keys()].some(isVendor)) set.push({ path: NODE_MODULES, status: 'ignored' });
    const remove = lastStatus.map((s) => s.path).filter((p) => !set.some((s) => s.path === p));
    tree.applyGitStatusPatch({ set, remove });
    lastStatus = set;
    ctx.updateStatus();
    ctx.saveDraft?.();
    clearTimeout(syncTimer); syncTimer = setTimeout(() => workspaceFS.sync(), 400); // 言語サービスに知らせる
  }

  // ---- 操作 ----
  const has = (p) => files.has(p) || dirs.has(p) || [...files.keys()].some((k) => k.startsWith(p + '/'));
  // 入力欄のチェック(空・node_modules・同じ名前)
  const checkPath = (kind) => (v) => {
    const p = normalize(v);
    if (!p) return '名前を入れてください';
    if (isVendor(p)) return 'node_modules の中には作れません(npm install を使ってください)';
    if (/[\\:*?"<>|]/.test(p)) return '使えない文字が入っています';
    if (kind === 'file' && v.endsWith('/')) return null; // 末尾が / ならフォルダとして作る
    if (files.has(p)) return `${p} はもうあります`;
    if (kind === 'folder' && has(p)) return `${p}/ はもうあります`;
    return null;
  };
  // "src/" + "new-file.ts" の、ファイル名の部分だけを選んだ状態で出す
  const nameRange = (prefix, name) => [prefix.length, prefix.length + name.replace(/\.[^.]*$/, '').length];
  async function newFile(dir) {
    const prefix = dir ? `${dir}/` : '';
    const v = await ctx.ask({ title: '新しいファイル', message: 'フォルダは / で区切ります。末尾を / にするとフォルダを作ります', value: prefix + 'new-file.ts', select: nameRange(prefix, 'new-file.ts'), validate: checkPath('file'), ok: '作る' });
    if (v == null) return;
    if (v.endsWith('/')) { makeFolder(normalize(v)); return; }
    const p = normalize(v);
    addFiles([[p, '']]);
    ctx.openFile(p);
  }
  async function newFolder(dir) {
    const prefix = dir ? `${dir}/` : '';
    const v = await ctx.ask({ title: '新しいフォルダ', value: prefix + 'new-folder', select: [prefix.length, prefix.length + 10], validate: checkPath('folder'), ok: '作る' });
    if (v != null) makeFolder(normalize(v));
  }
  function makeFolder(p) {
    if (!p || has(p)) return;
    dirs.add(p);
    tree.add(p + '/');
    refreshStatus();
    log.ok(`${p}/ を作りました`);
  }
  // 画像などをアップロード。1つならパスを、複数なら置き場所のフォルダを聞く
  async function uploadFiles(dir, picked) {
    const list = picked || await new Promise((resolve) => {
      const input = el('input', { type: 'file', multiple: true });
      input.onchange = () => resolve([...input.files]);
      input.click();
    });
    if (!list.length) return;
    const prefix = dir ? `${dir}/` : '';
    let targets;
    if (list.length === 1) {
      const v = await ctx.ask({ title: `${list[0].name} をアップロード`, message: `置く場所(パス)を指定してください(${kb(list[0].size)})`, value: prefix + list[0].name, select: nameRange(prefix, list[0].name), validate: (x) => (normalize(x) ? (isVendor(normalize(x)) ? 'node_modules の中には置けません' : null) : 'パスを入れてください'), ok: 'アップロード' });
      if (v == null) return;
      targets = [[normalize(v), list[0]]];
    } else {
      const v = await ctx.ask({ title: `${list.length} 個のファイルをアップロード`, message: list.map((f) => f.name).join('\n'), value: dir || 'image', validate: (x) => (isVendor(normalize(x)) ? 'node_modules の中には置けません' : null), ok: 'アップロード' });
      if (v == null) return;
      targets = list.map((f) => [normalize(`${normalize(v)}/${f.name}`), f]);
    }
    const exists = targets.filter(([p]) => files.has(p)).map(([p]) => p);
    if (exists.length && !(await ctx.confirm('上書きします', exists.join('\n'), { ok: '上書きする', danger: true }))) return;
    const entries = [];
    for (const [p, f] of targets) entries.push([p, fromBytes(new Uint8Array(await f.arrayBuffer()))]);
    addFiles(entries);
    for (const [p, f] of targets) log.ok(`${p} を追加しました (${kb(f.size)})`);
    if (targets.length === 1) ctx.openFile(targets[0][0]);
  }
  function addFiles(entries, { collapseNew = false } = {}) {
    const added = [];
    for (const [p, text] of entries) {
      if (!files.has(p)) added.push(p);
      files.set(p, text);
      const m = ctx.models?.get(p); if (m && m.getValue() !== text) m.setValue(text);
    }
    if (added.length) tree.batch(added.map((path) => ({ type: 'add', path })));
    for (const d of [...dirs]) if (added.some((p) => p.startsWith(d + '/'))) dirs.delete(d);
    if (collapseNew) collapse('node_modules');
    refreshStatus();
  }
  // ファイルを消す(確認なし。node_modules の入れ替えなどに使う)
  function dropFiles(paths) {
    for (const f of paths) { files.delete(f); ctx.disposeModel?.(f); }
    const gone = paths.filter((p) => !files.has(p));
    if (gone.length) tree.batch(gone.map((path) => ({ type: 'remove', path })));
    if (gone.includes(ctx.current)) ctx.closeEditor();
    refreshStatus();
  }
  function duplicate(p, isDir) {
    const targets = isDir ? [...files.keys()].filter((f) => f.startsWith(p + '/')) : [p];
    const copyName = isDir ? `${p}-copy` : p.replace(/(\.[^./]+)?$/, '-copy$1');
    if (isDir && !targets.length) { makeFolder(copyName); return; }
    addFiles(targets.map((f) => [isDir ? copyName + f.slice(p.length) : copyName, files.get(f)]));
  }
  async function removePath(p, isFolder) {
    const targets = isFolder ? [...files.keys()].filter((f) => f.startsWith(p + '/')) : [p];
    const emptyDirs = isFolder ? [...dirs].filter((d) => d === p || d.startsWith(p + '/')) : [];
    if (!targets.length && !emptyDirs.length) return;
    if (targets.length && !(await ctx.confirm(`${targets.length} 個のファイルを削除します`, `保存するまでレコードには反映されません\n\n${targets.slice(0, 30).join('\n')}${targets.length > 30 ? '\n…' : ''}`, { ok: '削除', danger: true }))) return;
    for (const f of targets) { files.delete(f); ctx.disposeModel(f); }
    for (const d of emptyDirs) dirs.delete(d);
    tree.remove(isFolder ? p + '/' : p, { recursive: isFolder });
    if (targets.includes(ctx.current)) ctx.closeEditor();
    refreshStatus();
  }
  function movePath(from, to, isFolder) {
    if (isFolder) {
      const moves = [...files.keys()].filter((f) => f.startsWith(from + '/')).map((f) => [f, to + f.slice(from.length)]);
      for (const d of [...dirs]) if (d === from || d.startsWith(from + '/')) { dirs.delete(d); dirs.add(to + d.slice(from.length)); }
      for (const [a, b] of moves) moveFile(a, b);
    } else moveFile(from, to);
    refreshStatus();
  }
  function moveFile(a, b) {
    if (!files.has(a)) return;
    files.set(b, files.get(a)); files.delete(a);
    ctx.disposeModel(a);
    if (ctx.current === a) { ctx.current = null; ctx.openFile(b); }
  }

  Object.assign(ctx, { tree, refreshStatus, newFile, newFolder, makeFolder, uploadFiles, addFiles, dropFiles, removePath, closeMenu: closePortal });
}
