// Slow first load: YouTube only switches to theater after ~4.8 s (seen in a size log). The cover must stay up until then.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/fst' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 700));
await sw.evaluate(() => chrome.storage.local.clear().then(() => chrome.storage.local.set({ forced_theater_mode: true, player_size: 'fit_to_window' })));
const page = `<html><body style="margin:0;background:#111"><ytd-app><ytd-watch-flexy default-layout style="display:block"><div id="full-bleed-container" style="height:0"><ytd-player><div id="container"><div id="movie_player" class="html5-video-player"><video class="html5-main-video" style="width:300px;height:300px"></video></div></div></ytd-player></div></ytd-watch-flexy></ytd-app>
<script>setTimeout(()=>{const f=document.querySelector('ytd-watch-flexy');f.setAttribute('theater','');f.setAttribute('full-bleed-player','');document.getElementById('full-bleed-container').style.height='720px';},4800);</script></body></html>`;
await ctx.route('https://www.youtube.com/watch**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
let bad = 0; const check = (ok, msg) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', msg); };
const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc');
await p.waitForTimeout(3800);
const mid = await p.evaluate(() => ({ gate: document.documentElement.hasAttribute('it-layout-settling'), v: getComputedStyle(document.querySelector('ytd-watch-flexy')).visibility }));
check(mid.gate && mid.v === 'hidden', 'at 3.8 s (not in theater yet) the page is still covered: ' + JSON.stringify(mid));
await p.waitForTimeout(3500);
const end = await p.evaluate(() => ({ gate: document.documentElement.hasAttribute('it-layout-settling'), th: document.querySelector('ytd-watch-flexy').hasAttribute('theater'), h: Math.round(document.querySelector('video').getBoundingClientRect().height), why: document.documentElement.getAttribute('it-gate-why') }));
check(!end.gate && end.th && end.h >= 719 && end.why === 'still', 'after theater the cover lifts and the video is full height: ' + JSON.stringify(end));
await ctx.close(); process.exit(bad ? 1 : 0);
