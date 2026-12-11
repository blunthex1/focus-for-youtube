// Size log: with "fit_trace" on, a video page leaves a log of its box sizes; with it off, nothing is recorded.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/ftr' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 700));
const extId = new URL(sw.url()).host;
const page = `<html><body style="margin:0"><ytd-app><ytd-watch-flexy theater full-bleed-player style="display:block"><div id="full-bleed-container" style="height:720px"><ytd-player><div id="container"><div id="movie_player"><video class="html5-main-video"></video></div></div></ytd-player></div></ytd-watch-flexy></ytd-app></body></html>`;
await ctx.route('https://www.youtube.com/watch**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
let bad = 0; const check = (ok, msg) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', msg); };
for (const on of [false, true]) {
  await sw.evaluate((on) => chrome.storage.local.clear().then(() => chrome.storage.local.set({ forced_theater_mode: true, player_size: 'fit_to_window', ...(on ? { fit_trace: true } : {}) })), on);
  const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(on ? 17000 : 4000);
  const t = await sw.evaluate(() => chrome.storage.local.get('focusFitTrace').then((r) => r.focusFitTrace || null));
  if (!on) check(t === null, 'setting off: no log recorded');
  else {
    check(t && t.rows.length >= 1, 'setting on: log recorded (' + (t ? t.rows.length : 0) + ' rows)');
    check(t && /win 1280x720/.test(t.rows[0]) && /mp \d+x\d+@/.test(t.rows[0]) && /vid /.test(t.rows[0]), 'row shows window and box sizes: ' + (t ? t.rows[t.rows.length - 1] : ''));
    check(t && !/youtube\.com|watch\?v=/.test(JSON.stringify(t)), 'no address in the log');
    const o = await ctx.newPage(); await o.goto(`chrome-extension://${extId}/options/index.html`); await o.waitForTimeout(800);
    const shown = await o.evaluate(() => { const a = document.querySelector('.diag-trace'); return a ? a.value.slice(0, 60) : null; });
    check(shown && /Focus for YouTube/.test(shown), 'settings page shows the log: ' + shown);
    await o.close();
  }
  await p.close();
}
await ctx.close(); process.exit(bad ? 1 : 0);
