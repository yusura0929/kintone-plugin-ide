# web-ide-kit

An embeddable, VS Code–like IDE for the browser — **no cross-origin isolation required**.

Most in-browser IDEs with a file tree and a terminal run Node.js through WebContainers or similar, which need `SharedArrayBuffer` and therefore COOP / COEP headers. That rules out pages whose headers you don't control (a SaaS page, an intranet tool, a bookmarklet). web-ide-kit makes the opposite trade-off: the terminal runs commands you register, not Node.js — and in exchange it drops into any page.

- **Explorer**: virtual scrolling (tens of thousands of files), Material Icon Theme icons, in-place rename / create (like VS Code), drag & drop, upload by dropping files, download (folders as zip)
- **Editor**: the plain `monaco-editor`, with tabs and splits (dockview), preview tabs, diff with the saved version, Ctrl/Cmd+P quick open, color themes
- **Search**: Ctrl/Cmd+Shift+F searches and replaces across files (case, whole word, regular expressions, files to include)
- **Problems / Changes**: Ctrl/Cmd+Shift+M lists every error and warning (click to jump); Ctrl/Cmd+Shift+G lists what differs from the saved state (compare, revert one or all). Also from the status bar
- **TypeScript extras**: completing an export of another file adds the import; Organize Imports (Shift+Alt+O); renaming or moving a file or folder fixes the imports that point at it
- **Languages**: TypeScript / JavaScript with automatic type acquisition for `package.json` dependencies, `tsconfig.json` support, **Vue and Svelte** (Volar), **YAML** (monaco-yaml), CSS / SCSS / Less / HTML / JSON, Prettier formatting, Emmet
- **Terminal**: xterm.js with a command registry (`ls`, `cat`, `grep`, `mv`, `format`, … and your own)
- **Virtual file system**: an in-memory `VFS` with change events and zip import / export
- **Isolation**: everything is scoped under `.wik-root`; `shadow: true` renders in a shadow root instead (the host page's CSS can't reach it, but monaco's mouse hover doesn't work there)
- Monaco's own UI in your language (`locale: 'ja'`, `'ko'`, `'zh-cn'`, `'de'`, …)

```js
import { createIDE, VFS } from 'https://cdn.jsdelivr.net/npm/web-ide-kit@0.5.0/dist/index.js';

const vfs = new VFS([
  ['package.json', JSON.stringify({ dependencies: { dayjs: '^1.11.0' } })],
  ['src/main.ts', "import dayjs from 'dayjs';\nconsole.log(dayjs().format());\n"],
]);

const ide = await createIDE({
  vfs,
  title: 'My project',
  actions: [{ id: 'save', label: 'Save', keys: 'Mod+S', run: async (ide) => { await upload(ide.vfs.toZip()); ide.markSaved(); } }],
  commands: { hello: { help: 'say hello', run: (args, { ide }) => ide.log.ok(`hello ${args.join(' ')}`) } },
});
ide.open('src/main.ts');
```

Load it from **jsDelivr** (the files as published): the workers, CSS and fonts are fetched next to `dist/index.js`, and the language workers are started from a blob so a CDN origin works.

### Checking what comes from the CDN

The hashes (sha384) of the workers, the CSS and the TypeScript build used by the Vue / Svelte worker are built into the kit. Each one is checked before it runs — a worker that doesn't match is not started — and checked files are kept in Cache Storage, so later starts don't download them again.

To check the kit itself too, use `dist/bundle.js` (the same code in one file, no chunks) and pin its hash (listed in `dist/integrity.json`):

```js
const base = 'https://cdn.jsdelivr.net/npm/web-ide-kit@0.5.0/dist/';
const res = await fetch(base + 'bundle.js', { integrity: 'sha384-…' }); // the browser rejects a different file
const kit = await import(URL.createObjectURL(new Blob([await res.text()], { type: 'text/javascript' })));
const ide = await kit.createIDE({ base, vfs });
```

`importModule` lets you check Prettier (loaded from esm.sh on first format) the same way.

## Options (`createIDE`)

| option | |
|---|---|
| `vfs` / `files` | a `VFS`, or `[path, content][]` (content: string, or `Uint8Array` for binary) |
| `mount` | an element to render into (default: a full-page overlay) |
| `shadow` | `true` to render in a shadow root (isolates from the page's CSS; monaco's mouse hover doesn't work there) |
| `locale` / `messages` | UI language (`'en'`, `'ja'`) and text overrides |
| `title` | string, or `(ide) => string` |
| `actions` | top-bar buttons with optional keys (`'Mod+S'`): `{ id, label, keys?, primary?, run(ide) }` |
| `commands` | terminal commands: `{ name: { usage?, help?, run(args, { flags, ide }) } }` |
| `status` | `(ide) => (string \| Node)[]` extra status-bar items |
| `contextMenu` | `({ path, dir, readonly, ide }) => items` extra explorer menu items |
| `isVendor` | `(path) => boolean`: read-only, generated files (e.g. `node_modules`) — not saved, not type-checked |
| `saved` | the saved state for "modified" marks (default: the files at start) |
| `typescript` | `{ compilerOptions, extraLibs: [{ path, url \| content }], acquireTypes }` |
| `base` | where `dist/` is served from (needed when loading `bundle.js` from a blob) |
| `importModule` | `(url) => Promise<module>`: how Prettier is loaded (default `import()`) |
| `formatter` | `(text, { parser, ...options }) => Promise<string>`: format with your own function (e.g. Prettier in a sandboxed iframe); Prettier is then not loaded in the page |
| `theme` | initial color theme (`'dark'`, `'light'`, `'hc-black'`, `'Dracula'`, `'GitHub Light'`, …) |
| `beforeClose` / `onClose` / `onChange` | hooks |

The returned `ide` has `vfs`, `monaco`, `open(path, { line })`, `log.{info,ok,warn,error}`, `run(fn)` (one task at a time), `dirty()`, `markSaved()`, `typecheck()`, `format(paths)`, `download(path)`, `ui.{confirm,prompt,menu,quickOpen}`, `commands.register()`, `themes.set()`, `openView({ id, title, render(element) })` (any UI in a tab — the `.wik-form` / `.wik-field` classes give a form layout), `close()`.

## Size

`dist/index.js` is ~1 KB; everything else loads on `createIDE`. `dist/bundle.js` (one file) is ~7 MB. The Vue / Svelte worker loads TypeScript from jsDelivr the first time a `.vue` or `.svelte` file exists.

## Limits

- The terminal is not a shell: no Node.js, no child processes
- Svelte support comes from svelte2tsx: types, completion, hover and navigation in scripts and template expressions, but no HTML attribute completion
- A page that forces a font size on every element (`* { font-size: … !important }`) can shift monaco's line-number gutter, because monaco measures text outside the shadow root

## License

MIT. Bundles monaco-editor (MIT), dockview (MIT), xterm.js (MIT), Volar / Vue language tools (MIT), svelte2tsx (MIT), monaco-yaml (MIT), emmet-monaco-es (MIT). Icons: Material Icon Theme (MIT), loaded from jsDelivr.
