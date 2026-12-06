// 設定画面。スキーマと値を config に JSON で持つ
//   config = { v: '1', schema: '<JSON>', data: '<JSON>' }
import './config.css';
import { Button } from 'kintone-ui-component/lib/button';
import { TextArea } from 'kintone-ui-component/lib/textarea';
import { Notification } from 'kintone-ui-component/lib/notification';
import { type Schema, type FieldInfo, EXAMPLE, checkSchema, normalize, validate, toTs } from './core';
import { renderForm, showProblems, type FormContext } from './form';

const PLUGIN_ID = kintone.$PLUGIN_ID;
const SIZE_WARN = 240 * 1024; // プラグイン設定の上限(256KB のはず)の手前で注意する

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const notify = (text: string, type: 'info' | 'danger' | 'success' = 'info', duration = 4000) =>
  new Notification({ text, type, duration }).open();

function parse<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  try { return JSON.parse(text); } catch { return fallback; }
}

async function appFields(): Promise<FieldInfo[] | null> {
  try {
    // 設定画面はアプリの設定の途中なので、運用前(preview)のフォームを読む
    const r = await kintone.api(kintone.api.url('/k/v1/preview/app/form/fields.json', true), 'GET', { app: kintone.app.getId() });
    const out: FieldInfo[] = [];
    for (const f of Object.values<any>(r.properties)) {
      if (f.type === 'SUBTABLE') {
        out.push({ code: f.code, label: f.label, type: f.type });
        for (const c of Object.values<any>(f.fields)) out.push({ code: c.code, label: `${f.label} > ${c.label}`, type: c.type });
      } else out.push({ code: f.code, label: f.label, type: f.type });
    }
    return out.sort((a, b) => a.label.localeCompare(b.label, 'ja'));
  } catch (e) {
    console.error(e);
    notify('フィールドの一覧を読めなかった。フィールドの確認はしない', 'danger');
    return null;
  }
}

