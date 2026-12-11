// Memory per page load with big channel lists, and whether repeated reloads climb.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const N = Number(process.env.N || 50000);
const mk = (p, n) => Array.from({ length: n }, (_, i) => ({ key: '@' + p + i, name: 'Channel Name ' + p + i }));
const ctx = await chromium.launchPersistentContext('/tmp/mem' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--js-flags=--expose-gc'] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await sw.evaluate((s) => chrome.storage.local.set(s), { aiFilterSettings: { enabled: true, hoverBlock: true, blockedChannels: mk('b', N), aiChannels: mk('a', N) } });
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<html><body><ytd-rich-grid-renderer>' + Array.from({ length: 40 }, (_, i) => `<ytd-rich-item-renderer><a href="/watch?v=v${i}">v${i}</a><ytd-channel-name><a href="/@c${i}">Chan ${i}</a></ytd-channel-name></ytd-rich-item-renderer>`).join('') + '</ytd-rich-grid-renderer></body></html>' }));
const p = await ctx.newPage();
const heap = async (gc = true) => { const c = await ctx.newCDPSession(p); if (gc) { await c.send('HeapProfiler.collectGarbage'); await c.send('HeapProfiler.collectGarbage'); } const m = (await c.send('Performance.enable'), await c.send('Performance.getMetrics')); await c.detach(); return Math.round(m.metrics.find((x) => x.name === 'JSHeapUsedSize').value / 1e6); };
const swHeap = async () => Math.round(await sw.evaluate(() => performance.memory?.usedJSHeapSize || 0) / 1e6);
const out = [], raw = [];
for (let i = 0; i < 6; i++) { await p.goto('https://www.youtube.com/'); await p.waitForTimeout(1500); raw.push(await heap(false)); out.push(await heap()); }
console.log('without forcing garbage collection (what the task manager sees):', raw.join(', '), 'MB');
console.log(`lists ${N}+${N}: page JS heap after each reload (MB):`, out.join(', '), '| service worker heap MB:', await swHeap());
await ctx.close();
