// Page features that don't need YouTube's player (isolated world). Ported from ImprovedTube (see
// LICENSE-ImprovedTube); each names its source. All share ONE page watcher (see watch() below).
import { CHANNEL_HOME, CHANNEL_HOME_POSTFIX, YT, isVideoPage, openVideoId } from '../youtube/dom.js';

let s = {};
export function setSettings(next) {
  const newTab = (next.channel_default_tab || null) !== (s.channel_default_tab || null);
  s = next;
  setTimeout(() => shelfSoon(), 0);
  cardTries = new WeakMap();
  setTimeout(() => { for (const a of ['it-card-members', 'it-card-premiere']) if (s.hide_members_only !== true && a === 'it-card-members' || s.hide_premieres !== true && a === 'it-card-premiere') for (const c of document.querySelectorAll('[' + a + ']')) c.removeAttribute(a); cardsSoon(); }, 0);
  darkTheme();
  dayOfWeek();
  liveChatScroll();
  if (newTab) channelTabs();
}

// ---- hide_free_movies: marks home-page shelves whose heading says "Free ... movies" / "Primetime" -----------------------
// (YouTube's movie shelf has the same tags as other shelves, so it is found by its heading; checked a few times because
// the heading text is filled in after the shelf is added)
const shelfTries = new WeakMap();
let shelfTimer = 0;
const SHELF_RE = /primetime|free movies|youtube movies & tv/i;
// hide_top_news: the "Top news" / "Breaking news" shelf (found by its heading the same way; YouTube words it a few ways)
const NEWS_RE = /^\s*(top|breaking|latest)\s+news\b|^\s*news\s*$|^\s*top stories\b/i;
const shelfOn = () => s.hide_free_movies === true || s.hide_top_news === true;
function shelfSweep() {
  shelfTimer = 0;
  if (!shelfOn() || location.pathname !== '/') return;
  let again = false;
  for (const sec of document.querySelectorAll('ytd-rich-section-renderer:not([it-shelf-gone]):not([it-news-gone])')) {
    const tries = shelfTries.get(sec) || 0;
    if (tries >= 99) continue;
    const head = sec.querySelector('#rich-shelf-header-container, h2, #title');
    const text = (head?.textContent || '').trim().slice(0, 200);
    if (!text) { if (tries < 8) { shelfTries.set(sec, tries + 1); again = true; } continue; }
    if (s.hide_free_movies === true && SHELF_RE.test(text)) sec.setAttribute('it-shelf-gone', '');
    else if (s.hide_top_news === true && NEWS_RE.test(text)) sec.setAttribute('it-news-gone', '');
    else shelfTries.set(sec, 99);
  }
  if (again) shelfTimer = setTimeout(shelfSweep, 700);
}
const shelfSoon = () => { if (shelfOn() && !shelfTimer) shelfTimer = setTimeout(shelfSweep, 500); };
document.addEventListener(YT.navigateFinish, shelfSoon);

