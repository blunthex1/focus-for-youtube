// hide_members_only, hide_premieres, hide_related_sidebar on mock pages (real extension loaded).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
let f = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) f++; };
const ctx = await chromium.launchPersistentContext('/tmp/feeds' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 600));
const box = 'style="display:block;width:300px;height:80px"';
const HOME = `<html><body><ytd-app><ytd-rich-grid-renderer>
<ytd-rich-item-renderer id="old-members" ${box}><ytd-badge-supported-renderer><div class="badge badge-style-type-members-only"><span>Members only</span></div></ytd-badge-supported-renderer>x</ytd-rich-item-renderer>
<ytd-rich-item-renderer id="new-members" ${box}><yt-lockup-view-model><badge-shape aria-label="Members only"><div class="yt-badge-shape__text">Members only</div></badge-shape></yt-lockup-view-model>x</ytd-rich-item-renderer>
<ytd-rich-item-renderer id="late-members" ${box}><yt-lockup-view-model><div id="slot"></div></yt-lockup-view-model>x</ytd-rich-item-renderer>
<ytd-rich-item-renderer id="premiere" ${box}><ytd-thumbnail><ytd-thumbnail-overlay-time-status-renderer overlay-style="UPCOMING">Premieres in 3 hours</ytd-thumbnail-overlay-time-status-renderer></ytd-thumbnail>x</ytd-rich-item-renderer>
<ytd-rich-item-renderer id="premiere-badge" ${box}><yt-lockup-view-model><badge-shape><div class="yt-badge-shape__text">Premiere</div></badge-shape></yt-lockup-view-model>x</ytd-rich-item-renderer>
<ytd-rich-item-renderer id="plain" ${box}><yt-lockup-view-model><badge-shape><div class="yt-badge-shape__text">New</div></badge-shape></yt-lockup-view-model>a normal video</ytd-rich-item-renderer>
</ytd-rich-grid-renderer></ytd-app><script>setTimeout(()=>{document.getElementById('slot').innerHTML='<badge-shape><div class="yt-badge-shape__text">Members only</div></badge-shape>'},1500)</script></body></html>`;
const WATCH = `<html><body><ytd-app><ytd-watch-flexy><div id="primary"><div id="player" ${box}>video</div></div><div id="secondary"><div id="chat" ${box}>chat</div><div id="related" ${box}>recommended</div></div></ytd-watch-flexy></ytd-app></body></html>`;
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: r.request().url().includes('/watch') ? WATCH : r.request().url().includes('/@chan') ? HOME : HOME }));
const shown = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('ytd-rich-item-renderer')].map((e) => [e.id, getComputedStyle(e).display !== 'none'])));
const set = (s) => sw.evaluate((x) => chrome.storage.local.clear().then(() => chrome.storage.local.set(x)), s);
let p;
await set({}); p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(3000);
let v = await shown(p);
ok('both off: everything shows', Object.values(v).every(Boolean), JSON.stringify(v));
await p.close();
await set({ hide_members_only: true }); p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(3000);
v = await shown(p);
ok('members on: all three members cards hidden (old badge, new badge, badge that arrives late)', !v['old-members'] && !v['new-members'] && !v['late-members'], JSON.stringify(v));
ok('members on: premieres and plain videos stay', v.premiere && v['premiere-badge'] && v.plain);
await p.close();
await set({ hide_premieres: true }); p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(3000);
v = await shown(p);
ok('premieres on: both premiere cards hidden', !v.premiere && !v['premiere-badge'], JSON.stringify(v));
ok('premieres on: members and plain videos stay', v['old-members'] && v['new-members'] && v.plain);
await p.close();
await set({ hide_members_only: true, hide_premieres: true }); p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(3000);
v = await shown(p);
ok('both on: only the plain video is left', Object.entries(v).filter(([, s]) => s).map(([k]) => k).join() === 'plain', JSON.stringify(v));
// switching off again shows them (no reload)
await set({}); await p.waitForTimeout(800);
v = await shown(p);
ok('switching both off shows them again', Object.values(v).every(Boolean), JSON.stringify(v));
await p.close();
// on -> off -> on again must hide them again (without reloading)
await set({ hide_members_only: true, hide_premieres: true }); p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(2500);
v = await shown(p);
ok('toggle: on hides', !v['old-members'] && !v.premiere && v.plain);
await set({}); await p.waitForTimeout(800);
v = await shown(p);
ok('toggle: off shows them', Object.values(v).every(Boolean));
await set({ hide_members_only: true, hide_premieres: true }); await p.waitForTimeout(1500);
v = await shown(p);
ok('toggle: on again hides them again', !v['old-members'] && !v['new-members'] && !v['late-members'] && !v.premiere && !v['premiere-badge'] && v.plain, JSON.stringify(v));
await set({ hide_members_only: true }); await p.waitForTimeout(1500);
v = await shown(p);
ok('toggle: only members on -> premieres show, members hidden', !v['old-members'] && v.premiere && v['premiere-badge'], JSON.stringify(v));
await p.close();
// a card that YouTube reuses for a different video is shown again
await set({ hide_members_only: true }); p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(2500);
let before = await shown(p);
await p.evaluate(() => { const c = document.getElementById('old-members'); c.querySelector('ytd-badge-supported-renderer').remove(); c.append(document.createElement('span')); });
await p.waitForTimeout(1500);
let after = await shown(p);
ok('a marked card whose badge is gone is shown again', before['old-members'] === false && after['old-members'] === true, JSON.stringify([before['old-members'], after['old-members']]));
await p.evaluate(() => { const c = document.getElementById('plain'); const w = document.createElement('badge-shape'); w.innerHTML = '<div class="yt-badge-shape__text">Members only</div>'; c.querySelector('yt-lockup-view-model').append(w); });
await p.waitForTimeout(1500);
after = await shown(p);
ok('a badge added later inside an existing card hides it', after.plain === false, JSON.stringify(after.plain));
await p.close();
// channel pages too (members-only videos are mostly seen there); playlists are left alone
await set({ hide_members_only: true, hide_premieres: true }); p = await ctx.newPage(); await p.goto('https://www.youtube.com/@chan/videos'); await p.waitForTimeout(3000);
v = await shown(p);
ok('a channel page hides them too', !v['old-members'] && !v['new-members'] && !v.premiere && v.plain, JSON.stringify(v));
await p.close();
p = await ctx.newPage(); await p.goto('https://www.youtube.com/playlist?list=PL1'); await p.waitForTimeout(3000);
v = await shown(p);
ok('a playlist page is left alone', Object.values(v).every(Boolean), JSON.stringify(v));
await p.close();
// side bar
const side = async (s) => { await set(s); const q = await ctx.newPage(); await q.goto('https://www.youtube.com/watch?v=abc'); await q.waitForTimeout(1500); const r = await q.evaluate(() => ({ related: getComputedStyle(document.getElementById('related')).display !== 'none', chat: getComputedStyle(document.getElementById('chat')).display !== 'none', player: getComputedStyle(document.getElementById('player')).display !== 'none' })); await q.close(); return r; };
let r = await side({});
ok('side bar off: recommended shows', r.related && r.chat && r.player, JSON.stringify(r));
r = await side({ hide_related_sidebar: true });
ok('side bar on: recommended hidden, chat and player stay', !r.related && r.chat && r.player, JSON.stringify(r));
await ctx.close(); console.log(f ? f + ' FAILED' : 'ALL PASS'); process.exit(f ? 1 : 0);
