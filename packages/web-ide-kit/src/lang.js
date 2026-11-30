// file extension → monaco language
const LANG = {
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'typescript', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
  json: 'json', jsonc: 'json', css: 'css', scss: 'scss', sass: 'scss', less: 'less', html: 'html', htm: 'html', svelte: 'svelte', vue: 'vue',
  md: 'markdown', markdown: 'markdown', yaml: 'yaml', yml: 'yaml', xml: 'xml', svg: 'xml', py: 'python', sh: 'shell', sql: 'sql',
  graphql: 'graphql', gql: 'graphql', ini: 'ini', toml: 'ini', php: 'php', java: 'java', go: 'go', rs: 'rust', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp',
  rb: 'ruby', kt: 'kotlin', swift: 'swift', lua: 'lua', dockerfile: 'dockerfile', bat: 'bat', ps1: 'powershell', txt: 'plaintext',
};
export function languageOf(path) {
  const name = path.split('/').pop().toLowerCase();
  if (name === 'dockerfile') return 'dockerfile';
  if (/\.(d\.)?m?ts$|\.tsx$/.test(name)) return 'typescript';
  return LANG[name.split('.').pop()] || 'plaintext';
}

