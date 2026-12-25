// Runs at document_start in the main frame (isolated world), before YouTube draws anything.
//  1. Reads the settings and sets the <html it-…> attributes the CSS keys on (CSS-first layout).
//  2. Marks the page type (<html data-page-type>), which ImprovedTube's ported CSS also uses.
//  3. Keeps YouTube's theater cookie set when Force Theater Mode is on, so YouTube starts in theater mode itself.
//  4. Keeps the video page hidden until it's in its final layout (lessons from items 38-40 of the personal build).
//  5. Forwards the settings to the page script (MAIN world) as JSON in a CustomEvent.
import { SETTINGS, attributeName, sanitize } from '../shared/settings.js';
import { YT, isTheater, pageTypeFor } from '../youtube/dom.js';
import { installErrorHooks } from '../shared/errlog.js';
import { TRACE_KEY, recordTrace } from '../shared/fittrace.js';
import { CTRL_KEY, recordControls } from '../shared/controlstrace.js';
import { darkThemeEarly, setSettings as setFeatureSettings, startFeatures } from './features.js';

const root = document.documentElement;
let settings = sanitize(null);
installErrorHooks(); // the error log (Tools tab): this extension's own errors only

// ---- 1 & 2: attributes ------------------------------------------------------
function applyAttributes() {
  for (const [key, def] of Object.entries(SETTINGS)) {
    if (def.type === 'color') continue;
    const v = settings[key];
    const name = attributeName(key);
    if (v === null || v === false) {
      // explicit "false" matters for some ported rules (e.g. it-ambient-lighting='false' hides YouTube's glow)
      if (v === false) root.setAttribute(name, 'false');
      else root.removeAttribute(name);
    } else root.setAttribute(name, String(v));
  }
}
function markPageType(url = location.href) {
  root.setAttribute('data-page-type', pageTypeFor(url));
  // ImprovedTube also labels the page with its path; the ported Shorts rules use it (e.g. it-pathname='/')
  root.setAttribute('it-pathname', new URL(url, location.href).pathname);
}

// ---- 3: theater cookie --------------------------------------------------------
function keepTheaterCookie() {
  if (settings.forced_theater_mode && !new RegExp('(?:^|;\\s*)' + YT.theaterCookie + '(?:;|$)').test(document.cookie)) {
    document.cookie = YT.theaterCookie + '; domain=.youtube.com; path=/; max-age=31536000; secure; samesite=lax';
  }
}

// ---- 4: layout gate (ported from the personal build's layout-settle.js, items 38-40) ----------
const GATE = 'it-layout-settling';
const MAX_FIRST_MS = 6000;
const MAX_MS = 2500;
const STILL_MS = 300;
let firstLoad = true;
let gateTimer = null;
let still = null;
let polling = false;
const wantsGate = () => settings.forced_theater_mode || settings.player_size === 'fit_to_window';

function layoutReady() {
  const flexy = document.querySelector(YT.watchFlexy);
  if (!flexy || !document.querySelector(YT.player)) return false;
  if (settings.forced_theater_mode && !isTheater(flexy)) return false;
  return true;
}
function sizes() {
  const p = document.querySelector(YT.player);
  const v = document.querySelector(YT.playerVideo);
  const a = p ? p.getBoundingClientRect() : { width: 0, height: 0 };
  const b = v ? v.getBoundingClientRect() : { width: 0, height: 0 };
  return [a.width, a.height, b.width, b.height].map(Math.round).join('x');
}
let gateIv = null;
function openGate(why = 'unwanted') {
  if (root.hasAttribute(GATE)) firstLoad = false;
  root.removeAttribute(GATE);
  root.setAttribute('it-gate-why', why); // why the cover came off (shown in the size log): still / timeout / unwanted
  clearTimeout(gateTimer);
  clearInterval(gateIv);
  gateTimer = null;
  gateIv = null;
  still = null;
}
// One check: opens the cover once the layout is ready and its sizes have held still. Called every frame AND every 100 ms
// (a frame loop alone can be late on a busy page). Returns true while the cover should stay.
function tick(now) {
  if (!root.hasAttribute(GATE)) return false;
  if (pageTypeFor(location.href) !== 'video') {
    markPageType();
    openGate('not-video');
    return false;
  }
  if (!wantsGate()) { openGate('unwanted'); return false; }
  if (layoutReady()) {
    const key = sizes();
    if (!still || still.key !== key) still = { key, since: now };
    else if (now - still.since >= STILL_MS) { openGate('still'); return false; }
  } else still = null;
  return true;
}
function poll(now) {
  if (!tick(now)) {
    polling = false;
    return;
  }
  requestAnimationFrame(poll);
}
function closeGate() {
  if (!wantsGate()) return;
  const already = root.hasAttribute(GATE);
  root.setAttribute(GATE, '');
  if (!already || !gateTimer) {
    clearTimeout(gateTimer);
    gateTimer = setTimeout(() => openGate('timeout'), firstLoad ? MAX_FIRST_MS : MAX_MS);
  }
  if (!gateIv) gateIv = setInterval(() => tick(performance.now()), 100);
  if (!polling) {
    polling = true;
    requestAnimationFrame(poll);
  }
}

