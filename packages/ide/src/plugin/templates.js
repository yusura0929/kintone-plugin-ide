// 新しいプラグインのひな形。名前・テンプレート・設定画面・モバイルを選んで作る
import { settingsTs, configTs, configCss, configHtml, applyConfigToManifest, SCHEMA_PATH } from './configgen.js';

export const TEMPLATES = [
  { id: 'ts', name: 'TypeScript', desc: 'いちばん素直な形。DOM を直接さわる' },
  { id: 'svelte', name: 'Svelte 5', desc: 'ヘッダーに Svelte のコンポーネントを出す' },
  { id: 'vue', name: 'Vue 3', desc: 'ヘッダーに Vue のコンポーネントを出す(script setup)' },
  { id: 'js', name: 'JavaScript', desc: '型なし。ビルドは同じ' },
];

const slug = (s) => (s || 'plugin').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plugin';
const json = (o) => JSON.stringify(o, null, 2) + '\n';

export function newProject(o) {
  const ext = o.template === 'js' ? 'js' : 'ts';
  const nameJa = o.nameJa || o.nameEn || '新しいプラグイン';
  const nameEn = o.nameEn || nameJa; // 英語名が無ければ日本語のまま(kintone はどの言語でも表示できる)
  const schema = { items: [{ key: 'message', label: '表示する文言', type: 'text', default: 'こんにちは', required: true, help: 'ヘッダーに出す文' }] };
  const files = {};

  const manifest = {
    manifest_version: 1, version: '0.1.0', type: 'APP',
    name: { ja: nameJa, en: nameEn },
    description: { ja: o.descJa || nameJa, en: o.descEn || nameEn },
    icon: 'image/icon.png',
    desktop: { js: ['js/desktop.js'], css: ['css/desktop.css'] },
  };
  if (o.mobile) manifest.mobile = { js: ['js/mobile.js'], css: [] };
  if (o.config) applyConfigToManifest(manifest, schema);
  files['manifest.json'] = json(manifest);

  const deps = {};
  if (o.template === 'svelte') deps.svelte = '^5.0.0';
  if (o.template === 'vue') deps.vue = '^3.5.0';
  files['package.json'] = json({ name: slug(nameEn), version: '0.1.0', private: true, dependencies: deps });

  const settingsImport = o.config ? "import { loadSettings } from './settings';\n" : '';
  const settingsLine = o.config ? 'const settings = loadSettings(kintone.$PLUGIN_ID);\n' : '';
  const message = o.config ? 'settings.message' : `'${nameJa} が動いています'`;

  if (o.template === 'svelte') {
    files['src/App.svelte'] = `<script lang="ts">\n  let { message }: { message: string } = $props();\n  let count = $state(0);\n</script>\n\n<button class="hello" onclick={() => count++}>{message}(押した回数: {count})</button>\n\n<style>\n  .hello { padding: 4px 12px; border-radius: 6px; border: 0; background: #3498db; color: #fff; font-weight: bold; cursor: pointer; }\n</style>\n`;
    files[`src/desktop.${ext}`] = `import { mount } from 'svelte';\nimport App from './App.svelte';\n${settingsImport}\n${settingsLine}\nkintone.events.on('app.record.index.show', (event) => {\n  const space = kintone.app.getHeaderMenuSpaceElement();\n  if (space && !space.dataset.mounted) {\n    space.dataset.mounted = '1';\n    mount(App, { target: space, props: { message: ${message} } });\n  }\n  return event;\n});\n`;
  } else if (o.template === 'vue') {
    files['src/App.vue'] = `<script setup lang="ts">\nimport { ref } from 'vue';\ndefineProps<{ message: string }>();\nconst count = ref(0);\n</script>\n\n<template>\n  <button class="hello" @click="count++">{{ message }}(押した回数: {{ count }})</button>\n</template>\n\n<style scoped>\n.hello { padding: 4px 12px; border-radius: 6px; border: 0; background: #42b883; color: #fff; font-weight: bold; cursor: pointer; }\n</style>\n`;
    files[`src/desktop.${ext}`] = `import { createApp } from 'vue';\nimport App from './App.vue';\n${settingsImport}\n${settingsLine}\nkintone.events.on('app.record.index.show', (event) => {\n  const space = kintone.app.getHeaderMenuSpaceElement();\n  if (space && !space.dataset.mounted) {\n    space.dataset.mounted = '1';\n    createApp(App, { message: ${message} }).mount(space);\n  }\n  return event;\n});\n`;
  } else {
    files[`src/desktop.${ext}`] = `${settingsImport}\n${settingsLine}\nkintone.events.on('app.record.index.show', (event) => {\n  const space = kintone.app.getHeaderMenuSpaceElement();\n  if (space && !space.querySelector('.hello')) {\n    const el = document.createElement('span');\n    el.className = 'hello';\n    el.textContent = ${message};\n    space.append(el);\n  }\n  return event;\n});\n`;
  }
  files['src/desktop.css'] = `.hello {\n  display: inline-block;\n  padding: 4px 12px;\n  border-radius: 6px;\n  background: #3498db;\n  color: #fff;\n  font-weight: bold;\n}\n`;
  if (o.mobile) {
    files[`src/mobile.${ext}`] = `${settingsImport}\n${settingsLine}\nkintone.events.on('mobile.app.record.index.show', (event) => {\n  const space = kintone.mobile.app.getHeaderSpaceElement();\n  if (space && !space.querySelector('.hello')) {\n    const el = document.createElement('div');\n    el.className = 'hello';\n    el.textContent = ${message};\n    space.append(el);\n  }\n  return event;\n});\n`;
  }
  if (o.config) {
    files[SCHEMA_PATH] = json(schema);
    files['src/settings.ts'] = settingsTs(schema);
    files['src/config.ts'] = configTs(schema);
    files['src/config.css'] = configCss();
    files['html/config.html'] = configHtml();
  }
  return files;
}
