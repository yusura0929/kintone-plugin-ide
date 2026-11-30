// 設定画面を、設定項目の定義(config.schema.json)から作る。
//   src/settings.ts   … 型付きで設定を読む loadSettings()(デスクトップ側でも設定画面でも使う)
//   src/config.ts     … 設定画面(フォームを組み立てて、保存する)
//   src/config.css    … 設定画面の見た目
//   html/config.html  … 設定画面の入れ物
// 「自動生成」の印があるファイルだけ書き換える(手で直したものは上書きしない)
export const SCHEMA_PATH = 'config.schema.json';
export const MARK = '// 自動生成: config.schema.json から作った。設定画面の「設定項目」で項目を変えると作り直す';

export const ITEM_TYPES = [
  ['text', '文字(1行)'], ['textarea', '文字(複数行)'], ['number', '数値'], ['checkbox', 'チェック'],
  ['select', '選択肢'], ['field', 'フィールド(1つ)'], ['fields', 'フィールド(複数)'], ['color', '色'],
];
const TS_TYPE = { text: 'string', textarea: 'string', number: 'number', checkbox: 'boolean', select: 'string', field: 'string', fields: 'string[]', color: 'string' };
const DEFAULT = { text: '', textarea: '', number: 0, checkbox: false, select: '', field: '', fields: [], color: '#3498db' };

export function normalizeSchema(schema) {
  const items = (schema?.items || []).filter((i) => i && /^[A-Za-z_][\w]*$/.test(i.key || ''));
  return { title: schema?.title || '', items: items.map((i) => ({ type: 'text', label: i.key, ...i })) };
}

export function settingsTs(schema) {
  const s = normalizeSchema(schema);
  const def = (i) => JSON.stringify(i.default ?? (i.type === 'select' ? (i.options || [])[0] ?? '' : DEFAULT[i.type]));
  return [
    MARK,
    '',
    '/** プラグインの設定 */',
    'export type Settings = {',
    ...s.items.map((i) => `  /** ${i.label}${i.help ? ` ・ ${i.help}` : ''} */\n  ${i.key}: ${i.type === 'select' && i.options?.length ? i.options.map((o) => JSON.stringify(o)).join(' | ') : TS_TYPE[i.type]};`),
    '};',
    '',
    'export const DEFAULTS: Settings = {',
    ...s.items.map((i) => `  ${i.key}: ${def(i)},`),
    '};',
    '',
    `export const REQUIRED: (keyof Settings)[] = ${JSON.stringify(s.items.filter((i) => i.required).map((i) => i.key))};`,
    '',
    '// kintone の設定は全部文字列で保存される。ここで型に戻す',
    'export function parseSettings(raw: Record<string, string> = {}): Settings {',
    '  const s = { ...DEFAULTS } as Record<string, unknown>;',
    ...s.items.map((i) => {
      const r = `raw.${i.key}`;
      if (i.type === 'number') return `  if (${r} !== undefined && ${r} !== '') s.${i.key} = Number(${r});`;
      if (i.type === 'checkbox') return `  if (${r} !== undefined) s.${i.key} = ${r} === 'true';`;
      if (i.type === 'fields') return `  if (${r}) { try { s.${i.key} = JSON.parse(${r}); } catch { /* 壊れていたら既定値 */ } }`;
      return `  if (${r} !== undefined) s.${i.key} = ${r};`;
    }),
    '  return s as Settings;',
    '}',
    '',
    'export function toConfig(s: Settings): Record<string, string> {',
    '  return {',
    ...s.items.map((i) => `    ${i.key}: ${i.type === 'fields' ? `JSON.stringify(s.${i.key})` : `String(s.${i.key})`},`),
    '  };',
    '}',
    '',
    '/** デスクトップ側で: const settings = loadSettings(kintone.$PLUGIN_ID) */',
    'export function loadSettings(pluginId: string): Settings {',
    '  return parseSettings(kintone.plugin.app.getConfig(pluginId) || {});',
    '}',
    '',
  ].join('\n');
}