// ---- 4b: size log (setting fit_trace, off by default; see shared/fittrace.js) ---------------------
let stopTrace = null;
function startTrace(sinceMs = 0) {
  if (stopTrace) stopTrace();
  stopTrace = null;
  if (settings.fit_trace !== true || settings.player_size !== 'fit_to_window' || pageTypeFor(location.href) !== 'video') return;
  stopTrace = recordTrace(document, (t) => chrome.storage.local.set({ [TRACE_KEY]: t }).catch(() => {}), chrome.runtime.getManifest().version, sinceMs);
}


// ---- 4c: player-controls log (setting controls_trace, off by default; see shared/controlstrace.js) ------------------
let stopControls = null;
function syncControlsLog() {
  const want = settings.controls_trace === true;
  if (want && !stopControls) stopControls = recordControls(document, (t) => chrome.storage.local.set({ [CTRL_KEY]: t }).catch(() => {}), chrome.runtime.getManifest().version);
  else if (!want && stopControls) { stopControls(); stopControls = null; }
}

// ---- 4d: autoplay log (setting autoplay_trace, off by default; lines come from page/player.js) --------------------------
const AUTO_KEY = 'focusAutoplayTrace';
const autoRows = [];
let autoTimer = 0;
document.addEventListener('it-autolog', (e) => {
  if (settings.autoplay_trace !== true) return;
  const t = new Date().toLocaleTimeString([], { hour12: false });
  autoRows.push(t + ' · ' + String(e.detail || '').slice(0, 200));
  while (autoRows.length > 60) autoRows.shift();
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => chrome.storage.local.set({ [AUTO_KEY]: { at: Date.now(), v: chrome.runtime.getManifest().version, rows: autoRows.slice() } }).catch(() => {}), 400);
});

// ---- 5: hand settings to the page script ---------------------------------------
// Only the settings the page script uses are handed to it. YouTube's own scripts share that page and can read this event, so the
// rest of your choices (theme, hidden items, filters...) stay out of reach of the site.
const PAGE_KEYS = ['ambient_lighting', 'channel_trailer_autoplay', 'controls_trace', 'disable_auto_dubbing', 'fit_recheck', 'forced_theater_mode', 'full_screen_quality',
  'player_autoplay_disable', 'player_hide_annotations', 'player_quality', 'player_quality_playlist', 'player_quality_without_focus', 'player_size', 'player_subtitles',
  'playlist_reverse', 'playlist_reversed_active', 'stable_volume', 'up_next_autoplay', 'voice_boost'];
function forward() {
  const page = {};
  for (const k of PAGE_KEYS) page[k] = settings[k] ?? null;
  document.dispatchEvent(new CustomEvent('it-settings', { detail: JSON.stringify(page) }));
}
// the page script asks again if it started after us
document.addEventListener('it-settings-request', forward);
// the page script may save ONLY these (the Reverse button's remembered state); nothing else is accepted from the page
const PAGE_WRITABLE = new Set(['playlist_reversed_active']);
document.addEventListener('it-set', (e) => {
  let msg;
  try { msg = JSON.parse(e.detail); } catch { return; }
  if (!msg || !PAGE_WRITABLE.has(msg.key) || typeof msg.value !== 'boolean') return;
  chrome.storage.local.set({ [msg.key]: msg.value });
});

// ---- start ----------------------------------------------------------------------
startFeatures();
markPageType();
const startedOnVideo = pageTypeFor(location.href) === 'video';
if (startedOnVideo) root.setAttribute(GATE, ''); // hide before the first paint; decided once settings arrive

// only Focus's own settings: reading everything would also pull the (large) channel lists into every YouTube tab
chrome.storage.local.get(Object.keys(SETTINGS)).then((raw) => {
  settings = sanitize(raw);
  applyAttributes();
  keepTheaterCookie();
  darkThemeEarly(settings, true).catch(() => {});
  setFeatureSettings(settings);
  syncControlsLog();
  if (startedOnVideo && pageTypeFor(location.href) === 'video') {
    if (wantsGate()) closeGate();
    else openGate();
    startTrace(performance.now()); // time counted from the start of the page load
  }
  forward();
}).catch(() => openGate('error')); // settings unreadable (extension reloading): never leave the page hidden

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  const next = {};
  for (const k of Object.keys(changes)) if (k in SETTINGS) next[k] = changes[k].newValue;
  if (!Object.keys(next).length) return;
  settings = sanitize({ ...settings, ...next });
  applyAttributes();
  keepTheaterCookie();
  darkThemeEarly(settings).catch(() => {});
  setFeatureSettings(settings);
  syncControlsLog();
  forward();
});

document.addEventListener(YT.navigateStart, (e) => {
  const url = e.detail && e.detail.url;
  if (url && pageTypeFor(url) === 'video') {
    keepTheaterCookie();
    closeGate();
  }
});
document.addEventListener(YT.navigateStart, (e) => {
  const url = e.detail && e.detail.url;
  if (url && pageTypeFor(url) === 'video') setTimeout(() => startTrace(0), 0);
});
document.addEventListener(YT.navigateFinish, () => {
  markPageType();
  // a video page whose layout is already final and uncovered is not covered again just because the navigation finished
  if (pageTypeFor(location.href) === 'video') { if (root.hasAttribute(GATE) || !layoutReady()) closeGate(); }
  else openGate();
});
