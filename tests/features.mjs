// Page features (isolated world): dark theme, channel default tab, trailer autoplay, day of week, side panels,
// thumbnails per row.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
let pass = 0, fail = 0;
const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };

const HOME = `<html><body><ytd-app><div id="links"><a id="a1" href="/@somechannel">c1</a><a id="a2" href="/channel/UC123">c2</a><a id="a3" href="/@other/videos">c3</a><a id="a4" href="/watch?v=x">v</a></div>
<ytd-rich-grid-renderer style="--ytd-rich-grid-items-per-row: 3"></ytd-rich-grid-renderer></ytd-app>
<script>setTimeout(()=>{ document.getElementById('links').insertAdjacentHTML('beforeend','<a id="late" href="/@latechannel">late</a>'); document.querySelector('ytd-app').insertAdjacentHTML('afterbegin','<ytd-masthead id="mh"></ytd-masthead>'); }, 600);</script></body></html>`;
const CHANNEL = `<html><body><ytd-app><div class="html5-video-player"><video id="trailer" muted></video></div></ytd-app><script>fetch('/v.webm').then(r=>r.blob()).then(b=>{ document.getElementById('trailer').src=URL.createObjectURL(b); window.ready=true; });</script></body></html>`;
const WEBM = readFileSync('/tmp/test120.webm');
const WATCH = (date) => `<html><body><ytd-app><ytd-watch-flexy><div id="microformat"><script type="application/ld+json">{"uploadDate":"${date}"}</script></div>
<div id="info"><span>1M views</span><span>Mar 15, 2024</span></div>
<div id="secondary"><div id="panels"><div id="p1"><div id="header">Panel title</div><button aria-label="Close">X</button><div class="body">content</div></div></div></div></ytd-watch-flexy></ytd-app>
<script>document.querySelector('button[aria-label=Close]').addEventListener('click',()=>{ document.getElementById('p1').remove(); });</script></body></html>`;