export function configTs(schema) {
  const s = normalizeSchema(schema);
  return `${MARK}
import { parseSettings, toConfig, REQUIRED, type Settings } from './settings';

const PLUGIN_ID = kintone.$PLUGIN_ID;
type Item = { key: keyof Settings; label: string; type: string; help?: string; required?: boolean; options?: string[]; fieldTypes?: string[]; default?: unknown };
const ITEMS: Item[] = ${JSON.stringify(s.items, null, 2)};

type FieldInfo = { code: string; label: string; type: string };
async function appFields(): Promise<FieldInfo[]> {
  // 設定画面はアプリの設定の途中なので、運用前(preview)のフォームを読む
  const r = await kintone.api(kintone.api.url('/k/v1/preview/app/form/fields.json', true), 'GET', { app: kintone.app.getId() });
  const out: FieldInfo[] = [];
  for (const f of Object.values<any>(r.properties)) {
    if (f.type === 'SUBTABLE') for (const c of Object.values<any>(f.fields)) out.push({ code: c.code, label: \`\${f.label} / \${c.label}\`, type: c.type });
    else out.push({ code: f.code, label: f.label, type: f.type });
  }
  return out;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: (Node | string)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) (e as any)[k] = v;
  e.append(...children);
  return e;
}

async function main() {
  const root = document.querySelector<HTMLElement>('#plugin-config')!;
  const settings = parseSettings(kintone.plugin.app.getConfig(PLUGIN_ID) || {});
  const needsFields = ITEMS.some((i) => i.type === 'field' || i.type === 'fields');
  const fields = needsFields ? await appFields() : [];
  const readers: Record<string, () => unknown> = {};
  const form = el('form', { className: 'pc-form' });

  for (const item of ITEMS) {
    const id = \`pc-\${item.key}\`;
    let control: HTMLElement;
    const v = settings[item.key] as any;
    const choices = (types?: string[]) => fields.filter((f) => !types?.length || types.includes(f.type));
    switch (item.type) {
      case 'textarea': { const c = el('textarea', { id, value: v ?? '', rows: 4 }); readers[item.key] = () => c.value; control = c; break; }
      case 'number': { const c = el('input', { id, type: 'number', value: String(v ?? '') }); readers[item.key] = () => Number(c.value); control = c; break; }
      case 'checkbox': { const c = el('input', { id, type: 'checkbox', checked: !!v }); readers[item.key] = () => c.checked; control = el('label', { className: 'pc-check' }, c, item.label); break; }
      case 'color': { const c = el('input', { id, type: 'color', value: v || '#3498db' }); readers[item.key] = () => c.value; control = c; break; }
      case 'select': {
        const c = el('select', { id }, ...(item.options || []).map((o) => el('option', { value: o, selected: o === v }, o)));
        readers[item.key] = () => c.value; control = c; break;
      }
      case 'field': {
        const c = el('select', { id }, el('option', { value: '' }, '(選んでください)'), ...choices(item.fieldTypes).map((f) => el('option', { value: f.code, selected: f.code === v }, \`\${f.label}(\${f.code})\`)));
        readers[item.key] = () => c.value; control = c; break;
      }
      case 'fields': {
        const box = el('div', { className: 'pc-checks' });
        const picked = new Set<string>(Array.isArray(v) ? v : []);
        for (const f of choices(item.fieldTypes)) {
          const c = el('input', { type: 'checkbox', value: f.code, checked: picked.has(f.code) });
          box.append(el('label', { className: 'pc-check' }, c, \`\${f.label}(\${f.code})\`));
        }
        readers[item.key] = () => [...box.querySelectorAll<HTMLInputElement>('input:checked')].map((c) => c.value);
        control = box; break;
      }
      default: { const c = el('input', { id, type: 'text', value: v ?? '' }); readers[item.key] = () => c.value; control = c; }
    }
    form.append(el('div', { className: 'pc-row' },
      item.type === 'checkbox' ? el('div') : el('label', { htmlFor: id, className: 'pc-label' }, item.label, item.required ? el('span', { className: 'pc-req' }, ' *') : ''),
      el('div', {}, control, item.help ? el('p', { className: 'pc-help' }, item.help) : '')));
  }

  const error = el('p', { className: 'pc-error' });
  const save = el('button', { type: 'submit', className: 'pc-save' }, '保存');
  const cancel = el('button', { type: 'button', className: 'pc-cancel', onclick: () => history.back() }, 'キャンセル');
  form.append(error, el('div', { className: 'pc-buttons' }, cancel, save));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const next = { ...settings } as Record<string, unknown>;
    for (const [k, read] of Object.entries(readers)) next[k] = read();
    const missing = REQUIRED.filter((k) => next[k] === '' || next[k] === undefined || (Array.isArray(next[k]) && !(next[k] as unknown[]).length));
    if (missing.length) { error.textContent = \`入力してください: \${missing.map((k) => ITEMS.find((i) => i.key === k)?.label || k).join('、')}\`; return; }
    kintone.plugin.app.setConfig(toConfig(next as Settings));
  });
  root.replaceChildren(form);
}

main().catch((e) => { document.querySelector('#plugin-config')!.textContent = \`設定画面を表示できませんでした: \${e.message}\`; });
`;
}

