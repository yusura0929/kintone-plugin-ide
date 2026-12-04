// レコードの更新は全部ここを通す。revision を付けて送るので、ほかの人(や別のタブ)が先に保存していたら上書きせずに止まる。
import { api, apiError } from '../kintone/api.js';

export class ConflictError extends Error {
  constructor() { super('ほかで先に保存されています'); this.name = 'ConflictError'; }
}
const isConflict = (e) => {
  const code = e && (e.code || e.error?.code);
  return code === 'GAIA_CO02' || /リビジョン|revision/i.test(String(e?.message || ''));
};

export function setupRecord(ctx) {
  const { appId, recordId } = ctx;
  const revision = () => ctx.record?.$revision?.value;
  const fieldByType = (type) => Object.entries(ctx.record || {}).find(([, f]) => f && f.type === type)?.[0];

  /** record: { フィールドコード: { value } }。force: revision を見ずに上書きする */
  async function updateRecord(record, { force = false } = {}) {
    const body = { app: appId, id: recordId, record };
    if (!force && revision()) body.revision = revision();
    let r;
    try { r = await api('/k/v1/record.json', 'PUT', body); } catch (e) {
      if (!force && isConflict(e)) throw new ConflictError();
      throw new Error(`レコードを更新できませんでした: ${apiError(e)}`);
    }
    const next = await ctx.loadRecord();
    // 送ってから読み直すまでの間に、ほかで保存されていたら知らせる(読み直した方が新しい)
    if (String(next.$revision?.value) !== String(r.revision)) ctx.log.warn('保存の直後に、ほかでもこのレコードが保存されました。内容を確かめてください');
    ctx.record = next;
    return r;
  }

  /** ほかで保存されたか(revision が手元と違うか)と、誰がいつ */
  async function remoteState() {
    const fields = ['$revision', fieldByType('MODIFIER'), fieldByType('UPDATED_TIME')].filter(Boolean);
    const { records } = await api('/k/v1/records.json', 'GET', { app: appId, query: `$id = ${recordId}`, fields });
    const rec = records[0];
    if (!rec) return null;
    const by = rec[fieldByType('MODIFIER')]?.value?.name || '';
    const at = rec[fieldByType('UPDATED_TIME')]?.value;
    return { revision: rec.$revision.value, changed: String(rec.$revision.value) !== String(revision()), by, at: at ? new Date(at).toLocaleString() : '' };
  }

  Object.assign(ctx, { updateRecord, remoteState });
}