// ---- hide_members_only / hide_premieres: marks video cards by their badges -----------------------------------------------
// The badges ("Members only", "Premiere", "Upcoming") have no stable class to match in CSS, so their text is read. Cards fill
// in their badges a moment after they are added, so each card is looked at a few times. English labels, plus the
// upcoming-video overlay attribute YouTube puts on the thumbnail. Playlist pages are left alone (hiding entries would break the order).
const CARDS = 'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model';
const BADGES = 'ytd-badge-supported-renderer, badge-shape, yt-badge-shape, .yt-badge-shape__text, ytd-thumbnail-overlay-time-status-renderer, yt-thumbnail-badge-view-model, .badge-style-type-members-only';
const MEMBERS_RE = /\bmembers? (only|first)\b|\bmembers-only\b/i;
const PREMIERE_RE = /^\s*(premiere|upcoming)\b|\bpremieres? (in|on|at)\b|\bscheduled for\b|\bwaiting for\b/i;
let cardTries = new WeakMap(); // how often each card was looked at (replaced with a fresh one when the settings change, so a switch turned off and on again checks every card again)
let cardTimer = 0;
const feedPage = () => !location.pathname.startsWith('/playlist');
function badgeKinds(card) {
  let members = false, premiere = false;
  for (const b of card.querySelectorAll(BADGES)) {
    const t = (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 80);
    if (b.matches('.badge-style-type-members-only') || MEMBERS_RE.test(t)) members = true;
    if (b.getAttribute('overlay-style') === 'UPCOMING' || PREMIERE_RE.test(t)) premiere = true;
  }
  return { members, premiere };
}
function cardSweep() {
  cardTimer = 0;
  const wantM = s.hide_members_only === true, wantP = s.hide_premieres === true;
  if ((!wantM && !wantP) || !feedPage()) return;
  let again = false;
  // YouTube sometimes puts a different video into a card it already had: marks are re-checked, so a card that no longer
  // carries the badge is shown again
  for (const card of document.querySelectorAll('[it-card-members], [it-card-premiere]')) {
    const { members, premiere } = badgeKinds(card);
    if (!members) card.removeAttribute('it-card-members');
    if (!premiere) card.removeAttribute('it-card-premiere');
    if (!members && !premiere) cardTries.delete(card);
  }
  for (const card of document.querySelectorAll(CARDS)) {
    if (card.parentElement?.closest(CARDS)) continue; // the outer card is the one that gets hidden
    const has = (a) => card.hasAttribute(a);
    if ((!wantM || has('it-card-members')) && (!wantP || has('it-card-premiere'))) continue;
    const tries = cardTries.get(card) || 0;
    if (tries >= 99) continue;
    const { members, premiere } = badgeKinds(card);
    if (wantM && members) card.setAttribute('it-card-members', '');
    if (wantP && premiere) card.setAttribute('it-card-premiere', '');
    if (members || premiere || tries >= 4) cardTries.set(card, 99);
    else { cardTries.set(card, tries + 1); again = true; }
  }
  if (again) cardTimer = setTimeout(cardSweep, 800);
}
const cardsSoon = () => { if ((s.hide_members_only === true || s.hide_premieres === true) && !cardTimer) cardTimer = setTimeout(cardSweep, 400); };
document.addEventListener(YT.navigateFinish, cardsSoon);

// ---- disable_hover_preview: YouTube starts a video player inside a thumbnail after a moment of hovering, which keeps the page
// busy for a second or two (seen in a performance recording: loadVideoByPlayerVars). The hover events that start it are
// stopped before YouTube sees them, only when they land on a thumbnail. Hover effects done in CSS are not affected.
const THUMB = 'ytd-thumbnail, yt-thumbnail-view-model, a#thumbnail';
const CARD = THUMB + ', ytd-rich-item-renderer, ytd-rich-grid-media, yt-lockup-view-model, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer';
const HOVER_DEBUG = (() => { try { return localStorage.getItem('it-hover-debug') === '1'; } catch { return false; } })(); // console.log what is stopped
// "enter" events are delivered to the element YouTube listens on (possibly the whole card), so those are stopped for the
// card too; the others only when the pointer is over the thumbnail itself.
for (const [type, sel] of [['mouseover', THUMB], ['pointerover', THUMB], ['mousemove', THUMB], ['pointermove', THUMB], ['mouseenter', CARD], ['pointerenter', CARD]]) {
  addEventListener(type, (e) => {
    if (s.disable_hover_preview !== true) return;
    const hit = e.target?.closest?.(sel);
    if (HOVER_DEBUG && type !== 'mousemove' && type !== 'pointermove') console.log('[Focus hover]', type, e.target?.localName, hit ? 'stopped' : 'passed');
    if (hit) e.stopImmediatePropagation();
  }, true);
}

