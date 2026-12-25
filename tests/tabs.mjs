import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const dirs = process.argv[2] ? [['old 1.6.7', '/tmp/old/focus-for-youtube']] : [['new', '/home/claude/newext/dist']];
let fails = 0;
const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
for (const [label, dist] of dirs) {
  const ctx = await chromium.launchPersistentContext('/tmp/ext-prof5-' + Date.now(), { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const seed = await ctx.newPage();
  await seed.goto(`chrome-extension://${id}/options/index.html`);
  await seed.evaluate(async () => {
    const mk = (p, n) => Array.from({ length: n }, (_, i) => ({ key: '@' + p + i, name: p + ' channel ' + i, at: Date.now() }));
    const phrases = {}; for (let i = 0; i < 15000; i++) phrases['word' + i + ' phrase' + (i % 97)] = [i % 9, i % 5];
    await chrome.storage.local.set({ aiFilterSettings: { enabled: true, blockedChannels: mk('blk', 50000), aiChannels: mk('ai', 3000), allowedChannels: mk('ok', 3000), reviewChannels: mk('rev', 500), learnWords: true }, aifLearn: { p: phrases, dismissed: [], names: {}, src: {}, ac: 0, oc: 0 }, aifMigrated: 2 });
  });
  await seed.close();
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(`chrome-extension://${id}/options/index.html`);
  await pg.waitForTimeout(600);
  const tabs = await pg.$$eval('#tabs button', (b) => b.map((x) => x.textContent));
  console.log(label, 'tabs:', tabs.join(' | '));
  const loaded = () => pg.$$eval('iframe', (f) => f.map((x) => !!x.getAttribute('src')));
  console.log(label, 'frames with a page loaded at start:', JSON.stringify(await loaded()));
  const timeTab = async (name) => {
    const t0 = Date.now();
    await pg.click(`#tabs button:text-is("${name}")`);
    const find = () => pg.frames().find((f) => f.url().includes('aifilter.html') && (name.includes('Lists') ? f.url().includes('view=lists') : !f.url().includes('view=lists')));
    let frame = find(); for (let i = 0; i < 40 && !frame; i++) { await pg.waitForTimeout(50); frame = find(); } // its page starts loading a moment after the click
    if (!frame) return null;
    await frame.waitForFunction(() => document.querySelector('#saved') && document.body.scrollHeight > 300, null, { timeout: 20000 }).catch(() => {});
    await frame.waitForTimeout(100);
    return { ms: Date.now() - t0, frame };
  };
  const a = await timeTab('AI Filter');
  console.log(label, 'AI Filter tab ready in', a?.ms, 'ms');
  if (label === 'new') {
    ok('AI Filter view hides the lists sections', await a.frame.evaluate(() => getComputedStyle(document.getElementById('importSection')).display === 'none' && getComputedStyle(document.getElementById('learnSection')).display === 'none'));
    ok('AI Filter view shows AI and allowed lists, not the Blocked list', await a.frame.evaluate(() => document.querySelectorAll('#aiChannels li').length > 100 && getComputedStyle(document.getElementById('blockedChannels').closest('section')).display === 'none' && getComputedStyle(document.getElementById('hoverBlock').closest('section')).display === 'none'));
    await pg.click('#tabs button:text-is("Channels")');
    await pg.waitForTimeout(1500);
    const bf = pg.frames().find((f) => f.url().includes('view=blocked'));
    ok('Blocked channels frame loads in Channels', !!bf && await bf.evaluate(() => document.querySelectorAll('#blockedChannels li').length > 100 && getComputedStyle(document.getElementById('hoverBlock').closest('section')).display !== 'none' && getComputedStyle(document.getElementById('importSection')).display === 'none'));
    const b = await timeTab('AI Lists');
    console.log(label, 'AI Lists tab ready in', b?.ms, 'ms');
    ok('Sponsor Skip tab is still not loaded', (await loaded()).filter(Boolean).length === 3, JSON.stringify(await loaded()));
    ok('Lists view hides the settings sections, shows its own', await b.frame.evaluate(() => getComputedStyle(document.getElementById('blockedChannels').closest('section')).display === 'none' && getComputedStyle(document.getElementById('importSection')).display !== 'none' && document.querySelectorAll('#reviewChannels li').length > 0));
    ok('Lists view: learned words and archive controls present', await b.frame.evaluate(() => getComputedStyle(document.getElementById('learnSection')).display !== 'none' && getComputedStyle(document.getElementById('archiveDays').closest('section')).display !== 'none'));
    ok('Lists view has no blocked-channel rows drawn', await b.frame.evaluate(() => document.querySelectorAll('#blockedChannels li').length === 0));
    // a change in one tab shows in the other
    await b.frame.evaluate(() => chrome.runtime.sendMessage({ type: 'aif:update', op: { op: 'add', list: 'allowedChannels', channel: { handle: '@newone', name: 'Newone' } } }));
    await pg.waitForTimeout(500);
    ok('a change made in one tab appears in the other', await a.frame.evaluate(() => [...document.querySelectorAll('#allowedChannels li')].some((l) => /newone/i.test(l.textContent))));
  }
  console.log(label, 'page errors:', errs.length ? errs : 'none');
  await ctx.close();
}
console.log(fails ? fails + ' FAILED' : 'DONE');
