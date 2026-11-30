// web-ide-kit — an embeddable browser IDE that works without cross-origin isolation.
import { createIDE as create } from './ide.js';

// where this file is served from: the workers, CSS and fonts are next to it
const BASE = new URL('.', import.meta.url).href;

/** @param {import('./index.d.ts').IDEOptions} [options] */
export const createIDE = (options = {}) => create({ base: BASE, ...options });
export { VFS, normalize, dirname, basename, join, decode } from './vfs.js';
export { createTree } from './tree.js';
export { createIcons } from './icons.js';
export { createTypeAcquirer } from './types.js';
export { languageOf } from './monaco.js';
