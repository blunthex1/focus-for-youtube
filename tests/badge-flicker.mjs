// Sidebar videos on the watch page use the newer lockup layout (no <ytd-channel-name>; the channel name is the first
// metadata row). The "Possibly AI" badge is put in that row, and must not be read back as part of the channel name,
// or the card looks changed on every check and the badge is removed and re-added forever (it flashes).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const out = await build({ stdin: { contents: "import { createFilter } from '/home/claude/newext/src/aifilter/core/engine.js'; import { extractCard } from '/home/claude/newext/src/aifilter/core/youtube.js'; window.X = extractCard; import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js'; window.start = (init) => { const st = memoryStorage(init); window.st = st; window.f = createFilter({ storage: st }); window.f.init(); };", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const css = fs.readFileSync('/home/claude/newext/src/aifilter/core/filter.css', 'utf8');
const lockup = (id, h, n, t) => `<yt-lockup-view-model id="${id}" style="display:block;width:300px;height:100px"><a href="/watch?v=${id}" id="video-title" title="${t}">${t}</a><a href="/@${h}"><yt-avatar-shape style="display:block;width:24px;height:24px"></yt-avatar-shape></a><div class="yt-content-metadata-view-model-wiz__metadata-row"><span>${n}</span></div><div class="yt-content-metadata-view-model-wiz__metadata-row"><span>1.2M views</span></div></yt-lockup-view-model>`;
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) f++; };
const b = await chromium.launch({ channel: 'chromium' });
const pg = await b.newPage();
await pg.setContent(`<html><head><style>${css}</style></head><body>${lockup('s1', 'sus', 'Sus Stories', 'A heartwarming day')}${lockup('s2', 'ok', 'Fine Channel', 'Cooking pasta')}</body></html>`);
await pg.addScriptTag({ content: out.outputFiles[0].text });
await pg.evaluate(() => window.start({ enabled: true, possible: true }));
await pg.waitForTimeout(600);
// count how often the badge is added or removed over 3 seconds
const churn = await pg.evaluate(() => new Promise((res) => {
  let n = 0;
  const mo = new MutationObserver((ms) => { for (const m of ms) for (const x of [...m.addedNodes, ...m.removedNodes]) if (x.nodeType === 1 && x.classList?.contains('aif-possible')) n++; });
  mo.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => { mo.disconnect(); res(n); }, 3000);
}));
// YouTube keeps touching the sidebar (lazy loading, view counts, hover state): simulate that and watch the badge again
await pg.evaluate(() => { window.__t = setInterval(() => { for (const c of document.querySelectorAll('yt-lockup-view-model')) { const i = document.createElement('i'); c.append(i); i.remove(); } }, 700); });
const churn2 = await pg.evaluate(() => new Promise((res) => {
  let n = 0;
  const mo = new MutationObserver((ms) => { for (const m of ms) for (const x of [...m.addedNodes, ...m.removedNodes]) if (x.nodeType === 1 && x.classList?.contains('aif-possible')) n++; });
  mo.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => { mo.disconnect(); res(n); }, 5000);
}));
await pg.evaluate(() => clearInterval(window.__t));
const rowText = await pg.evaluate(() => document.querySelector('.aif-possible')?.parentElement?.textContent);
console.log('row text:', JSON.stringify(rowText));
const badges = await pg.evaluate(() => [...document.querySelectorAll('.aif-possible')].map((e) => e.closest('yt-lockup-view-model').id));
ok('the badge is on the soft-name video, and only there', JSON.stringify(badges) === '["s1"]', badges.join());
const nm = await pg.evaluate(() => window.X(document.querySelector('#s1')).channel?.name);
ok('with the badge in its line, the channel name still reads back clean', nm === 'Sus Stories', JSON.stringify(nm));
ok('the badge is not added and removed over and over', churn === 0 && churn2 === 0, churn + ' and ' + churn2 + ' changes in 3 s');
await b.close(); console.log(f ? f + ' FAILED' : 'ALL PASS'); process.exit(f ? 1 : 0);
