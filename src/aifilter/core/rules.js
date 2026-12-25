// Pure matching logic — no DOM access, so it can be unit tested in Node.

import { DEFAULT_SETTINGS, KEYWORD_PACKS, NAME_SHAPES, WEAK_KEYWORDS } from './defaults.js';

const WORD_CHAR = '[\\p{L}\\p{N}_]';

/** Lowercase + NFKC so stylised text ("𝐀𝐈 𝐀𝐫𝐭", full-width letters) matches plain keywords. */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[​-‍﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Turn a plain keyword into a regex source fragment. */
function keywordSource(keyword) {
  const kw = normalizeText(keyword);
  if (!kw) return null;
  // Words may be joined by one space, "-", "_" or nothing ("ai art", "ai-art", "aiart"), but not by
  // separators like " - " or " | " (so the song "Ai - Story" doesn't match "ai story").
  let src = kw.split(' ').map(escapeRegex).join('(?:\\s|[\\-_])?');
  if (/\p{L}$/u.test(kw)) src += 's?';
  // Only add word boundaries on sides that start/end with a word character,
  // so "#ai" and "a.i." still work.
  const startsWord = /^[\p{L}\p{N}_]/u.test(kw);
  const endsWord = /[\p{L}\p{N}_]$/u.test(kw);
  return (startsWord ? `(?<!${WORD_CHAR})` : '') + `(?:${src})` + (endsWord ? `(?!${WORD_CHAR})` : '');
}

/** Parse "/pattern/flags" into a RegExp, or return null if it is not a regex keyword / is invalid. */
export function parseRegexKeyword(keyword) {
  const m = /^\/(.+)\/([a-z]*)$/s.exec(String(keyword).trim());
  if (!m) return null;
  try {
    const flags = new Set(m[2].replace(/[gy]/g, ''));
    flags.add('i');
    flags.add('u');
    return new RegExp(m[1], [...flags].join(''));
  } catch {
    return null;
  }
}

/**
 * Patterns that can take seconds or longer on some text ("catastrophic backtracking"): a repeated group that
 * itself contains a repeat, like /(a+)+/ or /(\w*\s?)*x/, or a repeated group of alternatives like /(a|a)+/.
 * These are refused (and flagged on the settings page) rather than risk locking up YouTube.
 */
export function isRiskyRegex(keyword) {
  const src = String(keyword).trim().replace(/^\/|\/[a-z]*$/g, '').replace(/\\./g, 'x');
  // A group containing + * or {n,} that is itself followed by + * or {n,}
  if (/\((?:[^()]*[+*]|[^()]*\{\d*,\d*\})[^()]*\)\s*(?:[+*]|\{\d*,)/.test(src)) return true;
  // A repeated group of alternatives
  if (/\([^()]*\|[^()]*\)\s*(?:[+*]|\{\d*,)/.test(src)) return true;
  return false;
}

export function isRegexKeyword(keyword) {
  return /^\/.+\/[a-z]*$/s.test(String(keyword).trim());
}

/**
 * Compile settings into a fast matcher.
 * Returns { matchText(text) -> keyword|null, settings }.
 */
export function compileRules(settings, weakPass = false) {
  const ignored = new Set((settings.ignoredKeywords || []).map(normalizeText));
  const plain = new Map(); // regex source -> display keyword
  const regexes = [];

  const add = (kw) => {
    if (typeof kw !== 'string' || !kw.trim()) return;
    if (isRegexKeyword(kw)) {
      const re = parseRegexKeyword(kw);
      if (re && !isRiskyRegex(kw)) regexes.push({ re, keyword: kw.trim() });
      return;
    }
    if (ignored.has(normalizeText(kw))) return;
    const src = keywordSource(kw);
    if (src && !plain.has(src)) plain.set(src, kw.trim());
  };

  if (weakPass) {
    WEAK_KEYWORDS.forEach(add);
    (settings.possibleKeywords || []).forEach(add);
  } else {
    for (const [packId, pack] of Object.entries(KEYWORD_PACKS)) {
      if (settings.packs?.[packId]) pack.keywords.forEach(add);
    }
    (settings.customKeywords || []).forEach(add);
  }

  // Longer keywords first so the reported match is the most specific one.
  const entries = [...plain.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([src, kw]) => ({ src, kw, re: new RegExp(src, 'iu') }));
  const combined = entries.length ? new RegExp(entries.map((e) => e.src).join('|'), 'iu') : null;

  function matchText(text) {
    const t = normalizeText(text);
    if (!t) return null;
    if (combined) {
      const m = combined.exec(t);
      if (m) {
        // Find which keyword produced the match for a readable reason.
        for (const { re, kw } of entries) {
          if (re.test(m[0])) return kw;
        }
        return m[0];
      }
    }
    // Custom patterns only see the first 300 characters (titles are far shorter), which keeps even a clumsy
    // pattern from freezing the tab on a long description.
    const short = t.length > 300 ? t.slice(0, 300) : t;
    for (const { re, keyword } of regexes) {
      if (re.test(short)) return keyword;
    }
    return null;
  }

  if (weakPass) return { matchText, settings };
  // the softer matcher is only built when "Possibly AI" is on
  const weak = settings.possible ? compileRules(settings, true).matchText : null;
  const nameWords = new Set((settings.possibleNameWords || []).map(normalizeText));
  const weakName = settings.possible ? (name) => {
    const n = normalizeText(name);
    return NAME_SHAPES.some((re) => re.test(n)) || (nameWords.size > 0 && n.split(/[^\p{L}\p{N}]+/u).some((w) => nameWords.has(w)));
  } : null;
  return { matchText, matchWeak: weak, weakName, settings };
}

// ---------------------------------------------------------------------------
// Channels

/** Normalise a channel reference into lookup keys. */
export function channelKeys(channel) {
  const keys = new Set();
  if (!channel) return keys;
  if (channel.handle) keys.add(normalizeHandle(channel.handle));
  if (channel.id) keys.add(channel.id);
  if (channel.name) keys.add('name:' + normalizeText(channel.name));
  return keys;
}

export function normalizeHandle(handle) {
  let h = decodeURIComponentSafe(String(handle).trim());
  if (!h.startsWith('@')) h = '@' + h;
  return h.toLowerCase();
}

function decodeURIComponentSafe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Build the stored list entry for a channel: { key, name }, and its ID when it is known by its @name and its ID. */
export function channelEntry(channel, at, why) {
  const key = channel.handle
    ? normalizeHandle(channel.handle)
    : channel.id
      ? channel.id
      : 'name:' + normalizeText(channel.name);
  const entry = { key, name: channel.name || channel.handle || channel.id || key };
  if (channel.handle && channel.id) entry.id = channel.id;
  if (typeof why === 'string' && why) entry.why = why.slice(0, 400); // review list: what made it look possible
  if (Number.isFinite(at)) entry.at = at; // when it was added (the "yours" AI list moves old entries to its archive)
  return entry;
}

/** A channel name reduced to its letters and digits, so "Whistlin Diesel", "WhistlinDiesel" and "whistlin-diesel" compare equal. */
export function squashName(name) {
  return normalizeText(name).replace(/[^\p{L}\p{N}]/gu, '');
}

// One lookup table per list (lists are replaced, never edited in place), so a card is matched with a few
// Map lookups instead of a pass over thousands of entries.
const indexCache = new WeakMap();
function indexOf(list) {
  let ix = indexCache.get(list);
  if (ix) return ix;
  ix = { byKey: new Map(), byName: new Map(), byNameOnly: new Map() };
  for (const entry of list) indexAdd(ix, entry);
  indexCache.set(list, ix);
  return ix;
}
function indexAdd(ix, entry) {
  if (!entry || typeof entry.key !== 'string') return;
  if (!ix.byKey.has(entry.key)) ix.byKey.set(entry.key, entry);
  if (entry.id && !ix.byKey.has(entry.id)) ix.byKey.set(entry.id, entry);
  const sq = squashName(entry.name || (entry.key.startsWith('name:') ? entry.key.slice(5) : ''));
  if (!sq) return;
  if (!ix.byName.has(sq)) ix.byName.set(sq, entry); // every entry, by its saved display name
  if (entry.key.startsWith('name:') && !ix.byNameOnly.has(sq)) ix.byNameOnly.set(sq, entry); // entries saved without a handle/ID
}

/** Does any entry in `list` refer to `channel`? */
export function channelInList(channel, list) {
  if (!channel || !list?.length) return null;
  const keys = channelKeys(channel);
  if (!keys.size) return null;
  const ix = indexOf(list);
  for (const k of keys) {
    const hit = ix.byKey.get(k);
    if (hit) return hit;
  }
  const sq = channel.name ? squashName(channel.name) : '';
  if (!sq) return null;
  // Entries saved without a handle or ID match by name. Otherwise blocking one "Funny Cats" would also hide a
  // different channel that happens to use the same name...
  const byNameOnly = ix.byNameOnly.get(sq);
  if (byNameOnly) return byNameOnly;
  // ...except for a card that shows only a name (no handle/ID: sidebar lists, collaborations). It can't say which
  // channel it is, so it is matched against the display names saved with every entry.
  if (!channel.handle && !channel.id) return ix.byName.get(sq) || null;
  return null;
}

/** The same for a card. Its text can be one name or two channels ("A and B", see `first` in youtube.js): the whole name counts, and
 *  if no entry has it, the first channel. */
export function cardInList(channel, list) {
  return channelInList(channel, list) || (channel?.first ? channelInList({ name: channel.first }, list) : null);
}

export function addChannel(list, channel, at, why) {
  const entry = channelEntry(channel, at, why);
  if (list && list.length > 500 && !channelInList(channel, list)) {
    // long list: no scan, and the lookup table is carried over instead of rebuilt (the old list is not used again)
    const grown = [...list, entry];
    const ix = indexCache.get(list);
    if (ix) { indexAdd(ix, entry); indexCache.set(grown, ix); }
    return grown;
  }
  const rest = (list || []).filter((e) => e.key !== entry.key && !channelInList(channel, [e]));
  return [...rest, entry];
}

/** Add many channels at once (fast: one pass, skips exact duplicates). Returns { list, added }. */
export function mergeChannels(list, channels) {
  const out = [...(list || [])];
  const have = new Set(out.map((e) => e.key));
  let added = 0;
  for (const ch of channels) {
    const entry = channelEntry(ch);
    if (!entry || !entry.key || have.has(entry.key)) continue;
    have.add(entry.key);
    out.push(entry);
    added++;
  }
  return { list: out, added };
}

export function removeChannel(list, channel) {
  if (list && list.length > 500 && !channelInList(channel, list)) return list; // nothing to remove: same list, same lookup index
  return (list || []).filter((e) => !channelInList(channel, [e]));
}

// ---------------------------------------------------------------------------
// Evaluation

/** What your lists say about a channel; null when none has it. */
function listVerdict(channel, compiled) {
  const s = compiled.settings;
  if (channelInList(channel, s.allowedChannels)) return { blocked: false, kind: 'allowed' };

  const blockedEntry = s.blockedEnabled ? channelInList(channel, s.blockedChannels) : null;
  if (blockedEntry) {
    return { blocked: true, kind: 'channel', reason: `Blocked channel: ${blockedEntry.name}` };
  }
  // Everything below is the AI filter: with it off, only your Blocked list (above) still applies.
  if (!s.enabled) return null;
  const aiEntry = channelInList(channel, s.aiChannels);
  if (aiEntry) return { blocked: true, kind: 'channel', ai: true, reason: `AI channel: ${aiEntry.name}` };
  // the compact lists (imported, and yours once archived): the engine supplies the matcher, which names the list
  const compactHit = compiled.setMatch ? compiled.setMatch(channel) : null;
  if (compactHit) return { blocked: true, kind: 'channel', ai: true, reason: `AI channel: ${compactHit}` };
  return null;
}

/**
 * Decide whether a video should be filtered.
 * meta: { title, channel: {handle,id,name}, description }
 * Returns { blocked: boolean, reason?: string, kind?: string }. The Blocked list applies even with the AI filter off.
 */
export function evaluate(meta, compiled) {
  const s = compiled.settings;
  const channel = meta.channel;
  const first = channel?.first ? { name: channel.first } : null; // "A and B": the name of one channel, or two of them (see cardInList)

  const listed = listVerdict(channel, compiled) || (first && listVerdict(first, compiled));
  if (listed) return listed;
  if (!s.enabled) return { blocked: false };

  // Keywords only apply to videos that could be AI-generated: anything clearly uploaded before the
  // cut-off year (default 2022, before AI video generators existed) is left alone. Block lists still apply.
  if (s.skipOldVideos && meta.newestUploadDate && meta.newestUploadDate < Date.UTC(s.oldVideoYear, 0, 1)) {
    return { blocked: false, kind: 'old' };
  }

  const titleHit = compiled.matchText(meta.title);
  if (titleHit) return { blocked: true, kind: 'title', hit: titleHit, reason: `Title matches “${titleHit}”` };

  if (s.matchChannelNames && channel?.name) {
    const hit = compiled.matchText(channel.name);
    if (hit) return { blocked: true, kind: 'channelName', hit, reason: `Channel name matches “${hit}”` };
  }

  if (s.matchDescriptions && meta.description) {
    const hit = compiled.matchText(meta.description);
    if (hit) return { blocked: true, kind: 'description', hit, reason: `Description matches “${hit}”` };
  }

  // channels on an imported list set to "Badge only": never hidden, always marked
  const warnHit = compiled.setWarn ? compiled.setWarn(channel) || (first && compiled.setWarn(first)) : null;
  if (warnHit) return { blocked: false, kind: 'possible', listed: true, reason: `Possibly AI: on the list “${warnHit}”` };

  // "Possibly AI": not filtered, only marked (the engine shows a badge and counts repeats)
  if (s.possible) {
    const titleWeak = meta.title && compiled.matchWeak ? compiled.matchWeak(meta.title) : null;
    if (titleWeak) return { blocked: false, kind: 'possible', weak: 'title', hit: titleWeak, reason: `Possibly AI: title has “${titleWeak}”` };
    if (channel?.name && compiled.weakName?.(channel.name)) return { blocked: false, kind: 'possible', weak: 'name', reason: 'Possibly AI: channel name looks mass-produced' };
    if (cardInList(channel, s.reviewChannels)) return { blocked: false, kind: 'possible', reason: 'Possibly AI: in your review list' };
  }

  return { blocked: false };
}

// ---------------------------------------------------------------------------
// Settings validation (used on everything read from storage or received over IPC)

function cleanStrings(value, max = 500) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const v of value) {
    if (typeof v === 'string' && v.trim() && v.length <= 300) out.push(v.trim());
    if (out.length >= max) break;
  }
  return [...new Set(out)];
}

export const LIST_MAX = 50000; // blocked and AI lists (allowed list: 5000)
// Lists we already cleaned (or built ourselves from clean lists) are not cleaned again: with 50,000 entries a pass is
// ~0.1 s, and settings were cleaned several times per block.
const cleanLists = new WeakSet();
export const isClean = (list) => Array.isArray(list) && cleanLists.has(list);
export const markClean = (list) => { if (Array.isArray(list)) cleanLists.add(list); return list; };
export const LIST_KEYS = ['blockedChannels', 'aiChannels', 'allowedChannels', 'reviewChannels'];
export const REVIEW_MAX = 2000;
/** Cheap "same settings?" test (lists compared by length and entry keys), so a repeat of the same settings costs ~2 ms. */
export function sameSettings(a, b) {
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    const x = a[k], y = b[k];
    if (x === y) continue;
    if (LIST_KEYS.includes(k)) {
      if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length) return false;
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i] && (x[i]?.key !== y[i]?.key || x[i]?.name !== y[i]?.name || x[i]?.id !== y[i]?.id)) return false;
    } else if (JSON.stringify(x) !== JSON.stringify(y)) return false;
  }
  return true;
}
function cleanChannels(value, max = 5000) {
  if (!Array.isArray(value)) return [];
  if (cleanLists.has(value) && value.length <= max) return value;
  const out = [];
  const seen = new Set();
  for (const v of value) {
    if (!v || typeof v.key !== 'string' || !v.key || v.key.length > 300) continue;
    if (seen.has(v.key)) continue;
    seen.add(v.key);
    const e = { key: v.key, name: typeof v.name === 'string' ? v.name.slice(0, 200) : v.key };
    if (typeof v.id === 'string' && /^UC[\w-]{10,40}$/.test(v.id) && v.id !== v.key) e.id = v.id;
    if (Number.isFinite(v.at) && v.at > 0) e.at = v.at;
    if (typeof v.why === 'string' && v.why) e.why = v.why.slice(0, 400);
    out.push(e);
    if (out.length >= max) break;
  }
  cleanLists.add(out);
  return out;
}