export const configCss = () => `${MARK.replace('//', '/*')} */
.pc-form { max-width: 720px; padding: 8px 0 24px; font-size: 14px; color: #333; }
.pc-row { display: grid; grid-template-columns: 220px 1fr; gap: 6px 16px; align-items: start; padding: 12px 0; border-bottom: 1px solid #e3e7e8; }
.pc-label { font-weight: bold; padding-top: 6px; }
.pc-req { color: #e74c3c; }
.pc-form input[type=text], .pc-form input[type=number], .pc-form select, .pc-form textarea {
  box-sizing: border-box; width: 100%; max-width: 420px; padding: 6px 8px; border: 1px solid #e3e7e8; border-radius: 4px; background: #fff; font: inherit; box-shadow: inset 0 1px 2px #0000000d;
}
.pc-form input[type=color] { width: 48px; height: 32px; padding: 0; border: 1px solid #e3e7e8; }
.pc-check { display: flex; gap: 6px; align-items: center; padding: 3px 0; }
.pc-checks { max-height: 220px; overflow: auto; border: 1px solid #e3e7e8; border-radius: 4px; padding: 6px 10px; max-width: 420px; }
.pc-help { margin: 4px 0 0; color: #888; font-size: 12px; }
.pc-error { color: #e74c3c; min-height: 1em; }
.pc-buttons { display: flex; gap: 12px; margin-top: 16px; }
.pc-buttons button { min-width: 120px; height: 40px; border-radius: 4px; font: inherit; cursor: pointer; }
.pc-save { background: #3498db; border: 1px solid #3498db; color: #fff; font-weight: bold; }
.pc-cancel { background: #f7f9fa; border: 1px solid #e3e7e8; color: #3498db; }
`;

export const configHtml = () => `<!-- ${MARK.slice(3)} -->\n<div id="plugin-config"></div>\n`;

/** 生成するファイル。手で直したもの(印が無いもの)は飛ばす */
export function generateConfigFiles(schema, files) {
  const out = { 'src/settings.ts': settingsTs(schema), 'src/config.ts': configTs(schema), 'src/config.css': configCss(), 'html/config.html': configHtml() };
  const written = [], skipped = [];
  for (const [p, text] of Object.entries(out)) {
    const cur = files.get(p);
    if (cur !== undefined && !cur.includes('自動生成')) { skipped.push(p); continue; }
    if (cur !== text) written.push([p, text]);
  }
  return { written, skipped };
}

/** manifest.json の config を合わせる */
export function applyConfigToManifest(manifest, schema) {
  const s = normalizeSchema(schema);
  manifest.config = {
    ...(manifest.config || {}),
    html: 'html/config.html',
    js: [...new Set([...(manifest.config?.js || []).filter((f) => f !== 'js/config.js'), 'js/config.js'])],
    css: [...new Set([...(manifest.config?.css || []).filter((f) => f !== 'css/config.css'), 'css/config.css'])],
    required_params: s.items.filter((i) => i.required).map((i) => i.key),
  };
  if (!manifest.config.required_params.length) delete manifest.config.required_params;
  return manifest;
}
