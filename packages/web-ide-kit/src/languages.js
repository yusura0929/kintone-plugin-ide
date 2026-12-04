// Extra language features, loaded from a CDN the first time they are needed:
// - Prettier: "Format Document" (Alt+Shift+F) for ts / js / css / scss / less / html / vue / json / markdown / yaml
// - Emmet (bundled, loaded on first use): abbreviations in html / vue / svelte / css / scss / less
export const DEFAULT_EXTRAS = {
  prettier: 'https://esm.sh/prettier@3.10.1/standalone',
  prettierPlugins: ['babel', 'estree', 'typescript', 'postcss', 'html', 'markdown', 'yaml'].map((p) => `https://esm.sh/prettier@3.10.1/plugins/${p}`),
};
const PARSERS = {
  ts: 'typescript', tsx: 'typescript', mts: 'typescript', cts: 'typescript', js: 'babel', jsx: 'babel', mjs: 'babel', cjs: 'babel',
  json: 'json', css: 'css', scss: 'scss', less: 'less', html: 'html', vue: 'vue', md: 'markdown', yaml: 'yaml', yml: 'yaml',
};
export const parserOf = (path) => PARSERS[path.split('.').pop().toLowerCase()] || null;

/**
 * importModule: how to load the Prettier modules (default: import()). A host can pass one that checks them first.
 * formatter: (text, options) => Promise<string>. If given, Prettier is not loaded here at all: the host formats
 * (for example in a sandboxed iframe). options has `parser` and the Prettier options.
 */
export function createExtras(monaco, urls = {}, prettierOptions = {}, importModule = (u) => import(/* @vite-ignore */ u), formatter = null) {
  const U = { ...DEFAULT_EXTRAS, ...urls };
  let prettierP = null;
  const loadPrettier = () => (prettierP ??= Promise.all([importModule(U.prettier), ...U.prettierPlugins.map((u) => importModule(u))])
    .then(([p, ...plugins]) => ({ prettier: p.default || p, plugins: plugins.map((x) => x.default || x) }))
    .catch((e) => { prettierP = null; throw e; }));
  async function format(path, text, options = {}) {
    const parser = parserOf(path);
    if (!parser) return null;
    const opts = { parser, singleQuote: true, printWidth: 100, ...prettierOptions, ...options };
    if (formatter) return formatter(text, opts);
    const { prettier, plugins } = await loadPrettier();
    return prettier.format(text, { ...opts, plugins });
  }
  // Format Document in the editor
  const provider = {
    async provideDocumentFormattingEdits(model, opts) {
      const path = decodeURIComponent(model.uri.path.slice(1));
      const out = await format(path, model.getValue(), { tabWidth: opts.tabSize, useTabs: !opts.insertSpaces });
      return out == null || out === model.getValue() ? [] : [{ range: model.getFullModelRange(), text: out }];
    },
  };
  for (const lang of ['typescript', 'javascript', 'css', 'scss', 'less', 'html', 'json', 'markdown', 'yaml']) monaco.languages.registerDocumentFormattingEditProvider(lang, provider);

  let emmet = false;
  async function enableEmmet() {
    if (emmet) return;
    emmet = true;
    try {
      const m = await import('emmet-monaco-es');
      m.emmetHTML?.(monaco, ['html', 'vue', 'svelte']);
      m.emmetCSS?.(monaco, ['css', 'scss', 'less']);
    } catch (e) { emmet = false; console.warn('emmet', e); }
  }
  return { format, loadPrettier, enableEmmet };
}