async function session(settings, cookie) {
  const ctx = await chromium.launchPersistentContext('/tmp/ft' + Date.now() + Math.random(), { headless: true, timezoneId: 'UTC', channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  await new Promise((r) => setTimeout(r, 800));
  if (settings) await sw.evaluate((x) => chrome.storage.local.set(x), settings);
  if (cookie) await ctx.addCookies([{ name: 'PREF', value: cookie, domain: '.youtube.com', path: '/', secure: true }]);
  await ctx.route('https://www.youtube.com/v.webm', (r) => r.fulfill({ contentType: 'video/webm', body: WEBM }));
  await ctx.route(/youtube\.com\/(?!v\.webm)/, (r) => { const u = new URL(r.request().url()); const body = u.pathname === '/watch' ? WATCH(u.searchParams.get('d') || '2024-03-15T12:00:00-07:00') : u.pathname.startsWith('/@') ? CHANNEL : HOME; r.fulfill({ contentType: 'text/html', body }); });
  return ctx;
}
for (const [label, settings] of [['sample settings', SAMPLE], ['fresh install', null]]) {
  const on = !!settings;
  const ctx = await session(settings, 'f4=4000000&f6=1&tz=Europe.London');
  const errors = [];
  let p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('https://www.youtube.com/'); await p.waitForTimeout(1400);
  const path = (id) => { const a = document.getElementById(id); return a ? new URL(a.getAttribute('href'), location.href).pathname + new URL(a.getAttribute('href'), location.href).search : null; };
  const home = await p.evaluate(() => { const path = (id) => { const a = document.getElementById(id); if (!a) return null; const u = new URL(a.getAttribute('href'), location.href); return u.pathname + u.search; };
    return { a1: path('a1'), a2: path('a2'), a3: path('a3'), a4: path('a4'), late: path('late'), dark: document.documentElement.hasAttribute('dark'), mhDark: document.getElementById('mh')?.hasAttribute('dark'), perRow: getComputedStyle(document.querySelector('ytd-rich-grid-renderer')).getPropertyValue('--ytd-rich-grid-items-per-row').trim() }; });
  const pref = (await ctx.cookies('https://www.youtube.com')).find((c) => c.name === 'PREF')?.value;
  if (on) {
    ok(`${label}: channel links open the Videos tab`, home.a1 === '/@somechannel/videos' && home.a2 === '/channel/UC123/videos', `${home.a1} ${home.a2}`);
    ok(`${label}: links already on a tab, and video links, left alone`, home.a3 === '/@other/videos' && home.a4 === '/watch?v=x');
    ok(`${label}: channel links added later are rewritten too`, home.late === '/@latechannel/videos', home.late);
    ok(`${label}: dark theme on the page and the header added later`, home.dark && home.mhDark);
    ok(`${label}: YouTube's dark-mode preference saved, other preferences kept`, pref === 'f4=4000000&f6=401&tz=Europe.London', pref);
    ok(`${label}: 5 thumbnails per row (overrides YouTube's own 3)`, home.perRow === '5', home.perRow);
  } else {
    ok(`${label}: links, theme, preferences and grid untouched`, home.a1 === '/@somechannel' && !home.dark && pref === 'f4=4000000&f6=1&tz=Europe.London' && home.perRow === '3', JSON.stringify({ a1: home.a1, dark: home.dark, pref, perRow: home.perRow }));
  }
  // trailer autoplay: YouTube starts the trailer by itself (no click); then the user presses play
  await p.goto('https://www.youtube.com/@somechannel'); await p.waitForFunction(() => window.ready);
  const selfStart = await p.evaluate(async () => { const v = document.getElementById('trailer'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300)); return v.paused ? 'stopped' : 'playing'; });
  await p.mouse.click(5, 5); // the user interacts with the page
  const userStart = await p.evaluate(async () => { const v = document.getElementById('trailer'); try { await v.play(); } catch {} await new Promise((r) => setTimeout(r, 300)); return v.paused ? 'stopped' : 'playing'; });
  ok(`${label}: channel trailer ${on ? 'kept from autoplaying' : 'autoplays as usual'}`, selfStart === (on ? 'stopped' : 'playing'), 'trailer by itself: ' + selfStart);
  ok(`${label}: playing the trailer yourself works`, userStart === 'playing', userStart);
  // day of week + side panels
  await p.goto('https://www.youtube.com/watch?v=x&d=2024-03-15T12:00:00-07:00'); await p.waitForTimeout(1200);
  const day1 = await p.evaluate(() => document.querySelector('.ytd-day-of-week')?.textContent.trim() || null);
  await p.evaluate(() => { document.querySelector('#microformat script').textContent = '{"uploadDate":"2024-03-17T12:00:00-07:00"}'; history.pushState({}, '', '/watch?v=y&d=2024-03-17T12:00:00-07:00'); document.dispatchEvent(new Event('yt-navigate-finish')); });
  await p.waitForTimeout(600);
  const day2 = await p.evaluate(() => document.querySelector('.ytd-day-of-week')?.textContent.trim() || null);
  await p.click('button[aria-label=Close]'); await p.waitForTimeout(200);
  const afterClose = await p.evaluate(() => ({ exists: !!document.getElementById('p1'), collapsed: document.getElementById('p1')?.hasAttribute('it-panel-collapsed') }));
  let afterHeader = null;
  if (afterClose.exists) { await p.click('#p1 #header', { force: true }); await p.waitForTimeout(200); afterHeader = await p.evaluate(() => document.getElementById('p1').hasAttribute('it-panel-collapsed')); }
  if (on) {
    ok(`${label}: day of week shown (Mar 15, 2024 = Friday)`, day1 === 'Friday', day1);
    ok(`${label}: day of week updated on the next video (Mar 17, 2024 = Sunday)`, day2 === 'Sunday', day2);
    ok(`${label}: side panel collapses instead of closing`, afterClose.exists && afterClose.collapsed, JSON.stringify(afterClose));
    ok(`${label}: clicking the header opens it again`, afterHeader === false);
  } else {
    ok(`${label}: no day of week, side panel closes normally`, day1 === null && !afterClose.exists, JSON.stringify({ day1, afterClose }));
  }
  ok(`${label}: no errors`, !errors.length, errors.join(' | '));
  await ctx.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
