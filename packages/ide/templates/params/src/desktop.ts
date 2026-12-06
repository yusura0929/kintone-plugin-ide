// 保存された値をスキーマに合わせて、window.appParams で読めるようにする。
// カスタマイズ側では、イベントの中で読む(最初の読み込み時はまだ無いことがある)
//   kintone.events.on('app.record.index.show', (e) => { const p = window.appParams.get('notify'); ... })
import { type Schema, normalize, getAt } from './core';

const raw = kintone.plugin.app.getConfig(kintone.$PLUGIN_ID) || {};
let data: unknown = {};
try {
  const schema: Schema | null = raw.schema ? JSON.parse(raw.schema) : null;
  const saved = raw.data ? JSON.parse(raw.data) : {};
  data = schema ? normalize(schema, saved) : saved;
} catch (e) {
  console.error('[params] 設定を読めなかった', e);
}
const json = JSON.stringify(data);

(window as any).appParams = Object.freeze({
  /** path は 'notify.rules.0.to' のようにドットでつなぐ。返すのは複製(書き換えても設定は変わらない) */
  get(path?: string) {
    const v = getAt(JSON.parse(json), path);
    return v;
  },
});
