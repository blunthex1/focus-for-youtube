// Everything that knows about YouTube's DOM lives here. YouTube changes its markup
// often (e.g. the 2025 move from ytd-*-renderer to yt-lockup-view-model), so each
// lookup tries the current structure first and falls back to older ones.

/** Outer elements that represent one video/short/playlist in a feed, search, sidebar or end screen. */
export const CARD_SELECTOR = [
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-playlist-video-renderer',
  'ytd-playlist-panel-video-renderer',
  'ytd-reel-item-renderer',
  'ytd-compact-movie-renderer',
  'ytd-movie-renderer',
  'yt-lockup-view-model',
  'ytm-shorts-lockup-view-model-v2',
  'ytm-shorts-lockup-view-model',
  'a[class*="videowall-still"]',
].join(',');

const TITLE_SELECTORS = [
  '#video-title',
  '#video-title-link',
  '[class*="ockupMetadataViewModelTitle"]',
  '[class*="lockup-metadata-view-model__title"]',
  '[class*="lockup-metadata-view-model-wiz__title"]',
  '[class*="MetadataTitle"]',
  '[class*="videowall-still-info-title"]',
  'h3',
];

const CHANNEL_LINK_SELECTOR =
  'a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"], ' +
  'a[href*="youtube.com/@"], a[href*="youtube.com/channel/"]';

export const METADATA_ROW_SELECTOR =
  '[class*="ContentMetadataViewModelMetadataRow"], [class*="content-metadata-view-model__metadata-row"], [class*="content-metadata-view-model-wiz__metadata-row"]';

const DESCRIPTION_SELECTORS = ['#description-text', '.metadata-snippet-text', '#description'];

function text(el) {
  let raw = el?.textContent || '';
  // our own Block channel button can sit inside the line being read; its label must not count as part of the name
  // (it changes when armed, which made the card look changed and removed the button on the first click)
  // The "Possibly AI" badge sits in the same line too (in the newer video layouts the first line IS the channel name), and
  // reading its text as part of the name made the card look changed on every check: the badge was removed and added again
  // over and over, which looked like flashing.
  if (el?.querySelector?.('.aif-hoverblock, .aif-possible')) {
    const copy = el.cloneNode(true);
    for (const b of copy.querySelectorAll('.aif-hoverblock, .aif-possible')) b.remove();
    raw = copy.textContent || '';
  }
  return raw.replace(/\s+/g, ' ').trim();
}

function firstText(root, selectors) {
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    if (!el) continue;
    const t = el.getAttribute('title') || text(el);
    if (t) return t;
  }
  return '';
}

