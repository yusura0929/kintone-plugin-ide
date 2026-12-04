// アプリのフォームから TypeScript の型を作る。
//   export type AppRecord = { 顧客名: kintone.fieldTypes.SingleLineText; ... }
//   export const FIELDS = { 顧客名: '顧客名', ... } as const
// kintone.fieldTypes は @kintone/dts-gen の型(IDE では最初から読み込まれている)
import { api } from '../kintone/api.js';

const T = {
  SINGLE_LINE_TEXT: 'kintone.fieldTypes.SingleLineText', MULTI_LINE_TEXT: 'kintone.fieldTypes.MultiLineText', RICH_TEXT: 'kintone.fieldTypes.RichText',
  NUMBER: 'kintone.fieldTypes.Number', CALC: 'kintone.fieldTypes.Calc', RADIO_BUTTON: 'kintone.fieldTypes.RadioButton', DROP_DOWN: 'kintone.fieldTypes.DropDown',
  CHECK_BOX: 'kintone.fieldTypes.CheckBox', MULTI_SELECT: 'kintone.fieldTypes.MultiSelect', DATE: 'kintone.fieldTypes.Date', TIME: 'kintone.fieldTypes.Time',
  DATETIME: 'kintone.fieldTypes.DateTime', LINK: 'kintone.fieldTypes.Link', FILE: 'kintone.fieldTypes.File', USER_SELECT: 'kintone.fieldTypes.UserSelect',
  ORGANIZATION_SELECT: 'kintone.fieldTypes.OrganizationSelect', GROUP_SELECT: 'kintone.fieldTypes.GroupSelect', RECORD_NUMBER: 'kintone.fieldTypes.RecordNumber',
  CREATOR: 'kintone.fieldTypes.Creator', MODIFIER: 'kintone.fieldTypes.Modifier', CREATED_TIME: 'kintone.fieldTypes.CreatedTime', UPDATED_TIME: 'kintone.fieldTypes.UpdatedTime',
  __ID__: 'kintone.fieldTypes.Id', __REVISION__: 'kintone.fieldTypes.Revision',
  STATUS: '{ type?: "STATUS"; value: string }',
  STATUS_ASSIGNEE: '{ type?: "STATUS_ASSIGNEE"; value: { code: string; name: string }[] }',
  CATEGORY: '{ type?: "CATEGORY"; value: string[] }',
};
// 型を作らないもの(レコードに値が無い)
const SKIP = new Set(['LABEL', 'SPACER', 'HR', 'GROUP', 'REFERENCE_TABLE']);
const key = (code) => (/^[A-Za-z_$][\w$]*$/.test(code) ? code : JSON.stringify(code));
const comment = (f) => `/** ${f.label}${f.label !== f.code ? `(${f.code})` : ''} ・ ${f.type}${f.options ? ` ・ ${Object.keys(f.options).join(' / ')}` : ''} */`;

// 型に効く部分(コード・型・名前・選択肢・テーブルの中身)だけで作る指紋。fields.ts が古いかを見るのに使う
export function fieldsSignature(properties) {
  const pick = (f) => [f.code, f.type, f.label, f.options ? Object.keys(f.options).sort() : null, f.fields ? Object.values(f.fields).map(pick).sort() : null];
  const text = JSON.stringify(Object.values(properties).filter((f) => !SKIP.has(f.type)).map(pick).sort());
  let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
/** fields.ts の頭から、作った時のアプリと指紋を読む */
export function readFieldsHeader(text) {
  const app = /^\/\/ アプリ (\d+)/m.exec(text || '')?.[1];
  const sig = /^\/\/ fields-signature: ([0-9a-f]+)/m.exec(text || '')?.[1];
  return app ? { app: Number(app), sig } : null;
}

export async function fetchFields(app) {
  const r = await api('/k/v1/app/form/fields.json', 'GET', { app });
  const app2 = await api('/k/v1/app.json', 'GET', { id: app }).catch(() => ({ name: '' }));
  return { properties: r.properties, name: app2.name };
}

/** フィールドの一覧(設定画面の「フィールドを選ぶ」でも使う) */
export const listFields = (properties) => Object.values(properties).filter((f) => !SKIP.has(f.type));

export function fieldsTs(app, { properties, name }) {
  const lines = [
    `// アプリ ${app}${name ? `「${name}」` : ''} のフィールドから作った型(fields コマンドで作り直せる)`,
    `// ${new Date().toLocaleString()} 時点`,
    `// fields-signature: ${fieldsSignature(properties)}`,
    '',
    '/** レコードの型。kintone.events.on の event.record などに */',
    'export type AppRecord = {',
  ];
  const consts = [];
  for (const f of Object.values(properties)) {
    if (SKIP.has(f.type)) continue;
    if (f.type === 'SUBTABLE') {
      lines.push(`  ${comment(f)}`);
      lines.push(`  ${key(f.code)}: {`);
      lines.push('    type?: "SUBTABLE";');
      lines.push('    value: { id: string; value: {');
      for (const c of Object.values(f.fields)) {
        if (SKIP.has(c.type)) continue;
        lines.push(`      ${comment(c)}`);
        lines.push(`      ${key(c.code)}: ${T[c.type] || '{ value: unknown }'};`);
        consts.push([c.code, `${f.code} の列`]);
      }
      lines.push('    } }[];');
      lines.push('  };');
    } else {
      lines.push(`  ${comment(f)}`);
      lines.push(`  ${key(f.code)}: ${T[f.type] || '{ value: unknown }'};`);
    }
    consts.push([f.code, f.label]);
  }
  lines.push('};', '', '/** フィールドコード(打ち間違いを型でふせぐ) */', 'export const FIELDS = {');
  for (const [code, label] of consts) lines.push(`  ${key(code)}: ${JSON.stringify(code)}, // ${label}`);
  lines.push('} as const;', '', 'export type FieldCode = keyof typeof FIELDS;', '');
  // このファイルがあるだけで、kintone.events.on の event.record がこのアプリの型になる(import しなくていい)
  lines.push('// kintone.events.on の event.record を、このアプリのレコードの型にする', 'declare global {', '  namespace kintone {', '    interface AppRecordRegistry { record: AppRecord }', '  }', '}', '');
  return lines.join('\n');
}
