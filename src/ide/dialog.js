// prompt / confirm の代わり。IDE の上に出る小さな入力欄(Enter で決定、Esc でやめる)
import { el } from '../util/dom.js';

export function setupDialog(ctx) {
  /**
   * @param {object} o
   * @param {string} o.title
   * @param {string} [o.message]
   * @param {string} [o.value]        入力欄を出すときの初期値(undefined なら確認だけ)
   * @param {[number,number]} [o.select] 最初に選んでおく範囲(ファイル名の部分など)
   * @param {(v:string)=>string|null} [o.validate] だめな時はその理由を返す
   * @param {string} [o.ok] @param {boolean} [o.danger]
   * @returns {Promise<string|true|null>}
   */
  function ask(o) {
    ctx.ui.root.querySelector('.kpi-dialog')?.remove();
    return new Promise((resolve) => {
      const hasInput = o.value !== undefined;
      const input = hasInput ? el('input', { className: 'kpi-input', value: o.value, spellcheck: false }) : null;
      const err = el('div', { className: 'kpi-dialog-err' });
      const okBtn = el('button', { className: `kpi-btn ${o.danger ? 'danger' : 'primary'}`, textContent: o.ok || 'OK' });
      const cancel = el('button', { className: 'kpi-btn', textContent: 'やめる' });
      const box = el('div', { className: 'kpi-dialog', role: 'dialog' },
        el('div', { className: 'kpi-dialog-title', textContent: o.title }),
        o.message ? el('div', { className: 'kpi-dialog-msg', textContent: o.message }) : null,
        input, err,
        el('div', { className: 'kpi-dialog-btns' }, el('span', { className: 'kpi-dialog-hint', textContent: hasInput ? 'Enter で決定 / Esc でやめる' : '' }), cancel, okBtn));
      const done = (v) => { box.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); ctx.editor?.focus?.(); };
      const check = () => { const m = input && o.validate ? o.validate(input.value) : null; err.textContent = m || ''; okBtn.disabled = !!m; return !m; };
      const submit = () => { if (check()) done(input ? input.value : true); };
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
        else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); submit(); }
      };
      okBtn.onclick = submit;
      cancel.onclick = () => done(null);
      document.addEventListener('keydown', onKey, true);
      ctx.ui.root.append(box);
      if (input) {
        input.oninput = check;
        check();
        input.focus();
        const [a, b] = o.select || [0, input.value.length];
        input.setSelectionRange(a, b);
      } else okBtn.focus();
    });
  }
  const confirmAsk = (title, message, opts = {}) => ask({ title, message, ...opts }).then((v) => v === true);
  ctx.ask = ask;
  ctx.confirm = confirmAsk;
}
