// Player-controls log: with "controls_trace" on, each time the player loses ytp-autohide a line is saved saying whether a real input came just before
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
for (const on of [false, true]) {
  await sw.evaluate((on) => chrome.storage.local.clear().then(() => chrome.storage.local.set(on ? { controls_trace: true } : {})), on);
  const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(1200);
  const show = () => p.evaluate(() => document.getElementById('movie_player').classList.remove('ytp-autohide'));
  const hide = () => p.evaluate(() => document.getElementById('movie_player').classList.add('ytp-autohide'));
  await p.mouse.move(100, 100); await p.mouse.move(140, 130); await show(); await p.waitForTimeout(500); await hide();
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const m = document.getElementById('movie_player'); const d = document.createElement('div'); d.className = 'sps-notice'; m.append(d); window.dispatchEvent(new Event('resize')); document.querySelector('.ytp-chapter-title-content').textContent = 'Another secret'; });
  await p.waitForTimeout(400); await show(); await p.waitForTimeout(1000);
  const t = await get();
  if (!on) check(t === null, 'setting off: nothing recorded');
  else {
    check(t && t.rows.length === 2, 'two pop-ups recorded: ' + (t ? t.rows.length : 0));
    check(t && /after your input/.test(t.rows[0]) && /mouse move/.test(t.rows[0]), 'first: after a real mouse move: ' + (t && t.rows[0]));
    check(t && /ON ITS OWN/.test(t.rows[1]), 'second: marked ON ITS OWN');
    check(t && /resize signal \(sent by script\)/.test(t.rows[1]) && /added div\.sps-notice/.test(t.rows[1]) && /chapter title changed/.test(t.rows[1]), 'second: shows the resize, the added element and the chapter change: ' + (t && t.rows[1]));
    check(t && !/secret|youtube\.com|watch\?v=/i.test(JSON.stringify(t)), 'no title or address in the log');
    const o = await ctx.newPage(); await o.goto(`chrome-extension://${extId}/options/index.html`); await o.waitForTimeout(800);
    const shown = await o.evaluate(() => [...document.querySelectorAll('.diag-trace')].map((a) => a.value.slice(0, 40)));
    check(shown.some((s) => /Focus for YouTube/.test(s)), 'Tools tab shows the log: ' + shown.join(' / '));
    await o.close();
    await sw.evaluate(() => chrome.storage.local.set({ controls_trace: false })); await p.waitForTimeout(400); await sw.evaluate(() => chrome.storage.local.remove('focusControlsTrace'));
    await show(); await hide(); await show(); await p.waitForTimeout(800);
    check((await get()) === null, 'switched off again: stops recording');
  }
  await p.close();
}
await ctx.close(); process.exit(bad ? 1 : 0);
