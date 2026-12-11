// Player features against a mock YouTube player (an element with the same API methods, recording every call).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const EXT = new URL('../dist', import.meta.url).pathname;
import { SAMPLE } from './_sample.mjs';
let pass = 0, fail = 0;
const ok = (n, c, i = '') => { (c ? pass++ : fail++); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); };

// mock player: qualities, captions (YouTube turns them back on after 1 s), audio tracks (an auto-dub is selected),
// and the autoplay switch (YouTube redraws it "on" after 2 s)
const PAGE = (levels) => `<html><body><ytd-watch-flexy><div id="movie_player"><video></video>
<button class="ytp-autonav-toggle"><div class="ytp-autonav-toggle-button" aria-checked="true"></div></button></div></ytd-watch-flexy>
<script>
const P = document.getElementById('movie_player'); window.calls = [];
let q = 'auto', subs = true, track;
const mk = (id, name, extra) => Object.assign({ id, getLanguageInfo: () => ({ id, name, ...extra }) }, extra);
const tracks = [mk('en.orig', 'English (original)', { isOriginal: true }), mk('es.auto', 'Spanish (dubbed auto)', { isAutoDubbed: true })];
track = tracks[1];
Object.assign(P, {
  getAvailableQualityLevels: () => ${JSON.stringify(levels)},
  getPlaybackQuality: () => q,
  setPlaybackQuality: (x) => { q = x; calls.push('quality:' + x); },
  setPlaybackQualityRange: () => {},
  isSubtitlesOn: () => subs, toggleSubtitles: () => { subs = !subs; calls.push('subs:' + (subs ? 'on' : 'off')); },
  getAvailableAudioTracks: () => tracks, getAudioTrack: () => track,
  setAudioTrack: (t) => { track = t; calls.push('audio:' + t.id); },
  setAutonav: (v) => calls.push('autonav:' + v),
});
const sw = document.querySelector('.ytp-autonav-toggle');
sw.addEventListener('click', () => { const b = sw.firstElementChild; b.setAttribute('aria-checked', b.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); calls.push('switch:' + b.getAttribute('aria-checked')); });
setTimeout(() => { subs = true; calls.push('youtube:subs-on'); }, 1000);
setTimeout(() => { sw.firstElementChild.setAttribute('aria-checked', 'true'); calls.push('youtube:switch-on'); }, 2000);
window.state = () => ({ q, subs, track: track.id, switchOn: sw.firstElementChild.getAttribute('aria-checked') === 'true' });
</script></body></html>`;

async function run(settings, levels, url, after) {
  const ctx = await chromium.launchPersistentContext('/tmp/pl' + Date.now() + Math.random(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  await new Promise((r) => setTimeout(r, 800));
  if (settings) await sw.evaluate((s) => chrome.storage.local.set(s), settings);
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE(levels) }));
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url); await p.waitForTimeout(3200);
  const extra = after ? await after(p) : null;
  const r = { state: await p.evaluate(() => state()), calls: await p.evaluate(() => calls), errors, extra };
  await ctx.close(); return r;
}

const ALL = ['hd1080', 'hd720', 'large', 'medium', 'small', 'tiny', 'auto'];
{ const r = await run(SAMPLE, ALL, 'https://www.youtube.com/watch?v=x');
  ok('quality: 720p applied', r.state.q === 'hd720', r.calls.filter((c) => c.startsWith('quality')).join(','));
  ok('subtitles: switched off, and again after YouTube turns them back on', !r.state.subs && r.calls.filter((c) => c === 'subs:off').length >= 2, r.calls.filter((c) => c.includes('subs')).join(','));
  ok('auto-dubbing: original audio selected', r.state.track === 'en.orig', r.calls.filter((c) => c.startsWith('audio')).join(','));
  ok('up next autoplay: switch off, and again after YouTube redraws it on', !r.state.switchOn && r.calls.includes('youtube:switch-on'), r.calls.filter((c) => /switch|autonav/.test(c)).slice(0, 6).join(','));
  ok('player features: no errors', !r.errors.length, r.errors.join(' | '));
}
{ const r = await run({ ...SAMPLE, player_quality: 'hd1080' }, ['hd720', 'large', 'medium', 'auto'], 'https://www.youtube.com/watch?v=x');
  ok('quality: 1080p wanted, video has no real 1080p (Super Resolution guard) -> 720p', r.state.q === 'hd720'); }
{ const r = await run({ ...SAMPLE, player_quality: 'hd720' }, ['large', 'medium', 'small', 'auto'], 'https://www.youtube.com/watch?v=x');
  ok('quality: 720p not available -> closest (480p)', r.state.q === 'large'); }
{ const r = await run({ ...SAMPLE, player_quality: 'medium', player_quality_playlist: 'hd720' }, ALL, 'https://www.youtube.com/watch?v=x&list=PL1');
  ok('quality: playlist quality used in a playlist', r.state.q === 'hd720'); }
{ const r = await run(SAMPLE, ALL, 'https://www.youtube.com/watch?v=x', async (p) => {
    const vis = (state) => p.evaluate((st) => { Object.defineProperty(document, 'visibilityState', { get: () => st, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, state);
    // switching to another program while the video is still visible: no change (the old version flashed here)
    await p.evaluate(() => { window.dispatchEvent(new Event('blur')); }); await p.waitForTimeout(300);
    const blurOnly = await p.evaluate(() => state().q);
    await vis('hidden'); await p.waitForTimeout(300); const unfocused = await p.evaluate(() => state().q);
    await vis('visible'); await p.waitForTimeout(300); const back = await p.evaluate(() => state().q);
    await p.evaluate(() => { Object.defineProperty(document, 'fullscreenElement', { get: () => document.body, configurable: true }); document.dispatchEvent(new Event('fullscreenchange')); });
    await p.waitForTimeout(600); const fs = await p.evaluate(() => state().q);
    return { blurOnly, unfocused, back, fs };
  });
  ok('switching to another program with the video still visible: quality unchanged (no flash)', r.extra.blurOnly === 'hd720', JSON.stringify(r.extra));
  ok('quality without focus: 480p while the tab is hidden', r.extra.unfocused === 'large');
  ok('quality: back to 720p when the tab is shown again', r.extra.back === 'hd720');
  ok('fullscreen quality: 720p in fullscreen', r.extra.fs === 'hd720'); }
{ const r = await run(null, ALL, 'https://www.youtube.com/watch?v=x');
  ok('fresh install: player left alone', r.state.q === 'auto' && r.state.subs && r.state.track === 'es.auto' && r.state.switchOn, JSON.stringify(r.state)); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
