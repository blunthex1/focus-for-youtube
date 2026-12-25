// Bugs found in the December 2026 review, player part (each check failed on the 1.9.5 build before the fixes): quality coming back after the background or
// fullscreen quality, settings changed with a video open, the same video opened again, a slow player, /live/ pages, typing while the video opens, quiet sound.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
let fail = 0; const ok = (n, c, i = '') => { if (!c) fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
async function session(body, settings, args = [], clip = 'test120.webm') {
  const ctx = await chromium.launchPersistentContext('/tmp/yrp' + Date.now() + '-' + n++, { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, ...args] });
  const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker')); await sleep(800);
  const set = (o) => sw.evaluate((o) => chrome.storage.local.set(o), o), remove = (k) => sw.evaluate((k) => chrome.storage.local.remove(k), k);
  await set(settings);
  await ctx.route(/youtube\.com\/(?!m\.webm)/, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body }));
  await ctx.route(/youtube\.com\/m\.webm/, (r) => r.fulfill({ contentType: 'video/webm', body: readFileSync('/tmp/' + clip) }));
  return { ctx, set, remove, open: async (path = '/watch?v=aaaaaaaaaaa') => { const p = await ctx.newPage(); await p.goto('https://www.youtube.com' + path); return p; } };
}
const navigate = (p, url) => p.evaluate((url) => { document.dispatchEvent(new CustomEvent('yt-navigate-start', { detail: { url } })); history.pushState({}, '', url); document.dispatchEvent(new CustomEvent('yt-navigate-finish', { detail: {} })); }, url);
// a player with YouTube's API that appears after readyMs
const PLAYER = (readyMs = 0) => `<html><body><ytd-app><ytd-watch-flexy><div id="host"></div></ytd-watch-flexy></ytd-app><script>
let q = 'auto', subs = true;
function make() {
  document.getElementById('host').innerHTML = '<div id="movie_player" class="html5-video-player"><video></video><button class="ytp-autonav-toggle"><div class="ytp-autonav-toggle-button" aria-checked="true"></div></button></div>';
  const P = document.getElementById('movie_player');
  Object.assign(P, { getAvailableQualityLevels: () => ['hd1080', 'hd720', 'large', 'medium', 'small', 'tiny', 'auto'], getPlaybackQuality: () => q, setPlaybackQuality: (x) => { q = x; }, setPlaybackQualityRange: () => {}, isSubtitlesOn: () => subs, toggleSubtitles: () => { subs = !subs; }, setAutonav: () => {} });
  const b = P.querySelector('.ytp-autonav-toggle-button'); b.parentElement.addEventListener('click', () => b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true')));
}
if (${readyMs}) setTimeout(make, ${readyMs}); else make();
window.state = () => ({ quality: q, subtitles: subs, autoplay: document.querySelector('.ytp-autonav-toggle-button')?.getAttribute('aria-checked') === 'true' });
window.newVideo = () => { subs = true; q = 'auto'; };
window.tab = (st) => { Object.defineProperty(document, 'visibilityState', { get: () => st, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
window.full = (on) => { Object.defineProperty(document, 'fullscreenElement', { get: () => (on ? document.body : null), configurable: true }); document.dispatchEvent(new Event('fullscreenchange')); };
</script></body></html>`;
const st = (p) => p.evaluate(() => state());

