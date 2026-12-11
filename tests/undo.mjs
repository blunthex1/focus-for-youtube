import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const out = await build({ stdin: { contents: "import { createFilter } from '/home/claude/newext/src/aifilter/core/engine.js'; import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js'; window.start = (init) => { const st = memoryStorage(init); window.st = st; window.f = createFilter({ storage: st }); window.f.init(); };", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const css = fs.readFileSync('/home/claude/newext/src/aifilter/core/filter.css', 'utf8');
const card = (id, h, n, t) => `<ytd-rich-item-renderer id="${id}" style="display:block;width:300px;height:120px"><a id="video-title" href="/watch?v=${id}" title="${t}">${t}</a><div><a href="/@${h}"><yt-avatar-shape style="display:block;width:36px;height:36px"></yt-avatar-shape></a></div><ytd-channel-name><a href="/@${h}">${n}</a></ytd-channel-name></ytd-rich-item-renderer>`;
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) f++; };
const b = await chromium.launchPersistentContext('/tmp/undo' + Date.now(), { headless: true, channel: 'chromium' }).catch(() => null) || await chromium.launch({ channel: 'chromium' });
const mk = async (body, init, url) => {
  const p = await (b.newPage ? b.newPage() : b.newContext().then((c) => c.newPage()));
  if (url) { await p.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<html><head><style>${css}</style></head><body>${body}</body></html>` })); await p.goto(url); }
  else await p.setContent(`<html><head><style>${css}</style></head><body>${body}</body></html>`);
  await p.addScriptTag({ content: out.outputFiles[0].text });
  await p.evaluate((i) => window.start(i), init); await p.waitForTimeout(700);
  return p;
};
const lists = (p) => p.evaluate(async () => { const x = await window.st.load(); return { ai: x.aiChannels.map((e) => e.key), al: x.allowedChannels.map((e) => e.key), bl: x.blockedChannels.map((e) => e.key), rv: x.reviewChannels.map((e) => e.key) }; });
const toast = (p) => p.evaluate(() => document.querySelector('.aif-undo span')?.textContent || null);
const vis = (p, id) => p.isVisible('#' + id);
// ---- badge buttons ----
let p = await mk(`${card('v1', 'sus', 'Sus Stories', 'A heartwarming day')}${card('v2', 'sus2', 'Sus Tales', 'Some day')}`, { enabled: true, possible: true });
await p.click('#v1 .aif-possible button[title^="Block"]'); await p.waitForTimeout(500);
let l = await lists(p);
ok('block as AI: channel on the AI list, video hidden, box appears with its name', l.ai.includes('@sus') && !(await vis(p, 'v1')) && /Blocked “Sus Stories” as AI\./.test(await toast(p) || ''), JSON.stringify(l) + ' ' + await toast(p));
await p.click('.aif-undo .aif-undo-btn'); await p.waitForTimeout(500);
l = await lists(p);
ok('Undo: channel off the list, video back, box gone', !l.ai.includes('@sus') && (await vis(p, 'v1')) && (await toast(p)) === null, JSON.stringify(l));
await p.click('#v2 .aif-possible button[title^="Always"]'); await p.waitForTimeout(500);
l = await lists(p);
ok('Always allow: on the allowed list, with a box', l.al.includes('@sus2') && /Always allowing “Sus Tales”/.test(await toast(p) || ''));
await p.click('.aif-undo .aif-undo-btn'); await p.waitForTimeout(500);
l = await lists(p);
ok('Undo allow: off the allowed list again', !l.al.includes('@sus2'), JSON.stringify(l));
await p.close();
// ---- a channel from the review list goes back there ----
p = await mk(`${card('v1', 'sus', 'Sus Stories', 'A heartwarming day')}`, { enabled: true, possible: true, reviewChannels: [{ key: '@sus', name: 'Sus Stories', why: 'two soft titles' }] });
await p.click('#v1 .aif-possible button[title^="Block"]'); await p.waitForTimeout(500);
l = await lists(p);
ok('review -> AI list moves it', l.ai.includes('@sus') && !l.rv.includes('@sus'));
await p.click('.aif-undo .aif-undo-btn'); await p.waitForTimeout(500);
l = await lists(p);
const why = await p.evaluate(async () => (await window.st.load()).reviewChannels[0]?.why);
ok('Undo puts it back on the review list, with its reason', l.rv.includes('@sus') && !l.ai.includes('@sus') && why === 'two soft titles', JSON.stringify(l) + why);
// ---- the box goes away by itself, and a new one replaces the old ----
await p.click('#v1 .aif-possible button[title^="Block"]'); await p.waitForTimeout(400);
const n1 = await p.evaluate(() => document.querySelectorAll('.aif-undo').length);
ok('one box at a time', n1 === 1);
await p.waitForTimeout(8600);
ok('the box goes away after about 8 seconds, the block stays', (await toast(p)) === null && (await lists(p)).ai.includes('@sus'));
await p.close();
// ---- Unblock on a watch page (page bar), your own list and an imported list ----
const WATCH = `<ytd-watch-flexy style="display:block;width:600px;height:400px"><ytd-watch-metadata><h1>Some video</h1><div id="owner"><ytd-channel-name><a href="/@scanner">Scanner</a></ytd-channel-name></div></ytd-watch-metadata></ytd-watch-flexy>`;
p = await mk(WATCH, { enabled: true, blockedChannels: [{ key: '@scanner', name: 'Scanner' }] }, 'https://www.youtube.com/watch?v=abc');
const unblock = () => p.evaluate(() => { const bt = [...document.querySelectorAll('#aif-page-bar button')].find((x) => /Unblock/.test(x.textContent)); bt?.click(); return !!bt; });
ok('page bar has an Unblock button', await unblock());
await p.waitForTimeout(500);
l = await lists(p);
ok('Unblock: off the list, box appears', !l.bl.includes('@scanner') && /Unblocked “Scanner”/.test(await toast(p) || ''), JSON.stringify(l) + await toast(p));
await p.click('.aif-undo .aif-undo-btn'); await p.waitForTimeout(500);
l = await lists(p);
ok('Undo unblock: back on the block list', l.bl.includes('@scanner') && !l.al.includes('@scanner'), JSON.stringify(l));
await p.close();
p = await mk(WATCH, { enabled: true }, 'https://www.youtube.com/watch?v=abc');
await p.evaluate(() => window.st.setsOp({ op: 'importSet', source: { id: 'big', label: 'Big' }, channels: [{ handle: '@scanner', name: 'Scanner' }], mode: 'replace' }));
await p.waitForTimeout(900);
ok('imported-list channel: Unblock button', await unblock());
await p.waitForTimeout(500);
l = await lists(p);
ok('Unblock puts it on the allowed list', l.al.includes('@scanner'), JSON.stringify(l));
await p.click('.aif-undo .aif-undo-btn'); await p.waitForTimeout(600);
l = await lists(p);
ok('Undo takes it off the allowed list again (the imported list blocks it as before)', !l.al.includes('@scanner'), JSON.stringify(l));
await p.close();
// ---- what the filter does by itself shows no box ----
p = await mk(`${card('v1', 'x', 'X', 'Cats')}`, { enabled: true, customKeywords: ['cats'] });
ok('a keyword hiding a video shows no box', (await toast(p)) === null);
await p.close();
await (b.close?.() || Promise.resolve());
console.log(f ? f + ' FAILED' : 'ALL PASS'); process.exit(f ? 1 : 0);
