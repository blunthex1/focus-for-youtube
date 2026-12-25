// Bugs found in the December 2026 review, page part (each check failed on the 1.9.5 build before the fixes): channel links, day of the week, dark theme off,
// segments that mute, names with "and" or "&", an old video opened before a new one.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
async function session(body, settings) {
  const ctx = await chromium.launchPersistentContext('/tmp/yrg' + Date.now() + '-' + n++, { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker')); await sleep(800);
  const set = (o) => sw.evaluate((o) => chrome.storage.local.set(o), o), remove = (k) => sw.evaluate((k) => chrome.storage.local.remove(k), k);
  await set(settings); const page = { body };
  await ctx.route(/youtube\.com\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: page.body }));
  return { ctx, set, remove, page, open: async (path) => { const p = await ctx.newPage(); await p.goto('https://www.youtube.com' + path); return p; } };
}
const navigate = (p, url) => p.evaluate((url) => { document.dispatchEvent(new CustomEvent('yt-navigate-start', { detail: { url } })); history.pushState({}, '', url); document.dispatchEvent(new CustomEvent('yt-navigate-finish', { detail: {} })); }, url);

async function links() {
  const L = { home: '/@somechannel', about: '/@somechannel/about', shorts: '/@somechannel/shorts', shelf: '/@somechannel/videos?view=0&sort=dd&shelf_id=0', reused: '/@firstowner' };
  const f = await session(`<html><body><ytd-app>${Object.entries(L).map(([id, h]) => `<a id="${id}" href="${h}">${id}</a>`).join('')}</ytd-app></body></html>`, { channel_default_tab: '/videos' });
  const p = await f.open('/'); await sleep(1200); const href = (id) => p.evaluate((id) => { const u = new URL(document.getElementById(id).getAttribute('href'), location.href); return u.pathname + u.search; }, id);
  ok('channel links: only links to the channel itself are changed', (await href('home')) === '/@somechannel/videos' && (await href('about')) === L.about && (await href('shorts')) === L.shorts && (await href('shelf')) === L.shelf, [await href('about'), await href('shelf')].join(' '));
  await p.evaluate(() => document.getElementById('reused').setAttribute('href', '/@secondowner')); await sleep(1200);
  ok('channel links: a link YouTube reuses for the next channel follows it', (await href('reused')) === '/@secondowner/videos', await href('reused'));
  await f.set({ channel_default_tab: '/streams' }); await sleep(1000); ok('channel links: another tab chosen with the page open', (await href('home')) === '/@somechannel/streams', await href('home'));
  await f.remove('channel_default_tab'); await sleep(1000); ok('channel links: setting off: the links are normal again', (await href('home')) === '/@somechannel', await href('home'));
  await f.ctx.close();
}
async function day() {
  const f = await session(`<html><body><ytd-app><ytd-watch-flexy><div id="microformat"><script type="application/ld+json">{"uploadDate":"2024-03-15T12:00:00-07:00"}</script></div><div id="info"><span>1M views</span><span id="d">Mar 15, 2024</span></div></ytd-watch-flexy></ytd-app></body></html>`, { day_of_week: true });
  const p = await f.open('/watch?v=aaaaaaaaaaa'); await sleep(1200); const text = () => p.evaluate(() => document.getElementById('info').textContent); const on = await text();
  await f.remove('day_of_week'); await sleep(1200); const off = await text();
  ok('day of the week: shown, and gone again when switched off', /day/.test(on) && !/day/.test(off), `${on} | ${off}`); await f.ctx.close();
}
async function dark() {
  const f = await session('<html><body><ytd-app><ytd-masthead></ytd-masthead></ytd-app></body></html>', { theme: 'dark' }); const p = await f.open('/'); await sleep(800);
  const pref = async () => Number('0x' + (/f6=([0-9a-f]+)/i.exec((await f.ctx.cookies('https://www.youtube.com')).find((c) => c.name === 'PREF')?.value || '')?.[1] || 0)); const on = await pref();
  await f.remove('theme'); await sleep(1000); await p.reload(); await sleep(800); const off = await pref();
  ok('dark theme: switched off, YouTube\'s own dark setting is put back too', (on & 0x400) && !(off & 0x400), `f6 ${on.toString(16)}, then ${off.toString(16)}`); await f.ctx.close();
}
async function muted(mode) { // sponsor.js alone, with the lookup answered here (as in sponsor-seekback)
  const b = await chromium.launch({ channel: 'chromium' }); const p = await b.newPage();
  await p.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<div id="movie_player" class="html5-video-player"><video class="html5-main-video"></video></div>' }));
  await p.addInitScript((mode) => { window.chrome = { storage: { local: { get: async () => ({ sponsorSkipSettings: { enabled: true, categories: { sponsor: mode } } }), set: async () => {} }, onChanged: { addListener() {} } }, runtime: { sendMessage: async () => ({ ok: true, data: [{ videoID: 'abcdefghijk', segments: [{ category: 'sponsor', actionType: 'mute', segment: [30, 40], UUID: 'u1', videoDuration: 100 }] }] }) } }; }, mode);
  await p.goto('https://www.youtube.com/watch?v=abcdefghijk');
  await p.evaluate(() => { const v = document.querySelector('video'); let t = 10; Object.defineProperty(v, 'duration', { get: () => 100 }); Object.defineProperty(v, 'seeking', { get: () => false });
    Object.defineProperty(v, 'currentTime', { get: () => t, set: (x) => { t = x; v.dispatchEvent(new Event('seeking', { bubbles: true })); setTimeout(() => v.dispatchEvent(new Event('timeupdate', { bubbles: true })), 3); setTimeout(() => v.dispatchEvent(new Event('seeked', { bubbles: true })), 6); } });
    window.play = (x) => { t = x; v.dispatchEvent(new Event('timeupdate', { bubbles: true })); }; });
  await p.addScriptTag({ content: readFileSync(EXT + '/sponsor.js', 'utf8') }); await sleep(500);
  const at = async (x) => { await p.evaluate((x) => window.play(x), x); await sleep(80); return p.evaluate(() => document.querySelector('video').muted); };
  if (mode === 'auto') {
    const first = [await at(29), await at(31), await at(35), await at(41)]; await p.evaluate(() => { document.querySelector('video').currentTime = 25; }); await sleep(100); const second = [await at(29), await at(31), await at(35), await at(41)];
    ok('segments that mute: muted from start to end, also the second time', [first, second].every((s) => String(s) === 'false,true,true,false'), `${first} | ${second}`);
  } else {
    await at(31); await p.click('.sps-skip-button'); await at(32); const again = await p.evaluate(() => document.querySelectorAll('.sps-skip-button').length); ok('segments that mute: the button does not come back right after you pressed it', again === 0, again + ' button(s)');
  }
  await b.close();
}
async function names() {
  const R = 'yt-content-metadata-view-model__metadata-row', T = 'yt-core-attributed-string';
  const N = { a: ['pennandteller', 'Penn & Teller'], b: ['rhettandlink', 'Rhett and Link'], c: ['tyler', 'Tyler, The Creator'], d: ['mrbeast', 'MrBeast'], x: [null, 'Somebody Else and Friends'] };
  const card = (id, name) => `<yt-lockup-view-model id="${id}" style="display:block;width:300px;height:60px"><a href="/watch?v=${id}0000000000"><h3>Video</h3></a><div class="${R}"><span class="${T}">${name.replace('&', '&amp;')}</span></div><div class="${R}"><span class="${T}">1.2M views</span><span class="${T}">3 days ago</span></div></yt-lockup-view-model>`;
  const f = await session(`<html><body><ytd-app>${Object.entries(N).map(([k, [, name]]) => card(k, name)).join('')}</ytd-app></body></html>`, { aiFilterSettings: { enabled: true, blockedEnabled: true, blockedChannels: Object.values(N).filter(([h]) => h).map(([h, name]) => ({ key: '@' + h, name })) } });
  const p = await f.open('/results?search_query=x'); await sleep(1500); const shown = {}; for (const [k, [, name]] of Object.entries(N)) shown[name] = await p.evaluate((id) => document.getElementById(id).getClientRects().length > 0, k);
  ok('blocked channels with "and", "&" or a comma in the name are hidden on cards without a link; others are not', Object.entries(shown).every(([name, s]) => s === (name === N.x[1])), JSON.stringify(shown)); await f.ctx.close();
}
async function oldFirst() { // the page's own date tag stays that of the first video opened in the tab
  const watch = (id, date, title, ago) => `<html><body><meta itemprop="identifier" content="${id}"><meta itemprop="datePublished" content="${date}"><ytd-app><ytd-watch-flexy><div id="movie_player"></div><ytd-watch-metadata><div id="title"><h1>${title}</h1></div><div id="owner"><ytd-channel-name><a href="/@somebody">Somebody</a></ytd-channel-name></div><div id="info"><span>1K views</span><span id="when">${ago}</span></div><div id="description">hello</div></ytd-watch-metadata></ytd-watch-flexy></ytd-app></body></html>`;
  const f = await session(watch('ooooooooooo', '2015-06-01T10:00:00-07:00', 'Holiday 2015', '10 years ago'), { aiFilterSettings: { enabled: true, showPageBar: true, skipOldVideos: true, oldVideoYear: 2022 } });
  const p = await f.open('/watch?v=ooooooooooo'); await sleep(1500); const bar = () => p.evaluate(() => document.querySelector('.aif-bar-message, #aif-bar, [id^="aif"]')?.textContent ?? null); const before = await bar();
  await p.evaluate(() => { document.querySelector('#title h1').textContent = 'My AI generated short film'; document.getElementById('when').textContent = '3 days ago'; }); await navigate(p, '/watch?v=nnnnnnnnnnn'); await sleep(2500);
  ok('AI bar: a new video opened after an old one is judged by its own date', !/Looks AI/.test(before) && /Looks AI/.test(await bar()), String(await bar())); await f.ctx.close();
}
const jobs = [links, names, oldFirst, day, dark, () => muted('auto'), () => muted('button')];
await Promise.all([0, 1].map(async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { ok('no error', false, e && e.message); } } }));
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
