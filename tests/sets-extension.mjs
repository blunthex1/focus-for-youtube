import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const dist = '/home/claude/newext/dist';
const ctx = await chromium.launchPersistentContext('/tmp/ext-prof-' + Date.now(), { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
let fails = 0;
const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
const pg = await ctx.newPage();
await pg.goto(`chrome-extension://${id}/options/index.html`);
await pg.waitForTimeout(800);
// old-format data, as 1.5.3 left it
await pg.evaluate(async () => {
  const list = Array.from({ length: 3000 }, (_, i) => ({ key: '@old' + i, name: 'old' + i }));
  await chrome.storage.local.remove(['aifMigrated', 'aifSetIndex']);
  await chrome.storage.local.set({ aiFilterSettings: { enabled: true, aiChannels: list, blockedChannels: [{ key: '@blk', name: 'blk' }] } });
});
await pg.evaluate(() => chrome.runtime.sendMessage({ type: 'aif:sets', op: { op: 'archiveNow' } }));
await pg.waitForTimeout(500);
const st = await pg.evaluate(async () => { const d = await chrome.storage.local.get(null); return { ai: d.aiFilterSettings.aiChannels.length, blocked: d.aiFilterSettings.blockedChannels.length, index: d.aifSetIndex, mig: d.aifMigrated }; });
ok('startup conversion', st.ai === 0 && st.blocked === 1 && st.index?.[0]?.count === 3000 && st.mig === 2, JSON.stringify(st));
// block as AI through the background queue, then export from the Backup pane
await pg.evaluate(() => chrome.runtime.sendMessage({ type: 'aif:update', op: { op: 'add', list: 'aiChannels', channel: { handle: '@mine', name: 'mine' } } }));
await pg.evaluate(() => { const t = [...document.querySelectorAll('nav button, .tabs button, button')].find((b) => /^Tools$/.test(b.textContent)); t?.click(); });
const [dl] = await Promise.all([pg.waitForEvent('download'), pg.getByText('Export settings', { exact: true }).click()]);
const file = '/tmp/backup-new.json';
await dl.saveAs(file);
const name = dl.suggestedFilename();
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
ok('file name has the version', new RegExp('^focus-for-youtube-v' + JSON.parse((await import('node:fs')).readFileSync(new URL('../manifest.json', import.meta.url), 'utf8')).version.replace(/\./g, '\\.') + '-settings-').test(name), name);
ok('marker and new key present, old key absent', data._focusBackup?.format === 2 && data.aiFilter2 && !data.aiFilterSettings, Object.keys(data).join());
ok('file holds everything', data.aiFilter2.settings.aiChannels.length === 1 && Object.keys(data.aiFilter2.sets).length === 1);
console.log('file size KB', Math.round(fs.statSync(file).size / 1024));
// wipe and import it back
await pg.evaluate(async () => { await chrome.runtime.sendMessage({ type: 'aif:sets', op: { op: 'restoreAll', data: {} } }); });
await pg.setInputFiles('input[type=file][accept*="json"]', file);
await pg.waitForTimeout(500);
const msg = await pg.evaluate(() => document.querySelector('.backup .msg')?.textContent);
await pg.waitForTimeout(1500); await pg.waitForLoadState('load');
const back = await pg.evaluate(async () => { const d = await chrome.storage.local.get(null); return { mine: d.aiFilterSettings.aiChannels.length, blocked: d.aiFilterSettings.blockedChannels.length, n: d.aifSetIndex?.[0]?.count }; });
ok('round trip', back.mine === 1 && back.n === 3000, JSON.stringify(back));
ok('message names format and ignores marker', /new format/.test(msg) && !/not used/.test(msg), msg);
// an old-format backup
fs.writeFileSync('/tmp/backup-old.json', JSON.stringify({ aiFilterSettings: { aiChannels: Array.from({ length: 10 }, (_, i) => ({ key: '@x' + i, name: 'x' + i })), mode: 'blur' } }));
await pg.evaluate(() => { const t = [...document.querySelectorAll('button')].find((b) => /^Tools$/.test(b.textContent)); t?.click(); });
await pg.setInputFiles('input[type=file][accept*="json"]', '/tmp/backup-old.json');
await pg.waitForTimeout(500);
const msg2 = await pg.evaluate(() => document.querySelector('.backup .msg')?.textContent);
await pg.waitForTimeout(1500); await pg.waitForLoadState('load');
const b2 = await pg.evaluate(async () => { const d = await chrome.storage.local.get(null); return { ai: d.aiFilterSettings.aiChannels.length, n: d.aifSetIndex?.[0]?.count, mode: d.aiFilterSettings.mode }; });
ok('old backup converted', b2.ai === 0 && b2.n === 10 && b2.mode === 'blur' && /older format/.test(msg2), msg2 + ' ' + JSON.stringify(b2));
await ctx.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
