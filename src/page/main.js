// Runs in YouTube's own page context (MAIN world, loaded by the manifest: no <script> tags, no web-accessible files).
// Only for things that need YouTube's player or page internals. Never touches extension APIs: settings arrive as
// JSON from early.js (CustomEvent 'it-settings').
import { YT, isTheater } from '../youtube/dom.js';
import { enhancements } from './enhance.js';
import { setQuality, subtitles, upNextAutoplay, wantedQuality } from './player.js';
import { disableAutoDubbing } from './dubbing.js';
import { playlistSettings } from './playlist.js';
import { autoplaySettings } from './autoplay.js';
import { mouseTrace } from './mousetrace.js';

let settings = {};
let lastVideo = null;

// Run one feature; if it fails, report it and carry on, so one feature's error can't stop the others
// (a blocked Reverse button once stopped theater mode, quality and subtitles from running at all).
function guard(name, fn) {
  try { fn(); } catch (e) {
    console.error('[Focus for YouTube] ' + name + ':', e);
    // also noted in the error log (Tools tab); early.js passes it on
    try { document.dispatchEvent(new CustomEvent('it-error', { detail: JSON.stringify({ name, msg: name + ': ' + (e && e.message || e) }) })); } catch {}
  }
}

// Tell YouTube's player its space changed, so it resizes the video to fit (ImprovedTube appearance.js
// playerSize dispatches the same event). A few times, as YouTube's layout settles.
function resizeSignal() {
  for (const ms of [0, 150, 500, 1200]) setTimeout(() => window.dispatchEvent(new Event('resize')), ms);
}

document.addEventListener('it-settings', (e) => {
  let next;
  try { next = JSON.parse(e.detail); } catch { return; }
  const first = !Object.keys(settings).length;
  settings = next;
  guard('mouse trace', () => mouseTrace(settings));
  guard('autoplay', () => autoplaySettings(settings));
  guard('reverse playlist', () => playlistSettings(settings));
  guard('theater mode', forcedTheaterFallback);
  guard('player size', resizeSignal);
  if (first) { guard('blank video watch', watchForBlankVideo); guard('new video', onNewVideo); }
  // not only the first time: the first settings message can still be empty (storage is read a moment later)
  guard('fit recheck', watchFitSize);
  if (!first) {
    guard('quality', applyQuality);
    // a changed menu switch (Stable volume, Voice boost, Ambient mode, Annotations) applies to the video that's open
    guard('audio enhancements', () => { const p = document.querySelector(YT.player); if (p) { delete p.dataset.itEnh; enhancements(p, settings); } });
  }
});
// fit_recheck: with Fit to window in theater mode the video should be as tall as its container. It was seen stuck at
// about 7/8 of that for 10-20 seconds before settling by itself. While it is short, send YouTube the resize signal again.
// Checks five times a second for 40 s after each video opens; nothing is changed except sending that signal.
let fitTimer = null;
function watchFitSize() {
  clearInterval(fitTimer);
  if (settings.fit_recheck !== true || settings.player_size !== 'fit_to_window' || location.pathname !== '/watch') return;
  let n = 0, lastNudge = 0;
  fitTimer = setInterval(() => {
    if (++n > 200) return clearInterval(fitTimer);
    const flexy = document.querySelector(YT.watchFlexy), v = document.querySelector(YT.playerVideo);
    const box = document.querySelector(YT.fullBleedBox);
    if (!flexy || !v || !box || !isTheater(flexy) || flexy.hasAttribute('fullscreen')) return;
    const b = box.getBoundingClientRect(), r = v.getBoundingClientRect();
    if (b.height > 100 && r.height > 2 && r.height < b.height - 4 && Date.now() - lastNudge > 600) {
      lastNudge = Date.now();
      window.dispatchEvent(new Event('resize'));
    }
  }, 200);
}
// Black-screen rescue: the page's layout sometimes leaves the <video> with no size (sound plays, no picture) while the
// player itself has one. Check for a while after each video opens; if so, force the video to fill the player.
let rescueTimer = null;
function watchForBlankVideo() {
  clearInterval(rescueTimer);
  document.documentElement.removeAttribute('it-video-rescue');
  if (location.pathname !== '/watch') return;
  let n = 0;
  rescueTimer = setInterval(() => {
    const p = document.querySelector(YT.player), v = document.querySelector(YT.playerVideo);
    if (!p || !v) { if (++n > 20) clearInterval(rescueTimer); return; }
    const pr = p.getBoundingClientRect(), vr = v.getBoundingClientRect();
    if (pr.width > 100 && pr.height > 100 && (vr.width < 2 || vr.height < 2)) {
      document.documentElement.setAttribute('it-video-rescue', '');
      resizeSignal();
    }
    if (++n > 20) clearInterval(rescueTimer);
  }, 700);
}
document.dispatchEvent(new CustomEvent('it-settings-request')); // early.js may have sent them before we started

