import type { Plugin } from 'esbuild';

export interface FileSource {
  has(path: string): boolean;
  get(path: string): string | Uint8Array | undefined;
}
export interface PersistentCache {
  get(key: string): unknown | Promise<unknown>;
  set(key: string, value: string): unknown | Promise<unknown>;
}
export interface Logger {
  info?(text: string): void;
  warn?(text: string): void;
}
export type CompilerLoader = (name: 'svelte' | 'vue' | 'sass' | 'less' | 'yaml', range?: string) => Promise<any>;

export interface BrowserPluginOptions {
  /** ファイル(パスは先頭の / なし)。Map をそのまま渡せる。Uint8Array はバイナリ扱い */
  files: FileSource;
  /** esbuild 本体。.svelte などの変換を使うときに要る */
  esbuild?: unknown;
  /** 省くと files の package.json の dependencies を使う */
  dependencies?: Record<string, string>;
  /** npm の配信元(既定: https://esm.sh) */
  cdn?: string;
  /** ランタイムを共有するパッケージ(二重に入れない) */
  sharedRuntimes?: RegExp;
  /** .svelte / .vue / .scss / .less / .yaml の変換(既定: 有効) */
  transform?: boolean | { load?: CompilerLoader };
  prod?: boolean;
  /** npm のパッケージを手元のファイルで解決する。files のパスを返す。null なら CDN から */
  resolvePackage?: (name: string, sub: string, range: string) => string | null | Promise<string | null>;
  /** CDN から取ったものの永続キャッシュ(バージョンが確定した URL だけ入れる) */
  cache?: PersistentCache;
  log?: Logger;
  /** CDN から取るときの fetch(中身を確かめる fetch に差し替えるなど) */
  fetch?: typeof fetch;
}

export function browserPlugin(options: BrowserPluginOptions): Plugin;
export default browserPlugin;
export function httpPlugin(options?: { cache?: PersistentCache; log?: Logger; fetch?: typeof fetch }): Plugin;
export function createTransformer(options: {
  files: FileSource; esbuild: unknown; deps?: Record<string, string>; load?: CompilerLoader; prod?: boolean; log?: Logger;
}): (path: string, content: string | Uint8Array) => Promise<{ contents: string; loader: string; resolveDir: string } | { errors: unknown[] } | null>;
export function compilerLoader(templates?: Partial<Record<'svelte' | 'vue' | 'sass' | 'less' | 'yaml', string>>): CompilerLoader;
export const DEFAULT_COMPILERS: Record<'svelte' | 'vue' | 'sass' | 'less' | 'yaml', string>;
export const TRANSFORM_EXT: RegExp;
export const SHARED_RUNTIMES: RegExp;
export function parseSpecifier(spec: string): { name: string; sub: string };
export function esmShUrl(cdn: string, name: string, range: string, sub?: string, options?: { shared?: boolean; target?: string }): string;
