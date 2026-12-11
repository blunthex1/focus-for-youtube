// Reverse playlist (MAIN world: needs YouTube's playlist data on the panel element).
// Ported from the ImprovedTube personal build (playlist.js, items 11-13), itself based on ImprovedTube's
// playlistReverse / injectReverseButton (see LICENSE-ImprovedTube). Lessons kept:
//  - YouTube's own playlist data is never changed; the panel is only flipped visually (CSS), so the highlighted
//    entry is always the video really playing (item 11).
//  - near the end of each video, move one entry earlier, exactly once per video; only after the video has been
//    seen playing away from its end, so a stale "ended" from the previous video can't skip one (item 12).
//  - after switching, scroll back to the top (item 13); at the first entry, stop.
import { YT } from '../youtube/dom.js';

let s = {};
let reversed = false;
const root = document.documentElement;
const save = (key, value) => document.dispatchEvent(new CustomEvent('it-set', { detail: JSON.stringify({ key, value }) }));

export function playlistSettings(next) {
  s = next;
  reversed = s.playlist_reversed_active === true;
  update();
}

function update() {
  const on = s.playlist_reverse === true && reversed && new URLSearchParams(location.search).has('list');
  if (on) root.setAttribute('it-playlist-reversed', '');
  else root.removeAttribute('it-playlist-reversed');
  const b = document.getElementById('it-reverse-playlist');
  if (b) b.classList.toggle('active', reversed);
  if (s.playlist_reverse === true) injectButton();
  else b?.remove();
  if (on) setTimeout(scrollPanelToCurrent, 100);
}

function injectButton() {
  if (document.getElementById('it-reverse-playlist')) return;
  // In YouTube's current panel the first fallback spot (#playlist-action-menu) puts the button on its own line under
  // Repeat/Shuffle, half hidden. So: right after the last button in that row when the row exists.
  const row = YT.playlistButtonRow.map((q) => document.querySelector(q)).find(Boolean);
  const rowButtons = row ? [...row.children].filter((c) => c.id !== 'it-reverse-playlist' && c.matches(YT.playlistRowButtons)) : [];
  const after = rowButtons[rowButtons.length - 1] || null;
  const spot = after ? after.parentElement : YT.playlistButtonSpots.map((q) => document.querySelector(q)).find(Boolean);
  if (!spot) return;
  const button = document.createElement('button');
  button.id = 'it-reverse-playlist';
  button.className = 'style-scope yt-icon-button' + (reversed ? ' active' : '');
  button.title = 'Reverse Playlist';
  // built element by element: YouTube's page enforces Trusted Types, which blocks innerHTML from a string
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '24'); svg.setAttribute('height', '24'); svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M9 3L5 6.99h3V14h2V6.99h3L9 3zm7 14.01V10h-2v7.01h-3L15 21l4-3.99h-3z');
  svg.appendChild(path);
  button.appendChild(svg);
  button.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    reversed = !reversed;
    save('playlist_reversed_active', reversed); // remembered for next time
    update();
  }, true);
  if (after) after.after(button);
  else spot.appendChild(button);
}
// YouTube redraws the panel: put the button back. Only on pages that have a playlist (list= in the address), and
// at most once per frame: it used to run ~10 searches on EVERY page change of every page, because off playlist
// pages the button is always "missing".
let reinjectPending = false;
new MutationObserver(() => {
  if (reinjectPending || s.playlist_reverse !== true || !location.search.includes('list=')) return;
  if (document.getElementById('it-reverse-playlist')) return;
  reinjectPending = true;
  requestAnimationFrame(() => { reinjectPending = false; injectButton(); });
}).observe(root, { childList: true, subtree: true });

// keep the playing entry visible in the panel's own list without scrolling the page (item 13)
function scrollPanelToCurrent() {
  const sel = document.querySelector(YT.playlistSelected);
  let box = sel && document.querySelector(YT.playlistItems);
  while (box && box.scrollHeight <= box.clientHeight) box = box.parentElement;
  if (!sel || !box || box === root || box === document.body || !box.closest(YT.playlistPanel)) return;
  const r = sel.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
}

function entries() {
  const panel = document.querySelector(YT.playlistPanel);
  const contents = (panel && (panel.data || panel.__data?.data) || {}).contents || [];
  return contents.map((c, i) => {
    const r = c.playlistPanelVideoRenderer;
    const we = r?.navigationEndpoint?.watchEndpoint;
    return r?.videoId ? { videoId: r.videoId, index: typeof we?.index === 'number' ? we.index + 1 : i + 1 } : null;
  }).filter(Boolean);
}

function goBack(video) {
  const params = new URLSearchParams(location.search);
  const videoId = params.get('v'), list = params.get('list');
  if (!videoId || !list) return;
  const all = entries();
  const current = all.find((e) => e.videoId === videoId)?.index ?? (parseInt(params.get('index'), 10) || null);
  if (!current) return;
  if (current <= 1) { video.pause(); return; } // reached the start: stop rather than continue forwards
  const target = all.find((e) => e.index === current - 1);
  for (const a of document.querySelectorAll(YT.playlistLinks)) {
    const href = a.getAttribute('href') || '';
    const m = href.match(/[?&]index=(\d+)/);
    if ((target && href.includes('v=' + target.videoId)) || (!target && m && parseInt(m[1], 10) === current - 1)) {
      video.pause();
      a.click();
      scrollTo(0, 0);
      setTimeout(() => scrollTo(0, 0), 300);
      return;
    }
  }
  if (target) { video.pause(); location.href = '/watch?v=' + encodeURIComponent(target.videoId) + '&list=' + encodeURIComponent(list) + '&index=' + (current - 1); }
}

const state = { key: null, armed: false };
function onTime(e) {
  if (s.playlist_reverse !== true || !reversed) return;
  const video = e.target;
  if (!(video instanceof HTMLVideoElement) || !video.duration || !isFinite(video.duration)) return;
  if (!/[?&]list=/.test(location.search) || document.querySelector(YT.adShowing) || !video.matches(YT.mainVideo)) return;
  const params = new URLSearchParams(location.search);
  const key = params.get('v') + '|' + params.get('list');
  if (state.key !== key) { state.key = key; state.armed = false; }
  if (e.type === 'timeupdate' && video.duration - video.currentTime > 2) state.armed = true;
  if (!state.armed) return;
  if (e.type !== 'ended' && video.duration - video.currentTime > 0.6) return;
  state.armed = false; // once per video
  goBack(video);
}
document.addEventListener('timeupdate', onTime, true);
document.addEventListener('ended', onTime, true);
document.addEventListener(YT.navigateFinish, update);
