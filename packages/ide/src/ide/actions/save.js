// 保存と、ブラウザへの下書き
import { api, canInstall, uploadFile } from '../../kintone/api.js';
import { kb } from '../../util/bytes.js';
import { safeName } from '../../util/path.js';
import { F } from '../../config.js';

export function setupSave(ctx) {
  const { state, log, appId, recordId, draftKey } = ctx;
  let timer;
  function saveDraft() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        if (state.dirty().length) localStorage.setItem(draftKey, JSON.stringify({ at: Date.now(), files: state.sourcePaths().map((p) => [p, state.files.get(p)]), dirs: [...state.dirs] }));
        else localStorage.removeItem(draftKey);
      } catch {}
    }, 500);
  }
  async function save() {
    if (ctx.settings.format) await ctx.formatFiles(state.sourcePaths());
    if (!(F.source in ctx.record)) throw new Error(`添付ファイルのフィールド「${F.source}」がありません(ソースの zip を保存する場所です)`);
    const zip = await state.toZip();
    const m = ctx.manifestInfo();
    const name = `${m ? safeName(m.name) : 'plugin'}-src.zip`;
    const update = { [F.source]: { value: [{ fileKey: await uploadFile(zip, name, 'application/zip') }] } };
    // 前の版のサブテーブルは、zip に移したら空にする
    const legacy = F.legacy && ctx.record[F.legacy.files];
    if (legacy && legacy.value.length) update[F.legacy.files] = { value: [] };
    await api('/k/v1/record.json', 'PUT', { app: appId, id: recordId, record: update });
    if (state.from === 'legacy') { log.ok('ソースをサブテーブルから zip に移しました'); state.from = 'zip'; }
    state.markSaved();
    ctx.savedOnce = true;
    ctx.record = await ctx.loadRecord();
    ctx.refreshStatus();
    log.ok(`保存しました: ${name} (${state.sourcePaths().length} ファイル, ${kb(zip.length)}。node_modules は入れません)`);
    if (ctx.settings.watch && canInstall()) await ctx.buildAndInstall({ skipSave: true });
  }
  // 前回の下書きがあれば戻す
  async function restoreDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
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
  Object.assign(ctx, { save, saveDraft, restoreDraft });
}
