// A language worker for .vue and .svelte files (Volar).
// - Vue: the official Vue language tools (@vue/language-service), the same setup as the Vue SFC Playground
// - Svelte: svelte2tsx turns a component into TypeScript; types, completion, hover and go-to-definition come from that
// TypeScript itself is loaded from a CDN (the banner of this file), types of npm packages are read from jsDelivr.
import { createTypeScriptWorkerLanguageService } from '@volar/monaco/worker';
import { createNpmFileSystem } from '@volar/jsdelivr';
import { initialize } from 'monaco-editor/esm/vs/editor/editor.worker.js';
import { URI } from 'vscode-uri';
import { createVueLanguagePlugin, getDefaultCompilerOptions } from '@vue/language-core';
import { createVueLanguageServicePlugins } from '@vue/language-service';
import { postprocessLanguageService } from '@vue/typescript-plugin/lib/common';
import { getComponentDirectives } from '@vue/typescript-plugin/lib/requests/getComponentDirectives';
import { getComponentNames } from '@vue/typescript-plugin/lib/requests/getComponentNames';
import { getComponentProps } from '@vue/typescript-plugin/lib/requests/getComponentProps';
import { getComponentSlots } from '@vue/typescript-plugin/lib/requests/getComponentSlots';
import { getElementAttrs } from '@vue/typescript-plugin/lib/requests/getElementAttrs';
import { getElementNames } from '@vue/typescript-plugin/lib/requests/getElementNames';
import { isRefAtPosition } from '@vue/typescript-plugin/lib/requests/isRefAtPosition';
import { create as createTsSemantic } from 'volar-service-typescript/lib/plugins/semantic';
import { create as createDirectiveComment } from 'volar-service-typescript/lib/plugins/directiveComment';
import { svelte2tsx } from 'svelte2tsx';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';

const ts = self.ts;
const asFileName = (uri) => uri.path;
const asUri = (fileName) => URI.file(fileName);