// ---- one shared page watcher: hands features only the elements that were added ----------------------------------
const onAdded = [];
function watch() {
  new MutationObserver((mutations) => {
    for (const m of mutations) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      for (const fn of onAdded) fn(n);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
}

// ---- Theme: dark (ImprovedTube themes.js setTheme 'dark' + functions.js setPrefCookieValueByName) ---------------
// YouTube keeps its dark-mode choice in the PREF cookie (in f6: 400 = dark, 80000 = light, 40000000 = like the device; its
// other bits hold other settings). With 400 set, YouTube draws dark pages from the start. Done here, before the page draws, so
// there's no white flash. The choice from before is remembered and put back when the setting is switched off: the cookie used
// to stay, so YouTube stayed dark.
const THEME_DARK = 0x400, THEME_BITS = 0x40080400;
const THEME_KEY = 'focusThemeBefore';
const readPrefs = () => new URLSearchParams(/(?:^|;\s*)PREF=([^;]*)/.exec(document.cookie)?.[1] || '');
const readF6 = (prefs) => parseInt(prefs.get('f6') || '0', 16) || 0;
function setTheme(bits) {
  const prefs = readPrefs();
  const f6 = ((readF6(prefs) & ~THEME_BITS) | bits) >>> 0;
  if (f6) prefs.set('f6', f6.toString(16)); else prefs.delete('f6');
  const value = [...prefs].map(([k, v]) => k + '=' + v).join('&');
  document.cookie = 'PREF=' + value + '; domain=.youtube.com; path=/; max-age=' + (value ? 31536000 : 0) + '; secure; samesite=lax';
}
const darkened = new Set(); // what Focus marked dark on a page YouTube drew light
const addDark = (el) => { if (el && !el.hasAttribute('dark')) { el.setAttribute('dark', ''); darkened.add(el); } };
export async function darkThemeEarly(settings, pageLoad = false) {
  const root = document.documentElement;
  const theme = readF6(readPrefs()) & THEME_BITS; // YouTube's choice at this moment
  if (settings.theme === 'dark') {
    const drawnDark = root.hasAttribute('dark') && !darkened.has(root);
    addDark(root);
    if (theme !== THEME_DARK) setTheme(THEME_DARK);
    if (THEME_KEY in (await chrome.storage.local.get(THEME_KEY))) return;
    // Already dark: on a page load that was this setting (versions that didn't remember anything yet); on a page that was open
    // it was your own choice, or, if the page is light, another tab was first and remembers it.
    const before = theme !== THEME_DARK ? theme : pageLoad ? 0 : drawnDark ? THEME_DARK : null;
    if (before !== null) await chrome.storage.local.set({ [THEME_KEY]: before });
    return;
  }
  // Switched off. A page YouTube itself drew dark changes the next time it is loaded.
  for (const el of darkened) el.removeAttribute('dark');
  darkened.clear();
  const before = (await chrome.storage.local.get(THEME_KEY))[THEME_KEY];
  if (before === undefined) return;
  if (readF6(readPrefs()) & THEME_DARK) setTheme(before & THEME_BITS);
  await chrome.storage.local.remove(THEME_KEY);
}
function darkTheme() {
  if (s.theme !== 'dark') return;
  addDark(document.documentElement);
  addDark(document.querySelector(YT.masthead));
}
onAdded.push((n) => { if (shelfOn() && n.localName?.startsWith('ytd-rich-') && location.pathname === '/') shelfSoon(); });
onAdded.push((n) => {
  if (s.hide_members_only !== true && s.hide_premieres !== true) return;
  const inside = n.closest?.(CARDS);
  if (inside) { // something new in a card already looked at (a badge filled in late): look at that card again
    let c = inside; while (c.parentElement?.closest(CARDS)) c = c.parentElement.closest(CARDS);
    cardTries.delete(c); cardsSoon();
  } else if (n.matches?.(CARDS) || n.querySelector?.(CARDS)) cardsSoon();
});
onAdded.push((n) => { if (s.theme === 'dark' && n.matches?.(YT.masthead)) addDark(n); });

// ---- Channel default tab (ImprovedTube channel.js channelDefaultTab) ----------------------------------------------
// Rewrites links to a channel's home page to open the chosen tab instead (e.g. /videos). The click is kept from
// YouTube's own navigation (which would ignore the new address), so the browser opens the new address itself.
// YouTube uses a link again for the next video's channel, so a link that gets another address is looked at again (it used to
// work for the first video only). When the setting changes or is switched off, the links go by that at once.
const tabLinks = new WeakMap(); // link -> { own: the address YouTube gave it, ours: the one Focus gave it (null: none any more) }
function withTab(href) { // the address of a channel's home page with the chosen tab; null for any other address
  const option = s.channel_default_tab;
  if (!option || option === '/' || !href) return null;
  let u;
  try { u = new URL(href, location.href); } catch { return null; }
  if (!/^((www|m)\.)?youtube\.com$/.test(u.hostname) || !CHANNEL_HOME.test(u.pathname)) return null; // (not Studio's or Music's channel pages)
  u.pathname = u.pathname.replace(CHANNEL_HOME_POSTFIX, '') + option;
  return u.href;
}
function channelDefaultTab(a) {
  if (a.tagName !== 'A' || a.parentNode?.id === 'contenteditable-root') return;
  const href = a.getAttribute('href'), link = tabLinks.get(a);
  const own = link?.ours && link.ours === href ? link.own : href;
  const ours = withTab(own);
  if ((ours || own) === href) return;
  if (!link) a.addEventListener('click', (e) => { if (tabLinks.get(a).ours === a.getAttribute('href')) e.stopPropagation(); }, true);
  tabLinks.set(a, { own, ours });
  a.setAttribute('href', ours || own);
}
let addressWatch = null;
function channelTabs() {
  document.querySelectorAll('a[href]').forEach(channelDefaultTab);
  addressWatch?.disconnect();
  addressWatch = s.channel_default_tab ? new MutationObserver((mutations) => { for (const m of mutations) channelDefaultTab(m.target); }) : null;
  addressWatch?.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['href'] });
}
onAdded.push((n) => {
  if (!s.channel_default_tab) return;
  if (n.tagName === 'A') channelDefaultTab(n);
  else if (n.firstElementChild) n.querySelectorAll('a[href]').forEach(channelDefaultTab);
});

