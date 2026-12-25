// The ONLY place that knows YouTube's element names, events and internal details.
// When YouTube renames something (and ImprovedTube's community fixes it), update it here.
// Each entry notes where ImprovedTube uses the same thing, for porting fixes (see upstream-map.json).

export const YT = {
  // pages
  watchFlexy: 'ytd-watch-flexy', //                         ImprovedTube: elements.ytd_watch
  player: '#movie_player', //                                ImprovedTube: elements.player
  playerVideo: '#movie_player video',
  theaterButton: '#movie_player button.ytp-size-button', //  ImprovedTube: appearance.js forcedTheaterMode
  // attributes YouTube sets on ytd-watch-flexy when theater mode is on
  theaterAttrs: ['theater', 'full-bleed-player'],
  fullBleedBox: '#full-bleed-container', //                  the box the player fills in theater mode
  // YouTube's own navigation events (single-page app)
  navigateStart: 'yt-navigate-start',
  navigateFinish: 'yt-navigate-finish',
  pageDataUpdated: 'yt-page-data-updated',
  // the up-next autoplay switch, in the markups YouTube uses        ImprovedTube: player.js upNextAutoplay
  autonavToggle: 'button.ytp-autonav-toggle, .ytp-autonav-toggle-button-container, .ytp-autonav-toggle-button, [data-tooltip-target-id="ytp-autonav-toggle-button"]',
  playlistPanel: 'ytd-playlist-panel-renderer',
  playlistItems: 'ytd-playlist-panel-renderer #items',
  playlistSelected: 'ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer[selected]',
  playlistLinks: 'ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer a#wc-endpoint',
  // the playlist header's button row (Repeat, Shuffle): the Reverse button goes right after its last button
  playlistButtonRow: ['ytd-playlist-panel-renderer #playlist-action-menu #top-level-buttons-computed',
    'ytd-playlist-panel-renderer #top-level-buttons-computed', 'ytd-playlist-panel-renderer #playlist-action-menu ytd-menu-renderer'],
  playlistRowButtons: 'ytd-toggle-button-renderer, ytd-playlist-loop-button-renderer, yt-button-shape, ytd-button-renderer, button',
  // fallback spots if that row isn't found, first match wins (ImprovedTube: playlist.js injectReverseButton)
  playlistButtonSpots: ['ytd-playlist-panel-renderer #playlist-action-menu', '.ytd-playlist-panel-renderer #playlist-action-menu', '#playlist-action-menu',
    'ytd-playlist-panel-renderer #header-description', 'ytd-menu-renderer.ytd-playlist-panel-renderer', 'ytd-playlist-panel-renderer #top-level-buttons-computed',
    'ytd-playlist-header-renderer #playlist-action-menu'],
  adShowing: '.html5-video-player.ad-showing',
  mainVideo: '.html5-main-video, .video-stream',
  masthead: 'ytd-masthead',
  miniplayerOpen: 'ytd-app[miniplayer-is-active]', //        the video goes on in the small player in the corner
  // live streams in theater mode: YouTube's "fixed panels" layout pins the chat to the screen beside the player
  fixedPanelsFlexy: 'ytd-watch-flexy[fixed-panels]',
  pinnedChatCandidates: ['#panels-full-bleed-container', '#chat-container', 'ytd-live-chat-frame#chat', '#secondary #chat'],
  // where the upload date is shown under a video (ImprovedTube: appearance.js dayOfWeek)
  uploadDateJson: '#microformat script',
  uploadDateMeta: '[itemprop=datePublished]',
  uploadDateMetaFor: 'meta[itemprop=identifier]', //         the ID of the video those tags on the page are about
  infoStrings: ['#info span:nth-child(2)', '#info #info-strings yt-formatted-string'],
  // side panels (ImprovedTube: extension/appearance/sidebar/sidebar.js sidePanels)
  sidePanel: '#secondary #panels > *',
  sidePanelClose: '#secondary #panels > * button[aria-label="Close"], #playlist button[aria-label="Close"]',
  sidePanelHeader: '#secondary #panels > * #header, #secondary #panels > * #header-container, #secondary #panels > * #title, #playlist #header-container, #playlist #title',
  // YouTube remembers theater mode in this cookie and starts in theater mode when it's set
  theaterCookie: 'wide=1',
};

// Links to a channel's home page, tested on the path (ImprovedTube core.js regex.channel_home_page / channel_home_page_postfix;
// its version also matches the channel's other tabs, and addresses of other sites with "/@" in them)
export const CHANNEL_HOME = /^\/(@[^/]+|(channel|user|c)\/[^/]+)(\/featured)?\/?$/;
export const CHANNEL_HOME_POSTFIX = /\/(featured)?\/?$/;
// Any channel page, and its non-home tabs (ImprovedTube functions.js, trailer autoplay)
export const CHANNEL_ANY = /\/(@|c\/@?|channel\/|user\/)[^/]+/;
export const CHANNEL_TAB = /\/(videos|shorts|playlists|community|channels|about|posts|streams|releases)\/?$/;

/** Page type, as ImprovedTube's pageType() sets it on <html data-page-type> (functions.js). */
export function pageTypeFor(url) {
  const u = new URL(url, location.href);
  if (u.pathname === '/watch' || u.pathname.startsWith('/live/')) return 'video';
  if (u.pathname.startsWith('/embed/')) return 'embed';
  if (u.pathname.startsWith('/shorts/')) return 'shorts';
  if (u.pathname === '/' ) return 'home';
  if (/^\/(@|c\/|channel\/|user\/)/.test(u.pathname)) return 'channel';
  if (u.pathname.startsWith('/results')) return 'search';
  if (u.pathname.startsWith('/feed/subscriptions')) return 'subscriptions';
  if (u.pathname.startsWith('/feed/trending')) return 'trending';
  return 'other';
}

/** A video's page: /watch, or /live/<id> (YouTube keeps that address when a stream is opened from such a link). */
export const isVideoPage = (loc = location) => pageTypeFor(loc.href) === 'video';
/** The ID of the video whose page is open (null on other pages). */
export function openVideoId(loc = location) {
  if (loc.pathname === '/watch') return new URLSearchParams(loc.search).get('v');
  return /^\/live\/([^/]+)/.exec(loc.pathname)?.[1] || null;
}

export function isTheater(flexy) {
  return !!flexy && (flexy.theater === true || YT.theaterAttrs.some((a) => flexy.hasAttribute(a)));
}
