// Checks for the 0.1.4 fixes: Sponsor Skip marks drawn above YouTube's progress-bar layers (real pixel colour read
// from the screen), and autoplay-off pausing through YouTube's player with the thumbnail kept visible.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
const WEBM = readFileSync('/tmp/test120.webm');
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const VID = 'dQw4w9WgXcQ';
const ctx = await chromium.launchPersistentContext('/tmp/f14' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1000, height: 600 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required', '--blink-settings=forceDarkModeEnabled=true'] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 800));
await sw.evaluate((s) => chrome.storage.local.set(s), { ...SAMPLE, player_autoplay_disable: true });
// stand in for SponsorBlock in the background: a self-promotion segment at 40-60 s of a 120 s video
await sw.evaluate(() => { self.fetch = async () => new Response(JSON.stringify([{ videoID: 'dQw4w9WgXcQ', segments: [{ segment: [40, 60], category: 'selfpromo', actionType: 'skip', UUID: 'sp1' }] }]), { status: 200 }); });
const PAGE = `<html><body style="margin:0;background:#000"><ytd-app><div id="movie_player" class="html5-video-player" style="position:relative;width:1000px;height:560px">
<div class="ytp-cued-thumbnail-overlay" style="position:absolute;inset:0;display:none;background:rgb(200,50,50)"></div>
<video class="html5-main-video" muted style="width:100%;height:500px"></video>
<div class="ytp-progress-bar-container" style="position:absolute;left:0;right:0;bottom:20px;height:10px">
  <div class="ytp-progress-bar" style="position:absolute;left:10px;right:10px;top:2px;height:6px;background:#03a9f4">
    <div class="youtube-layer" style="position:absolute;left:0;right:0;top:0;bottom:0;background:rgba(0,0,0,.82);z-index:999"></div>
  </div></div></div></ytd-app>
<script>
window.pauses = 0; const P = document.getElementById('movie_player'), v = document.querySelector('video');
P.pauseVideo = () => { pauses++; v.pause(); };
// like YouTube: starting playback hides the thumbnail cover
v.addEventListener('play', () => { document.querySelector('.ytp-cued-thumbnail-overlay').style.display = 'none'; });
fetch('/v.webm').then((r) => r.blob()).then((b) => { v.src = URL.createObjectURL(b); window.ready = true; });
</script></body></html>`;
await ctx.route('https://www.youtube.com/v.webm', (r) => r.fulfill({ contentType: 'video/webm', body: WEBM }));
await ctx.route(/youtube\.com\/(?!v\.webm)/, (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto(`https://www.youtube.com/watch?v=${VID}`); await p.waitForFunction(() => window.ready && document.querySelector('video').duration > 0);
await p.evaluate(() => document.querySelector('video').dispatchEvent(new Event('loadedmetadata'))); await p.waitForTimeout(7000); /* the cover (up to 6 s on a first load) comes off first */

// 1. the yellow self-promotion mark, read from the screen (the bar is under a dark YouTube-like layer)
const box = await p.evaluate(() => { const b = document.querySelector('.ytp-progress-bar').getBoundingClientRect(); return { x: b.left + b.width * (50 / 120), y: b.top + b.height / 2 }; });
const png = await p.screenshot({ clip: { x: Math.round(box.x), y: Math.round(box.y), width: 1, height: 1 } });
const { default: zlib } = await import('node:zlib');
// read the single pixel from the PNG (filter byte + RGB(A))
const idat = []; let off = 8; while (off < png.length) { const len = png.readUInt32BE(off); const type = png.toString('ascii', off + 4, off + 8); if (type === 'IDAT') idat.push(png.subarray(off + 8, off + 8 + len)); off += 12 + len; }
const raw = zlib.inflateSync(Buffer.concat(idat)); const rgb = [raw[1], raw[2], raw[3]];
ok('[auto dark mode ON] self-promotion mark shows bright yellow on screen', rgb[0] > 230 && rgb[1] > 230 && rgb[2] < 40, `rgb(${rgb.join(', ')})`);
const outside = await p.evaluate(() => !!document.querySelector('.ytp-progress-bar > .sps-markers'));
ok('marks are drawn as their own layer over the bar (colours verified by pixel)', outside);

// 2. autoplay off through YouTube's player, thumbnail kept visible
const held = await p.evaluate(async () => { const v = document.querySelector('video'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300));
  return { paused: v.paused, viaPlayer: pauses > 0, thumbnail: getComputedStyle(document.querySelector('.ytp-cued-thumbnail-overlay')).display !== 'none' }; });
ok('video that starts by itself is paused through YouTube\'s player (pauseVideo)', held.paused && held.viaPlayer, JSON.stringify(held));
ok('thumbnail stays visible instead of a black player', held.thumbnail);
await p.mouse.click(5, 5);
const played = await p.evaluate(async () => { const v = document.querySelector('video'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300));
  return { playing: !v.paused, thumbnailGone: getComputedStyle(document.querySelector('.ytp-cued-thumbnail-overlay')).display === 'none' }; });
ok('pressing play plays it, and the thumbnail goes away', played.playing && played.thumbnailGone, JSON.stringify(played));
ok('no errors', !errors.length, errors.join(' | '));
await ctx.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
