// Language support beyond what monaco has built in:
// - .vue / .svelte: highlighting, plus a Volar worker (types, completion, hover, go to definition, errors)
// - .yaml: monaco-yaml (validation, completion and hover with JSON schemas, formatting)
import { conf as htmlConf, language as htmlLanguage } from 'monaco-editor/languages/definitions/html/html.js';
import { activateAutoInsertion, activateMarkers, registerProviders } from '@volar/monaco';
import { configureMonacoYaml } from 'monaco-yaml';

/** a worker with monaco's model syncing. label → which worker file (see monaco.js) */
export function createLanguageWorker(monaco, label, createData, host) {
  const worker = globalThis.MonacoEnvironment.getWorker('workerMain.js', label);
  worker.postMessage('ignore');
  worker.postMessage(createData);
  return monaco.editor.createWebWorker({ worker, host, keepIdleModels: true });
}

// monaco-yaml was written for monaco's older worker API (moduleId / createData)
const withOldWorkerApi = (monaco) => ({
  ...monaco,
  editor: {
    ...monaco.editor,
    createWebWorker: (opts) => (opts.worker ? monaco.editor.createWebWorker(opts) : createLanguageWorker(monaco, opts.label, opts.createData, opts.host)),
  },
});

export function setupLanguages(monaco, { log = {}, yamlSchemas = [] } = {}) {
  for (const id of ['vue', 'svelte']) {
    monaco.languages.register({ id, extensions: [`.${id}`] });
    monaco.languages.setMonarchTokensProvider(id, htmlLanguage);
    monaco.languages.setLanguageConfiguration(id, htmlConf);
  }
  let yaml = null;
  const enableYaml = () => {
    yaml ??= configureMonacoYaml(withOldWorkerApi(monaco), { enableSchemaRequest: true, format: true, validate: true, completion: true, hover: true, schemas: yamlSchemas });
    return yaml;
  };

  // Vue / Svelte: one Volar worker for both, started when the first such file is opened
  let volar = null;
  function enableVolar({ compilerOptions = {}, dependencies = {}, extraFiles = {}, syncUris }) {
    if (volar) return volar;
    const worker = createLanguageWorker(monaco, 'volar', { compilerOptions, dependencies, extraFiles });
    const langs = ['vue', 'svelte'];
    const disposables = [activateMarkers(worker, langs, 'volar', syncUris, monaco.editor), activateAutoInsertion(worker, langs, syncUris, monaco.editor)];
    volar = registerProviders(worker, langs, syncUris, monaco.languages).then((d) => { disposables.push(d); return worker; }, (e) => { log.warn?.(`vue/svelte: ${e.message}`); });
    volar.dispose = () => { for (const d of disposables) d.dispose(); worker.dispose(); volar = null; };
    return volar;
  }
  return { enableYaml, enableVolar, get volar() { return volar; } };
}
