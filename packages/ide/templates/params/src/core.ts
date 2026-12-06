// スキーマの型・既定値・合成・入力チェック・型生成。画面に依存しない部分
// (設定画面とデスクトップの両方から使う)

type Base = { label?: string; help?: string; required?: boolean; default?: unknown };
export type Option = string | { label: string; value: string };
export type Schema =
  | (Base & { type: 'string'; pattern?: string; placeholder?: string })
  | (Base & { type: 'text'; placeholder?: string })
  | (Base & { type: 'number'; min?: number; max?: number; integer?: boolean })
  | (Base & { type: 'boolean' })
  | (Base & { type: 'select'; options: Option[] })
  | (Base & { type: 'field'; fieldTypes?: string[] })
  | (Base & { type: 'record'; props: Record<string, Schema>; collapsed?: boolean })
  | (Base & { type: 'list'; item: Schema; minItems?: number; maxItems?: number; view?: 'table' | 'cards' });

export type Path = (string | number)[];
export const keyOf = (p: Path) => p.join('.');
export type Problems = { errors: Map<string, string>; warnings: Map<string, string> };
export type FieldInfo = { code: string; label: string; type: string };

const PRIMITIVE = new Set(['string', 'text', 'number', 'boolean', 'select', 'field']);
export const isPrimitive = (s: Schema) => PRIMITIVE.has(s.type);
/** 表(1行=1要素)で出せる形か */
export const isFlat = (s: Schema) => isPrimitive(s) || (s.type === 'record' && Object.values(s.props).every(isPrimitive));
export const optionValue = (o: Option) => (typeof o === 'string' ? o : o.value);
export const optionLabel = (o: Option) => (typeof o === 'string' ? o : o.label);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** スキーマ自体の誤り(開発者モードで反映する前に見る) */
export function checkSchema(s: unknown, path = '(ルート)'): string[] {
  if (!isObj(s)) return [`${path}: オブジェクトで書いて`];
  const t = s.type;
  const out: string[] = [];
  if (t === 'record') {
    if (!isObj(s.props)) return [`${path}: record には props が要る`];
    for (const [k, v] of Object.entries(s.props)) {
      if (!/^[A-Za-z_][\w]*$/.test(k)) out.push(`${path}.${k}: キーは英数字と _ だけ(先頭は数字以外)`);
      out.push(...checkSchema(v, `${path}.${k}`));
    }
  } else if (t === 'list') {
    if (!isObj(s.item)) return [`${path}: list には item が要る`];
    out.push(...checkSchema(s.item, `${path}[]`));
    if (s.view === 'table' && !isFlat(s.item as Schema)) out.push(`${path}: 入れ子のある item は view: "table" にできない`);
  } else if (t === 'select') {
    if (!Array.isArray(s.options) || !s.options.length) out.push(`${path}: select には options が要る`);
  } else if (!PRIMITIVE.has(t as string)) {
    out.push(`${path}: type "${String(t)}" は知らない(string / text / number / boolean / select / field / record / list)`);
  }
  if (typeof s.pattern === 'string') {
    try { new RegExp(s.pattern); } catch { out.push(`${path}: pattern が正規表現として読めない`); }
  }
  return out;
}

export function defaults(s: Schema): unknown {
  if (s.default !== undefined) return clone(s.default);
  switch (s.type) {
    case 'number': return null;
    case 'boolean': return false;
    case 'record': return Object.fromEntries(Object.entries(s.props).map(([k, p]) => [k, defaults(p)]));
    case 'list': return [];
    default: return '';
  }
}

/** 保存されている値をスキーマに合わせる。スキーマに無いキーは捨てない */
export function normalize(s: Schema, v: unknown): unknown {
  if (v === undefined) return defaults(s);
  switch (s.type) {
    case 'record': {
      if (!isObj(v)) return defaults(s);
      const out: Record<string, unknown> = { ...v };
      for (const [k, p] of Object.entries(s.props)) out[k] = normalize(p, v[k]);
      return out;
    }
    case 'list':
      return Array.isArray(v) ? v.map((x) => normalize(s.item, x)) : defaults(s);
    case 'number':
      if (v === null || typeof v === 'number') return v;
      if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Number(v);
      return defaults(s);
    case 'boolean':
      return typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : defaults(s);
    default:
      return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : defaults(s);
  }
}

