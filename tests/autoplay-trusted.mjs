// Force autoplay off: a made-up click or key press from the page (YouTube's own scripts can send them) must not count as you starting the video; a real one does.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import { readFileSync } from 'node:fs';
const out = await build({ stdin: { contents: "import { autoplaySettings } from '/home/claude/newext/src/page/autoplay.js'; window.A = autoplaySettings;", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const b = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, x); };
const media = readFileSync('/tmp/quiet.webm');
async function run(real) {
  const pg = await b.newPage();
  await pg.route('https://www.youtube.com/**', (r) => r.request().url().endsWith('/m.webm') ? r.fulfill({ contentType: 'video/webm', body: media }) : r.fulfill({ contentType: 'text/html', body: '<html><body><div id="movie_player" class="html5-video-player"><video id="v" muted></video></div></body></html>' }));
  await pg.goto('https://www.youtube.com/watch?v=abc');
  await pg.addScriptTag({ content: out.outputFiles[0].text });
  await pg.evaluate(() => { window.A({ player_autoplay_disable: true }); document.getElementById('movie_player').pauseVideo = () => document.getElementById('v').pause(); });
  if (real) await pg.keyboard.press('a'); else await pg.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })));
  await pg.evaluate(() => { const v = document.getElementById('v'); v.src = '/m.webm'; return v.play().catch(() => {}); });
  await pg.waitForTimeout(800);
  const paused = await pg.evaluate(() => document.getElementById('v').paused);
  await pg.close(); return paused;
}
check('made-up key press: the video is still held (paused)', (await run(false)) === true);
check('real key press: the video plays', (await run(true)) === false);
await b.close(); process.exit(bad ? 1 : 0);
