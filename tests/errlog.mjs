import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) f++; };
// pure parts
const out = await build({ entryPoints: ['/home/claude/newext/src/shared/errlog.js'], bundle: true, format: 'esm', write: false });
fs.writeFileSync('/tmp/errlog-bundle.mjs', out.outputFiles[0].text);
const m = await import('/tmp/errlog-bundle.mjs');
ok('source names', m.sourceOf('chrome-extension://abc/aifilter.js') === 'AI Filter' && m.sourceOf('at x (chrome-extension://abc/page.js:10:5)') === 'Page script' && m.sourceOf('') === 'Extension');
ok('page kinds, no addresses', m.pageKind('/') === 'home' && m.pageKind('/watch') === 'watch' && m.pageKind('/@someone/videos') === 'channel' && m.pageKind('/results') === 'search' && m.pageKind('/xyz') === 'other');
let log = m.addEntry([], { src: 'AI Filter', msg: 'boom', page: 'home' }, 1000);
log = m.addEntry(log, { src: 'AI Filter', msg: 'boom', page: 'watch' }, 2000);
ok('the same error raises its count and time', log.length === 1 && log[0].n === 2 && log[0].first === 1000 && log[0].last === 2000 && log[0].page === 'watch');
log = m.addEntry(log, { src: 'Audio', msg: 'other' }, 3000);
ok('newest first', log[0].msg === 'other' && log[1].msg === 'boom');
let big = []; for (let i = 0; i < 80; i++) big = m.addEntry(big, { src: 'x', msg: 'e' + i }, i);
ok('at most 30 kept, newest', big.length === 30 && big[0].msg === 'e79');
ok('addresses and queries are stripped, text is clipped', !JSON.stringify(m.addEntry([], { src: 'a', msg: 'failed https://x.test/p?token=SECRET123 ok' })).includes('SECRET123') && m.addEntry([], { src: 'a', msg: 'z'.repeat(1000) })[0].msg.length === 300);
ok('junk is ignored', m.cleanLog('nope').length === 0 && m.cleanLog([null, {}, { msg: '' }]).length === 0 && m.addEntry([], { src: 'a', msg: '' }).length === 0);
// in the real extension
const EXT = '/home/claude/newext/dist';
const ctx = await chromium.launchPersistentContext('/tmp/errlog' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2]; await new Promise((r) => setTimeout(r, 700));
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<html><body><ytd-app>x</ytd-app></body></html>' }));
const get = () => sw.evaluate(() => chrome.storage.local.get('focusErrorLog').then((d) => d.focusErrorLog || []));
await sw.evaluate(() => chrome.storage.local.remove('focusErrorLog'));
const p = await ctx.newPage(); await p.goto('https://www.youtube.com/watch?v=abc'); await p.waitForTimeout(800);
// 1. a page feature that caught its own error (the event page/main.js sends)
await p.evaluate(() => { document.dispatchEvent(new CustomEvent('it-error', { detail: JSON.stringify({ name: 'quality', msg: 'quality: boom' }) })); });
await p.waitForTimeout(500);
let l = await get();
ok('a caught page-script error is logged with the kind of page', l.length === 1 && l[0].src === 'Page script' && /boom/.test(l[0].msg) && l[0].page === 'watch', JSON.stringify(l));
// 2. an error from the website itself is NOT logged
await p.evaluate(() => { setTimeout(() => { throw new Error('site error from youtube'); }, 0); Promise.reject(new Error('site rejection')); });
await p.waitForTimeout(600);
l = await get();
ok("the website's own errors are not logged", l.length === 1, l.map((x) => x.msg).join(' | '));
// 2b. a page cannot fake an extension error with a made-up event
await p.evaluate((id) => { window.dispatchEvent(new ErrorEvent('error', { message: 'forged', filename: 'chrome-extension://' + id + '/aifilter.js' })); }, id);
await p.waitForTimeout(500);
l = await get();
ok('a faked error event is ignored', l.length === 1 && !l.some((x) => x.msg === 'forged'));
// 3. the same error repeated -> one entry with a count
await p.evaluate(() => { document.dispatchEvent(new CustomEvent('it-error', { detail: JSON.stringify({ name: 'quality', msg: 'quality: boom' }) })); });
await p.waitForTimeout(5400);
await p.evaluate(() => { document.dispatchEvent(new CustomEvent('it-error', { detail: JSON.stringify({ name: 'quality', msg: 'quality: boom' }) })); });
await p.waitForTimeout(500);
l = await get();
ok('repeats are one entry with a count', l.length === 1 && l[0].n >= 2, JSON.stringify(l.map((x) => x.n)));
// 4. a message that is not from the extension itself is refused (a web page cannot write to the log)
await p.evaluate(() => { try { chrome.runtime?.sendMessage?.({ type: 'focus:error', entry: { src: 'x', msg: 'forged' } }); } catch {} });
l = await get();
ok('nothing forged in', !l.some((x) => x.msg === 'forged'));
// 5. the page: shown on the Tools tab, copy and clear
const s = await ctx.newPage(); await s.goto(`chrome-extension://${id}/options/index.html`); await s.waitForTimeout(600);
await s.click('#tabs button:text-is("Tools")'); await s.waitForTimeout(400);
const items = await s.$$eval('.diag-item', (e) => e.map((x) => x.textContent));
ok('Diagnostics box lists it', items.length === 1 && /Page script/.test(items[0]) && /boom/.test(items[0]), items.join(' / ').slice(0, 120));
await sw.evaluate(() => chrome.runtime.getManifest());
await s.getByText('Clear', { exact: true }).click(); await s.waitForTimeout(500);
ok('Clear empties it', (await get()).length === 0 && (await s.textContent('.diag-list')).includes('No errors recorded'));
// 6. the settings backup does not carry the log
await sw.evaluate(() => chrome.storage.local.set({ focusErrorLog: [{ src: 'x', msg: 'm', n: 1, first: 1, last: 1 }] }));
await s.reload(); await s.waitForTimeout(500); await s.click('#tabs button:text-is("Tools")');
const [dl] = await Promise.all([s.waitForEvent('download'), s.getByText('Export settings', { exact: true }).click()]);
await dl.saveAs('/tmp/errlog-backup.json');
ok('the export does not include the error log', !fs.readFileSync('/tmp/errlog-backup.json', 'utf8').includes('focusErrorLog'));
await ctx.close(); console.log(f ? f + ' FAILED' : 'ALL PASS'); process.exit(f ? 1 : 0);
