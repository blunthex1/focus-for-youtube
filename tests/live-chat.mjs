// Live chat scrolls with the video: a mock of YouTube's "fixed panels" layout (chat pinned to the screen).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
let pass = 0, fail = 0; const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const PAGE = `<html><body style="margin:0"><ytd-app><ytd-watch-flexy theater full-bleed-player fixed-panels style="display:block">
<div id="full-bleed-container" style="width:calc(100% - 400px);height:600px;background:#333">player</div>
<div id="panels-full-bleed-container" style="position:fixed;top:0;right:0;bottom:0;width:400px;background:#556"><ytd-live-chat-frame id="chat">CHAT</ytd-live-chat-frame></div>
<div id="columns" class="ytd-watch-flexy" style="padding-right:400px;height:3000px">comments…</div></ytd-watch-flexy></ytd-app></body></html>`;
for (const on of [true, false]) {
  const ctx = await chromium.launchPersistentContext('/tmp/lcs' + Date.now() + on, { headless: true, channel: 'chromium', viewport: { width: 1400, height: 700 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker'); await new Promise((r) => setTimeout(r, 800));
  await sw.evaluate((s) => chrome.storage.local.set(s), { ...SAMPLE, live_chat_scroll: on ? true : undefined });
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('https://www.youtube.com/watch?v=live'); await p.waitForTimeout(1500);
  const at = () => p.evaluate(() => { const r = document.getElementById('panels-full-bleed-container').getBoundingClientRect(); return { top: Math.round(r.top), right: Math.round(innerWidth - r.right), height: Math.round(r.height) }; });
  const start = await at();
  await p.evaluate(() => scrollTo(0, 800)); await p.waitForTimeout(300);
  const scrolled = await at();
  if (on) {
    ok('switch on: chat starts beside the video at the top, ends where the player ends (600px)', start.top === 0 && start.right === 0 && start.height === 600, JSON.stringify(start));
    ok('switch on: area below the player uses the full width', (await p.evaluate(() => getComputedStyle(document.getElementById('columns')).paddingRight)) === '0px');
    ok('switch on: scrolling down 800px moves the chat up with the video (still 600px tall)', scrolled.top === -800 && scrolled.height === 600, JSON.stringify(scrolled));
    await p.setViewportSize({ width: 1200, height: 700 }); await p.waitForTimeout(600); // resize while scrolled down
    const afterResize = await at();
    ok('switch on: after a window resize while scrolled, still beside the video (not jumped down the page)', afterResize.top === -800 && afterResize.right === 0 && afterResize.height === 600, JSON.stringify(afterResize));
  } else {
    ok('switch off: chat stays pinned to the screen as YouTube does', start.top === 0 && scrolled.top === 0, JSON.stringify({ start, scrolled }));
    ok('switch off: YouTube keeps its column for the chat', (await p.evaluate(() => getComputedStyle(document.getElementById('columns')).paddingRight)) === '400px');
  }
  ok(`switch ${on ? 'on' : 'off'}: no errors`, !errors.length, errors.join(' | '));
  await ctx.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
