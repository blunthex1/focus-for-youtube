// Bugs found in the December 2026 review, settings part (each check failed on the 1.9.5 build before the fixes): keywords typed just before closing, a backup
// that can't be saved, a 21st imported list, channels blocked from a /channel/UC... page, tabs and the AI Filter / Sponsor tabs while searching.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const EXT = new URL('../dist', import.meta.url).pathname;
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function lists() {
  const out = await build({ stdin: { contents: "export * from './src/aifilter/core/sets.js'; export { channelInList, addChannel } from './src/aifilter/core/rules.js';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'js' }, bundle: true, format: 'esm', write: false, logLevel: 'error' });
  const S = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const mem = () => { const d = {}, api = { d, full: false, storage: { local: {
    get: async (k) => structuredClone(k == null ? d : Object.fromEntries((Array.isArray(k) ? k : [k]).filter((x) => x in d).map((x) => [x, d[x]]))),
    set: async (o) => { if (api.full) throw new Error('QUOTA_BYTES quota exceeded'); Object.assign(d, structuredClone(o)); }, remove: async (k) => { for (const x of [].concat(k)) delete d[x]; } } } }; return api; };
  const ch = (n) => Array.from({ length: n }, (_, i) => ({ handle: '@c' + i, name: 'C ' + i })), add = (api, i) => S.importSet(api, { source: { id: 'l' + i, label: 'List ' + i }, channels: ch(3), mode: 'replace' });
  let api = mem(); await S.importSet(api, { source: { id: 'mine', label: 'My list' }, channels: ch(500), mode: 'replace' }); const backup = await S.exportAiData(api);
  await add(api, 2); api.full = true; let error = null; try { await S.restoreAll(api, backup); } catch (e) { error = e.message; } api.full = false;
  // a real full storage still has room for what was in it, so also: only the first write of the backup fails
  const left = (await S.loadSetIndex(api)).map((m) => m.label).sort().join(', ');
  ok('backup that cannot be saved: an error, and the lists you had stay', !!error && left === 'List 2, My list', `${error}; lists: ${left}`);
  await S.restoreAll(api, backup); const now = (await S.loadSetIndex(api)).map((m) => m.label).join(', ');
  ok('backup that can be saved replaces the lists, nothing left over', now === 'My list' && !Object.keys(api.d).some((k) => /l2$/.test(k)), now);
  api = mem(); for (let i = 1; i <= 20; i++) await add(api, i); error = null; try { await add(api, 21); } catch (e) { error = e.message; }
  ok('a 21st imported list is refused with an error, not saved and ignored', !!error && (await S.loadSetIndex(api)).length === 20 && !Object.keys(api.d).some((k) => /l21$/.test(k)), String(error));
  await add(api, 5); ok('... and importing one of the 20 again still works', (await S.loadSetIndex(api)).length === 20);
  const blocked = S.addChannel([], { id: 'UCabcdefghijklmnopqrstuv', handle: '@somechannel', name: 'Some Channel' });
  ok('a channel blocked from its /channel/UC... page is blocked on cards that link to its @name, and by its ID', !!S.channelInList({ handle: '@somechannel', name: 'Some Channel' }, blocked) && !!S.channelInList({ id: 'UCabcdefghijklmnopqrstuv', name: 'Renamed' }, blocked));
}
async function settings() {
  const ctx = await chromium.launchPersistentContext('/tmp/yrl' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker')); await sleep(800); const base = `chrome-extension://${sw.url().split('/')[2]}/options/`;
  const saved = () => sw.evaluate(() => chrome.storage.local.get('aiFilterSettings').then((d) => ({ block: d.aiFilterSettings?.customKeywords || [], ignore: d.aiFilterSettings?.ignoredKeywords || [] })));
  const type = (pg, id, v) => pg.evaluate(([id, v]) => { const b = document.getElementById(id); b.value = v; b.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
  let pg = await ctx.newPage(); await pg.goto(base + 'aifilter.html?embed'); await sleep(700);
  await type(pg, 'customKeywords', 'robot voice'); await sleep(150); await type(pg, 'ignoredKeywords', 'midjourney'); await sleep(1200); let s = await saved();
  ok('keywords: two boxes filled in quickly are both saved', s.block.includes('robot voice') && s.ignore.includes('midjourney'), JSON.stringify(s));
  await type(pg, 'customKeywords', 'robot voice\nfake singer'); await sleep(150); await pg.close(); await sleep(1000); s = await saved();
  ok('keywords: what you typed just before closing is saved', s.block.includes('fake singer'), JSON.stringify(s));
  pg = await ctx.newPage(); await pg.setViewportSize({ width: 420, height: 600 }); await pg.goto(base + 'index.html?popup'); await sleep(800);
  const shown = () => pg.evaluate(() => [...document.querySelectorAll('.pane:not([hidden]) .row')].filter((r) => r.getClientRects().length > 0).length);
  await pg.click('#tabs button:text-is("Hide")'); const normal = await shown(); await pg.fill('#q', 'boost'); await pg.click('#tabs button:text-is("Hide")'); const after = await shown();
  ok('popup: clicking a tab while searching shows the whole tab', normal > 1 && after === normal, `${after} of ${normal} rows`);
  const labels = await pg.evaluate(() => [...document.querySelectorAll('.pane .row')].map((r) => ({ id: r.querySelector('[id^="opt-"]').id, label: r.querySelector('label').textContent.trim() }))); const missing = [];
  for (const l of labels) { await pg.fill('#q', l.label); if (!(await pg.evaluate((id) => document.getElementById(id).closest('.row').getClientRects().length > 0, l.id))) missing.push(l.label); }
  ok(`popup: every one of the ${labels.length} settings can be found by its own name`, labels.length > 50 && !missing.length, missing.join(', '));
  await ctx.close();
}
for (const j of [lists, settings]) { try { await j(); } catch (e) { ok('no error', false, e && e.message); } }
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
