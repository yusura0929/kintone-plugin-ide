// スキーマから設定フォームを組み立てる(再帰)
import { Text } from 'kintone-ui-component/lib/text';
import { TextArea } from 'kintone-ui-component/lib/textarea';
import { Dropdown } from 'kintone-ui-component/lib/dropdown';
import { Switch } from 'kintone-ui-component/lib/switch';
import { FieldGroup } from 'kintone-ui-component/lib/field-group';
import { Button } from 'kintone-ui-component/lib/button';
import {
  type Schema, type Path, type FieldInfo, type Problems,
  keyOf, isFlat, isPrimitive, defaults, optionValue, optionLabel,
} from './core';

type Holder = { get(): any; set(v: any): void };
/** エラーを表示できるもの(kuc の部品か、自前の表示) */
type ErrorTarget = { error: string };

export type FormContext = {
  fields: FieldInfo[] | null;
  /** パス → エラーを出す先 */
  targets: Map<string, ErrorTarget>;
  /** 値が変わった */
  changed(): void;
  /** カードの開閉(要素のオブジェクトごとに覚える。並べ替えても保てる) */
  expanded: WeakMap<object, boolean>;
};

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string | null | false)[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'className') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
};

const sub = (holder: Holder, key: string | number): Holder => ({
  get: () => holder.get()[key],
  set: (v) => { holder.get()[key] = v; },
});

function help(s: Schema) {
  return s.help ? h('div', { className: 'pp-help' }, s.help) : null;
}

/** 値1つぶんの入力部品。inCell なら見出しを付けない(表の中) */
function primitive(s: Schema, holder: Holder, path: Path, ctx: FormContext, inCell = false): HTMLElement {
  const label = inCell ? '' : s.label ?? String(path[path.length - 1] ?? '');
  const requiredIcon = !!s.required;
  const done = () => ctx.changed();
  let comp: HTMLElement & Partial<ErrorTarget>;
  switch (s.type) {
    case 'string': {
      const c = new Text({ label, requiredIcon, value: holder.get() ?? '', placeholder: s.placeholder ?? '' });
      c.addEventListener('change', (e: any) => { holder.set(e.detail.value ?? ''); done(); });
      comp = c;
      break;
    }
    case 'text': {
      const c = new TextArea({ label, requiredIcon, value: holder.get() ?? '', placeholder: s.placeholder ?? '' });
      c.addEventListener('change', (e: any) => { holder.set(e.detail.value ?? ''); done(); });
      comp = c;
      break;
    }
    case 'number': {
      const v = holder.get();
      const c = new Text({ label, requiredIcon, value: v == null ? '' : String(v), textAlign: 'right' });
      c.addEventListener('change', (e: any) => {
        const t = String(e.detail.value ?? '').trim();
        holder.set(t === '' ? null : Number(t));
        done();
      });
      comp = c;
      break;
    }
    case 'boolean': {
      const c = new Switch({ label, checked: !!holder.get() });
      c.addEventListener('change', (e: any) => { holder.set(!!e.detail.checked); done(); });
      comp = c;
      break;
    }
    case 'select': {
      const items = s.options.map((o) => ({ label: optionLabel(o), value: optionValue(o) }));
      const cur = holder.get() ?? '';
      if (!s.required || cur === '') items.unshift({ label: '(未選択)', value: '' });
      if (cur !== '' && !items.some((i) => i.value === cur)) items.push({ label: `(選択肢に無い) ${cur}`, value: cur });
      const c = new Dropdown({ label, requiredIcon, items, value: cur });
      c.addEventListener('change', (e: any) => { holder.set(e.detail.value ?? ''); done(); });
      comp = c;
      break;
    }
    case 'field': {
      const cur = holder.get() ?? '';
      const list = (ctx.fields ?? []).filter((f) => !s.fieldTypes?.length || s.fieldTypes.includes(f.type));
      const items = [{ label: '(未選択)', value: '' }, ...list.map((f) => ({ label: `${f.label}(${f.code})`, value: f.code }))];
      if (cur !== '' && !items.some((i) => i.value === cur)) items.push({ label: `(見つからない) ${cur}`, value: cur });
      const c = new Dropdown({ label, requiredIcon, items, value: cur });
      c.addEventListener('change', (e: any) => { holder.set(e.detail.value ?? ''); done(); });
      comp = c;
      break;
    }
    default:
      throw new Error(`primitive ではない: ${s.type}`);
  }
  ctx.targets.set(keyOf(path), comp as ErrorTarget);
  return h('div', { className: 'pp-item' }, comp, inCell ? null : help(s));
}

