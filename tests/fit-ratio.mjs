// Fit to window: the video's width must not depend on the ratio YouTube writes to the page (0 / stale / missing).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/frt' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 700));
const mk = (vars, theater, early) => `<html><body style="margin:0;background:#111"><ytd-app><ytd-watch-flexy ${theater ? 'theater full-bleed-player' : 'default-layout'} style="display:block;${vars}"><div id="full-bleed-container" style="height:720px"><ytd-player><div id="container"><div id="movie_player" class="html5-video-player"><div class="html5-video-container"><video class="html5-main-video"></video></div></div></div></ytd-player></div></ytd-watch-flexy></ytd-app>${early ? '<script>const v=document.querySelector("video"); v.style.display="none"; document.querySelector("#movie_player").style.height="650px"; setTimeout(()=>{v.style.display=""},3000);</script>' : ''}</body></html>`;
let bad = 0;
const cases = [
  ['video not started', '--ytd-watch-flexy-width-ratio:1;--ytd-watch-flexy-height-ratio:0.5625;', true, true],
  ['ratio 0', '--ytd-watch-flexy-width-ratio:0;--ytd-watch-flexy-height-ratio:0;', true],
  ['width ratio 0', '--ytd-watch-flexy-width-ratio:0;--ytd-watch-flexy-height-ratio:1;', true],
  ['stale ratio', '--ytd-watch-flexy-width-ratio:0.66;--ytd-watch-flexy-height-ratio:1;', true],
  ['ratio missing', '', true],
  ['normal 16:9', '--ytd-watch-flexy-width-ratio:1;--ytd-watch-flexy-height-ratio:0.5625;', true],
  ['no theater, ratio 0', '--ytd-watch-flexy-width-ratio:0;--ytd-watch-flexy-height-ratio:0;', false],
];
for (const header of [null, 'hidden_on_video_page']) {
  for (const [label, vars, theater, early] of cases) {
    await sw.evaluate((c) => chrome.storage.local.clear().then(() => chrome.storage.local.set(c)), { forced_theater_mode: true, player_size: 'fit_to_window', ...(theater ? {} : { fit_without_theater: true }), ...(header ? { header_position: header } : {}) });
    await ctx.route('https://www.youtube.com/watch**', (r) => r.fulfill({ contentType: 'text/html', body: mk(vars, theater, early) }));
    const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(early ? 1500 : 3500);
    if (early) await p.waitForTimeout(-0 + 0);
    const r = await p.evaluate((early) => { const b = (early ? document.querySelector('#movie_player') : document.querySelector('video')).getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; }, early);
    const ok = r.w === 1280 && r.h >= (early ? 719 : 600); if (!ok) bad++;
    console.log(ok ? 'PASS' : 'FAIL', (header ? 'header hidden | ' : 'header shown  | ') + label.padEnd(20), 'video', r.w + 'x' + r.h);
    await p.close(); await ctx.unroute('https://www.youtube.com/watch**');
  }
}
await ctx.close(); process.exit(bad ? 1 : 0);
