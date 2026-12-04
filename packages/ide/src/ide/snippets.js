// kintone 用のスニペット(TS / JS で "k" から打つと候補に出る)
const EVENTS = [
  'app.record.index.show', 'app.record.detail.show', 'app.record.create.show', 'app.record.edit.show',
  'app.record.create.submit', 'app.record.edit.submit', 'app.record.create.submit.success', 'app.record.edit.submit.success',
  'app.record.detail.process.proceed', 'app.record.print.show', 'app.report.show', 'portal.show', 'space.portal.show',
];
// スニペットの選択肢 ${1|a,b|} の中では , | \ をエスケープする
const choice = (n, items) => `\${${n}|${items.map((s) => s.replace(/[\\,|]/g, (c) => `\\${c}`)).join(',')}|}`;

/** src/fields.ts の FIELDS からフィールドコードを読む(無ければ空) */
function fieldCodes(vfs) {
  if (!vfs.isFile('src/fields.ts')) return [];
  const text = vfs.readText('src/fields.ts');
  const block = /export const FIELDS = \{([^]*?)\} as const/.exec(text)?.[1] || '';
  return [...block.matchAll(/^\s*(?:"((?:[^"\\]|\\.)*)"|([^\s:"]+))\s*:/gm)].map((m) => (m[1] !== undefined ? JSON.parse(`"${m[1]}"`) : m[2]));
}

function snippets(vfs) {
  const codes = fieldCodes(vfs);
  const field = (n) => (codes.length ? choice(n, codes) : `\${${n}:フィールドコード}`);
  return [
    { label: 'kevent', detail: 'kintone.events.on(イベントの処理)', body: `kintone.events.on('${choice(1, EVENTS)}', (event) => {\n\t$0\n\treturn event;\n});` },
    { label: 'kchange', detail: 'フィールドの値を変えたとき(追加・編集画面)', body: `kintone.events.on(['app.record.create.change.${field(1)}', 'app.record.edit.change.$1'], (event) => {\n\tconst value = event.changes.field.value;\n\t$0\n\treturn event;\n});` },
    { label: 'ksubmit', detail: '保存する前にチェックする', body: `kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], (event) => {\n\tif (!event.record.${field(1)}.value) {\n\t\tevent.error = '\${2:入力してください}';\n\t}\n\treturn event;\n});` },
    { label: 'kapi', detail: 'kintone REST API を呼ぶ', body: `const resp = await kintone.api(kintone.api.url('/k/v1/\${1:record}.json', true), '${choice(2, ['GET', 'POST', 'PUT', 'DELETE'])}', { app: kintone.app.getId()$3 });` },
    { label: 'krecords', detail: 'レコードをまとめて取る', body: `const { records } = await kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', {\n\tapp: \${1:kintone.app.getId()},\n\tquery: '\${2:order by \\$id desc limit 100}',\n});` },
    { label: 'kget', detail: '画面のレコードを取る', body: 'const { record } = kintone.app.record.get();' },
    { label: 'kset', detail: '画面のレコードに入れる', body: `const { record } = kintone.app.record.get();\nrecord.${field(1)}.value = \${2:''};\nkintone.app.record.set({ record });` },
    { label: 'kheader', detail: '一覧のヘッダーに要素を置く', body: "const header = kintone.app.getHeaderMenuSpaceElement();\nif (header && !header.querySelector('.${1:my-button}')) {\n\tconst button = document.createElement('button');\n\tbutton.className = '$1';\n\tbutton.textContent = '${2:ボタン}';\n\tbutton.onclick = () => {\n\t\t$0\n\t};\n\theader.append(button);\n}" },
    { label: 'kspace', detail: 'スペースフィールドの要素を取る', body: "const space = kintone.app.record.getSpaceElement('${1:スペースの要素ID}');" },
    { label: 'kconfig', detail: 'プラグインの設定を読む', body: 'const config = kintone.plugin.app.getConfig(kintone.$PLUGIN_ID);' },
    { label: 'knotify', detail: '画面の上にメッセージを出す', body: `await kintone.showNotification('${choice(1, ['SUCCESS', 'INFO', 'ERROR'])}', '\${2:メッセージ}');` },
    { label: 'kconfirm', detail: '確認のダイアログを出す', body: "const answer = await kintone.showConfirmDialog({ title: '${1:確認}', body: '${2:実行しますか?}', showCancelButton: true });\nif (answer !== 'OK') return;" },
    { label: 'kloading', detail: '時間のかかる処理の間ローディングを出す', body: "await kintone.showLoading('VISIBLE');\ntry {\n\t$0\n} finally {\n\tawait kintone.showLoading('HIDDEN');\n}" },
  ];
}

export function registerSnippets(monaco, vfs) {
  const { CompletionItemKind, CompletionItemInsertTextRule } = monaco.languages;
  const provider = {
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      return {
        suggestions: snippets(vfs).map((s) => ({
          label: s.label, detail: s.detail, documentation: s.body.replace(/\$\{\d+(?::([^}]*)|\|((?:[^|\\]|\\.)*)\|)?\}|\$\d/g, (_, a, b) => a ?? (b ? b.split(/(?<!\\),/)[0].replace(/\\(.)/g, '$1') : '')),
          kind: CompletionItemKind.Snippet, insertText: s.body, insertTextRules: CompletionItemInsertTextRule.InsertAsSnippet, range, sortText: `~${s.label}`,
        })),
      };
    },
  };
  return ['typescript', 'javascript'].map((lang) => monaco.languages.registerCompletionItemProvider(lang, provider));
}
