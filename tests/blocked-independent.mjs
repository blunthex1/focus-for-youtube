import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const out = await build({ stdin: { contents: "import { createFilter } from '/home/claude/newext/src/aifilter/core/engine.js'; import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js'; window.start = (init) => { const st = memoryStorage(init); window.st = st; window.f = createFilter({ storage: st }); window.f.init(); };", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const css = fs.readFileSync('/home/claude/newext/src/aifilter/core/filter.css', 'utf8');
const card = (id, h, n, t) => `<ytd-rich-item-renderer id="${id}" style="display:block;width:300px;height:60px"><a id="video-title" href="/watch?v=${id}">${t}</a><div><a href="/@${h}"><yt-avatar-shape style="display:block;width:20px;height:20px"></yt-avatar-shape></a></div><ytd-channel-name><a href="/@${h}">${n}</a></ytd-channel-name></ytd-rich-item-renderer>`;
let fails = 0;
const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
const b = await chromium.launch({ channel: 'chromium' });
for (const enabled of [true, false]) for (const hoverBlock of [false, true]) {
  const pg = await b.newPage();
  await pg.setContent(`<html><head><style>${css}</style></head><body>${card('blk', 'nope', 'Nope', 'Hello')}${card('ai', 'slop', 'Slop', 'Hi')}${card('kw', 'kw', 'Kw', 'made with ai film')}${card('ok', 'fine', 'Fine', 'Cooking')}</body></html>`);
  await pg.addScriptTag({ content: out.outputFiles[0].text });
  await pg.evaluate((s) => window.start({ ...s, blockedChannels: [{ key: '@nope', name: 'Nope' }], aiChannels: [{ key: '@slop', name: 'Slop' }] }), { enabled, hoverBlock });
  await pg.waitForTimeout(500);
  const hidden = async (id) => !(await pg.isVisible('#' + id));
  const tag = `AI filter ${enabled ? 'on' : 'off'}, hover ${hoverBlock ? 'on' : 'off'}`;
  ok(`${tag}: Blocked list hides its channel`, await hidden('blk'));
  ok(`${tag}: AI list and keywords ${enabled ? 'hide' : 'do nothing'}`, enabled ? (await hidden('ai')) && (await hidden('kw')) : !(await hidden('ai')) && !(await hidden('kw')));
  ok(`${tag}: other video shown`, !(await hidden('ok')));
  await pg.close();
}
// the Blocked list has its own switch
{
  const pg = await b.newPage();
  await pg.setContent(`<html><head><style>${css}</style></head><body>${card('blk', 'nope', 'Nope', 'Hello')}${card('ok', 'fine', 'Fine', 'Cooking')}</body></html>`);
  await pg.addScriptTag({ content: out.outputFiles[0].text });
  await pg.evaluate(() => window.start({ enabled: false, blockedChannels: [{ key: '@nope', name: 'Nope' }] }));
  await pg.waitForTimeout(400);
  ok('Blocked switch on (default): hidden', !(await pg.isVisible('#blk')));
  await pg.evaluate(() => window.st.update({ op: 'patch', patch: { blockedEnabled: false } }));
  await pg.waitForTimeout(500);
  ok('Blocked switch off: shown again, list kept', (await pg.isVisible('#blk')) && (await pg.evaluate(async () => (await window.st.load()).blockedChannels.length)) === 1);
  await pg.evaluate(() => window.st.update({ op: 'patch', patch: { blockedEnabled: true } }));
  await pg.waitForTimeout(500);
  ok('Blocked switch back on: hidden again', !(await pg.isVisible('#blk')));
  await pg.close();
}
// off: the hover button offers only plain Block
{
  const pg = await b.newPage();
  await pg.setContent(`<html><head><style>${css}</style></head><body>${card('x', 'fine', 'Fine', 'Cooking')}</body></html>`);
  await pg.addScriptTag({ content: out.outputFiles[0].text });
  await pg.evaluate(() => window.start({ enabled: false, hoverBlock: true }));
  await pg.waitForTimeout(400);
  await pg.hover('#x');
  ok('AI filter off: hover button has no "Block as AI" choice', (await pg.$$('#x .aif-hoverblock .aif-l3')).length === 0 && (await pg.$$('#x .aif-hoverblock .aif-l2')).length === 1);
  await pg.close();
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
