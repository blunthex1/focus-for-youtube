// Test harness: loads dist/ into Chromium and runs each test against mock YouTube pages.
// Usage: node tests/run.mjs            (all tests)
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };

async function session(settings, routes) {
  const ctx = await chromium.launchPersistentContext('/tmp/nx' + Date.now() + Math.random(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  await new Promise((r) => setTimeout(r, 800));
  if (settings) await sw.evaluate((s) => chrome.storage.local.set(s), settings);
  await ctx.route('https://www.youtube.com/**', (r) => { const u = r.request().url(); const h = routes.find(([re]) => re.test(u)); r.fulfill({ contentType: 'text/html', body: h ? h[1] : '<html><body></body></html>' }); });
  const errors = [];
  const page = async (url) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); return p; };
  return { ctx, sw, page, errors };
}

// a mock watch page: YouTube starts in theater mode if the wide=1 cookie is set; otherwise only via the button
const WATCH = (honorCookie = true) => `<html><body style="margin:0"><style>
#full-bleed-container{display:none;width:100%;height:0;background:#000}
ytd-watch-flexy[full-bleed-player] #full-bleed-container{display:block;height:480px}
#movie_player{position:relative;width:100%;height:100%} video{display:block}</style>
<ytd-app><div id="masthead-container">HEADER</div><ytd-watch-flexy style="display:block"><div id="full-bleed-container" class="ytd-watch-flexy"></div><div id="cinematics">GLOW</div><div id="description">DESC</div></ytd-watch-flexy></ytd-app>
<script>
window.__log=[]; const t0=performance.now();
(function rec(){ const f=document.querySelector('ytd-watch-flexy'); if(f) window.__log.push({t:Math.round(performance.now()-t0), visible:getComputedStyle(f).visibility!=='hidden', theater:f.hasAttribute('theater')}); if(performance.now()-t0<3000) requestAnimationFrame(rec); })();
setTimeout(()=>{ const f=document.querySelector('ytd-watch-flexy'), c=document.getElementById('full-bleed-container');
  c.innerHTML='<div id="movie_player"><video></video><button class="ytp-size-button"></button></div>';
  ${honorCookie ? "if(/(?:^|; )wide=1/.test(document.cookie)){ f.setAttribute('theater',''); f.setAttribute('full-bleed-player',''); }" : ''}
  c.querySelector('.ytp-size-button').addEventListener('click',()=>{ f.setAttribute('theater',''); f.setAttribute('full-bleed-player',''); });
  document.dispatchEvent(new Event('yt-navigate-finish'));
}, 300);
</script></body></html>`;

// ---------------------------------------------------------------------------------------------------------------
{ // 1. fresh install: nothing changes anything
  const s = await session(null, [[/watch/, WATCH()]]);
  const p = await s.page('https://www.youtube.com/watch?v=x'); await p.waitForTimeout(1500);
  // it-pathname labels the page (like data-page-type); it isn't a setting
  const attrs = await p.evaluate(() => [...document.documentElement.attributes].map((a) => a.name).filter((n) => n.startsWith('it-') && n !== 'it-pathname' && n !== 'it-gate-why'));
  const cookie = (await s.ctx.cookies('https://www.youtube.com')).find((c) => c.name === 'wide');
  const glow = await p.evaluate(() => getComputedStyle(document.getElementById('cinematics')).display);
  ok('fresh install: no settings attributes', attrs.length === 0, attrs.join(','));
  ok('fresh install: theater cookie not set', !cookie);
  ok('fresh install: YouTube glow untouched', glow !== 'none');
  // video pages are hidden before the first paint until the settings are read (a frame or two, ~0-2 ms);
  // with neither layout setting on they must be shown right away
  const hiddenUntil = await p.evaluate(() => Math.max(-1, ...window.__log.filter((x) => !x.visible).map((x) => x.t)));
  ok('fresh install: page not hidden beyond the first moment', hiddenUntil < 50, hiddenUntil < 0 ? 'never hidden' : `hidden until ${hiddenUntil} ms`);
  ok('fresh install: no errors', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();
}
{ // 2. sample settings imported
  const s = await session(SAMPLE, [[/watch/, WATCH()]]);
  const p = await s.page('https://www.youtube.com/watch?v=x'); await p.waitForTimeout(2500);
  const a = await p.evaluate(() => ({ size: document.documentElement.getAttribute('it-player-size'), header: document.documentElement.getAttribute('it-header-position'), ambient: document.documentElement.getAttribute('it-ambient-lighting'), type: document.documentElement.dataset.pageType, unknown: document.documentElement.hasAttribute('it-ads') }));
  ok('sample: attributes set from settings', a.size === 'fit_to_window' && a.header === 'hidden_on_video_page' && a.ambient === 'false', JSON.stringify(a));
  ok('sample: settings outside the feature list ignored', !a.unknown);
  ok('sample: page marked as video page', a.type === 'video');
  const cookie = (await s.ctx.cookies('https://www.youtube.com')).find((c) => c.name === 'wide');
  ok('sample: theater cookie set (Force Theater Mode on)', cookie && cookie.value === '1');
  ok('sample: YouTube glow hidden (Ambient lighting off)', (await p.evaluate(() => getComputedStyle(document.getElementById('cinematics')).display)) === 'none');
  ok('sample: header hidden on video page', (await p.evaluate(() => getComputedStyle(document.getElementById('masthead-container')).transform)) !== 'none');
  const log = await p.evaluate(() => window.__log);
  ok('sample: no frame shown before theater mode', log.filter((x) => x.visible && !x.theater).length === 0, `first shown at ${log.find((x) => x.visible)?.t} ms`);
  ok('sample: no errors', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();
}
{ // 3. theater fallback: YouTube ignores the cookie, so the page script clicks the theater button
  const s = await session(SAMPLE, [[/watch/, WATCH(false)]]);
  const p = await s.page('https://www.youtube.com/watch?v=x'); await p.waitForTimeout(2500);
  const log = await p.evaluate(() => window.__log);
  ok('fallback: theater switched on by clicking', log.some((x) => x.theater), `theater at ${log.find((x) => x.theater)?.t} ms`);
  ok('fallback: no frame shown before theater mode', log.filter((x) => x.visible && !x.theater).length === 0);
  await s.ctx.close();
}
{ // 4. structure: no web-accessible files, no script tags pointing at the extension
  const m = JSON.parse(readFileSync(EXT + '/manifest.json', 'utf8'));
  ok('manifest: no web-accessible resources', !m.web_accessible_resources);
  ok('manifest: content scripts main frame only', m.content_scripts.every((c) => !c.all_frames));
  const s = await session(SAMPLE, [[/watch/, WATCH()]]);
  const p = await s.page('https://www.youtube.com/watch?v=x'); await p.waitForTimeout(1500);
  ok('page: no <script> tags pointing at the extension', (await p.evaluate(() => document.querySelectorAll('script[src^="chrome-extension://"]').length)) === 0);
  await s.ctx.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