/** record の中身(見出しの枠は付けない) */
function recordBody(s: Extract<Schema, { type: 'record' }>, holder: Holder, path: Path, ctx: FormContext): HTMLElement {
  const box = h('div', { className: 'pp-record' });
  for (const [k, p] of Object.entries(s.props)) box.append(node(p, sub(holder, k), [...path, k], ctx));
  return box;
}

/** エラーを文字で出すだけの小さな表示(list 自体のエラー用) */
function errorLine(): HTMLElement & ErrorTarget {
  const el = h('div', { className: 'pp-error' }) as unknown as HTMLElement & ErrorTarget;
  Object.defineProperty(el, 'error', { get: () => el.textContent ?? '', set: (m: string) => { el.textContent = m; el.hidden = !m; } });
  el.hidden = true;
  return el;
}

function iconButton(text: string, title: string, onClick: () => void, disabled = false) {
  return h('button', { type: 'button', className: 'pp-icon', title, 'aria-label': title, disabled, onClick }, text);
}

function list(s: Extract<Schema, { type: 'list' }>, holder: Holder, path: Path, ctx: FormContext): HTMLElement {
  const asTable = s.view === 'table' || (s.view !== 'cards' && isFlat(s.item));
  const body = h('div', { className: 'pp-list-body' });
  const err = errorLine();
  const prefix = keyOf(path) + '.';
  const arr = (): any[] => holder.get();

  const move = (i: number, d: number) => {
    const a = arr();
    [a[i], a[i + d]] = [a[i + d], a[i]];
    redraw();
    ctx.changed();
  };
  const remove = (i: number) => { arr().splice(i, 1); redraw(); ctx.changed(); };
  const actions = (i: number) => h('span', { className: 'pp-actions' },
    iconButton('↑', '上へ', () => move(i, -1), i === 0),
    iconButton('↓', '下へ', () => move(i, 1), i === arr().length - 1),
    iconButton('✕', '削除', () => remove(i)),
  );

  const add = new Button({ text: '+ 追加', type: 'normal' });
  add.addEventListener('click', () => {
    const v = defaults(s.item);
    if (v && typeof v === 'object') ctx.expanded.set(v, true);
    arr().push(v);
    redraw();
    ctx.changed();
  });

  function drawTable() {
    const item = s.item;
    const cols: [string | null, Schema][] = item.type === 'record' ? Object.entries(item.props) : [[null, item]];
    const thead = h('thead', {}, h('tr', {},
      h('th', { className: 'pp-num' }, '#'),
      ...cols.map(([k, p]) => h('th', {}, p.label ?? k ?? '値', p.required ? h('span', { className: 'pp-req' }, '*') : null)),
      h('th', {}),
    ));
    const tbody = h('tbody');
    arr().forEach((_, i) => {
      const row = sub(holder, i);
      tbody.append(h('tr', {},
        h('td', { className: 'pp-num' }, String(i + 1)),
        ...cols.map(([k, p]) => h('td', {}, primitive(p, k === null ? row : sub(row, k), k === null ? [...path, i] : [...path, i, k], ctx, true))),
        h('td', {}, actions(i)),
      ));
    });
    if (!arr().length) tbody.append(h('tr', {}, h('td', { className: 'pp-empty', colspan: cols.length + 2 }, 'まだ無い')));
    return h('div', { className: 'pp-table-wrap' }, h('table', { className: 'pp-table' }, thead, tbody));
  }

  function summary(v: any, i: number) {
    const first = v && typeof v === 'object' ? Object.values(v).find((x) => typeof x === 'string' && x) : null;
    return `#${i + 1}${first ? `  ${first}` : ''}`;
  }

  function drawCards() {
    const wrap = h('div', { className: 'pp-cards' });
    arr().forEach((v, i) => {
      const content = h('div', { className: 'pp-card' }, h('div', { className: 'pp-card-actions' }, actions(i)));
      const item = s.item;
      content.append(item.type === 'record' ? recordBody(item, sub(holder, i), [...path, i], ctx) : node(item, sub(holder, i), [...path, i], ctx));
      const fg = new FieldGroup({ label: summary(v, i), content, expanded: v && typeof v === 'object' ? ctx.expanded.get(v) ?? false : true });
      // FieldGroup は中身の change を外へ出さないので、中身の側で受ける
      content.addEventListener('change', () => { fg.label = summary(arr()[i], i); });
      fg.addEventListener('change', (e: any) => {
        if (e.target === fg && v && typeof v === 'object') ctx.expanded.set(v, !!e.detail?.expanded);
      });
      wrap.append(fg);
    });
    if (!arr().length) wrap.append(h('div', { className: 'pp-empty' }, 'まだ無い'));
    return wrap;
  }

  function redraw() {
    for (const k of [...ctx.targets.keys()]) if (k.startsWith(prefix)) ctx.targets.delete(k);
    body.replaceChildren(asTable ? drawTable() : drawCards());
    add.disabled = s.maxItems != null && arr().length >= s.maxItems;
  }
  redraw();
  ctx.targets.set(keyOf(path), err);

  return h('div', { className: 'pp-list' },
    h('div', { className: 'pp-list-head' }, s.label ?? String(path[path.length - 1]), s.required ? h('span', { className: 'pp-req' }, '*') : null),
    help(s), err, body, h('div', { className: 'pp-list-foot' }, add),
  );
}

