// Seeking back by hand into a skipped part plays it (setting on) or skips it again (setting off).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const code = fs.readFileSync('/home/claude/newext/dist/sponsor.js', 'utf8');
let bad = 0;
const ok = (n, c, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${d}`); if (!c) bad++; };

async function run(seekBack) {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<div id="movie_player" class="html5-video-player"><video class="html5-main-video"></video></div>' }));
  await p.addInitScript((seekBack) => {
    window.chrome = { storage: { local: { get: async () => ({ sponsorSkipSettings: { seekBack } }), set: async () => {} }, onChanged: { addListener() {} } },
      runtime: { sendMessage: async () => ({ ok: true, data: [{ videoID: 'abc', segments: [{ category: 'sponsor', actionType: 'skip', segment: [30, 40], UUID: 'u1', videoDuration: 100 }] }] }) } };
  }, seekBack);
  await p.goto('https://www.youtube.com/watch?v=abc');
  await p.evaluate(() => {
    const v = document.querySelector('video'); let t = 10; window.__sets = [];
    Object.defineProperty(v, 'duration', { get: () => 100 });
    Object.defineProperty(v, 'seeking', { get: () => false });
    Object.defineProperty(v, 'currentTime', { get: () => t, set: (x) => { window.__sets.push(x); t = x; v.dispatchEvent(new Event('seeking', { bubbles: true })); setTimeout(() => v.dispatchEvent(new Event('timeupdate', { bubbles: true })), 3); setTimeout(() => v.dispatchEvent(new Event('seeked', { bubbles: true })), 6); } });
    window.play = (x) => { t = x; v.dispatchEvent(new Event('timeupdate', { bubbles: true })); };
  });
  await p.addScriptTag({ content: code });
  await p.waitForTimeout(500);
  await p.evaluate(() => window.play(29)); await p.waitForTimeout(100);
  await p.evaluate(() => window.play(31)); await p.waitForTimeout(300); // plays into the segment: skipped to 40
  const first = await p.evaluate(() => window.__sets.slice());
  ok(`(seekBack=${seekBack}) first pass is skipped`, first.length === 1 && first[0] === 40, JSON.stringify(first));
  await p.evaluate(() => { window.__sets.length = 0; document.querySelector('video').currentTime = 35; });
  await p.waitForTimeout(400);
  const sets = await p.evaluate(() => window.__sets);
  if (seekBack) ok('seeking back into it plays it (no second skip)', sets.length === 1 && sets[0] === 35, JSON.stringify(sets));
  else ok('setting off: seeking back skips it again', sets.length === 2 && sets[1] === 40, JSON.stringify(sets));
  await b.close();
}
await run(true);
await run(false);
if (bad) { console.log(`${bad} FAILED`); process.exit(1); } console.log('ALL PASS');
