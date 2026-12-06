import { assetUrl } from './verify.js';
// Themes: VS Code's own colors for dark / light / high contrast, plus the themes of the "monaco-themes"
// package (MIT), loaded from a CDN when picked. The IDE's colors (explorer, tabs, menus) follow the editor's.
const DARK = {
  bg: '#1f1f1f', side: '#181818', border: '#2b2b2b', fg: '#cccccc', muted: '#9d9d9d', accent: '#0078d4',
  hover: '#2a2d2e', sel: '#04395e', selInactive: '#37373d', widget: '#252526', input: '#313131', button: '#313131',
  modified: '#e2c08d', added: '#73c991', ignored: '#8c8c8c', error: '#f85149', scheme: 'dark',
};
const LIGHT = {
  bg: '#ffffff', side: '#f8f8f8', border: '#e5e5e5', fg: '#3b3b3b', muted: '#616161', accent: '#005fb8',
  hover: '#f2f2f2', sel: '#e4e6f1', selInactive: '#e4e6f1', widget: '#f8f8f8', input: '#ffffff', button: '#e5e5e5',
  modified: '#895503', added: '#587c0c', ignored: '#8e8e90', error: '#e51400', scheme: 'light',
};
const HC = {
  bg: '#000000', side: '#000000', border: '#6fc3df', fg: '#ffffff', muted: '#ffffff', accent: '#f38518',
  hover: '#0f0f0f', sel: '#000000', selInactive: '#000000', widget: '#0c141f', input: '#000000', button: '#000000',
  modified: '#e2c08d', added: '#73c991', ignored: '#a7a7a7', error: '#f48771', scheme: 'dark',
};

const EXTRA = ['Dracula', 'Monokai', 'GitHub Dark', 'GitHub Light', 'Nord', 'Night Owl', 'Oceanic Next', 'Cobalt2',
  'Solarized-dark', 'Solarized-light', 'Tomorrow-Night', 'Tomorrow-Night-Eighties', 'Tomorrow', 'Twilight', 'Clouds Midnight', 'Xcode_default'];

export const THEMES = [
  { id: 'dark', label: 'Dark Modern', base: 'vs-dark', ui: DARK },
  { id: 'light', label: 'Light Modern', base: 'vs', ui: LIGHT },
  { id: 'hc-black', label: 'High Contrast', base: 'hc-black', ui: HC },
  ...EXTRA.map((name) => ({ id: name, label: name.replace(/[-_]/g, ' '), file: name })),
];

// ---- color helpers ----
const hex = (c) => {
  if (!c) return null;
  c = c.replace('#', '');
  if (c.length === 3) c = [...c].map((x) => x + x).join('');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
};
const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
const luminance = (c) => { const [r, g, b] = hex(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

/** the IDE's colors, from a monaco theme's editor colors */
function uiFrom(data) {
  const dark = data.base !== 'vs';
  const base = dark ? DARK : LIGHT;
  const bg = (data.colors?.['editor.background'] || base.bg).slice(0, 7);
  const fg = (data.colors?.['editor.foreground'] || base.fg).slice(0, 7);
  const sel = (data.colors?.['editor.selectionBackground'] || base.sel).slice(0, 7);
  return {
    ...base, bg, fg,
    side: mix(bg, dark ? '#000000' : '#000000', dark ? 0.18 : 0.03),
    border: mix(bg, fg, 0.14), muted: mix(fg, bg, 0.35), hover: mix(bg, fg, 0.08),
    sel: mix(bg, sel, 0.85), selInactive: mix(bg, fg, 0.14), widget: mix(bg, fg, 0.05),
    input: mix(bg, fg, dark ? 0.1 : 0.0), button: mix(bg, fg, 0.12),
    scheme: luminance(bg) < 0.5 ? 'dark' : 'light',
  };
}

const VARS = {
  bg: '--wik-bg', side: '--wik-side', border: '--wik-border', fg: '--wik-fg', muted: '--wik-muted', accent: '--wik-accent',
  hover: '--wik-hover', sel: '--wik-sel', selInactive: '--wik-sel-inactive', widget: '--wik-widget', input: '--wik-input', button: '--wik-button',
  modified: '--wik-modified', added: '--wik-added', ignored: '--wik-ignored', error: '--wik-error',
};

export function createThemes({ monaco, root, cdn = 'https://cdn.jsdelivr.net/npm/monaco-themes@0.4.8', onChange }) {
  const loaded = new Map();
  let current = null;
  async function load(t) {
    if (!t.file) return { id: t.base, ui: t.ui };
    if (!loaded.has(t.id)) {
      loaded.set(t.id, fetch(assetUrl(`${cdn}/themes/${encodeURIComponent(t.file)}.json`)).then((r) => { if (!r.ok) throw new Error(`theme ${t.id}: ${r.status}`); return r.json(); })
        .then((data) => {
          const id = `wik-${t.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
          monaco.editor.defineTheme(id, data);
          return { id, ui: uiFrom(data) };
        })
        .catch((e) => { loaded.delete(t.id); throw e; }));
    }
    return loaded.get(t.id);
  }
  async function set(idOrLabel) {
    const t = THEMES.find((x) => x.id === idOrLabel || x.label.toLowerCase() === String(idOrLabel).toLowerCase()) || THEMES[0];
    const { id, ui } = await load(t);
    monaco.editor.setTheme(id);
    for (const [k, v] of Object.entries(VARS)) root.style.setProperty(v, ui[k]);
    root.style.colorScheme = ui.scheme;
    root.dataset.theme = ui.scheme;
    current = t;
    onChange?.(t, ui);
    return t;
  }
  return { set, list: () => THEMES, get current() { return current; } };
}