export function sanitizeSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_SETTINGS;
  const bool = (v, def) => (typeof v === 'boolean' ? v : def);
  const packs = {};
  for (const id of Object.keys(KEYWORD_PACKS)) packs[id] = bool(r.packs?.[id], d.packs[id]);
  return {
    enabled: bool(r.enabled, d.enabled),
    mode: r.mode === 'blur' || r.mode === 'hide' ? r.mode : d.mode,
    packs,
    customKeywords: cleanStrings(r.customKeywords),
    ignoredKeywords: cleanStrings(r.ignoredKeywords),
    blockedChannels: cleanChannels(r.blockedChannels, LIST_MAX),
    aiChannels: cleanChannels(r.aiChannels, LIST_MAX),
    allowedChannels: cleanChannels(r.allowedChannels),
    reviewChannels: cleanChannels(r.reviewChannels, REVIEW_MAX),
    possible: bool(r.possible, d.possible),
    possibleKeywords: cleanStrings(r.possibleKeywords),
    scanWatchPage: bool(r.scanWatchPage, d.scanWatchPage),
    scanChannelPage: bool(r.scanChannelPage, d.scanChannelPage),
    learnWords: bool(r.learnWords, d.learnWords),
    possibleNameWords: cleanStrings(r.possibleNameWords),
    blockedEnabled: bool(r.blockedEnabled, d.blockedEnabled),
    matchChannelNames: bool(r.matchChannelNames, d.matchChannelNames),
    matchDescriptions: bool(r.matchDescriptions, d.matchDescriptions),
    detectDisclosure: bool(r.detectDisclosure, d.detectDisclosure),
    autoBlockDisclosed: bool(r.autoBlockDisclosed, d.autoBlockDisclosed),
    showPageBar: bool(r.showPageBar, d.showPageBar),
    hoverBlock: bool(r.hoverBlock, d.hoverBlock),
    skipOldVideos: bool(r.skipOldVideos, d.skipOldVideos),
    oldVideoYear:
      Number.isInteger(r.oldVideoYear) && r.oldVideoYear >= 2015 && r.oldVideoYear <= 2100 ? r.oldVideoYear : d.oldVideoYear,
    // days before an entry of "AI channels (yours)" moves to the compact archive; 0 = never
    archiveDays: Number.isInteger(r.archiveDays) && r.archiveDays >= 0 && r.archiveDays <= 3650 ? r.archiveDays : d.archiveDays,
    showHomeBar: bool(r.showHomeBar, d.showHomeBar),
  };
}
