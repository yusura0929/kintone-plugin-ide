// TypeScript features monaco doesn't wire up by itself:
//   - auto-import completions (completing an export of another file adds the import)
//   - Organize Imports (Shift+Alt+O)
//   - fixing import paths when a file or folder is renamed / moved
// They need the language service with preferences, so the TS worker is extended (customWorkerPath) with a few methods.

// runs inside the TS worker (stringified: keep it self-contained)
/* eslint-disable */
function factory() {
  var PREFS = { includeCompletionsForModuleExports: true, includeCompletionsWithInsertText: true, importModuleSpecifierPreference: 'relative', importModuleSpecifierEnding: 'minimal', quotePreference: 'auto' };
  var FORMAT = { indentSize: 2, tabSize: 2, convertTabsToSpaces: true, insertSpaceAfterCommaDelimiter: true, insertSpaceAfterOpeningAndBeforeClosingNonemptyBraces: true, semicolons: 'ignore' };
  self.customTSWorkerFactory = function (TypeScriptWorker) {
    return class extends TypeScriptWorker {
      async kitAutoImports(fileName, position, prefix) {
        var ls = this._languageService, out = [];
        var info = ls.getCompletionsAtPosition(fileName, position, PREFS);
        if (!info) return out;
        var lower = (prefix || '').toLowerCase();
        for (var i = 0; i < info.entries.length && out.length < 40; i++) {
          var e = info.entries[i];
          if (!e.hasAction || !e.source || (lower && e.name.toLowerCase().indexOf(lower) !== 0)) continue;
          var d = null;
          try { d = ls.getCompletionEntryDetails(fileName, position, e.name, FORMAT, e.source, PREFS, e.data); } catch (err) { continue; }
          var changes = [];
          ((d && d.codeActions) || []).forEach(function (a) { a.changes.forEach(function (c) { if (c.fileName === fileName) changes.push.apply(changes, c.textChanges); }); });
          if (!changes.length) continue;
          out.push({ name: e.name, kind: e.kind, source: (d && d.sourceDisplay ? d.sourceDisplay.map(function (p) { return p.text; }).join('') : e.source), detail: d ? (d.displayParts || []).map(function (p) { return p.text; }).join('') : '', changes: changes });
        }
        return out;
      }
      async kitOrganizeImports(fileName) {
        return this._languageService.organizeImports({ type: 'file', fileName: fileName }, FORMAT, PREFS);
      }
      async kitFileRename(oldPath, newPath) {
        return this._languageService.getEditsForFileRename(oldPath, newPath, FORMAT, PREFS);
      }
    };
  };
}
/* eslint-enable */

const SCRIPT = /\.(m?[jt]sx?|vue|svelte)$/;

export function setupTsExtras(monaco, { T, uriOf, pathOf }) {
  const ts = monaco.typescript;
  const url = URL.createObjectURL(new Blob([`(${factory.toString()})();`], { type: 'text/javascript' }));
  for (const d of [ts.typescriptDefaults, ts.javascriptDefaults]) d.setWorkerOptions({ ...d.workerOptions, customWorkerPath: url });

  const workerFor = async (model) => {
    const get = model.getLanguageId() === 'javascript' ? ts.getJavaScriptWorker : ts.getTypeScriptWorker;
    return (await get())(model.uri);
  };
  const rangeOf = (model, span) => {
    const a = model.getPositionAt(span.start), b = model.getPositionAt(span.start + span.length);
    return { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column };
  };
  const K = monaco.languages.CompletionItemKind;
  const kindOf = (k) => ({ function: K.Function, class: K.Class, interface: K.Interface, type: K.Interface, enum: K.Enum, const: K.Constant, let: K.Variable, var: K.Variable, alias: K.Reference, module: K.Module })[k] ?? K.Variable;

  // auto-import completions (only these; monaco's own completions stay as they are)
  const provider = {
    async provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      if (word.word.length < 2) return { suggestions: [] };
      const w = await workerFor(model);
      const items = await w.kitAutoImports(model.uri.toString(), model.getOffsetAt(position), word.word).catch(() => []);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      return {
        suggestions: items.map((it) => ({
          label: { label: it.name, description: it.source },
          kind: kindOf(it.kind), detail: `${T.autoImportFrom} "${it.source}"`, documentation: it.detail,
          insertText: it.name, range, sortText: `~${it.name}`,
          additionalTextEdits: it.changes.map((c) => ({ range: rangeOf(model, c.span), text: c.newText })),
        })),
      };
    },
  };
  const disposables = ['typescript', 'javascript'].map((l) => monaco.languages.registerCompletionItemProvider(l, provider));

  // Organize Imports: added to every editor (also the ones that already exist)
  const organize = {
    id: 'wik.organizeImports', label: T.organizeImports,
    keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyO],
    contextMenuGroupId: '1_modification', contextMenuOrder: 2,
    precondition: 'editorLangId == typescript || editorLangId == javascript',
    async run(editor) {
      const model = editor.getModel();
      if (!model) return;
      const w = await workerFor(model);
      const changes = await w.kitOrganizeImports(model.uri.toString());
      const edits = changes.filter((c) => c.fileName === model.uri.toString()).flatMap((c) => c.textChanges).map((t) => ({ range: rangeOf(model, t.span), text: t.newText }));
      if (edits.length) editor.executeEdits('organizeImports', edits);
    },
  };
  const addTo = (ed) => { if (ed.addAction && !ed.getAction?.(organize.id)) disposables.push(ed.addAction(organize)); };
  monaco.editor.getEditors?.().forEach(addTo);
  disposables.push(monaco.editor.onDidCreateEditor((ed) => setTimeout(() => addTo(ed), 0)));

  /**
   * edits that fix imports when `from` (a file or folder) becomes `to`. Call before renaming.
   * @returns {Promise<{ path: string, changes: { span: { start: number, length: number }, newText: string }[] }[]>}
   */
  async function fileRenameEdits(from, to, isDir) {
    if (!isDir && !SCRIPT.test(from)) return [];
    const model = monaco.editor.getModels().find((m) => ['typescript', 'javascript'].includes(m.getLanguageId()));
    if (!model) return [];
    const w = await workerFor(model);
    const out = await w.kitFileRename(uriOf(from).toString(), uriOf(to).toString()).catch(() => []);
    return out.map((c) => ({ path: pathOf(monaco.Uri.parse(c.fileName)), changes: c.textChanges }));
  }
  return { fileRenameEdits, dispose: () => disposables.forEach((d) => d.dispose()) };
}

/** apply text changes (TS spans) to a string, from the end so the offsets stay valid */
export function applyTextChanges(text, changes) {
  let out = text;
  for (const c of [...changes].sort((a, b) => b.span.start - a.span.start)) out = out.slice(0, c.span.start) + c.newText + out.slice(c.span.start + c.span.length);
  return out;
}
