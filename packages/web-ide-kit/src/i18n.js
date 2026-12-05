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
  search: 'Search', replace: 'Replace', replaceAll: 'Replace All', filesToInclude: 'files to include (e.g. src/**/*.ts, components)',
  matchCase: 'Match Case', wholeWord: 'Match Whole Word', useRegex: 'Use Regular Expression', noSearchResults: 'No results found',
  searchResults: (n, f) => `${n} result${n === 1 ? '' : 's'} in ${f} file${f === 1 ? '' : 's'}`, searchTruncated: (m) => `(stopped at ${m})`,
  replaceConfirm: (n, f, r) => `Replace ${n} occurrence${n === 1 ? '' : 's'} in ${f} file${f === 1 ? '' : 's'} with "${r}"?`,
  replaced: (n, f) => `Replaced ${n} occurrence${n === 1 ? '' : 's'} in ${f} file${f === 1 ? '' : 's'}`,
  changes: 'Changes', changesCount: (n) => `${n} changed`, changesSummary: (n) => `${n} change${n === 1 ? '' : 's'} since saved`, noChanges: 'No changes since saved',
  revert: 'Revert', revertAll: 'Revert All', revertConfirm: (p) => `Revert ${p} to the saved version?`, revertAllConfirm: (n) => `Revert all ${n} changes to the saved version?`, reverted: (n) => `Reverted ${n} change${n === 1 ? '' : 's'}`,
  problemsSummary: (e, w, f) => `${e} error${e === 1 ? '' : 's'}, ${w} warning${w === 1 ? '' : 's'} in ${f} file${f === 1 ? '' : 's'}`, noProblems: 'No problems',
  autoImportFrom: 'Add import from', organizeImports: 'Organize Imports', importsUpdated: (n) => `Updated imports in ${n} file${n === 1 ? '' : 's'}`,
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
  search: '検索', replace: '置換', replaceAll: 'すべて置換', filesToInclude: '対象のファイル(例: src/**/*.ts, components)',
  matchCase: '大文字と小文字を区別する', wholeWord: '単語単位で探す', useRegex: '正規表現を使う', noSearchResults: '見つかりませんでした',
  searchResults: (n, f) => `${f} ファイルで ${n} 件`, searchTruncated: (m) => `(${m} 件で打ち切り)`,
  replaceConfirm: (n, f, r) => `${f} ファイルの ${n} か所を「${r}」に置き換えますか?`,
  replaced: (n, f) => `${f} ファイルの ${n} か所を置き換えました`,
  changes: '変更', changesCount: (n) => `変更 ${n}`, changesSummary: (n) => `保存してから ${n} 件の変更`, noChanges: '保存してからの変更はありません',
  revert: '元に戻す', revertAll: 'すべて元に戻す', revertConfirm: (p) => `${p} を保存した内容に戻しますか?`, revertAllConfirm: (n) => `${n} 件の変更をすべて、保存した内容に戻しますか?`, reverted: (n) => `${n} 件の変更を元に戻しました`,
  problemsSummary: (e, w, f) => `${f} ファイルにエラー ${e} 件・警告 ${w} 件`, noProblems: '問題はありません',
  autoImportFrom: 'import を足す:', organizeImports: 'import の整理', importsUpdated: (n) => `${n} ファイルの import を直しました`,
};
const tree = {
  en: { invalid: (n) => `"${n}" is not a valid file or folder name.`, exists: (n) => `"${n}" already exists here.`, required: 'A file or folder name must be provided.' },
  ja: { invalid: (n) => `「${n}」はファイル名・フォルダー名に使えません`, exists: (n) => `「${n}」はもうあります`, required: '名前を入れてください' },
};
export function messages(locale = 'en', overrides = {}) {
  const base = locale === 'ja' ? ja : en;
  return { ...base, tree: tree[locale === 'ja' ? 'ja' : 'en'], ...overrides };
}