async function background() {
  const f = await session(PLAYER(), { player_quality_without_focus: 'small' }); const p = await f.open(); await sleep(1500);
  await p.evaluate(() => tab('hidden')); await sleep(500); const low = (await st(p)).quality; await p.evaluate(() => tab('visible')); await sleep(3000); const back = (await st(p)).quality;
  ok('quality: only a background quality set: low while hidden, normal again after', low === 'small' && back !== 'small', `${low}, then ${back}`);
  await f.ctx.close();
}
async function fullscreen() {
  const f = await session(PLAYER(), { full_screen_quality: 'tiny' }); const p = await f.open(); await sleep(1500);
  await p.evaluate(() => full(true)); await sleep(700); const inFull = (await st(p)).quality; await p.evaluate(() => full(false)); await sleep(3000); const back = (await st(p)).quality;
  ok('quality: only a fullscreen quality set: normal again after leaving fullscreen', inFull === 'tiny' && back !== 'tiny', `${inFull}, then ${back}`);
  await f.ctx.close();
}
async function returns() {
  const f = await session(PLAYER(), { player_quality: 'hd720', player_quality_without_focus: 'small' }); const p = await f.open(); await sleep(1500); const seen = [];
  for (let i = 0; i < 6; i++) { await p.evaluate(() => tab('hidden')); await sleep(700); await p.evaluate(() => tab('visible')); await sleep(700); seen.push((await st(p)).quality); }
  ok('quality: 720p comes back every time you return to the tab', seen.every((q) => q === 'hd720'), seen.join(' ')); await f.ctx.close();
}
async function changed() {
  const f = await session(PLAYER(), {}); const p = await f.open(); await sleep(2000);
  await f.set({ up_next_autoplay: false, player_subtitles: 'disabled', player_quality: 'hd720' }); await sleep(4000); const s = await st(p);
  ok('settings switched on with a video open apply to that video', s.quality === 'hd720' && !s.subtitles && !s.autoplay, JSON.stringify(s));
  await f.remove('up_next_autoplay'); await sleep(800); await p.evaluate(() => document.querySelector('.ytp-autonav-toggle').click()); await sleep(2500);
  ok('setting switched off again: your own autoplay choice stays', (await st(p)).autoplay); await f.ctx.close();
}
async function again() {
  const f = await session(PLAYER(), { player_subtitles: 'disabled' }); const p = await f.open(); await sleep(4000);
  await navigate(p, '/'); await sleep(500); await p.evaluate(() => newVideo()); await navigate(p, '/watch?v=aaaaaaaaaaa'); await sleep(4500);
  ok('subtitles off: also when the same video is opened again', !(await st(p)).subtitles); await f.ctx.close();
}
async function slow() {
  const f = await session(PLAYER(6500), { player_subtitles: 'disabled', up_next_autoplay: false }); const p = await f.open(); await sleep(12500); const s = await st(p);
  ok('a player that appears after 6.5 s still gets the settings', !s.subtitles && !s.autoplay, JSON.stringify(s)); await f.ctx.close();
}
async function live() {
  const f = await session(PLAYER(), { player_subtitles: 'disabled', up_next_autoplay: false, player_quality: 'hd720' }); const p = await f.open('/live/aaaaaaaaaaa'); await sleep(5000); const s = await st(p);
  ok('/live/ addresses are video pages too', s.quality === 'hd720' && !s.subtitles && !s.autoplay, JSON.stringify(s)); await f.ctx.close();
}
async function typing() {
  const f = await session(`<html><body><ytd-app><input id="search"><ytd-watch-flexy><div id="movie_player" class="html5-video-player"><video src="/m.webm" muted autoplay loop width="300"></video><button class="ytp-settings-button"></button><div class="ytp-popup ytp-settings-menu" style="display:none;height:50px"><div class="ytp-panel-menu"><div class="ytp-menuitem" role="menuitemcheckbox" aria-checked="true" id="an"><div class="ytp-menuitem-label">Annotations</div></div></div></div></div></ytd-watch-flexy></ytd-app><script>
document.getElementById('movie_player').getAvailableQualityLevels = () => ['hd720', 'auto'];
const g = document.querySelector('.ytp-settings-button'), m = document.querySelector('.ytp-settings-menu'), a = document.getElementById('an');
const P = document.getElementById('movie_player'); P.tabIndex = -1; m.tabIndex = -1; // like YouTube: the focus goes into the menu when it opens, to the player when it closes
g.onclick = () => { const open = m.style.display !== 'block'; m.style.display = open ? 'block' : 'none'; if (open) window.menuOpened?.(); setTimeout(() => { if (!open) document.activeElement.blur(); setTimeout(() => (open ? m : P).focus(), open ? 0 : 30); }, open ? 450 : 300); }; a.onclick = () => a.setAttribute('aria-checked', String(a.getAttribute('aria-checked') !== 'true'));
</script></body></html>`, { player_hide_annotations: true });
  const p = await f.open(); const text = 'funny cats compilation 2024'; await p.focus('#search'); await p.keyboard.type(text, { delay: 260 }); await sleep(300);
  const got = await p.inputValue('#search'); ok('typing in the search box while a video opens: nothing is lost', got === text, got);
  const q = await f.open(); await q.evaluate(() => { window.menuOpened = () => document.getElementById('search').focus(); }); // you click the box just after the menu was opened
  await q.waitForFunction(() => document.activeElement.id === 'search', null, { timeout: 15000 }); await q.keyboard.type(text, { delay: 120 }); const late = await q.inputValue('#search');
  ok('... also when you start just after the menu was opened', late === text, late); await q.close();
  const w = await f.open(); await w.evaluate(() => { window.menuOpened = () => { window.menuUsed = true; }; }); await w.waitForFunction(() => window.menuUsed, null, { timeout: 15000 }); await w.click('#search'); await w.click('#movie_player', { position: { x: 100, y: 40 } }); await sleep(300);
  ok('... and a click on the player still leaves the box', (await w.evaluate(() => document.activeElement.id)) !== 'search'); await w.close();
  await p.bringToFront(); await p.evaluate(() => document.getElementById('search').blur()); await sleep(6000);
  ok('... and the annotations are switched off once you are done typing', (await p.getAttribute('#an', 'aria-checked')) === 'false'); await f.ctx.close();
}
async function quiet() { // auto volume must adapt as quickly after a muted start
  const settings = { audio_leveler: false, audio_strength: 'medium', audio_boost: '0', audio_auto_volume: true, audio_auto_max: '18', audio_auto_min: '-12' };
  const f = await session('<html><body><video id="v" src="/m.webm" muted loop autoplay></video><script>localStorage.setItem("ity-audio-debug","1")</script></body></html>', settings, ['--autoplay-policy=no-user-gesture-required'], 'quiet.webm');
  const read = (p) => p.evaluate(() => Number(document.documentElement.dataset.ityAuto || 0)); const run = async (mutedMs) => {
    const p = await f.open(); await p.mouse.click(5, 5); await sleep(mutedMs); await p.evaluate(() => { document.getElementById('v').muted = false; }); const out = []; for (let i = 0; i < 10; i++) { await sleep(1000); out.push(await read(p)); } await p.close(); return out; };
  const at = await run(300), after = await run(8000);
  ok('auto volume: starts working as soon after a muted start as after an immediate one', after[3] > 0 && Math.abs(after[3] - at[3]) < 3, `sound at once: ${at.join(' ')} | after 8 s muted: ${after.join(' ')}`); await f.ctx.close();
}
const jobs = [quiet, returns, slow, typing, changed, again, live, background, fullscreen];
await Promise.all([0, 1].map(async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { ok('no error', false, e && e.message); } } }));
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
