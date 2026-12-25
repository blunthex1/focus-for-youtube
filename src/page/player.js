// Features that use YouTube's player (MAIN world). Ported from ImprovedTube www.youtube.com/player.js
// (see LICENSE-ImprovedTube); each function names its source.
import { YT } from '../youtube/dom.js';

const LABELS = ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];
const HEIGHTS = [144, 240, 360, 480, 720, 1080, 1440, 2160, 2880, 4320];
const isPlaylist = () => new URLSearchParams(location.search).has('list') || !!document.querySelector(YT.playlistPanel);
const isFullscreen = () => !!document.fullscreenElement;

const isSet = (q) => !!q && q !== 'disabled' && q !== 'auto';

/** The quality that should apply right now (ImprovedTube playerQuality / playerQualityFullScreen). */
// "Background" means the tab is actually hidden (minimized, another tab, covered by another program), not just
// that another window has focus: switching quality causes a visible reload of the video, so it must not happen while
// the video is still on screen.
export function wantedQuality(s, { hidden = document.visibilityState === 'hidden' } = {}) {
  const now = passingQuality(s, hidden);
  if (now) return now;
  if (isPlaylist() && s.player_quality_playlist && s.player_quality_playlist !== 'disabled') return s.player_quality_playlist;
  return s.player_quality;
}
/** A quality that only counts for now: in fullscreen, or while the tab is hidden. */
function passingQuality(s, hidden) {
  if (isFullscreen() && isSet(s.full_screen_quality)) return s.full_screen_quality;
  if (hidden && isSet(s.player_quality_without_focus)) return s.player_quality_without_focus;
  return null;
}

const qualityLog = { href: '', count: 0, last: 0, quality: null };
// What Focus changed on the player, so it can be given back.
let mine = null; //       the quality it asked for last
let lasting = false; //   it asked for one that stays (Quality, Quality in playlists)
let before = null; //     the video's own quality, from before one that only counts for now
let lastWanted;
// the quality chosen on YouTube itself: for this video, or remembered from an earlier one
const ownQuality = (player) => [player.getPreferredQuality?.(), player.getUserPlaybackQualityPreference?.()].find((q) => LABELS.includes(q)) || 'auto';

/** Set the quality the settings want at this moment. When they want none (any more), the video gets its own back: a quality
 *  for fullscreen or a hidden tab used to stay on afterwards. */
export function syncQuality(player, s) {
  const hidden = document.visibilityState === 'hidden';
  const wanted = wantedQuality(s, { hidden });
  // another quality than last time (tab hidden or shown again, fullscreen, a changed setting): the limits in setQuality
  // start again. They used to count for as long as the video was open, so the third return to the tab was ignored.
  if (wanted !== lastWanted) { lastWanted = wanted; Object.assign(qualityLog, { count: 0, last: 0, quality: null }); }
  if (isSet(wanted)) { setQuality(player, wanted, passingQuality(s, hidden) !== null); return; }
  if (mine === null) return; // Focus changed nothing
  const now = player.getPreferredQuality?.();
  if (!LABELS.includes(now) || now === mine) request(player, before || 'auto', !lasting); // (otherwise you picked another one meanwhile: that stays)
  mine = before = null; lasting = false;
  delete player.dataset.itQuality;
}

// YouTube remembers the last quality asked for, and starts other videos and tabs with it. One that only counts for now must
// not be remembered (a video opened in a new tab started at the background quality), so what was remembered is put back.
function request(player, quality, passing) {
  try { document.dispatchEvent(new CustomEvent('it-note', { detail: 'Focus asked for quality ' + quality })); } catch {}
  const KEY = 'yt-player-quality';
  let saved;
  if (passing) try { saved = localStorage.getItem(KEY); } catch {}
  try {
    player.setPlaybackQualityRange?.(quality, quality);
    player.setPlaybackQuality?.(quality);
  } catch {}
  if (saved !== undefined) try { if (saved === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, saved); } catch {}
}