/** Parse a channel URL/path into { handle } or { id }. */
export function parseChannelHref(href) {
  if (!href) return null;
  let path = href;
  try {
    path = new URL(href, 'https://www.youtube.com').pathname;
  } catch {
    return null;
  }
  let m = /^\/(@[^/?#]+)/.exec(path);
  if (m) {
    let handle = m[1];
    try {
      handle = decodeURIComponent(handle);
    } catch {}
    return { handle };
  }
  m = /^\/channel\/(UC[\w-]{10,})/.exec(path);
  if (m) return { id: m[1] };
  m = /^\/(?:c|user)\/([^/?#]+)/.exec(path);
  if (m) return { name: m[1] };
  return null;
}

/** Parse a video id from a /watch?v= or /shorts/ URL. */
export function parseVideoId(href) {
  if (!href) return null;
  try {
    const u = new URL(href, 'https://www.youtube.com');
    if (u.pathname === '/watch') return u.searchParams.get('v');
    const m = /^\/shorts\/([\w-]{6,})/.exec(u.pathname);
    if (m) return m[1];
  } catch {}
  return null;
}

function cardVideoId(card) {
  const host = card.querySelector('[class*="content-id-"]') || card;
  const cls = typeof host.className === 'string' ? host.className : '';
  const m = /content-id-([\w-]{6,})/.exec(cls);
  if (m) return m[1];
  const link = card.matches?.('a[href]')
    ? card
    : card.querySelector('a[href*="/watch?v="], a[href*="/shorts/"]');
  return parseVideoId(link?.getAttribute('href'));
}

// Text that is a view count or an age ("1M", "1.2M views", "2,345 views", "No views", "1,2 Mio. Aufrufe", "5d ago",
// "3 years ago"), never a channel name. Cards without a channel link (channel-page grids, collaborations) have only
// metadata rows to read a name from, and their first text is the view count: a channel called "1M" was hiding every
// video with 1 million views. Only the fallbacks below use this: a name from the channel-name element is always trusted.
const VIEWS_WORD = /^(?:views?|watching|viewers?|aufrufe|vues?|visualizaci\w+|visualiza\w+|weergaven|wyÅ›wietlen\w+|Ð¿Ñ€Ð¾ÑÐ¼Ð¾Ñ‚Ñ€\w*|gÃ¶rÃ¼ntÃ¼leme|visninger|visningar|katselukertaa|megtekintÃ©s|tampilan|lÆ°á»£t xem|ì¡°íšŒìˆ˜?|å›žè¦–è´|æ¬¡è§‚çœ‹|è§‚çœ‹)$/iu;
const NUMBER_PART = /^\d[\d.,\u00a0\u202f]*(?:\s?(?:mio\.?|mln\.?|mil\.?|tys\.?|Ñ‚Ñ‹Ñ\.?|Ð¼Ð»Ð½\.?|lakh|crore|[kmb]|[ä¸‡å„„äº¿ì²œë§Œ]))?/iu; // longer suffixes first, so "Mio." is not read as "M" + "io."
export function looksLikeStat(str) {
  const t = String(str || '').replace(/^[\p{S}\p{Z}]+/u, '').trim(); // a leading play icon
  if (!t) return false;
  if (/^no\s+views?$/i.test(t)) return true;
  if (/^\d+\s?(?:s|sec|min|m|h|hr|d|w|wk|mo|y|yr)s?\s+ago$/i.test(t) || parseUploadAge(t) !== null) return true;
  const m = NUMBER_PART.exec(t);
  if (!m) return false;
  const rest = t.slice(m[0].length).trim();
  return !rest || VIEWS_WORD.test(rest); // "1M", "2,345", "1M views"; but "2 Chainz" and "7 Days to Die" are names
}

// A row that holds several pieces side by side ("Tim Pool Show" | "and 3 more" | "3.2M" | "3d ago") reads as one run-together string
// ("Tim Pool Showand 3 more3.2M3d ago") when taken as a whole: the channel is the FIRST piece, so read that one.
// Read the row piece by piece (its text nodes, in order) and stop at the first piece that is no longer the first channel's name:
// "and Radiomojarra shorts", "& B", "and 3 more", a view count, an age. Works whatever classes the pieces have and whatever sits
// between them (verified badges, icons), so "RADIOMOJARRA" | badge | "and Radiomojarra shorts" | "73K" | "6h ago" gives "RADIOMOJARRA".
const JOINER_START = /^(?:and|&|y|et|und|e|Ð¸)(?:\s|$)|^[,ã€ï¼Œ]/i;
const BADGE_ROW = /^(?:fundraiser|live|new|premiere|members only|sponsored|ad)$/i;
function rowName(row, strict = false) {
  const walker = (row.ownerDocument || document).createTreeWalker(row, 4 /* text nodes */, {
    acceptNode: (n) => (n.parentElement?.closest('.aif-hoverblock, .aif-possible') ? 2 : 1),
  });
  let name = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    // language-independent: once the name is read, any later piece with a digit (views, age, any language), a separator or a badge ends it
    if (name && (JOINER_START.test(t) || looksLikeStat(t) || /\d/.test(t) || /^[\p{P}\p{S}]+$/u.test(t) || /^[\u25A0-\u25FF]/u.test(t) || BADGE_ROW.test(t) || n.parentElement?.closest('[class*="badge" i]'))) break;
    if (!name && looksLikeStat(t)) return strict ? '' : text(row);
    name += (name && /^\s/.test(n.nodeValue) ? ' ' : '') + t;
  }
  return name || (strict ? '' : text(row));
}
// views and age left stuck to the end of a name ("LOS MAS GRANDES MX 263K 2d ago", "Betfleexand ... Ð’Ñ‚Ñ€ÐµÐ½Ð´Ðµ30K11h ago")
const TRAILING_STATS = /\s*\d[\d.,]*\s?[KMB]?\s*(?:views?\s*)?\d+\s?(?:s|sec|min|m|h|hr|d|w|wk|mo|y|yr)s?\s+ago\s*$/i;

// Badge-only rows (Fundraiser, Live, ...) are not the channel name
function metadataRows(card) {
  return [...card.querySelectorAll(METADATA_ROW_SELECTOR)].filter((r) => !BADGE_ROW.test(text(r).trim()));
}

function cardChannel(card) {
  const channel = {};

  // Prefer the link inside the channel-name element, then any channel link.
  const nameEl = card.querySelector('ytd-channel-name');
  const link = nameEl?.querySelector(CHANNEL_LINK_SELECTOR) || card.querySelector(CHANNEL_LINK_SELECTOR);
  if (link) Object.assign(channel, parseChannelHref(link.getAttribute('href')));

  // read it piece by piece: a collab row reads "Atlas Arcadeand Animated Subtitles4.7M5mo ago" as one string
  let name = nameEl ? rowName(nameEl.querySelector('#text') || nameEl) : '';

  // New lockups: when there are 2+ metadata rows, the first row is the channel name.
  if (!name) {
    const rows = metadataRows(card);
    if (rows.length >= 2) { const n = rowName(rows[0]); if (!looksLikeStat(n)) name = n; }
  }
  // End-screen video wall: "Channel â€¢ 1.2M views"
  if (!name) {
    const author = card.querySelector('[class*="videowall-still-info-author"]');
    if (author) name = text(author).split(' â€¢ ')[0];
  }
  if (!name && link) {
    const linkText = text(link);
    if (linkText && !linkText.startsWith('@')) name = linkText;
    else name = link.getAttribute('aria-label')?.replace(/^Go to channel\s*/i, '') || '';
  }
  // Collaboration videos have no channel link, and their name row also holds the views and age:
  // the first text item of the first row is the first channel ("Combat Debrief" in "Combat Debrief and War Debrief").
  if (!name && !link) {
    const first = card.querySelector('[class*="MetadataRow"] [class*="MetadataText"], [class*="metadata-row"] [class*="metadata-text"]');
    if (first) { const n = text(first); if (!looksLikeStat(n)) name = n; }
  }
  // A card with just ONE metadata row (channel + views + age together, no channel link): its first piece is the name unless it is a view count
  if (!name && !link) {
    const only = metadataRows(card);
    if (only.length === 1) { const n = rowName(only[0], true); if (n && !looksLikeStat(n)) name = n; }
  }
  // Collaboration videos list several channels ("A and B", "A, B & C") without a single channel link: use the first one.
  // YouTube's newer collaboration row has the pieces side by side with no space between them ("Tim Pool Show" + "and 3 more" + "3.2M" + "3d ago"),
  // so the text reads "Tim Pool Showand 3 more3.2M3d ago": cut the "and N more" part and everything after it first
  if (name && !link) name = name.replace(/(?<=\S)(?:and|&)\s*\d+\s+more(?![a-z]).*$/i, '').replace(/\s+(?:and|&)\s+\d+\s+more(?![a-z]).*$/i, '').trim() || name;
  if (name && !link) name = name.split(/\s+(?:and|&|y|et|und|e|Ð¸)\s+|\s*[,ã€ï¼Œ]\s*/i)[0].trim() || name;
  if (name) name = name.replace(TRAILING_STATS, '').trim() || name;
  // everything after the play-triangle icon (views, age) is never part of the name
  if (name) name = name.split(/[\u25A0-\u25FF]/u)[0].trim() || name;
  if (name) channel.name = name;
  return Object.keys(channel).length ? channel : null;
}

/**
 * Pull the metadata we match on out of a card element.
 * pageChannel is used when the card has no channel info (e.g. channel page grids).
 */
export function extractCard(card, pageChannel = null) {
  const title = firstText(card, TITLE_SELECTORS);
  const channel = cardChannel(card) || pageChannel || null;
  // search results show a text snippet and sometimes a second one (the part of the video that matched): read both
  const description = [...new Set([firstText(card, DESCRIPTION_SELECTORS), firstText(card, ['.metadata-snippet-text-navigation', '.metadata-snippet-container'])].filter(Boolean))].join(' ');
  const videoId = cardVideoId(card);
  return { title, channel, description, videoId, newestUploadDate: cardUploadDate(card) };
}

const AGE_UNITS = {
  second: 1000,
  minute: 60e3,
  hour: 3600e3,
  day: 86400e3,
  week: 7 * 86400e3,
  month: 30.44 * 86400e3,
  year: 365.25 * 86400e3,
};

// "N years ago" in YouTube's interface languages. Only years matter for the "older than 2022" check, so other
// units are only read in English (anything less than a year old is never "old").
const YEAR_WORDS = [
  'years?', 'aÃ±os?', 'ans?', 'annÃ©es?', 'jahre[n]?', 'jahr', 'anos?', 'ann[oi]', 'jaar', 'jaren', 'Ã¥r', 'Ã¥rs',
  'Ð³Ð¾Ð´[Ð°]?', 'Ð»ÐµÑ‚', 'Ñ€Ñ–Ðº', 'Ñ€Ð¾ÐºÐ¸', 'Ñ€Ð¾ÐºÑ–Ð²', 'rok[ua]?', 'lat[a]?', 'roky', 'rokov', 'rokmi', 'yÄ±l', 'vuo(?:si|tta)',
  'Ã©v(?:e|vel)?', 'Ï‡ÏÏŒÎ½Î¹Î±', 'Ï‡ÏÏŒÎ½Î¿', 'nÄƒm', 'tahun', 'taon', 'Ø³Ù†Ø©', 'Ø³Ù†ÙˆØ§Øª', 'Ø³Ù†ØªÙŠÙ†', 'à¤¸à¤¾à¤²', 'à¤µà¤°à¥à¤·', 'aasta[t]?',
  'metai', 'metus', 'gad[iu]?', 'godin[ae]?', 'leto', 'let', 'ani', 'an',
].join('|');
const YEARS_RE = new RegExp(`(?:^|[^\\p{L}\\p{N}])(\\d+)\\s?(?:${YEAR_WORDS})(?![\\p{L}])`, 'iu');
const YEARS_CJK_RE = /(\d+)\s?(?:å¹´|ë…„|à¸›à¸µ)/u; // 3å¹´å‰ / 3ë…„ ì „ / 3 à¸›à¸µà¸—à¸µà¹ˆà¹à¸¥à¹‰à¸§

/**
 * From YouTube's "5 years ago" / "Streamed 3 months ago" text, the NEWEST date the video can have
 * been uploaded (YouTube rounds down, so "5 years ago" means at least 5 years). Returns a timestamp,
 * or null if there's no age text it understands. Using the newest possible date means a video is only
 * treated as old when it certainly is. Years are recognised in most of YouTube's languages.
 */
export function parseUploadAge(str, now = Date.now()) {
  const s = String(str || '');
  const en = /(?:^|[^\p{L}\p{N}])(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago(?![\p{L}\p{N}])/iu.exec(s);
  if (en) return now - parseInt(en[1], 10) * AGE_UNITS[en[2].toLowerCase()];
  const years = YEARS_RE.exec(s) || YEARS_CJK_RE.exec(s);
  if (years) return now - parseInt(years[1], 10) * AGE_UNITS.year;
  return null;
}

const AGE_SELECTORS = [
  '#metadata-line',
  '#metadata',
  '.inline-metadata-item',
  METADATA_ROW_SELECTOR,
  '[class*="videowall-still-info-author"]',
].join(', ');

function cardUploadDate(card) {
  // Only look in the metadata line, never the title (a title can say "10 years ago" too).
  for (const el of card.querySelectorAll(AGE_SELECTORS)) {
    const d = parseUploadAge(text(el));
    if (d) return d;
  }
  return null;
}

/** Upload date on a watch page: YouTube's structured data first, then the "x years ago" text. */
function watchUploadDate(doc, flexy) {
  const metaEl = doc.querySelector('meta[itemprop="datePublished"], meta[itemprop="uploadDate"]');
  const iso = metaEl?.getAttribute('content');
  if (iso) {
    const t = Date.parse(iso);
    if (!Number.isNaN(t)) return t;
  }
  const info = flexy.querySelector('ytd-watch-metadata #info, #info-container, #info-strings, #info');
  return parseUploadAge(text(info));
}

/** The element to hide for a card (shorts inside grid shelves have a wrapper cell). */
export function hideTarget(card) {
  const parent = card.parentElement;
  if (
    parent &&
    typeof parent.className === 'string' &&
    /GridShelfItem|grid-shelf-view-model[\w-]*__shelf-item/.test(parent.className)
  ) {
    return parent;
  }
  return card;
}

/** Is this card nested inside another card (handled by the outer one)? */
export function isNestedCard(card) {
  return !!card.parentElement?.closest(CARD_SELECTOR);
}

const DISCLOSURE_TEXT = /altered or synthetic content/i;

function visible(doc, selector) {
  for (const el of doc.querySelectorAll(selector)) {
    if (!el.hasAttribute('hidden')) return el;
  }
  return null;
}

export function getPageContext(doc, loc) {
  const path = loc.pathname;

  if (path === '/watch') {
    const flexy = visible(doc, 'ytd-watch-flexy');
    if (!flexy) return { type: 'other' };
    const meta = flexy.querySelector('ytd-watch-metadata') || flexy;
    const title = text(meta.querySelector('#title h1, h1.ytd-watch-metadata, h1 yt-formatted-string, h1'));
    const owner = meta.querySelector('#owner') || flexy.querySelector('ytd-video-owner-renderer') || meta;
    const channel = cardChannel(owner);
    const descEl = meta.querySelector('#description') || flexy.querySelector('#description');
    // the hashtags shown above the title are part of what the uploader wrote, so they are read with the description
    const tags = [...meta.querySelectorAll('a[href*="/hashtag/"]')].map((a) => text(a)).join(' ');
    const description = (text(descEl) + ' ' + tags).trim().slice(0, 5000);
    const disclosed =
      !!flexy.querySelector('how-this-was-made-section-view-model') || DISCLOSURE_TEXT.test(text(descEl));
    return {
      type: 'watch',
      videoId: new URLSearchParams(loc.search).get('v'),
      title,
      channel,
      description,
      disclosed,
      newestUploadDate: watchUploadDate(doc, flexy),
      anchor: meta.tagName.toLowerCase() === 'ytd-watch-metadata' ? meta : null,
      placement: 'after',
    };
  }

  if (path === '/') {
    const home = visible(doc, 'ytd-browse[page-subtype="home"]');
    const grid = home?.querySelector('ytd-rich-grid-renderer');
    if (!grid) return { type: 'other' };
    // Between the topic chips and the first row of videos.
    const header = grid.querySelector(':scope > #header');
    return header ? { type: 'home', anchor: header, placement: 'after' } : { type: 'home', anchor: grid.querySelector('#contents'), placement: 'before' };
  }

  const chan = parseChannelHref(path);
  if (chan && !path.startsWith('/c/') && !path.startsWith('/user/')) {
    const browse = visible(doc, 'ytd-browse[page-subtype="channels"]');
    if (!browse) return { type: 'other' };
    const header = browse.querySelector(
      'yt-page-header-renderer h1, #page-header h1, ytd-c4-tabbed-header-renderer #channel-name #text, #channel-header #text',
    );
    const name = text(header);
    const channel = { ...chan };
  if (name) channel.name = name;
    // Sit inline next to Subscribe / Join in the channel header when possible.
    const actions = browse.querySelector(
      'yt-page-header-renderer yt-flexible-actions-view-model, #page-header yt-flexible-actions-view-model',
    );
    const about = text(browse.querySelector('yt-description-preview-view-model, #channel-tagline, #page-header [class*="description" i]')).slice(0, 2000);
    return {
      type: 'channel',
      channel,
      description: about,
      anchor: actions || browse.querySelector('ytd-two-column-browse-results-renderer'),
      placement: actions ? 'append' : 'before',
    };
  }

  return { type: 'other' };
}
