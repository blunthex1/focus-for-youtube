// (mousetrace)  with "controls_trace" on, each time the player loses ytp-autohide a line is saved saying whether a real input came just before
// and what happened in the 2 s before; with it off nothing is recorded; no address/title is kept; the Tools tab shows it.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/ct' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1000, height: 600 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 700));
const extId = new URL(sw.url()).host;
const page = `<html><body style="margin:0"><ytd-app><div id="movie_player" class="html5-video-player ytp-autohide" style="width:800px;height:400px"><video class="html5-main-video" style="width:100%;height:100%"></video><div class="ytp-chapter-title-content">Secret chapter title</div></div></ytd-app></body></html>`;
await ctx.route('https://www.youtube.com/watch**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
let bad = 0; const check = (ok, msg) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', msg); };
const get = () => sw.evaluate(() => chrome.storage.local.get('focusControlsTrace').then((r) => r.focusControlsTrace || null));

await sw.evaluate(() => chrome.storage.local.clear().then(() => chrome.storage.local.set({ controls_trace: true })));
const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(1500);
await p.evaluate(() => { function fromYouTube() { document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })); } window.fromYouTube = fromYouTube; });
await p.evaluate(() => document.getElementById('movie_player').classList.add('ytp-autohide'));
await p.waitForTimeout(300);
await p.evaluate(() => { document.getElementById('movie_player').classList.add('ad-showing'); window.fromYouTube(); });
await p.waitForTimeout(100);
for (let i = 0; i < 4; i++) { await p.evaluate(() => document.getElementById('movie_player').classList.remove('ytp-autohide')); await p.waitForTimeout(40); await p.evaluate(() => document.getElementById('movie_player').classList.add('ytp-autohide')); await p.waitForTimeout(40); }
await p.evaluate(() => document.getElementById('movie_player').classList.remove('ytp-autohide'));
await p.waitForTimeout(1200);


const t = await sw.evaluate(() => chrome.storage.local.get('focusControlsTrace').then((r) => r.focusControlsTrace || null));
check(t && t.rows.length === 1, 'one line recorded');
check(t && /script sent mousemove - page code \(YouTube\)/.test(t.rows[0]) && /fromYouTube/.test(t.rows[0]), 'names the script mouse move and the page function: ' + (t && t.rows[0].slice(-260)));
check(t && /AD SHOWING, ad started/.test(t.rows[0]), 'row says an ad is showing');
check(t && /fromYouTube in <anonymous>:\d+:\d+/.test(t.rows[0]), 'raw frame with line and column');
check(t && /x\d+ within 0\.6 s/.test(t.rows[0]), 'repeated pop-ups merged into one line');
check(!t || t.rows.length === 1, 'still one line');
check(t && !/watch\?v=|https?:/.test(JSON.stringify(t)), 'no address in the log');
await sw.evaluate(() => chrome.storage.local.set({ controls_trace: false }));
await ctx.close(); process.exit(bad ? 1 : 0);
