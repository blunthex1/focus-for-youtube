// Real-YouTube conditions the other mocks lacked: the page enforces Trusted Types (like YouTube), and the player
// with its theater button only appears after 4 s (slow first load).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = process.argv[2] || new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
const PAGE = `<html><body><ytd-app><ytd-watch-flexy><div id="pc"></div>
<ytd-playlist-panel-renderer><div id="playlist-action-menu"></div><div id="items"></div></ytd-playlist-panel-renderer></ytd-watch-flexy></ytd-app>
<script>
window.resizes = 0; addEventListener('resize', () => resizes++);
setTimeout(() => {   // player arrives late; built without innerHTML, since this page enforces Trusted Types
  const f = document.querySelector('ytd-watch-flexy'), p = document.createElement('div'); p.id = 'movie_player';
  const b = document.createElement('button'); b.className = 'ytp-size-button'; p.append(document.createElement('video'), b);
  document.getElementById('pc').append(p);
  // like a cold first load: the button is on the page before YouTube has wired it up (clicks do nothing at first)
  const wiredAt = performance.now() + 1500; window.clicks = 0;
  b.addEventListener('click', () => { clicks++; if (performance.now() < wiredAt) return; f.setAttribute('theater', ''); f.setAttribute('full-bleed-player', ''); });
}, 4000);
</script></body></html>`;
const ctx = await chromium.launchPersistentContext('/tmp/tt' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 800));
await sw.evaluate((s) => chrome.storage.local.set(s), SAMPLE);
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE, headers: { 'content-security-policy': "require-trusted-types-for 'script'" } }));
const p = await ctx.newPage(); const errors = [];
p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (c) => { if (c.type() === 'error') errors.push(c.text()); });
await p.goto('https://www.youtube.com/watch?v=x&list=PL1'); await p.waitForTimeout(8000);
const r = await p.evaluate(() => ({ theater: document.querySelector('ytd-watch-flexy').hasAttribute('theater'), button: !!document.getElementById('it-reverse-playlist'), resizes, clicks }));
const tt = errors.filter((e) => /TrustedHTML|Trusted Types/i.test(e)).length;
console.log(`Trusted Types errors: ${tt} | Reverse button: ${r.button} | theater on (player arrived after 4 s): ${r.theater} | clicks: ${r.clicks} | resize signals: ${r.resizes} | other errors: ${errors.length - tt}`);
await ctx.close();
