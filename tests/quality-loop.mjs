import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const out = await build({ stdin: { contents: "import { setQuality } from '/home/claude/newext/src/page/player.js'; window.setQuality = setQuality;", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
await pg.setContent('<html><body><div id="p"></div></body></html>'); await pg.addScriptTag({ content: out.outputFiles[0].text });
const r = await pg.evaluate(() => {
  let calls = 0;
  const p = document.getElementById('p');
  // YouTube picks 720p whatever we ask for, so it never reports the requested quality back (the loop case)
  p.getAvailableQualityLevels = () => ['hd1080', 'hd720', 'large'];
  p.getPlaybackQuality = () => 'hd720';
  p.setPlaybackQualityRange = () => {}; p.setPlaybackQuality = () => { calls++; };
  for (let i = 0; i < 30; i++) { delete p.dataset.itQuality; window.setQuality(p, 'hd1080'); }
  const sameQualityCalls = calls;
  window.setQuality(p, 'large');
  return [sameQualityCalls, calls];
});
console.log('30 repeated requests for the same quality ->', r[0], 'restart (want 1); a different quality still goes through ->', r[1], '(want 2)');
await b.close();
