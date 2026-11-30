// フォームを組み立てる小さな道具(web-ide-kit の .wik-form / .wik-field の見た目を使う)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'className' || k === 'textContent' || k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'src' || k === 'title') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
/** ラベル付きの1行 */
export const field = (label, hint, ...control) => h('div', { className: 'wik-field' }, h('label', {}, label, hint ? h('small', {}, hint) : null), h('div', {}, ...control));
export const input = (value, props = {}) => h('input', { type: 'text', value: value ?? '', spellcheck: false, ...props });
export function select(options, value, props = {}) {
  return h('select', props, options.map(([v, label]) => h('option', { value: v, selected: String(v) === String(value) }, label)));
}
export const button = (label, onclick, props = {}) => h('button', { className: `wik-btn${props.primary ? ' primary' : ''}`, onclick, type: 'button', ...props, primary: undefined }, label);
