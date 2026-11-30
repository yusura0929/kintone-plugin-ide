// UI text. createIDE({ locale: 'ja' }) or createIDE({ messages: { ... } }) to override single strings.
const en = {
  explorer: 'Explorer', newFile: 'New File…', newFolder: 'New Folder…', upload: 'Upload Files…', collapseAll: 'Collapse Folders',
  rename: 'Rename', delete: 'Delete', duplicate: 'Duplicate', copyPath: 'Copy Path', revealInTree: 'Reveal in Explorer',
  openToSide: 'Open to the Side', compare: 'Compare with Saved', format: 'Format Document', terminal: 'Terminal',
  deleteTitle: (n, name) => (n === 1 ? `Delete "${name}"?` : `Delete ${n} files?`), deleteOk: 'Delete', cancel: 'Cancel', ok: 'OK',
  overwrite: 'Overwrite', overwriteTitle: 'These files already exist', unsavedClose: 'You have unsaved changes', closeAnyway: 'Close',
  empty: 'Open a file from the explorer', emptyHint: 'Ctrl/Cmd+P to go to a file · drop files on the explorer to upload',
  quickOpen: 'Go to file', noResults: 'No matching files', readOnly: 'Read-only', binary: 'Binary file', download: 'Download',
  problems: 'Problems', saved: 'Saved', unknownCommand: (c) => `command not found: ${c} (type help)`, busy: 'Another task is running',
  savedVsCurrent: (p) => `${p} (saved ↔ current)`, uploadTo: 'Upload to folder', loadingEditor: 'Loading the editor…',
  downloadFile: 'Download', downloadFolder: 'Download as Zip', toggleComment: 'Toggle Line Comment', wordWrap: 'Toggle Word Wrap', theme: 'Color Theme', themePick: 'Select a color theme',
};
const ja = {
  explorer: 'エクスプローラー', newFile: '新しいファイル…', newFolder: '新しいフォルダー…', upload: 'ファイルをアップロード…', collapseAll: 'フォルダーを折りたたむ',
  rename: '名前の変更', delete: '削除', duplicate: '複製', copyPath: 'パスのコピー', revealInTree: 'エクスプローラーで表示',
  openToSide: '横に開く', compare: '保存した内容と比較', format: 'ドキュメントのフォーマット', terminal: 'ターミナル',
  deleteTitle: (n, name) => (n === 1 ? `「${name}」を削除しますか?` : `${n} 個のファイルを削除しますか?`), deleteOk: '削除', cancel: 'キャンセル', ok: 'OK',
  overwrite: '上書き', overwriteTitle: '同じ名前のファイルがあります', unsavedClose: '保存していない変更があります', closeAnyway: '閉じる',
  empty: 'エクスプローラーからファイルを開いてください', emptyHint: 'Ctrl/Cmd+P でファイルへ移動 ・ エクスプローラーにファイルをドロップするとアップロード',
  quickOpen: 'ファイルへ移動', noResults: '一致するファイルはありません', readOnly: '読み取り専用', binary: 'バイナリファイル', download: 'ダウンロード',
  problems: '問題', saved: '保存しました', unknownCommand: (c) => `コマンドが見つかりません: ${c}(help で一覧)`, busy: 'ほかの処理が終わるまで待ってください',
  savedVsCurrent: (p) => `${p}(保存済み ↔ 現在)`, uploadTo: 'アップロード先のフォルダー', loadingEditor: 'エディターを読み込んでいます…',
  downloadFile: 'ダウンロード', downloadFolder: 'zip でダウンロード', toggleComment: '行コメントの切り替え', wordWrap: '折り返しの切り替え', theme: '配色テーマ', themePick: '配色テーマを選ぶ',
};
const tree = {
  en: { invalid: (n) => `"${n}" is not a valid file or folder name.`, exists: (n) => `"${n}" already exists here.`, required: 'A file or folder name must be provided.' },
  ja: { invalid: (n) => `「${n}」はファイル名・フォルダー名に使えません`, exists: (n) => `「${n}」はもうあります`, required: '名前を入れてください' },
};
export function messages(locale = 'en', overrides = {}) {
  const base = locale === 'ja' ? ja : en;
  return { ...base, tree: tree[locale === 'ja' ? 'ja' : 'en'], ...overrides };
}
