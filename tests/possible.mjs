import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const out = await build({ stdin: { contents: "import { createFilter } from '/home/claude/newext/src/aifilter/core/engine.js'; import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js'; window.start = (init) => { const st = memoryStorage(init); window.st = st; window.f = createFilter({ storage: st }); window.f.init(); };", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const css = fs.readFileSync('/home/claude/newext/src/aifilter/core/filter.css', 'utf8');
const card = (id, h, n, t) => `<ytd-rich-item-renderer id="${id}" style="display:block;width:300px;height:120px"><a id="video-title" href="/watch?v=${id}" title="${t}">${t}</a><div><a href="/@${h}"><yt-avatar-shape style="display:block;width:36px;height:36px"></yt-avatar-shape></a></div><ytd-channel-name><a href="/@${h}">${n}</a></ytd-channel-name></ytd-rich-item-renderer>`;
let fails = 0;
const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
const b = await chromium.launch({ channel: 'chromium' });
const pg = await b.newPage();
const more = ['A heartwarming rescue','Miracle at sea','Unbelievable find','Viral moment'].map((t, i) => card('s' + i, 'sus', 'Sus Stories', t) + card('p' + i, 'plain', 'Plain Guy', t)).join('');
const body = `${more}${card('v1', 'sus', 'Sus Stories', 'A heartwarming day')}${card('v2', 'sus', 'Sus Stories', 'A normal day')}${card('v3', 'plain', 'Plain Guy', 'A viral clip')}${card('v4', 'plain', 'Plain Guy', 'Another viral clip')}${card('v5', 'fine', 'Fine', 'Cooking pasta')}`;
await pg.setContent(`<html><head><style>${css}</style></head><body>${body}</body></html>`);
await pg.addScriptTag({ content: out.outputFiles[0].text });
await pg.evaluate(() => window.start({ enabled: true }));
await pg.waitForTimeout(500);
const badges = () => pg.evaluate(() => [...document.querySelectorAll('.aif-possible')].map((e) => e.closest('ytd-rich-item-renderer').id));
ok('off by default: no badges', (await badges()).length === 0);
await pg.evaluate(() => window.st.update({ op: 'patch', patch: { possible: true } }));
await pg.waitForTimeout(600);
const bd = await badges();
ok('badges on soft title and on name shape; plain video has none', bd.includes('v1') && bd.includes('v2') && bd.includes('v3') && !bd.includes('v5'), bd.join());
const vis = (id) => pg.isVisible('#' + id);
ok('nothing is hidden', await vis('v1') && await vis('v3'));
const rev = async () => pg.evaluate(async () => (await window.st.load()).reviewChannels.map((e) => e.key + '|' + e.why));
await pg.waitForTimeout(300);
const r = await rev();
ok('five signals -> review list, with the words and titles', r.length === 2 && r.some((x) => x.startsWith('@sus')) && r.some((x) => x.startsWith('@plain')) && r.every((x) => x.includes('softer titles: “')), r.join(' ; '));
const labels = await pg.$$eval('#v1 .aif-possible button', (x) => x.map((e) => e.textContent).join());
ok('badge offers AI, Block, OK', labels === 'AI,Block,OK', labels);
await pg.hover('#v1');
await pg.waitForTimeout(300);
ok('no round block button over the badge', !(await pg.isVisible('#v1 .aif-hoverblock')));
await pg.click('#v4 .aif-possible button[title$="(not as AI)"]');
await pg.waitForTimeout(500);
const pl = await pg.evaluate(async () => { const x = await window.st.load(); return { b: x.blockedChannels.map((e) => e.key), a: x.aiChannels.length }; });
ok('Block puts the channel on the personal list, not the AI list', pl.b.includes('@plain') && pl.a === 0, JSON.stringify(pl));
await pg.evaluate(() => window.st.update({ op: 'removeAll', channel: { handle: '@plain' } }));
await pg.waitForTimeout(500);
await pg.click('#v1 .aif-possible button[title$="as AI"]:not([title$="(not as AI)"])');
await pg.waitForTimeout(500);
const s = await pg.evaluate(async () => { const x = await window.st.load(); return { ai: x.aiChannels.map((e) => e.key), rev: x.reviewChannels.map((e) => e.key) }; });
ok('AI button blocks and leaves the review list', s.ai.includes('@sus') && !s.rev.includes('@sus') && !(await vis('v1')), JSON.stringify(s));
await pg.click('#v3 .aif-possible button[title^="Always"]');
await pg.waitForTimeout(500);
const s2 = await pg.evaluate(async () => { const x = await window.st.load(); return { al: x.allowedChannels.map((e) => e.key), rev: x.reviewChannels.map((e) => e.key) }; });
ok('OK button allows and leaves the review list; badge gone', s2.al.includes('@plain') && !s2.rev.length && (await badges()).length === 0, JSON.stringify(s2));
await pg.close();

// opt-in page scans (watch page description + hashtags, channel page description)
const html = (inner) => `<html><head><style>${css}</style></head><body>${inner}</body></html>`;
const watch = `<ytd-watch-flexy style="display:block;width:600px;height:400px"><ytd-watch-metadata><h1>Some video</h1><div id="owner"><ytd-channel-name><a href="/@scanner">Scanner</a></ytd-channel-name></div><a href="/hashtag/aivideo">#aivideo</a><div id="description">made with ai for you</div></ytd-watch-metadata></ytd-watch-flexy>`;
for (const [label, url, inner, flag, expectKey] of [
  ['watch page', 'https://www.youtube.com/watch?v=abc', watch, 'scanWatchPage', 'ai'],
]) {
  for (const on of [false, true]) {
    const p = await b.newPage();
    await p.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: html(inner) }));
    await p.goto(url);
    await p.addScriptTag({ content: out.outputFiles[0].text });
    await p.evaluate(() => document.addEventListener('aif-video-ask', () => document.documentElement.setAttribute('data-aif-video', JSON.stringify({ videoId: 'abc', author: 'Scanner', title: 'Some video', description: 'made with ai for you #aivideo' }))));
    await p.evaluate((f) => window.start({ enabled: true, [f.flag]: f.on }), { flag, on });
    await p.waitForTimeout(900);
    const st = await p.evaluate(async () => { const x = await window.st.load(); return x.aiChannels.map((e) => e.key); });
    ok(`${label}: scan ${on ? 'on adds the channel as AI' : 'off adds nothing'}`, on ? st.includes('@scanner') : st.length === 0, JSON.stringify(st));
    await p.close();
  }
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