/** ImprovedTube playerQuality: set the quality, or the closest available one. `passing`: it only counts for now. */
export function setQuality(player, quality, passing = false) {
  if (!isSet(quality) || !player?.getAvailableQualityLevels) return null;
  const available = player.getAvailableQualityLevels() || [];
  if (!available.length) return null;
  // ImprovedTube: don't pick 1080p+ when YouTube only offers it as AI-upscaled "Super Resolution"
  const high = ['hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];
  if (!available.some((q) => high.includes(q)) && high.includes(quality)) quality = 'hd720';
  if (!available.includes(quality)) {
    const want = HEIGHTS[LABELS.indexOf(quality)];
    let best = null;
    for (const q of available) {
      const h = HEIGHTS[LABELS.indexOf(q)];
      if (h && (best === null || Math.abs(h - want) < Math.abs(HEIGHTS[LABELS.indexOf(best)] - want))) best = q;
    }
    if (!best) return null;
    quality = best;
  }
  if (player.dataset.itQuality === quality && player.getPlaybackQuality?.() === quality) return quality;
  // Safety: every quality request restarts the stream, and a restart fires 'loadedmetadata', which asks again. If YouTube
  // doesn't report the wanted quality back (it picked the closest one itself), that became an endless restart loop
  // (time 0:00/0:00, then the full length, over and over). So: the same request is not repeated within 10 s, and a video
  // gets at most 6 requests in a row for the same wanted quality.
  const now = Date.now();
  if (qualityLog.href !== location.href) Object.assign(qualityLog, { href: location.href, count: 0, last: 0, quality: null });
  if (qualityLog.quality === quality && now - qualityLog.last < 10000) return quality;
  if (qualityLog.count >= 6) return quality;
  qualityLog.count++; qualityLog.last = now; qualityLog.quality = quality;
  if (!passing) { lasting = true; before = null; }
  else if (before === null) before = lasting ? 'auto' : ownQuality(player);
  mine = quality;
  request(player, quality, passing);
  player.dataset.itQuality = quality;
  return quality;
}
/** ImprovedTube playerSubtitles (with the personal build's fix #4: YouTube switches captions on late).
 *  `changed`: the setting was changed while the video is open (then what Focus switched off comes back with it). */
let captionsRun = 0; // each call ends the watching of the one before
let captionsOff = false; // Focus switched them off on this video
export function subtitles(player, s, changed = false) {
  const run = ++captionsRun;
  const giveBack = changed && captionsOff;
  captionsOff = false;
  if (!player) return;
  if (s.player_subtitles !== 'disabled') {
    try { if (giveBack && !player.isSubtitlesOn?.()) player.toggleSubtitles?.(); } catch {}
    return;
  }
  let n = 0;
  let offAt = 0;
  // YouTube can switch captions on late (after the stream starts), so watch for ~12 s; stop 3 s after turning them off
  const tick = () => {
    if (run !== captionsRun) return;
    try {
      if (player.isSubtitlesOn?.()) {
        player.toggleSubtitles?.();
        offAt = Date.now();
        captionsOff = true;
      }
    } catch {}
    if (++n < 24 && !(offAt && Date.now() - offAt > 3000)) setTimeout(tick, 500);
  };
  tick();
}

/** Personal build item 10 (ImprovedTube upNextAutoplay): keep YouTube's autoplay switch in the chosen state,
 *  and keep watching it, because YouTube redraws it on new videos and after ads. */
let autonavObserver = null;
let autonavTimer = null;
let autonavWant = null; // what the setting wants now (null = the setting is not set); read by the watcher below
const autonavOn = (toggle) => {
  const el = toggle.matches('[aria-checked]') ? toggle : toggle.querySelector('[aria-checked]');
  if (el) return el.getAttribute('aria-checked') === 'true';
  const t = toggle.getAttribute('data-tooltip-title') || toggle.getAttribute('aria-label') || toggle.title || '';
  return /\bon\b/i.test(t) ? true : /\boff\b/i.test(t) ? false : null;
};
let autonavHooked = false;
// autoplay log (setting autoplay_trace): one line per event, no titles or addresses; early.js stores them
const alog = (what) => {
  try {
    const v = document.querySelector('#movie_player video, video');
    const t = v && v.duration > 0 ? Math.round(v.currentTime) + 's of ' + Math.round(v.duration) + 's' : 'no video';
    const tg = document.querySelector(YT.autonavToggle);
    const sw = tg ? (autonavOn(tg) === null ? 'unreadable' : autonavOn(tg) ? 'on' : 'off') : 'not found';
    document.dispatchEvent(new CustomEvent('it-autolog', { detail: `${t} · switch ${sw} · setting ${autonavWant === null ? 'YouTube default' : autonavWant ? 'on' : 'off'} · ${what}` }));
  } catch {}
};
// Last resort: the next-video countdown is on screen although the setting is off: press its Cancel button.
const CANCEL_COUNTDOWN = '.ytp-autonav-endscreen-upnext-cancel-button, .ytp-autonav-endscreen-cancel-button, .ytp-autonav-endscreen-countdown-overlay button[aria-label*="ancel"]';
let stopTimer = null;
function cancelCountdown() {
  clearInterval(stopTimer);
  let n = 0;
  stopTimer = setInterval(() => {
    if (autonavWant !== false || ++n > 24) { clearInterval(stopTimer); return; }
    const b = document.querySelector(CANCEL_COUNTDOWN);
    if (b && b.offsetParent !== null) { b.click(); alog('countdown to the next video was on screen: pressed Cancel'); clearInterval(stopTimer); }
  }, 500);
}
let autonavClickedAt = -1e9;
function autonavSync() {
  if (autonavWant === null) return;
  const player = document.querySelector(YT.player);
  try { player?.setAutonav?.(autonavWant); } catch {}
  const toggle = document.querySelector(YT.autonavToggle);
  if (!toggle) return;
  const on = autonavOn(toggle);
  if (on !== null && on !== autonavWant && performance.now() - autonavClickedAt > 1500) { autonavClickedAt = performance.now(); (toggle.closest('button') || toggle).click(); alog('switch was ' + (on ? 'on' : 'off') + ': Focus clicked it'); }
}
export function upNextAutoplay(s) {
  // Setting not set (or just switched back to "YouTube default"): stop enforcing the old choice. The watcher below
  // used to keep applying it until the page was reloaded.
  autonavWant = s.up_next_autoplay === true || s.up_next_autoplay === false ? s.up_next_autoplay : null;
  clearInterval(autonavTimer);
  if (autonavWant === null) return;
  autonavSync();
  alog('setting applied');
  let n = 0;
  autonavTimer = setInterval(() => { autonavSync(); if (++n >= 20) clearInterval(autonavTimer); }, 500);
  if (!autonavHooked) {
    autonavHooked = true;
    // YouTube can switch autoplay back on later (a new video, the last seconds): enforce again at those moments, not only at load
    let last = 0, lastEnd = null;
    document.addEventListener('yt-navigate-finish', () => { lastEnd = null; autonavSync(); alog('page change'); setTimeout(() => { autonavSync(); alog('1.5 s after page change'); }, 1500); });
    document.addEventListener('timeupdate', (e) => { const v = e.target; if (autonavWant === null || !v || !(v.duration > 0) || v.duration - v.currentTime > 20) return; const t = Date.now(); if (t - last < 1000) return; last = t; autonavSync(); if (lastEnd !== v.duration) { lastEnd = v.duration; alog('last 20 seconds'); } }, true);
    document.addEventListener('ended', (e) => { if (!e.target || e.target.localName !== 'video') return; autonavSync(); alog('video ended'); if (autonavWant === false) cancelCountdown(); }, true);
  }
  if (!autonavObserver) {
    let pending = false;
    autonavObserver = new MutationObserver(() => {
      if (pending || autonavWant === null) return;
      pending = true;
      setTimeout(() => { pending = false; autonavSync(); }, 250);
    });
    autonavObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['aria-checked', 'data-tooltip-title'] });
  }
}
