// Checks for the 0.1.3 fixes: Reverse button in the Repeat/Shuffle row, fixed-size popup, solid Sponsor Skip marks,
// and "Don't autoplay videos when opened".
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
const WEBM = readFileSync('/tmp/test120.webm');
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const ctx = await chromium.launchPersistentContext('/tmp/f13' + Date.now(), { headless: true, channel: 'chromium', colorScheme: 'dark', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker'); const id = sw.url().split('/')[2];
await new Promise((r) => setTimeout(r, 800));
await sw.evaluate((s) => chrome.storage.local.set(s), { ...SAMPLE, player_autoplay_disable: true });
const PANEL = `<ytd-playlist-panel-renderer style="display:block;width:400px"><div id="playlist-action-menu"><ytd-menu-renderer style="display:flex"><div id="top-level-buttons-computed" style="display:flex;align-items:center">
<ytd-playlist-loop-button-renderer style="display:inline-block;width:40px;height:40px">L</ytd-playlist-loop-button-renderer><ytd-toggle-button-renderer style="display:inline-block;width:40px;height:40px">S</ytd-toggle-button-renderer></div></ytd-menu-renderer></div><div id="items"></div></ytd-playlist-panel-renderer>`;
const page = (body) => `<html><body><ytd-app>${body}</ytd-app><script>const v=document.querySelector('video'); if(v) fetch('/v.webm').then(r=>r.blob()).then(b=>{ v.src=URL.createObjectURL(b); window.ready=true; });</script></body></html>`;
await ctx.route('https://www.youtube.com/v.webm', (r) => r.fulfill({ contentType: 'video/webm', body: WEBM }));
await ctx.route(/youtube\.com\/(?!v\.webm)/, (r) => { const u = new URL(r.request().url()); const inList = u.searchParams.has('list');
  r.fulfill({ contentType: 'text/html', body: u.pathname === '/watch' ? page(`<div id="movie_player" class="html5-video-player"><video class="html5-main-video" muted></video></div>${inList ? PANEL : ''}`) : page('<a id="thumb" href="/watch?v=x">thumbnail</a>') }); });

// 1. Reverse button in the Repeat/Shuffle row
let p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('https://www.youtube.com/watch?v=x&list=PL1'); await p.waitForTimeout(1500);
const pos = await p.evaluate(() => { const b = document.getElementById('it-reverse-playlist'); const s = document.querySelector('ytd-toggle-button-renderer'); if (!b) return null;
  const br = b.getBoundingClientRect(), sr = s.getBoundingClientRect(); return { sameRow: b.parentElement === s.parentElement, rightAfterShuffle: b.previousElementSibling === s, sameLine: Math.abs((br.top + br.height / 2) - (sr.top + sr.height / 2)) < 4 }; });
ok('Reverse button sits right after Shuffle, on the same line', pos && pos.sameRow && pos.rightAfterShuffle && pos.sameLine, JSON.stringify(pos));
// playlist videos still autoplay
await p.waitForFunction(() => window.ready);
const listPlay = await p.evaluate(async () => { const v = document.querySelector('video'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300)); return v.paused ? 'stopped' : 'playing'; });
ok('in a playlist, videos still play by themselves', listPlay === 'playing', listPlay);

// 4. autoplay off: open a video from a thumbnail (a click on ANOTHER page), video tries to start by itself
await p.goto('https://www.youtube.com/'); await p.waitForTimeout(500);
await p.click('#thumb'); await p.waitForURL(/watch/); await p.waitForFunction(() => window.ready);
const self = await p.evaluate(async () => { const v = document.querySelector('video'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300)); return v.paused ? 'stopped' : 'playing'; });
ok('opened from a thumbnail: video does not start by itself', self === 'stopped', self);
await p.mouse.click(5, 5);
const user = await p.evaluate(async () => { const v = document.querySelector('video'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300)); return v.paused ? 'stopped' : 'playing'; });
ok('pressing play on the video page plays it', user === 'playing', user);

// 3. solid Sponsor Skip marks
const op = await p.evaluate(() => { const m = document.createElement('div'); m.className = 'sps-marker'; document.body.append(m); return getComputedStyle(m).opacity; });
ok('Sponsor Skip marks are solid', op === '1', 'opacity ' + op);

// 2. popup: same size on every tab
const pop = await ctx.newPage(); await pop.setViewportSize({ width: 800, height: 900 });
await pop.goto(`chrome-extension://${id}/options/index.html?popup`); await pop.waitForTimeout(600);
const sizes = [];
for (const t of ['Layout', 'Player', 'Hide', 'Channels', 'AI Filter', 'Sponsor', 'Tools']) {
  await pop.locator('nav button', { hasText: t }).first().click(); await pop.waitForTimeout(t.includes('AI') || t.includes('Sponsor') ? 700 : 150);
  sizes.push(await pop.evaluate(() => { const b = document.body.getBoundingClientRect(); const n = document.querySelector('nav').getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)} tabs:${Math.round(n.height)}`; }));
  if (t === 'Channels') await pop.screenshot({ path: '/home/claude/w/pop1.png', clip: { x: 0, y: 0, width: 390, height: 580 } });
  if (t === 'Sponsor') await pop.screenshot({ path: '/home/claude/w/pop2.png', clip: { x: 0, y: 0, width: 390, height: 580 } });
}
ok('popup is the same size on every tab, tabs never rewrap', new Set(sizes).size === 1, [...new Set(sizes)].join(' | '));
const autoplaySwitch = await pop.evaluate(() => [...document.querySelectorAll('.row label')].some((l) => l.textContent.includes("Don't autoplay videos")));
ok('"Don\'t autoplay videos when opened" switch on the settings page', autoplaySwitch);
ok('no errors', !errors.length, errors.join(' | '));
await ctx.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