// (Autoplay off for videos and channel trailers is in the page script, src/page/autoplay.js: it pauses through
// YouTube's own player, which a content script can't reach.)

// ---- Day of the week next to the upload date (ImprovedTube appearance.js dayOfWeek) ------------------------------
// ImprovedTube adds it once, 4.3 s after load, and never updates it on the next video; here it's kept current.
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// The upload date of the video that's open. YouTube replaces the JSON about a second after the address, and the tags on the page
// stay those of the first video opened in the tab, so both are only used when they are about this video.
function uploadDate() {
  const id = openVideoId();
  try {
    const data = JSON.parse(document.querySelector(YT.uploadDateJson)?.textContent || 'null');
    const about = data?.['@id'] || data?.embedUrl;
    if (data?.uploadDate && (!about || about.includes(id))) return data.uploadDate;
  } catch {}
  const tagsFor = document.querySelector(YT.uploadDateMetaFor)?.content;
  return !tagsFor || tagsFor === id ? document.querySelector(YT.uploadDateMeta)?.content : null;
}
let dayTries = 0, dayTimer = 0;
function dayOfWeek() {
  clearTimeout(dayTimer);
  let label = document.querySelector('.ytd-day-of-week');
  const on = s.day_of_week === true && isVideoPage();
  const raw = on ? uploadDate() : null;
  const where = YT.infoStrings.map((q) => document.querySelector(q)).find(Boolean);
  const date = raw ? new Date(raw) : null;
  if (!where || !date || isNaN(date)) {
    label?.remove(); // the day of the video before, or the setting was switched off
    if (on && dayTries++ < 40) dayTimer = setTimeout(dayOfWeek, 250);
    return;
  }
  dayTries = 0;
  if (!label) { label = document.createElement('span'); label.className = 'ytd-day-of-week'; }
  label.textContent = DAYS[date.getDay()] + '  ';
  if (label.parentNode !== where) where.append(label);
}
document.addEventListener(YT.navigateFinish, () => { dayTries = 0; dayOfWeek(); });
// YouTube draws that line anew for the next video and when you open the description, without the day
onAdded.push((n) => { if (s.day_of_week === true && n.parentElement?.id === 'info') dayOfWeek(); });

