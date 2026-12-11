import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/hp' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 600));
const PAGE = `<html><body style="margin:0"><ytd-rich-item-renderer id="card" style="display:block;width:300px;height:200px"><ytd-thumbnail id="thumb" style="display:block;width:300px;height:120px"><a id="thumbnail" href="/watch?v=a" style="display:block;width:300px;height:120px">img</a></ytd-thumbnail><div id="meta" style="height:80px">title</div></ytd-rich-item-renderer>
<script>window.hits={thumb:0,meta:0}; for (const t of ['mouseenter','mouseover','pointerenter','pointerover','mousemove','pointermove']) { document.getElementById('card').addEventListener(t,()=>{ if (t==='mouseenter'||t==='pointerenter') window.hits.card=(window.hits.card||0)+1; }); document.getElementById('thumb').addEventListener(t,()=>window.hits.thumb++); document.getElementById('meta').addEventListener(t,()=>window.hits.meta++); } window.clicked=0; document.getElementById('thumbnail').addEventListener('click',(e)=>{e.preventDefault();window.clicked++;});</script></body></html>`;
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
for (const [label, set] of [['setting off', {}], ['setting on', { disable_hover_preview: true }]]) {
  await sw.evaluate((s) => chrome.storage.local.clear().then(() => chrome.storage.local.set(s)), set);
  const p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(800);
  await p.mouse.move(150, 60); await p.waitForTimeout(200);
  const a = await p.evaluate(() => ({ ...window.hits }));
  await p.mouse.move(150, 160); await p.waitForTimeout(200);
  const b = await p.evaluate(() => ({ ...window.hits }));
  await p.mouse.click(150, 60); await p.waitForTimeout(100);
  console.log(label.padEnd(11), '| hover on thumbnail -> events reaching YouTube:', a.thumb, '| on the card itself (enter events):', a.card || 0, '| hover on title area:', b.meta, '| click still works:', await p.evaluate(() => window.clicked) === 1);
  await p.close();
}
await ctx.close();
