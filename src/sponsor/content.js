import {
  CATEGORIES,
  SETTINGS_KEY,
  lookupUrl,
  pickSegments,
  sanitizeSettings,
  segmentAt,
  segmentsFitVideo,
  sha256Hex,
} from './core.js';
import { openVideoId } from '../youtube/dom.js';

// Sponsor Skip for the ImprovedTube personal build. Runs as a content script (isolated from YouTube's own code).

let settings = sanitizeSettings(null);
let videoId = null;
let segments = [];
let loadToken = 0;
const undone = new Set(); // segments the user chose to watch after a skip (per video)
const muted = { by: null }; // segment id we muted for, so we only unmute what we muted
const cache = new Map(); // `${server}|${prefix}|${cats}` -> { data, expires }

const CACHE_OK = 60 * 60e3; // 1 hour
const CACHE_FAIL = 2 * 60e3;

// ---- settings ---------------------------------------------------------------

chrome.storage.local.get(SETTINGS_KEY).then((d) => {
  settings = sanitizeSettings(d?.[SETTINGS_KEY]);
  reload(true);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) {
    settings = sanitizeSettings(changes[SETTINGS_KEY].newValue);
    reload(true);
  }
});

// ---- which video is playing ---------------------------------------------------

function mainVideo() {
  return document.querySelector('#movie_player video.html5-main-video, video.html5-main-video');
}

function reload(force = false) {
  const id = openVideoId();
  if (!force && id === videoId) return;
  videoId = id;
  segments = [];
  undone.clear();
  poiDone.clear();
  handledMute = null;
  restoreMute();
  hideButton();
  document.querySelectorAll('.sps-poi-button').forEach((b) => b.remove()); // the Highlight button belongs to the old video
  renderMarkers();
  if (id && settings.enabled) load(id);
}

document.addEventListener('yt-navigate-finish', () => reload());
addEventListener('popstate', () => reload());

// ---- private lookup ------------------------------------------------------------

async function load(id) {
  const token = ++loadToken;
  let prefix;
  try {
    prefix = (await sha256Hex(id)).slice(0, 4);
  } catch {
    return;
  }
  const url = lookupUrl(settings.server, prefix, settings);
  const key = url;
  let hit = cache.get(key);
  if (!hit || hit.expires < Date.now()) {
    let data = [];
    let ok = false;
    try {
      // Asked of the extension's background (see background.js): Brave blocks this request from inside YouTube.
      const res = await chrome.runtime.sendMessage({ type: 'sps:lookup', url });
      if (res && res.ok) {
        data = res.data;
        ok = true;
      }
    } catch {
      // extension reloading / offline: just don't skip anything
    }
    hit = { data, expires: Date.now() + (ok ? CACHE_OK : CACHE_FAIL) };
    cache.set(key, hit);
    if (cache.size > 40) cache.delete(cache.keys().next().value); // oldest out: a long session visits hundreds of videos
  }
  if (token !== loadToken || id !== videoId) return; // user moved on meanwhile
  segments = pickSegments(hit.data, id, settings);
  renderMarkers();
}

// ---- playback ------------------------------------------------------------------

let lastShownButtonFor = null;
let handledMute = null;

function onTime(event) {
  if (!settings.enabled) return; // checked first: this runs four times a second on every video page
  const video = event.target;
  if (!(video instanceof HTMLVideoElement) || video !== mainVideo()) return;
  if (openVideoId() !== videoId) reload();
  if (!segments.length) return;
  if (document.querySelector('.html5-video-player.ad-showing')) return;

  const usable = segmentsFitVideo(segments, video.duration);
  if (!markersDrawn()) renderMarkers();
  highlight(video, usable);
  const seg = segmentAt(usable, video.currentTime);

  if (!seg || muted.by !== seg?.id) restoreMute();
  if (handledMute !== seg?.id) handledMute = null; // you left that part: play it again and it is muted again
  if (!seg) {
    hideButton();
    return;
  }
  if (undone.has(seg.id)) {
    hideButton();
    return;
  }

  if (seg.action === 'auto') {
    hideButton();
    act(video, seg, true);
  } else if (seg.action === 'button' && lastShownButtonFor !== seg.id && handledMute !== seg.id) { // (not again right after you pressed it)
    showButton(video, seg);
  }
}
document.addEventListener('timeupdate', onTime, true);
document.addEventListener('seeked', onTime, true);