// ---- Side panels: collapse instead of close (ImprovedTube sidebar.js sidePanels, issue #4020) --------------------
addEventListener('click', (e) => {
  if (s.side_panels !== 'collapsed' || !e.target?.closest) return;
  const close = e.target.closest(YT.sidePanelClose);
  if (close) {
    const panel = close.closest(YT.sidePanel) || close.closest('#playlist');
    if (!panel) return;
    e.preventDefault(); e.stopImmediatePropagation();
    panel.setAttribute('it-panel-collapsed', '');
    return;
  }
  const header = e.target.closest(YT.sidePanelHeader);
  if (!header || e.target.closest('button, a')) return;
  const panel = header.closest(YT.sidePanel) || header.closest('#playlist');
  if (!panel || !panel.hasAttribute('it-panel-collapsed')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  panel.removeAttribute('it-panel-collapsed');
}, true);

// ---- Live chat scrolls with the video (not ImprovedTube: requested; its build happened to behave this way) --------
// In YouTube's "fixed panels" layout (live streams in theater mode) the chat is pinned to the screen (position: fixed)
// and stays put while you scroll. With the switch on, whatever YouTube pinned there is placed at the same spot on the
// PAGE instead (position: absolute, measured from where YouTube put it), so it stays beside the video and scrolls up
// with it. Measured rather than hard-coded, so it doesn't depend on YouTube's exact layout values.
const UNPINNED = 'it-chat-unpinned';
const PROPS = ['position', 'top', 'left', 'width', 'height', 'right', 'bottom'];
const original = new WeakMap(); // element -> its own inline values before we changed them (restored exactly)
let chatTimer = null;
function restoreChat(el) {
  const o = original.get(el) || {};
  for (const p of PROPS) {
    if (o[p]) el.style.setProperty(p, o[p].value, o[p].priority);
    else el.style.removeProperty(p);
  }
  el.removeAttribute(UNPINNED);
}
function liveChatScroll() {
  const flexy = s.live_chat_scroll === true ? document.querySelector(YT.fixedPanelsFlexy) : null;
  if (!flexy) {
    document.querySelectorAll('[' + UNPINNED + ']').forEach(restoreChat);
    return;
  }
  for (const el of YT.pinnedChatCandidates.map((q) => flexy.querySelector(q)).filter(Boolean)) {
    if (el.hasAttribute(UNPINNED) || getComputedStyle(el).position !== 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const o = {};
    for (const p of PROPS) { const v = el.style.getPropertyValue(p); if (v) o[p] = { value: v, priority: el.style.getPropertyPriority(p) }; }
    original.set(el, o);
    el.style.setProperty('position', 'absolute', 'important');
    const host = el.offsetParent || document.documentElement;
    const h = host.getBoundingClientRect();
    // A pinned element's place on the screen is where it sits beside the video at the top of the page, whatever the
    // current scroll; so convert it to a page position using the host's position on the PAGE (screen + scroll).
    el.style.setProperty('top', (r.top - (h.top + scrollY)) + 'px', 'important');
    el.style.setProperty('left', (r.left - (h.left + scrollX)) + 'px', 'important');
    el.style.setProperty('width', r.width + 'px', 'important');
    // end where the player ends: below it, the description/comments/related videos now use the full width
    // (live-chat-scroll rule in features.css), so a taller chat would sit over them
    // in PAGE positions, so it's right even when measured while scrolled down: the pinned chat's top on the page is its
    // top on the screen (it sits beside the video at the top of the page); the player's bottom on the page is its
    // bottom on the screen plus the scroll
    const player = flexy.querySelector('#full-bleed-container');
    const playerBottom = player ? player.getBoundingClientRect().bottom + scrollY : 0;
    const height = playerBottom > r.top + 50 && playerBottom < r.top + r.height ? playerBottom - r.top : r.height;
    el.style.setProperty('height', height + 'px', 'important');
    el.style.setProperty('right', 'auto', 'important');
    el.style.setProperty('bottom', 'auto', 'important');
    el.setAttribute(UNPINNED, '');
  }
}
function remeasureChat() { // the window or layout changed: let YouTube place it again, then measure again
  document.querySelectorAll('[' + UNPINNED + ']').forEach(restoreChat);
  if (s.live_chat_scroll === true) requestAnimationFrame(liveChatScroll);
}
addEventListener('resize', () => { clearTimeout(chatTimer); chatTimer = setTimeout(remeasureChat, 200); });
document.addEventListener(YT.navigateFinish, () => setTimeout(remeasureChat, 500));
new MutationObserver(() => { clearTimeout(chatTimer); chatTimer = setTimeout(liveChatScroll, 150); })
  .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['fixed-panels', 'theater', 'full-bleed-player'] });
onAdded.push((n) => { if (s.live_chat_scroll === true && (n.matches?.('ytd-live-chat-frame, #chat-container, #panels-full-bleed-container') || n.querySelector?.('ytd-live-chat-frame'))) { clearTimeout(chatTimer); chatTimer = setTimeout(liveChatScroll, 150); } });

export function startFeatures() {
  watch();
}
