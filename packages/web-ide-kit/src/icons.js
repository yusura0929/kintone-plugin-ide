// File and folder icons from the VS Code "Material Icon Theme" (MIT, github.com/material-extensions/vscode-material-icon-theme).
import { assetUrl } from './verify.js';
// The manifest (name → icon) is read once; each SVG is loaded by the browser only when it is shown.

// file extension → VS Code language id, for icons the manifest gives by language (ts, js, json, ...)
const LANGUAGE_OF = {
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'typescriptreact', js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  jsx: 'javascriptreact', json: 'json', jsonc: 'jsonc', css: 'css', scss: 'scss', sass: 'sass', less: 'less', html: 'html', htm: 'html',
  md: 'markdown', markdown: 'markdown', yaml: 'yaml', yml: 'yaml', xml: 'xml', svg: 'svg', vue: 'vue', svelte: 'svelte', py: 'python',
  sh: 'shellscript', bash: 'shellscript', sql: 'sql', graphql: 'graphql', gql: 'graphql', toml: 'toml', php: 'php', rb: 'ruby',
  go: 'go', rs: 'rust', java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp', swift: 'swift', txt: 'plaintext',
};

export function createIcons({ cdn = 'https://cdn.jsdelivr.net/npm/material-icon-theme@5.40.0' } = {}) {
  let manifest = null;
  const ready = fetch(assetUrl(`${cdn}/dist/material-icons.json`))
    .then((r) => (r.ok ? r.json() : null))
    .then((m) => { manifest = m; })
    .catch(() => {});
  const url = (name) => {
    const def = manifest?.iconDefinitions[name];
    return def ? assetUrl(`${cdn}/icons/${def.iconPath.split('/').pop()}`) : null;
  };
  /** icon URL for a file name (null until the manifest is loaded, or for no icon) */
  function file(name) {
    if (!manifest) return null;
    const lower = name.toLowerCase();
    let icon = manifest.fileNames[lower] || manifest.fileNames[name];
    // "foo.test.ts" tries "test.ts", then "ts"
    const parts = lower.split('.');
    for (let i = 1; !icon && i < parts.length; i++) icon = manifest.fileExtensions[parts.slice(i).join('.')];
    if (!icon) icon = manifest.languageIds[LANGUAGE_OF[parts[parts.length - 1]]];
    return url(icon || manifest.file);
  }
  function folder(name, open) {
    if (!manifest) return null;
    const lower = name.toLowerCase();
    const icon = (open ? manifest.folderNamesExpanded : manifest.folderNames)[lower];
    return url(icon || (open ? manifest.folderExpanded : manifest.folder));
  }
  return { ready, file, folder };
}
