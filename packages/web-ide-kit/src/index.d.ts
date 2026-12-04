export type FileContent = string | Uint8Array;

export interface Change { type: 'add' | 'change' | 'delete' | 'mkdir' | 'rmdir' | 'rename'; path: string; from?: string }

export class VFS {
  constructor(entries?: Iterable<[string, FileContent]>);
  readonly size: number;
  has(path: string): boolean;
  isFile(path: string): boolean;
  isDir(path: string): boolean;
  read(path: string): FileContent | undefined;
  readText(path: string): string | undefined;
  write(path: string, content: FileContent): void;
  mkdir(path: string): void;
  remove(path: string): number;
  rename(from: string, to: string): void;
  copy(from: string, to: string): void;
  list(dir?: string): { name: string; path: string; dir: boolean }[];
  walk(dir?: string, filter?: (path: string) => boolean): IterableIterator<[string, FileContent]>;
  paths(dir?: string, filter?: (path: string) => boolean): string[];
  folders(): string[];
  replace(entries: Iterable<[string, FileContent]>, options?: { dir?: string; keep?: (path: string) => boolean }): void;
  batch<T>(fn: () => T): T;
  onChange(fn: (changes: Change[]) => void): () => void;
  toZip(options?: { filter?: (path: string) => boolean; level?: number }): Uint8Array;
  loadZip(bytes: Uint8Array, options?: { dir?: string; filter?: (path: string) => boolean; clear?: boolean }): number;
  static readZip(bytes: Uint8Array, options?: { filter?: (path: string) => boolean }): { files: [string, FileContent][]; dirs: string[] };
}

export interface Logger { info(t: string): void; ok(t: string): void; warn(t: string): void; error(t: string): void; plain(t: string): void }
export interface MenuItem { label: string; keys?: string; disabled?: boolean; run(): void }
export interface Action { id: string; label: string; keys?: string; title?: string; primary?: boolean; button?: boolean; exclusive?: boolean; run(ide: IDE): unknown }
export interface Command { usage?: string; help?: string; exclusive?: boolean; run(args: string[], ctx: { flags: string[]; all: string[]; line: string; ide: IDE }): unknown }

export interface IDEOptions {
  vfs?: VFS;
  files?: Iterable<[string, FileContent]>;
  mount?: HTMLElement;
  shadow?: boolean;
  locale?: 'en' | 'ja' | 'ko' | 'zh-cn' | 'zh-tw' | 'de' | 'fr' | 'es';
  messages?: Record<string, unknown>;
  title?: string | ((ide: IDE) => string);
  explorerTitle?: string;
  actions?: Action[];
  commands?: Record<string, Command>;
  status?: (ide: IDE) => (string | Node)[];
  contextMenu?: (target: { path: string; dir: boolean; readonly: boolean; ide: IDE }) => (MenuItem | '-')[];
  isVendor?: (path: string) => boolean;
  saved?: Iterable<[string, FileContent]>;
  typescript?: { compilerOptions?: Record<string, unknown>; extraLibs?: { path: string; url?: string; content?: string }[]; acquireTypes?: boolean; env?: string };
  editorOptions?: Record<string, unknown>;
  theme?: string;
  yamlSchemas?: { uri: string; fileMatch: string[]; schema?: unknown }[];
  prettier?: Record<string, unknown>;
  /** where dist/ is served from (required when the kit is loaded from a blob: URL, e.g. dist/bundle.js after checking its hash) */
  base?: string;
  /** how to load CDN modules used by the editor (Prettier). Default: import(). Pass one that checks hashes first */
  importModule?: (url: string) => Promise<any>;
  cdn?: { icons?: string; types?: string; themes?: string; extras?: Record<string, unknown> };
  open?: string;
  followActive?: boolean;
  beforeClose?: (ide: IDE) => boolean | Promise<boolean>;
  onClose?: (ide: IDE) => void;
  onChange?: (ide: IDE, changes: Change[]) => void;
}

export interface IDE {
  vfs: VFS;
  monaco: typeof import('monaco-editor');
  root: HTMLElement;
  log: Logger;
  ui: {
    menu(items: (MenuItem | '-')[], x: number, y: number): void;
    confirm(title: string, message?: string, options?: { ok?: string; danger?: boolean }): Promise<boolean>;
    prompt(title: string, value?: string, options?: { ok?: string; validate?: (v: string) => string | null }): Promise<string | null>;
    quickOpen(items: string[], options: { placeholder?: string; onPick(item: string): void; iconOf?: (item: string) => string | null; current?: string }): void;
  };
  themes: { set(name: string): Promise<unknown>; list(): { id: string; label: string }[] };
  commands: { register(name: string, command: Command | Command['run']): void; exec(line: string): Promise<unknown>; list(): string[] };
  readonly current: string | null;
  readonly busy: boolean;
  readonly problems: { errors: number; warnings: number };
  open(path: string, options?: { line?: number; column?: number; pinned?: boolean; side?: boolean }): unknown;
  run<T>(fn: () => T | Promise<T>): Promise<T | undefined>;
  dirty(): string[];
  markSaved(): void;
  typecheck(options?: { quiet?: boolean }): Promise<number>;
  format(paths: string[]): Promise<number>;
  upload(dir: string, files: File[]): Promise<void>;
  download(path: string): void;
  addAction(action: Action): void;
  /** any UI in a tab. render may return a cleanup function. The .wik-form / .wik-field classes give a form layout */
  openView(view: { id: string; title: string; icon?: string; side?: boolean; render(element: HTMLElement, panel: unknown): void | (() => void) }): unknown;
  closeView(id: string): void;
  refresh(): void;
  close(options?: { force?: boolean }): Promise<boolean>;
}

export function createIDE(options?: IDEOptions): Promise<IDE>;
export function normalize(path: string): string;
export function dirname(path: string): string;
export function basename(path: string): string;
export function join(...parts: string[]): string;
export function decode(bytes: Uint8Array): FileContent;
export function languageOf(path: string): string;
export const THEMES: { id: string; label: string }[];