function node(s: Schema, holder: Holder, path: Path, ctx: FormContext): HTMLElement {
  if (isPrimitive(s)) return primitive(s, holder, path, ctx);
  if (s.type === 'list') return list(s, holder, path, ctx);
  if (s.type === 'record') {
    const content = h('div', {}, help(s), recordBody(s, holder, path, ctx));
    return h('div', { className: 'pp-item' }, new FieldGroup({ label: s.label ?? String(path[path.length - 1]), content, expanded: !s.collapsed }));
  }
  return h('div', { className: 'pp-error' }, `知らない type: ${(s as any).type}`);
}

/** フォーム全体。ルートの record は枠なしで並べる */
export function renderForm(schema: Schema, root: Holder, ctx: FormContext): HTMLElement {
  ctx.targets.clear();
  if (schema.type === 'record') return h('div', { className: 'pp-form' }, help(schema), recordBody(schema, root, [], ctx));
  return h('div', { className: 'pp-form' }, node(schema, root, [], ctx));
}

/** エラーと注意を部品に出す。最初のエラーの部品を返す */
export function showProblems(ctx: FormContext, p: Problems, { expand = false } = {}): HTMLElement | null {
  let first: HTMLElement | null = null;
  for (const [k, t] of ctx.targets) {
    const m = p.errors.get(k) ?? (p.warnings.has(k) ? `⚠ ${p.warnings.get(k)}` : '');
    if (t.error !== m) t.error = m;
    if (!m || !expand) continue;
    // 閉じたカードの中だと見えないので、外側を開く
    for (let el = (t as unknown as HTMLElement).parentElement; el; el = el.parentElement) {
      if (el.tagName.toLowerCase().startsWith('kuc-field-group')) (el as any).expanded = true;
    }
    if (!first && p.errors.has(k)) first = t as unknown as HTMLElement;
  }
  return first;
}
