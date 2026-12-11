import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) f++; };
const EXT = '/home/claude/newext/dist';
const ctx = await chromium.launchPersistentContext('/tmp/exl' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2]; await new Promise((r) => setTimeout(r, 700));
await sw.evaluate(() => chrome.storage.local.set({ aifMigrated: 2, aiFilterSettings: { enabled: true,
  aiChannels: [{ key: '@cozycabin', name: 'Cozy Cabin', at: Date.now() }, { key: 'UCabcdefghijklmnopqrstuv', name: 'Some Channel', at: Date.now() }, { key: 'name:Just A Name', name: 'Just A Name', at: Date.now() }],
  blockedChannels: [{ key: '@blk', name: 'Blk' }], allowedChannels: [], reviewChannels: [] } }));
const p = await ctx.newPage(); await p.goto(`chrome-extension://${id}/options/aifilter.html?embed`); await p.waitForTimeout(800);
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#aiExport')]);
await dl.saveAs('/tmp/ai-channels.txt');
const txt = fs.readFileSync('/tmp/ai-channels.txt', 'utf8');
ok('file name', dl.suggestedFilename() === 'ai-channels.txt');
ok('one channel per line: handle, channel id, plain name', txt.trim().split('\n').sort().join('|') === ['@cozycabin', 'UCabcdefghijklmnopqrstuv', 'Just A Name'].sort().join('|'), JSON.stringify(txt));
await p.goto(`chrome-extension://${id}/options/aifilter.html?embed&view=blocked`); await p.waitForTimeout(700);
const [d2] = await Promise.all([p.waitForEvent('download'), p.click('#blockedExport')]);
await d2.saveAs('/tmp/blocked-channels.txt');
ok('blocked list exports too', fs.readFileSync('/tmp/blocked-channels.txt', 'utf8').trim() === '@blk' && d2.suggestedFilename() === 'blocked-channels.txt');
// the same file imports back as a list (round trip)
await p.goto(`chrome-extension://${id}/options/aifilter.html?embed&view=lists`); await p.waitForTimeout(700);
await p.setInputFiles('#aiImportFile', '/tmp/ai-channels.txt'); await p.waitForTimeout(1500);
const info = await sw.evaluate(async () => (await chrome.storage.local.get('aifSetIndex')).aifSetIndex);
ok('the exported file imports back as an imported list', Array.isArray(info) && info.length === 1 && info[0].count >= 2, JSON.stringify(info));
await ctx.close(); console.log(f ? f + ' FAILED' : 'ALL PASS'); process.exit(f ? 1 : 0);
