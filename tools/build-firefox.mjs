// Builds dist-firefox/ from the already-built dist/ (run tools/build.mjs first).
// Firefox 128+ supports "world": "MAIN" content scripts the same way Chrome does, so page.js needs no changes —
// only the manifest differs: background as a script (event page) instead of a service_worker, Firefox's own
// browser_specific_settings add-on ID, and a minimum version instead of minimum_chrome_version.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
if (!existsSync(root + 'dist/manifest.json')) {
  console.error('dist/ not found — run `node tools/build.mjs` first.');
  process.exit(1);
}

rmSync(root + 'dist-firefox', { recursive: true, force: true });
cpSync(root + 'dist', root + 'dist-firefox', { recursive: true });

const manifest = JSON.parse(readFileSync(root + 'dist-firefox/manifest.json', 'utf8'));
delete manifest.minimum_chrome_version;
manifest.background = { scripts: [manifest.background.service_worker] };
manifest.browser_specific_settings = {
  gecko: { id: 'focus-for-youtube@local', strict_min_version: '128.0' },
};
writeFileSync(root + 'dist-firefox/manifest.json', JSON.stringify(manifest, null, 2));

console.log('built dist-firefox/ (version ' + manifest.version + ')');
