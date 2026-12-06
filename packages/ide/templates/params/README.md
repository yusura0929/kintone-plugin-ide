# パラメータ管理プラグイン

アプリごとの設定値を、スキーマから組み立てた画面で管理する。
config には `{ v, schema, data }` を JSON 文字列で持つ。

## スキーマ(開発者モードで編集)

| type | 画面 | 値 | オプション |
|---|---|---|---|
| string | 1行 | string | required, pattern, placeholder |
| text | 複数行 | string | required, placeholder |
| number | 数値 | number \| null | required, min, max, integer |
| boolean | スイッチ | boolean | |
| select | 選択 | string | required, options(文字列 か {label, value}) |
| field | フィールド選択 | フィールドコード | required, fieldTypes(例 ["DROP_DOWN"]) |
| record | 折りたたみ枠 | object | props, collapsed |
| list | 表 / カード | array | item, required, minItems, maxItems, view("table" / "cards") |

共通: label, help, default。
list の要素が平ら(値だけ、または値だけの record)なら表、入れ子があればカードで出す。
スキーマに無いキーは捨てない。アプリから消えたフィールドは注意だけ出して、保存はできる。

## カスタマイズ側から読む

```ts
kintone.events.on('app.record.index.show', (event) => {
  const rules = window.appParams.get('notify.rules') as { value: string; to: string }[];
  return event;
});
```

- イベントの中で読む(読み込み順によっては、最初はまだ無い)
- 返すのは複製。型は開発者モードの「型」欄をコピーして貼る
- getConfig で読める値は、アプリを開ける人なら誰でも読める。API トークンなどは入れない