// Seeking back by hand into a part that was skipped: play it. 'seeking' fires before the 'timeupdate' that would skip
// it again. Our own jumps (skip, undo) are told apart by where they land.
let lastTime = 0;
let ownTarget = null;
const jump = (video, t) => { ownTarget = t; video.currentTime = t; };
document.addEventListener('timeupdate', (e) => {
  if (e.target === mainVideo() && !e.target.seeking) lastTime = e.target.currentTime;
}, true);
document.addEventListener('seeking', (e) => {
  const video = e.target;
  if (!(video instanceof HTMLVideoElement) || video !== mainVideo()) return;
  const t = video.currentTime;
  const own = ownTarget !== null && Math.abs(t - ownTarget) < 0.5;
  ownTarget = null;
  const from = lastTime;
  lastTime = t;
  if (own || !settings.enabled || !settings.seekBack || !segments.length) return;
  if (from - t < 1) return; // forward or tiny moves: not "going back"
  const seg = segmentAt(segmentsFitVideo(segments, video.duration), t);
  if (seg && seg.actionType !== 'poi') undone.add(seg.id);
}, true);

// The Highlight mark: a single point on the bar. 'auto' jumps there once when the video starts; 'button' shows a
// "Jump to highlight" button until playback gets close to it.
const poiDone = new Set();
function highlight(video, usable) {
  const poi = usable.find((s) => s.actionType === 'poi');
  if (!poi || poi.action === 'off' || undone.has(poi.id)) { document.querySelectorAll('.sps-poi-button').forEach((b) => b.remove()); return; }
  const near = video.currentTime >= poi.start - 3;
  if (near) { document.querySelectorAll('.sps-poi-button').forEach((b) => b.remove()); return; }
  if (poi.action === 'auto' && !poiDone.has(poi.id) && video.currentTime < Math.min(poi.start - 1, 10)) {
    poiDone.add(poi.id);
    jump(video, poi.start);
    if (settings.showNotice) notice('Jumped to the highlight', () => { undone.add(poi.id); jump(video, 0); hideNotice(); });
  } else if (poi.action === 'button' && !document.querySelector('.sps-poi-button')) {
    const p = player();
    if (!p) return;
    const b = el('button', 'sps-skip-button sps-poi-button', 'Jump to highlight ⏭');
    b.type = 'button';
    b.style.setProperty('--sps-color', CATEGORIES.poi_highlight.color);
    b.addEventListener('click', stop(() => { b.remove(); jump(video, poi.start); }));
    p.append(b);
  }
}

function act(video, seg, automatic) {
  if (seg.actionType === 'mute') {
    if (muted.by === seg.id || handledMute === seg.id) return; // already handled this segment
    handledMute = seg.id;
    if (!video.muted) {
      video.muted = true;
      muted.by = seg.id;
    }
    if (automatic && settings.showNotice) notice(`Muted: ${label(seg)}`, () => unmuteUndo(video, seg));
    return;
  }
  const dur = video.duration;
  // A segment that runs to the end of the video: let the video end by itself. Seeking to "just before the end" again
  // and again from the ended state made it restart for a moment, show its end cards, and repeat.
  const toEnd = isFinite(dur) && seg.end >= dur - 0.5;
  const end = toEnd ? dur : Math.min(seg.end, (dur || seg.end) - 0.05);
  if (video.ended || video.currentTime >= end - 0.1) return; // already there: nothing to skip
  jump(video, end);
  if (settings.showNotice) notice(`Skipped: ${label(seg)}`, () => undo(video, seg));
}

function undo(video, seg) {
  undone.add(seg.id);
  jump(video, seg.start);
  hideNotice();
}

