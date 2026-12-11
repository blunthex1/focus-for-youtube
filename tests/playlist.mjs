// Reverse playlist: button, remembered state, order 4->3->2->1 with stale end-of-video signals (item 12),
// stop at the first entry, back to the top (item 13), and the page can only save the button state.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
const WEBM = readFileSync('/tmp/test120.webm');
let pass = 0, fail = 0;
const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const ids = ['aaa', 'bbb', 'ccc', 'ddd', 'eee'];
const PAGE = `<html><body style="margin:0"><ytd-app><div style="height:700px">player</div>
<div class="html5-video-player"><video class="html5-main-video" muted></video></div>
<ytd-playlist-panel-renderer><div id="playlist-action-menu"></div><div id="items" style="max-height:120px;overflow:auto">${ids.map((v, i) => `<ytd-playlist-panel-video-renderer${v === 'ddd' ? ' selected' : ''}><a id="wc-endpoint" href="/watch?v=${v}&list=PL1&index=${i + 1}">Video ${i + 1}</a></ytd-playlist-panel-video-renderer>`).join('')}</div></ytd-playlist-panel-renderer>
<div style="height:3000px">comments</div></ytd-app>
<script>
document.querySelector('ytd-playlist-panel-renderer').data = { contents: ${JSON.stringify(ids.map((v, i) => ({ playlistPanelVideoRenderer: { videoId: v, navigationEndpoint: { watchEndpoint: { index: i } } } })))} };
window.log = [];
document.querySelectorAll('a#wc-endpoint').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); log.push(a.textContent); history.pushState({}, '', a.getAttribute('href'));
  document.querySelectorAll('ytd-playlist-panel-video-renderer').forEach((r) => r.toggleAttribute('selected', r.contains(a))); }));
const v = document.querySelector('video'); fetch('/v.webm').then((r) => r.blob()).then((b) => { v.src = URL.createObjectURL(b); window.ready = true; });
window.setT = (t) => new Promise((res) => { v.currentTime = t; v.addEventListener('seeked', () => res(), { once: true }); });
</script></body></html>`;

const ctx = await chromium.launchPersistentContext('/tmp/plr' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 800));
await sw.evaluate((s) => chrome.storage.local.set(s), SAMPLE);
await ctx.route('https://www.youtube.com/v.webm', (r) => r.fulfill({ contentType: 'video/webm', body: WEBM }));
await ctx.route(/youtube\.com\/(?!v\.webm)/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('https://www.youtube.com/watch?v=ddd&list=PL1&index=4'); await p.waitForFunction(() => window.ready && document.querySelector('video').duration > 0);
await p.waitForTimeout(800);

ok('Reverse button added to the playlist panel', await p.locator('#it-reverse-playlist').count() === 1);
ok('not reversed until the button is pressed', !(await p.evaluate(() => document.documentElement.hasAttribute('it-playlist-reversed'))));
await p.click('#it-reverse-playlist'); await p.waitForTimeout(400);
const saved = await sw.evaluate(() => chrome.storage.local.get('playlist_reversed_active').then((d) => d.playlist_reversed_active));
ok('pressing it reverses the panel and remembers the choice', await p.evaluate(() => document.documentElement.hasAttribute('it-playlist-reversed')) && saved === true, 'saved=' + saved);
const order = await p.evaluate(() => [...document.querySelectorAll('ytd-playlist-panel-video-renderer')].map((e) => [e.getBoundingClientRect().top, e.textContent.trim()]).sort((a, b) => a[0] - b[0]).map((x) => x[1].replace('Video ', '')).join(''));
ok('panel shown 5,4,3,2,1', order === '54321', order);

await p.evaluate(() => scrollTo(0, 1500));
for (let n = 0; n < 5; n++) {
  for (const t of [1, 30, 99, 119.5]) await p.evaluate((t) => setT(t), t);   // the video plays to its end
  for (let i = 0; i < 3; i++) await p.evaluate(() => setT(119.8));          // stale end-of-video signals right after switching
  await p.evaluate(() => document.querySelector('video').dispatchEvent(new Event('ended')));
  await p.waitForTimeout(150);
}
const log = await p.evaluate(() => log.join(' -> '));
ok('plays 3 -> 2 -> 1 with no skips or repeats, then stops', log === 'Video 3 -> Video 2 -> Video 1', log);
ok('page back at the top after switching', (await p.evaluate(() => scrollY)) === 0);

// the page may save ONLY the button state
await p.evaluate(() => document.dispatchEvent(new CustomEvent('it-set', { detail: JSON.stringify({ key: 'forced_theater_mode', value: false }) })));
await p.waitForTimeout(300);
ok('page cannot change other settings', (await sw.evaluate(() => chrome.storage.local.get('forced_theater_mode').then((d) => d.forced_theater_mode))) === true);
ok('no errors', !errors.length, errors.join(' | '));
await ctx.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