// ---- Svelte: svelte2tsx + source map → Volar mappings ----
const FULL = { verification: true, completion: true, semantic: true, navigation: true, structure: true, format: false };
const B64 = Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map((c, i) => [c, i]));
function decodeMappings(str) {
  const lines = [];
  let genLine = [], srcIdx = 0, srcLine = 0, srcCol = 0;
  for (const line of str.split(';')) {
    genLine = [];
    let genCol = 0;
    for (const seg of line.split(',')) {
      if (!seg) continue;
      const v = [];
      let shift = 0, value = 0;
      for (const ch of seg) {
        const d = B64[ch];
        value += (d & 31) << shift;
        if (d & 32) shift += 5;
        else { v.push(value & 1 ? -(value >>> 1) : value >>> 1); value = 0; shift = 0; }
      }
      genCol += v[0];
      if (v.length >= 4) { srcIdx += v[1]; srcLine += v[2]; srcCol += v[3]; genLine.push([genCol, srcLine, srcCol]); }
    }
    lines.push(genLine);
  }
  return lines;
}
const lineStarts = (text) => { const out = [0]; for (let i = 0; i < text.length; i++) if (text[i] === '\n') out.push(i + 1); return out; };
function mappingsFor(source, generated, map) {
  const out = [];
  const gs = lineStarts(generated), ss = lineStarts(source);
  decodeMappings(map.mappings).forEach((segs, line) => {
    const lineEnd = line + 1 < gs.length ? gs[line + 1] - 1 : generated.length;
    segs.forEach(([col, sl, sc], i) => {
      const g = gs[line] + col;
      const s = (ss[sl] ?? source.length) + sc;
      const max = (i + 1 < segs.length ? gs[line] + segs[i + 1][0] : lineEnd) - g;
      let len = 0;
      while (len < max && generated[g + len] === source[s + len]) len++;
      out.push({ sourceOffsets: [s], generatedOffsets: [g], lengths: [len], data: FULL });
    });
  });
  return out;
}
const snapshotOf = (text) => ({ getText: (a, b) => text.slice(a, b), getLength: () => text.length, getChangeRange: () => undefined });
function svelteCode(fileName, snapshot) {
  const text = snapshot.getText(0, snapshot.getLength());
  let code = 'export default {} as any;\n', mappings = [];
  try {
    const r = svelte2tsx(text, {
      filename: fileName, isTsFile: /<script[^>]*\blang=["']ts["']/.test(text), mode: 'ts', version: SVELTE_VERSION,
      emitOnTemplateError: true, typingsNamespace: 'svelteHTML',
    });
    code = r.code;
    mappings = mappingsFor(text, code, r.map);
  } catch { /* a parse error while typing: keep the component typed as any */ }
  return {
    id: 'root', languageId: 'svelte', snapshot,
    mappings: [{ sourceOffsets: [0], generatedOffsets: [0], lengths: [text.length], data: { structure: true, format: false } }],
    embeddedCodes: [{ id: 'ts', languageId: 'typescript', snapshot: snapshotOf(code), mappings }],
  };
}
const sveltePlugin = {
  getLanguageId: (uri) => (uri.path.endsWith('.svelte') ? 'svelte' : undefined),
  createVirtualCode: (uri, languageId, snapshot) => (languageId === 'svelte' ? svelteCode(uri.path, snapshot) : undefined),
  updateVirtualCode: (uri, _code, snapshot) => svelteCode(uri.path, snapshot),
  typescript: {
    extraFileExtensions: [{ extension: 'svelte', isMixedContent: true, scriptKind: 7 }],
    getServiceScript: (root) => ({ code: root.embeddedCodes[0], extension: '.ts', scriptKind: ts.ScriptKind.TS }),
  },
};

self.onmessage = () => {
  initialize((rawCtx, { compilerOptions: rawOptions = {}, dependencies = {}, extraFiles = {} } = {}) => {
    // monaco calls this before its worker server is ready: the model list is empty until then
    const ctx = { host: rawCtx.host, getMirrorModels: () => { try { return rawCtx.getMirrorModels(); } catch { return []; } } };
    const env = {
      workspaceFolders: [URI.file('/')],
      fs: createNpmFileSystem(
        (uri) => {
          if (uri.scheme !== 'file') return undefined;
          if (uri.path === '/node_modules') return '';
          if (uri.path.startsWith('/node_modules/')) return uri.path.slice('/node_modules/'.length);
          return undefined;
        },
        (name) => dependencies[name],
      ),
    };
    // "types" written for other editors (URLs, names that only exist there) would stop type checking
    // files given by the page (e.g. kintone.d.ts): served by the file system and added to every program
    const extra = new Map(Object.entries(extraFiles).map(([p, t]) => ['/' + p.replace(/^\/+/, ''), t]));
    const { stat, readFile } = env.fs;
    const now = Date.now();
    env.fs.stat = async (uri) => (extra.has(uri.path) ? { type: 1, ctime: now, mtime: now, size: extra.get(uri.path).length } : stat(uri));
    env.fs.readFile = async (uri) => (extra.has(uri.path) ? extra.get(uri.path) : readFile(uri));
    const json = { ...rawOptions };
    if (Array.isArray(json.types)) json.types = json.types.filter((t) => !/^https?:/.test(t) && !/^kintone-plugin-ide-env$/.test(t));
    if (Array.isArray(json.types) && !json.types.length) delete json.types;
    const { options } = ts.convertCompilerOptionsFromJson(json, '/');
    const compilerOptions = {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
      allowImportingTsExtensions: true, allowJs: true, strict: true, noEmit: true, skipLibCheck: true, esModuleInterop: true,
      jsx: ts.JsxEmit.Preserve, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], ...options,
    };
    const vueOptions = getDefaultCompilerOptions(99, 'vue', false, '@vue/language-core/types');

    let service;
    const languageService = () => service.languageService;
    const program = () => languageService().context.inject('typescript/languageService').getProgram();
    const vueCode = (fileName) => {
      const script = languageService().context.language.scripts.get(asUri(fileName));
      return { sourceScript: script, virtualCode: script?.generated?.root };
    };

    // the TypeScript plugin, with the Vue additions (completion in templates, props, ...)
    const semantic = createTsSemantic(ts);
    const create = semantic.create;
    semantic.create = (context) => {
      const created = create(context);
      const ls = created.provide['typescript/languageService']();
      const original = {};
      for (const k of ['getCompletionsAtPosition', 'getCompletionEntryDetails', 'getCodeFixesAtPosition', 'getDefinitionAndBoundSpan', 'getQuickInfoAtPosition']) original[k] = ls[k].bind(ls);
      const vueLs = postprocessLanguageService(ts, context.language, { ...ls, ...original }, vueOptions, asUri);
      for (const k of Object.keys(original)) if (vueLs[k]) ls[k] = vueLs[k];
      return created;
    };
    const none = () => undefined;
    const client = new Proxy({
      getComponentDirectives: (f) => getComponentDirectives(ts, program(), f),
      getComponentNames: (f) => { const { virtualCode } = vueCode(f); return virtualCode ? getComponentNames(ts, program(), virtualCode) : []; },
      getComponentProps: (f, pos) => {
        const { sourceScript, virtualCode } = vueCode(f);
        if (!virtualCode) return [];
        const tsLs = languageService().context.inject('typescript/languageService');
        return getComponentProps(ts, tsLs, program(), languageService().context.language, sourceScript, virtualCode, pos);
      },
      getComponentSlots: (f) => { const { virtualCode } = vueCode(f); return virtualCode ? getComponentSlots(ts, program(), virtualCode) : []; },
      getElementAttrs: (f, tag) => getElementAttrs(ts, program(), f, tag),
      getElementNames: (f) => getElementNames(ts, program(), f),
      isRefAtPosition: (f, pos) => {
        const { sourceScript, virtualCode } = vueCode(f);
        return virtualCode ? isRefAtPosition(ts, languageService().context.language, program(), sourceScript, virtualCode, pos) : false;
      },
    }, { get: (t, k) => t[k] || none });

    service = createTypeScriptWorkerLanguageService({
      typescript: ts, compilerOptions, workerContext: ctx, env, uriConverter: { asFileName, asUri },
      languagePlugins: [createVueLanguagePlugin(ts, compilerOptions, vueOptions, asFileName), sveltePlugin],
      setup({ project }) {
        const host = project.typescript?.languageServiceHost;
        if (!host || !extra.size) return;
        const names = host.getScriptFileNames.bind(host);
        host.getScriptFileNames = () => [...names(), ...extra.keys()];
        const snap = host.getScriptSnapshot.bind(host);
        host.getScriptSnapshot = (f) => (extra.has(f) ? ts.ScriptSnapshot.fromString(extra.get(f)) : snap(f));
        const ver = host.getScriptVersion.bind(host);
        host.getScriptVersion = (f) => (extra.has(f) ? '1' : ver(f));
      },
      // pug and emmet have no browser build (they would only warn and break the template plugin)
      languageServicePlugins: [semantic, createDirectiveComment(), ...createVueLanguageServicePlugins(ts, client).filter((p) => !/pug|jade|emmet/i.test(p.name || ''))],
    });
    return service;
  });
};