// ---- on each video ------------------------------------------------------------------------------------------
// YouTube's player API appears a moment after the player element; wait for it (up to ~5 s).
function whenPlayerReady(cb, tries = 0) {
  const player = document.querySelector(YT.player);
  if (player && typeof player.getAvailableQualityLevels === 'function') return cb(player);
  if (tries < 50) setTimeout(() => whenPlayerReady(cb, tries + 1), 100);
}
function onNewVideo() {
  if (location.pathname !== '/watch' || !Object.keys(settings).length) return;
  if (lastVideo === location.href) return;
  lastVideo = location.href;
  whenPlayerReady((player) => {
    delete player.dataset.itQuality;
    guard('quality', applyQuality);
    guard('subtitles', () => subtitles(player, settings));
    guard('auto-dubbing', () => disableAutoDubbing(player, settings));
    guard('up next autoplay', () => upNextAutoplay(settings));
    guard('audio enhancements', () => enhancements(player, settings));
    guard('player size', resizeSignal);
  });
}
function applyQuality() {
  const player = document.querySelector(YT.player);
  if (player) setQuality(player, wantedQuality(settings));
}
document.addEventListener(YT.navigateFinish, () => { guard('blank video watch', watchForBlankVideo); guard('fit recheck', watchFitSize); guard('new video', onNewVideo); guard('theater mode', forcedTheaterFallback); });
// quality: YouTube can reset it when the video's data loads, and it depends on fullscreen and focus
document.addEventListener('loadedmetadata', (e) => { if (e.target.closest?.(YT.player)) applyQuality(); }, true);
document.addEventListener('fullscreenchange', () => setTimeout(applyQuality, 300));
// only when the tab is really hidden or shown again (not on focus changes: those happen while the video is still
// visible, and the quality switch made it flash)
document.addEventListener('visibilitychange', () => guard('quality', applyQuality));

// ---- Force Theater Mode: fallback ------------------------------------------------
// Normally YouTube starts in theater mode by itself (early.js keeps its "wide=1" cookie set). If it didn't,
// click YouTube's theater button once the player exists.
// Ported from ImprovedTube appearance.js forcedTheaterMode (see LICENSE-ImprovedTube).
// Waits for the player and its theater button for as long as they take (up to 30 s), clicks, and then CHECKS that
// theater mode really switched on: on a cold first load YouTube puts the button on the page before it works, so a
// click can do nothing. If it didn't take, click again after a short wait.
let theaterWait = null;
function forcedTheaterFallback() {
  if (settings.forced_theater_mode !== true || location.pathname !== '/watch') return;
  if (theaterWait) return; // already on it
  const started = Date.now();
  let lastClick = 0;
  const step = () => {
    if (settings.forced_theater_mode !== true || location.pathname !== '/watch' || Date.now() - started > 30000) return stop();
    const flexy = document.querySelector(YT.watchFlexy);
    if (flexy && isTheater(flexy)) { resizeSignal(); return stop(); }
    const button = document.querySelector(YT.theaterButton);
    if (flexy && button && Date.now() - lastClick > 700) { // give each click time to take effect before retrying
      lastClick = Date.now();
      button.click();
    }
  };
  theaterWait = setInterval(step, 200);
  step();
  function stop() { clearInterval(theaterWait); theaterWait = null; }
}
