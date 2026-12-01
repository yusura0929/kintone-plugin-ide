// 空のレコードを開いた時に置く、最小限のファイル(中身はほぼ空)
import { DEFAULT_CUSTOMIZE, CUSTOMIZE_JSON } from '../build/build.js';

const json = (o) => JSON.stringify(o, null, 2) + '\n';
const DESKTOP = `kintone.events.on('app.record.index.show', (event) => {
  return event;
});
`;

export function scaffold(kind, name) {
  const files = { 'package.json': json({ private: true, dependencies: {} }), 'src/desktop.ts': DESKTOP };
  if (kind === 'customize') {
    files[CUSTOMIZE_JSON] = json(DEFAULT_CUSTOMIZE);
    return files;
  }
  files['manifest.json'] = json({
    manifest_version: 1, version: '0.1.0', type: 'APP',
    name: { ja: name, en: name }, description: { ja: name, en: name },
    icon: 'image/icon.png',
    desktop: { js: ['js/desktop.js'], css: [] },
  });
  return files;
}
