// 保存と、ブラウザへの下書き
import { canInstall, uploadFile } from '../../kintone/api.js';
import { idbGet, idbSet, idbDel } from '../../util/idb.js';
import { ConflictError } from '../record.js';
import { readSources, toVfs } from '../state.js';
import { kb } from '../../util/bytes.js';
import { safeName } from '../../util/path.js';
import { F } from '../../config.js';

export function setupSave(ctx) {
  const { state, log, draftKey } = ctx;
  let timer;
  // 下書きは IndexedDB に置く(localStorage は数 MB しか入らず、kintone 自身も使っているため)
  function saveDraft() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (state.dirty().length) idbSet(draftKey, { at: Date.now(), files: state.sourcePaths().map((p) => [p, state.files.get(p)]), dirs: [...state.dirs] });
      else idbDel(draftKey);
    }, 500);
  }
  async function save({ install = true, force = false } = {}) {
    const t0 = performance.now();
    if (ctx.settings.format) await ctx.formatFiles(state.sourcePaths());
    if (!(F.source in ctx.record)) throw new Error(`添付ファイルのフィールド「${F.source}」がありません(ソースの zip を保存する場所です)`);
    const zip = await state.toZip();
    const name = `${safeName(ctx.projectName()).replace(/\s+/g, '-') || 'project'}-src.zip`;
    const update = { [F.source]: { value: [{ fileKey: await uploadFile(zip, name, 'application/zip') }] } };
    try {
      await ctx.updateRecord(update, { force });
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      return resolveConflict({ install });
    }
    state.markSaved();
    ctx.savedOnce = true;
    ctx.refreshStatus();
    log.ok(`保存しました: ${name} (${state.sourcePaths().length} ファイル, ${kb(zip.length)}、${((performance.now() - t0) / 1000).toFixed(1)} 秒。node_modules は入れません)`);
    if (install && ctx.settings.watch && canInstall()) await ctx.buildAndInstall({ skipSave: true });
  }

  // ほかで先に保存されていたとき: 上書きするか、相手の内容と比べるか
  async function resolveConflict({ install }) {
    const st = await ctx.remoteState().catch(() => null);
    const who = st && (st.by || st.at) ? `${st.by || 'だれか'}が${st.at ? ` ${st.at} に` : ''}保存しています` : 'ほかで保存されています';
    const choice = await ctx.ide.ui.choose('ほかで先に保存されています', `${who}。このまま上書きすると、その内容は消えます。`, [
      { id: 'compare', label: '相手の内容と比べる', primary: true },
      { id: 'overwrite', label: '上書きする', danger: true },
    ]);
    if (choice === 'overwrite') return save({ install, force: true });
    if (choice === 'compare') return compareWithRemote();
    log.warn('保存をやめました(ほかで保存された内容はそのまま)');
  }
  // 相手が保存した内容を「保存した内容」にする。変更の印が付いたファイルが、相手との違いになる
  async function compareWithRemote() {
    const remote = await ctx.loadRecord();
    const sources = await readSources(remote);
    ctx.record = remote;
    ctx.ide.markSaved([...sources.files].map(([p, t]) => [p, toVfs(t)]));
    const diff = state.dirty();
    ctx.refreshStatus();
    log.warn(`相手の内容を「保存した内容」にしました。違うファイル: ${diff.length ? diff.join(', ') : '(なし)'}`);
    log.info('右クリックの「保存した内容と比較」で見比べて、直してから保存してください(次の保存は確認なしで通ります)');
  }

  // ほかで保存されたら知らせる(このタブに戻ってきたとき。30 秒に1回まで)
  let lastCheck = 0, warnedRev = null;
  async function checkRemote() {
    if (Date.now() - lastCheck < 30000) return;
    lastCheck = Date.now();
    const st = await ctx.remoteState().catch(() => null);
    if (!st || !st.changed || warnedRev === st.revision) return;
    warnedRev = st.revision;
    log.warn(`このレコードがほかで保存されました${st.by ? `(${st.by}${st.at ? `、${st.at}` : ''})` : ''}。保存するときに、上書きするか比べるかを聞きます`);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ctx.ide?.root?.isConnected) checkRemote(); });

  // 前回の下書きがあれば戻す
  async function restoreDraft() {
    try {
      // 前の版は localStorage に置いていた: あれば IndexedDB に移す
      const old = localStorage.getItem(draftKey);
      if (old) { await idbSet(draftKey, JSON.parse(old)); localStorage.removeItem(draftKey); }
      const draft = await idbGet(draftKey);
      if (!draft || !draft.files) return;
      const src = state.sourcePaths();
      const differs = draft.files.length !== src.length || draft.files.some(([p, t]) => state.files.get(p) !== t);
      if (!differs || !(await ctx.confirm('保存していない下書きがあります', `${new Date(draft.at).toLocaleString()} の下書きです。戻しますか?`, { ok: '戻す' }))) return;
      const gone = src.filter((p) => !draft.files.some(([q]) => q === p));
      ctx.dropFiles(gone);
      ctx.addFiles(draft.files);
      for (const d of draft.dirs || []) if (!state.dirs.has(d)) ctx.makeFolder(d);
      log.ok('下書きを戻しました');
    } catch (e) { console.warn(e); }
  }
  Object.assign(ctx, { save, saveDraft, restoreDraft, checkRemote });
}
