import { NODE_MODULES } from '../config.js';

export const dirname = (p) => p.split('/').slice(0, -1).join('/');
export const normalize = (p) => {
  const out = [];
  for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return out.join('/');
};
export const ext = (p) => p.split('.').pop().toLowerCase();
export const langOf = (p) => ({ ts: 'typescript', tsx: 'typescript', mts: 'typescript', js: 'javascript', jsx: 'javascript', mjs: 'javascript', json: 'json', css: 'css', html: 'html', md: 'markdown', svelte: 'svelte', vue: 'vue', scss: 'scss', sass: 'sass', less: 'less', yaml: 'yaml', yml: 'yaml' })[ext(p)] || 'plaintext';
// node_modules の中は npm が置くもの。レコードには保存しない
export const isVendor = (p) => p === 'node_modules' || p.startsWith(NODE_MODULES);
export const asDir = (p) => normalize(p) + '/';
export const safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, '_');
