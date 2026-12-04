// web-ide-kit — an embeddable browser IDE that works without cross-origin isolation.
// This file is small: the editor (monaco and the rest) is loaded when createIDE is called.

// where this file is served from: the workers, CSS and fonts are next to it
// (loaded from a blob: URL there is no directory; the host passes base then)
const BASE = (() => { try { return new URL('.', import.meta.url).href; } catch { return undefined; } })();

// hashes of the files next to this one (workers, CSS) and of TypeScript, fixed at build time
// eslint-disable-next-line no-undef
const INTEGRITY = typeof __WIK_INTEGRITY__ === 'undefined' ? {} : __WIK_INTEGRITY__;

// monaco's own UI text (menus, find widget, ...) in these languages
const MONACO_LOCALES = {
  ja: () => import('monaco-editor/nls/lang/ja.js'), ko: () => import('monaco-editor/nls/lang/ko.js'),
  'zh-cn': () => import('monaco-editor/nls/lang/zh-cn.js'), 'zh-tw': () => import('monaco-editor/nls/lang/zh-tw.js'),
  de: () => import('monaco-editor/nls/lang/de.js'), fr: () => import('monaco-editor/nls/lang/fr.js'), es: () => import('monaco-editor/nls/lang/es.js'),
};

/** @param {import('./index.d.ts').IDEOptions} [options] */
export async function createIDE(options = {}) {
  const lang = MONACO_LOCALES[options.locale];
  // must be set before monaco is evaluated (once per page)
  if (lang && !globalThis._VSCODE_NLS_MESSAGES) await lang().catch(() => {});
  const { createIDE: create } = await import('./ide.js');
  const base = options.base || BASE;
  if (!base) throw new Error('web-ide-kit: pass base (the URL of the dist folder) when loading from a blob');
  return create({ integrity: INTEGRITY, ...options, base });
}
export { VFS, normalize, dirname, basename, join, decode } from './vfs.js';
export { createTree } from './tree.js';
export { createIcons } from './icons.js';
export { createTypeAcquirer } from './types.js';
export { languageOf } from './lang.js';
export { THEMES } from './themes.js';