async function main() {
  const raw = kintone.plugin.app.getConfig(PLUGIN_ID) || {};
  let schema: Schema = parse(raw.schema, EXAMPLE);
  const bad = checkSchema(schema);
  if (bad.length) { notify(`保存されているスキーマに誤りがある: ${bad[0]}`, 'danger', 0); schema = EXAMPLE; }
  const state = { data: normalize(schema, parse(raw.data, {})) as any };
  let dirty = false;
  let attempted = false; // 一度保存しようとしたら、以後は入力のたびにチェックを出す

  const fields = await appFields();
  const ctx: FormContext = {
    fields,
    targets: new Map(),
    expanded: new WeakMap(),
    changed() {
      dirty = true;
      const p = validate(schema, state.data, fields);
      if (attempted) showProblems(ctx, p);
      else showProblems(ctx, { errors: new Map(), warnings: p.warnings });
      updateSize();
      if (devOpen) syncDev();
    },
  };
  const root = { get: () => state.data, set: (v: any) => { state.data = v; } };

  const formEl = $('#pp-form');
  const draw = () => {
    $('#pp-title').textContent = schema.label || 'パラメータ設定';
    formEl.replaceChildren(renderForm(schema, root, ctx));
    const p = validate(schema, state.data, fields);
    showProblems(ctx, attempted ? p : { errors: new Map(), warnings: p.warnings });
    updateSize();
  };

  const serialize = () => ({ v: '1', schema: JSON.stringify(schema), data: JSON.stringify(state.data) });
  function updateSize() {
    const c = serialize();
    const bytes = new Blob([c.v, c.schema, c.data]).size;
    const el = $('#pp-size');
    el.textContent = `${(bytes / 1024).toFixed(1)} KB`;
    el.classList.toggle('warn', bytes > SIZE_WARN);
  }

  // ---- 保存・キャンセル
  const save = new Button({ text: '保存', type: 'submit' });
  save.addEventListener('click', () => {
    attempted = true;
    const p = validate(schema, state.data, fields);
    const first = showProblems(ctx, p, { expand: true });
    if (p.errors.size) {
      notify(`入力に誤りがある(${p.errors.size} 件)`, 'danger');
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (p.warnings.size && !confirm(`アプリに見つからないフィールドが ${p.warnings.size} 件ある。このまま保存する?`)) return;
    dirty = false;
    kintone.plugin.app.setConfig(serialize());
  });
  const cancel = new Button({ text: 'キャンセル', type: 'normal' });
  cancel.addEventListener('click', () => {
    if (dirty && !confirm('変更を捨てて戻る?')) return;
    dirty = false;
    location.href = `../../${kintone.app.getId()}/plugin/`;
  });
  window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

  // ---- 書き出し・読み込み(スキーマと値をまとめて)
  const exp = new Button({ text: '書き出し', type: 'normal' });
  exp.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ schema, data: state.data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `params-app${kintone.app.getId()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const imp = new Button({ text: '読み込み', type: 'normal' });
  const file = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true });
  imp.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    const j = parse<any>(await f.text(), null);
    if (!j || typeof j !== 'object') return notify('JSON として読めない', 'danger');
    const next: Schema = j.schema ?? schema;
    const errs = checkSchema(next);
    if (errs.length) return notify(`スキーマに誤りがある: ${errs[0]}`, 'danger', 0);
    schema = next;
    state.data = normalize(schema, j.data ?? state.data);
    dirty = true;
    draw();
    if (devOpen) syncDev();
    notify('読み込んだ(まだ保存はしていない)', 'success');
  });

  // ---- 開発者モード: スキーマ・値の JSON を直接触る / 型を出す
  let devOpen = false;
  const schemaArea = new TextArea({ label: 'スキーマ', className: 'pp-code' });
  const dataArea = new TextArea({ label: '値', className: 'pp-code' });
  const tsArea = new TextArea({ label: '型(カスタマイズ側に貼る)', className: 'pp-code' });
  function syncDev() {
    schemaArea.value = JSON.stringify(schema, null, 2);
    dataArea.value = JSON.stringify(state.data, null, 2);
    tsArea.value = `export type Params = ${toTs(schema)};\n\ndeclare global {\n  interface Window {\n    appParams: {\n      get(): Params;\n      get(path: string): unknown;\n    };\n  }\n}\n`;
  }
  const applySchema = new Button({ text: 'スキーマを反映', type: 'normal' });
  applySchema.addEventListener('click', () => {
    const next = parse<any>(schemaArea.value, undefined);
    if (next === undefined) return (schemaArea.error = 'JSON として読めない');
    const errs = checkSchema(next);
    if (errs.length) return (schemaArea.error = errs.slice(0, 5).join('\n'));
    schemaArea.error = '';
    schema = next;
    state.data = normalize(schema, state.data);
    dirty = true;
    draw();
    syncDev();
    notify('スキーマを反映した(まだ保存はしていない)', 'success', 2500);
  });
  const applyData = new Button({ text: '値を反映', type: 'normal' });
  applyData.addEventListener('click', () => {
    const next = parse<any>(dataArea.value, undefined);
    if (next === undefined) return (dataArea.error = 'JSON として読めない');
    dataArea.error = '';
    state.data = normalize(schema, next);
    dirty = true;
    draw();
    syncDev();
  });
  const devToggle = $('#pp-dev-toggle');
  const devEl = $('#pp-dev');
  devEl.append(
    schemaArea, applySchema,
    dataArea, applyData,
    tsArea,
  );
  devToggle.addEventListener('click', () => {
    devOpen = !devOpen;
    devEl.hidden = !devOpen;
    devToggle.textContent = devOpen ? '開発者モードを閉じる' : '開発者モード';
    if (devOpen) syncDev();
  });

  $('#pp-buttons').append(save, cancel);
  $('#pp-io').append(exp, imp, file);
  draw();
}

main().catch((e) => {
  console.error(e);
  notify(`設定画面を開けなかった: ${e?.message ?? e}`, 'danger', 0);
});