function unmuteUndo(video, seg) {
  undone.add(seg.id);
  restoreMute(video);
  hideNotice();
}

function restoreMute(video = mainVideo()) {
  if (muted.by && video) video.muted = false;
  muted.by = null;
}

const label = (seg) => CATEGORIES[seg.category]?.label || seg.category;

// ---- on-player UI --------------------------------------------------------------

function player() {
  return document.getElementById('movie_player');
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function stop(fn) {
  return (e) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };
}

function showButton(video, seg) {
  hideButton();
  const p = player();
  if (!p) return;
  lastShownButtonFor = seg.id;
  const b = el('button', 'sps-skip-button', `Skip ${label(seg).toLowerCase()} ⏭`);
  b.type = 'button';
  b.style.setProperty('--sps-color', CATEGORIES[seg.category]?.color || '#fff');
  b.addEventListener('click', stop(() => {
    hideButton();
    act(video, seg, false);
  }));
  p.append(b);
}

function hideButton() {
  document.querySelectorAll('.sps-skip-button:not(.sps-poi-button)').forEach((b) => b.remove());
  lastShownButtonFor = null;
}

let noticeTimer = null;
function notice(text, onUndo) {
  hideNotice();
  const p = player();
  if (!p) return;
  const n = el('div', 'sps-notice');
  n.append(el('span', 'sps-notice-text', text));
  const u = el('button', 'sps-notice-undo', 'Undo');
  u.type = 'button';
  u.addEventListener('click', stop(onUndo));
  n.append(u);
  p.append(n);
  noticeTimer = setTimeout(hideNotice, 5000);
}

function hideNotice() {
  clearTimeout(noticeTimer);
  document.querySelectorAll('.sps-notice').forEach((n) => n.remove());
}

// Coloured segments on the progress bar.
function progressBar() {
  return document.querySelector('#movie_player .ytp-progress-bar');
}
// The marks are drawn as their own layer laid exactly over the progress bar, on top of ALL of YouTube's progress-bar
// layers (they used to sit inside the bar, where one of YouTube's layers darkened the yellow self-promotion mark to
// near-black). Colours are locked with !important so YouTube's styling can't change them.
function markersDrawn() {
  if (!settings.enabled || !settings.showMarkers || !segments.length) return true;
  const bar = progressBar();
  return !!bar && !!bar.querySelector(':scope > .sps-markers');
}
function renderMarkers() {
  document.querySelectorAll('.sps-markers').forEach((m) => m.remove());
  const bar = progressBar();
  const video = mainVideo();
  const duration = video?.duration;
  if (!bar || !settings.enabled || !settings.showMarkers || !segments.length || !duration || !isFinite(duration)) return;
  // Drawn as ONE SVG graphic: the browser's automatic dark mode for websites (Chrome/Brave "Auto Dark Mode for Web
  // Contents") darkens light background colours (the yellow self-promotion mark became near-black), but leaves graphics
  // (SVG, canvas) alone. Measured with it on: background rgb(45,36,0), SVG rgb(255,255,0).
  const box = el('div', 'sps-markers');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'sps-markers-svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('preserveAspectRatio', 'none');
  for (const s of segmentsFitVideo(segments, duration)) {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('class', 'sps-marker');
    r.setAttribute('x', ((s.start / duration) * 100) + '%');
    r.setAttribute('y', '0');
    r.setAttribute('width', Math.max(s.actionType === 'poi' ? 0.45 : 0.3, ((s.end - s.start) / duration) * 100) + '%');
    r.setAttribute('height', '100%');
    r.setAttribute('fill', CATEGORIES[s.category]?.color || '#fff');
    const t = document.createElementNS(NS, 'title');
    t.textContent = label(s);
    r.appendChild(t);
    svg.appendChild(r);
  }
  box.appendChild(svg);
  bar.append(box); // inside the bar so the play head (scrubber) can be drawn on top of the marks
}
document.addEventListener('loadedmetadata', (e) => e.target === mainVideo() && renderMarkers(), true);