/** 入力チェック。errors があると保存できない。warnings は保存できる(消えたフィールドなど) */
export function validate(s: Schema, v: unknown, fields: FieldInfo[] | null, path: Path = [], out: Problems = { errors: new Map(), warnings: new Map() }): Problems {
  const k = keyOf(path);
  const err = (m: string) => { if (!out.errors.has(k)) out.errors.set(k, m); };
  switch (s.type) {
    case 'record':
      for (const [pk, p] of Object.entries(s.props)) validate(p, (v as any)?.[pk], fields, [...path, pk], out);
      break;
    case 'list': {
      const a = Array.isArray(v) ? v : [];
      if (s.required && !a.length) err('1つ以上入れて');
      if (s.minItems != null && a.length < s.minItems) err(`${s.minItems} 個以上入れて`);
      if (s.maxItems != null && a.length > s.maxItems) err(`${s.maxItems} 個までにして`);
      a.forEach((x, i) => validate(s.item, x, fields, [...path, i], out));
      break;
    }
    case 'number':
      if (v === null || v === undefined) { if (s.required) err('入れて'); break; }
      if (typeof v !== 'number' || isNaN(v)) { err('数値で入れて'); break; }
      if (s.integer && !Number.isInteger(v)) err('整数で入れて');
      else if (s.min != null && v < s.min) err(`${s.min} 以上にして`);
      else if (s.max != null && v > s.max) err(`${s.max} 以下にして`);
      break;
    case 'boolean':
      break;
    case 'select':
      if (v === '' || v == null) { if (s.required) err('選んで'); break; }
      if (!s.options.some((o) => optionValue(o) === v)) err(`選択肢に無い値: ${String(v)}`);
      break;
    case 'field':
      if (v === '' || v == null) { if (s.required) err('選んで'); break; }
      if (fields && !fields.some((f) => f.code === v)) out.warnings.set(k, `アプリに見つからない: ${String(v)}`);
      else if (fields && s.fieldTypes?.length && !fields.some((f) => f.code === v && s.fieldTypes!.includes(f.type))) err(`このフィールドの種類は使えない: ${String(v)}`);
      break;
    default: // string / text
      if (v === '' || v == null) { if (s.required) err('入れて'); break; }
      if (s.type === 'string' && s.pattern && !new RegExp(s.pattern).test(String(v))) err('形式が違う');
  }
  return out;
}

/** スキーマから TypeScript の型を作る(カスタマイズ側に貼る用) */
export function toTs(s: Schema, indent = ''): string {
  const doc = (p: Schema, ind: string) => (p.label || p.help ? `${ind}/** ${[p.label, p.help].filter(Boolean).join(' ・ ')} */\n` : '');
  switch (s.type) {
    case 'number': return s.required ? 'number' : 'number | null';
    case 'boolean': return 'boolean';
    case 'select': return s.options.map((o) => JSON.stringify(optionValue(o))).join(' | ') + (s.required ? '' : " | ''");
    case 'list': {
      const t = toTs(s.item, indent);
      return /^[\w.]+$/.test(t) ? `${t}[]` : `Array<${t}>`;
    }
    case 'record': {
      const ind = indent + '  ';
      const body = Object.entries(s.props).map(([k, p]) => `${doc(p, ind)}${ind}${k}: ${toTs(p, ind)};`).join('\n');
      return `{\n${body}\n${indent}}`;
    }
    default: return 'string';
  }
}

/** パス('a.b.0')で値を取る */
export function getAt(v: unknown, path?: string): unknown {
  if (!path) return v;
  return path.split('.').reduce<any>((o, k) => (o == null ? undefined : o[k]), v);
}

export const EXAMPLE: Schema = {
  type: 'record',
  label: 'パラメータ設定',
  props: {
    notify: {
      type: 'record', label: '通知',
      props: {
        enabled: { type: 'boolean', label: '有効にする' },
        field: { type: 'field', label: '見るフィールド', fieldTypes: ['DROP_DOWN', 'RADIO_BUTTON'] },
        rules: {
          type: 'list', label: '条件',
          item: { type: 'record', props: {
            value: { type: 'string', label: '値', required: true },
            to: { type: 'string', label: '宛先', pattern: '^\\S+@\\S+$', placeholder: 'a@example.com' },
          } },
        },
      },
    },
    limits: {
      type: 'list', label: '上限', help: '部署ごとの上限',
      item: { type: 'record', props: {
        name: { type: 'string', label: '部署', required: true },
        max: { type: 'number', label: '上限', min: 0, integer: true },
        level: { type: 'select', label: '扱い', options: ['警告', '停止'], default: '警告' },
        steps: { type: 'list', label: '段階', item: { type: 'number', label: 'しきい値' } },
      } },
    },
  },
};
