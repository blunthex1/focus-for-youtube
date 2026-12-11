// A skip segment that runs to the end of the video must not make the video restart and loop.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const code = fs.readFileSync('/home/claude/newext/dist/sponsor.js', 'utf8');
let bad = 0;
const ok = (n, c, d = '') => { console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${d}`); if (!c) bad++; };

async function run(segEnd, label) {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<div id="movie_player" class="html5-video-player"><video class="html5-main-video"></video></div>' }));
  await p.addInitScript((segEnd) => {
    const cb = [];
    window.chrome = { storage: { local: { get: async () => ({}), set: async () => {} }, onChanged: { addListener() {} } },
      runtime: { sendMessage: async () => ({ ok: true, data: [{ videoID: 'abc', segments: [{ category: 'sponsor', actionType: 'skip', segment: [90, segEnd], UUID: 'u2', videoDuration: 100 }] }] }) } };
  }, segEnd);
  await p.goto('https://www.youtube.com/watch?v=abc');
  await p.evaluate(() => {
    const v = document.querySelector('video'); let t = 89, ended = false; window.__sets = [];
    Object.defineProperty(v, 'duration', { get: () => 100 });
    Object.defineProperty(v, 'ended', { get: () => ended });
    Object.defineProperty(v, 'currentTime', { get: () => t, set: (x) => { window.__sets.push(x); t = Math.min(x, 100); ended = t >= 100; setTimeout(() => v.dispatchEvent(new Event('seeked', { bubbles: true })), 0); setTimeout(() => v.dispatchEvent(new Event('timeupdate', { bubbles: true })), 5); } });
  });
  await p.addScriptTag({ content: code });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 90.5; }); // play into the segment
  await p.waitForTimeout(800);
  const sets = await p.evaluate(() => window.__sets);
  const ended = await p.evaluate(() => document.querySelector('video').ended);
  ok(`${label}: skip seeks once, then stops`, sets.length === 2 && sets[1] >= 100, JSON.stringify(sets));
  ok(`${label}: video is left ended`, ended === true || segEnd < 100);
  await b.close();
}
await run(100, 'segment to the end');
await run(100.6, 'segment past the end');
if (bad) { console.log(`${bad} FAILED`); process.exit(1); } console.log('ALL PASS');
