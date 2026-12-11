// The cover also hides a player YouTube draws outside ytd-watch-flexy on a first load (seen in the size log).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/fcv' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 700));
await sw.evaluate(() => chrome.storage.local.clear().then(() => chrome.storage.local.set({ forced_theater_mode: true, player_size: 'fit_to_window', header_position: 'hidden_on_video_page' })));
const page = `<html><body style="margin:0;background:#111"><ytd-app><ytd-page-manager id="pm"><div id="movie_player" class="html5-video-player" style="width:100%;height:500px;background:#333"><video class="html5-main-video"></video></div></ytd-page-manager></ytd-app>
<script>setTimeout(()=>{const pm=document.getElementById('pm');const f=document.createElement('ytd-watch-flexy');f.setAttribute('theater','');f.setAttribute('full-bleed-player','');f.style.display='block';f.innerHTML='<div id="full-bleed-container" style="height:720px"><ytd-player><div id="container"></div></ytd-player></div>';pm.appendChild(f);f.querySelector('#container').appendChild(document.getElementById('movie_player'));},1500);</script></body></html>`;
await ctx.route('https://www.youtube.com/watch**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
let bad = 0; const check = (ok, msg) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', msg); };
const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc');
await p.waitForTimeout(700);
const early = await p.evaluate(() => getComputedStyle(document.getElementById('movie_player')).visibility);
check(early === 'hidden', 'early player (outside the watch page) is hidden while the cover is up: ' + early);
await p.waitForTimeout(6000);
const late = await p.evaluate(() => ({ v: getComputedStyle(document.getElementById('movie_player')).visibility, gate: document.documentElement.hasAttribute('it-layout-settling'), h: Math.round(document.getElementById('movie_player').getBoundingClientRect().height) }));
check(late.v === 'visible' && !late.gate && late.h >= 719, 'after the layout settles the player is shown at full height: ' + JSON.stringify(late));
await ctx.close(); process.exit(bad ? 1 : 0);
