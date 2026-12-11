// Builds dist/ (load it in brave://extensions with "Load unpacked").
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
rmSync(root + 'dist', { recursive: true, force: true });
mkdirSync(root + 'dist', { recursive: true });
const common = { bundle: true, format: 'iife', target: ['chrome111'], legalComments: 'none', logLevel: 'warning' };
await build({ ...common, entryPoints: [root + 'src/content/early.js'], outfile: root + 'dist/early.js' });
await build({ ...common, entryPoints: [root + 'src/page/main.js'], outfile: root + 'dist/page.js' });
await build({ ...common, entryPoints: [root + 'src/background.js'], outfile: root + 'dist/background.js' });
await build({ ...common, entryPoints: [root + 'src/aifilter/content.js'], outfile: root + 'dist/aifilter.js' });
await build({ ...common, entryPoints: [root + 'src/sponsor/content.js'], outfile: root + 'dist/sponsor.js' });
await build({ ...common, entryPoints: [root + 'src/audio/engine.js'], outfile: root + 'dist/audio.js' });
// their settings pages (shown inside the extension's settings page)
mkdirSync(root + 'dist/options', { recursive: true });
await build({ ...common, entryPoints: [root + 'src/aifilter/options-embed.js'], outfile: root + 'dist/options/aifilter.js' });
await build({ ...common, entryPoints: [root + 'src/sponsor/options-page.js'], outfile: root + 'dist/options/sponsor.js' });
writeFileSync(root + 'dist/options/aifilter.css', readFileSync(root + 'src/aifilter/core/options/options.css', 'utf8') + readFileSync(root + 'src/aifilter/embed.css', 'utf8'));
writeFileSync(root + 'dist/options/aifilter.html', readFileSync(root + 'src/aifilter/core/options/options.html', 'utf8').replace('options.css', 'aifilter.css').replace('options.js', 'aifilter.js'));
cpSync(root + 'src/sponsor/options.css', root + 'dist/options/sponsor.css');
await build({ ...common, entryPoints: [root + 'src/options/index.js'], outfile: root + 'dist/options/index.js' });
cpSync(root + 'src/options/index.html', root + 'dist/options/index.html');
cpSync(root + 'src/options/index.css', root + 'dist/options/index.css');
writeFileSync(root + 'dist/options/sponsor.html', readFileSync(root + 'src/sponsor/options.html', 'utf8').replace('options.css', 'sponsor.css').replace('options.js', 'sponsor.js'));
const css = ['layout.css', 'features.css', 'ported.css'].map((f) => readFileSync(root + 'src/styles/' + f, 'utf8'))
  .concat([readFileSync(root + 'src/aifilter/core/filter.css', 'utf8'), readFileSync(root + 'src/sponsor/skip.css', 'utf8')]).join('\n');
writeFileSync(root + 'dist/styles.css', css);
cpSync(root + 'manifest.json', root + 'dist/manifest.json');
cpSync(root + 'LICENSE-ImprovedTube', root + 'dist/LICENSE-ImprovedTube');
mkdirSync(root + 'dist/icons', { recursive: true });
for (const s of [16, 32, 48, 128]) cpSync(root + `src/icons/icon${s}.png`, root + `dist/icons/icon${s}.png`);
for (const s of [16, 32]) cpSync(root + `src/icons/toolbar${s}.png`, root + `dist/icons/toolbar${s}.png`); // toolbar: no tile, fills the icon
console.log('built dist/');
