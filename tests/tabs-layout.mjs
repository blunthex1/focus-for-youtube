// The Focus settings tabs: short names that fit in at most two rows in the popup, each setting on the tab chosen for it, headings in Hide.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const dist = '/home/claude/newext/dist';
let fails = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
const ctx = await chromium.launchPersistentContext('/tmp/ext-prof6-' + Date.now(), { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
const pg = await ctx.newPage();
await pg.setViewportSize({ width: 400, height: 600 });
await pg.goto(`chrome-extension://${id}/options/index.html?popup`);
await pg.waitForTimeout(600);
const tabs = await pg.$$eval('#tabs button', (b) => b.map((x) => x.textContent));
ok('tab names', JSON.stringify(tabs) === JSON.stringify(['Layout', 'Player', 'Hide', 'Channels', 'Audio', 'AI Filter', 'AI Lists', 'Sponsor', 'Tools']), tabs.join(' | '));
const rows = await pg.$$eval('#tabs button', (b) => new Set(b.map((x) => x.offsetTop)).size);
ok('tabs fit in at most two rows in the popup', rows <= 2, rows + ' rows');
const where = {};
for (const [i, name] of tabs.entries()) {
  await pg.click(`#tabs button:text-is("${name}")`);
  where[name] = await pg.$$eval('.pane:not([hidden]) [id^="opt-"]', (e) => e.map((x) => x.id.slice(4)));
}
const has = (tab, key) => where[tab]?.includes(key);
ok('Layout: theater, theme, thumbnails per row, zoom animation', ['forced_theater_mode', 'theme', 'change_thumbnails_per_row', 'disable_page_transition', 'header_position'].every((k) => has('Layout', k)) && where.Layout.length === 13, where.Layout.length);
ok('Player: quality, progress bar color, auto dark switch, transparent background', ['player_quality', 'player_color', 'auto_dark_colors', 'player_transparent_background'].every((k) => has('Player', k)) && where.Player.length === 11, where.Player.length);
ok('Hide: shelves, buttons and the player clutter in one tab', ['hide_ai_summary', 'subscribe', 'hide_more_button', 'ambient_lighting', 'popup_ad'].every((k) => has('Hide', k)) && where.Hide.length === 29, where.Hide.length);
ok('Channels and Audio unchanged', where.Channels.length === 3 && where.Audio.length === 8);
await pg.click('#tabs button:text-is("Hide")');
const heads = await pg.$$eval('.pane:not([hidden]) .group-title', (h) => h.map((x) => x.textContent));
ok('Hide has three headings', JSON.stringify(heads) === JSON.stringify(['Feeds and home page', 'Video page', 'Player clutter']), heads.join(' | '));
// every setting is still reachable exactly once
const all = Object.values(where).flat();
ok('67 settings, each shown once', all.length === 67 && new Set(all).size === 67, all.length);
ok('the two diagnostics switches sit on the Tools tab', ['fit_trace', 'controls_trace', 'autoplay_trace'].every((k) => has('Tools', k)), JSON.stringify(where.Backup || null));
await pg.screenshot({ path: '/tmp/tabs-popup.png', clip: { x: 0, y: 0, width: 400, height: 200 } });
await ctx.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
