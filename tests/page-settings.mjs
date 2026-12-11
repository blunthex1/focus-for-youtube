// Privacy: YouTube's own scripts can read the 'it-settings' event, so only the settings the page script uses are in it.  with "controls_trace" on, each time the player loses ytp-autohide a line is saved saying whether a real input came just before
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

await sw.evaluate(() => chrome.storage.local.clear().then(() => chrome.storage.local.set({ theme: 'dark', hide_members_only: true, audio_boost: 6, player_size: 'fit_to_window', forced_theater_mode: true, up_next_autoplay: false })));
const p = await ctx.newPage();
await p.addInitScript(() => { window.__sets = []; document.addEventListener('it-settings', (e) => window.__sets.push(JSON.parse(e.detail))); });
await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(2000);
const sets = await p.evaluate(() => window.__sets);
const last = sets[sets.length - 1] || {};
check(sets.length > 0, 'the page script got the settings');
check(last.player_size === 'fit_to_window' && last.forced_theater_mode === true && last.up_next_autoplay === false, 'the settings it needs are there', JSON.stringify(last).slice(0, 120));
check(!('theme' in last) && !('hide_members_only' in last) && !('audio_boost' in last), 'settings it does not use are not handed over');
check(Object.keys(last).length <= 19, 'at most the 19 settings it uses', String(Object.keys(last).length));
await ctx.close(); process.exit(bad ? 1 : 0);
