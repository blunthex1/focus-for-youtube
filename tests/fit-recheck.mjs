// Fit to window: a video stuck shorter than its container gets the resize signal again (setting fit_recheck).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/fr' + Date.now(), { headless: true, channel: 'chromium', viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 600));
const page = `<html><body style="margin:0;background:#111"><ytd-app><ytd-watch-flexy theater full-bleed-player style="display:block"><div id="full-bleed-container" style="height:720px"><ytd-player><div id="container"><div id="movie_player"><video class="html5-main-video"></video></div></div></ytd-player></div></ytd-watch-flexy></ytd-app>
<script>const v=document.querySelector('video'); v.style.setProperty('height','630px','important'); v.style.setProperty('width','1120px','important'); let late=false; setTimeout(()=>late=true,2500); window.resizes=0;
addEventListener('resize',()=>{window.resizes++; if(late) {v.style.removeProperty('height'); v.style.removeProperty('width');};});</script></body></html>`;
let bad = 0;
for (const [label, on] of [['setting off', false], ['setting on', true]]) {
  await sw.evaluate((on) => chrome.storage.local.clear().then(() => chrome.storage.local.set({ forced_theater_mode: true, player_size: 'fit_to_window', ...(on ? { fit_recheck: true } : {}) })), on);
  await ctx.route('https://www.youtube.com/watch**', (r) => r.fulfill({ contentType: 'text/html', body: page }));
  const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(6500);
  const r = await p.evaluate(() => ({ h: document.querySelector('video').getBoundingClientRect().height, resizes: window.resizes }));
  const ok = on ? r.h === 720 : r.h === 630; if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', label.padEnd(12), '| video height after 6.5 s:', r.h, '(container 720) | resize events:', r.resizes);
  await p.close(); await ctx.unroute('https://www.youtube.com/watch**');
}
await ctx.close(); process.exit(bad ? 1 : 0);
