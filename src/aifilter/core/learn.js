// Learned words: which words and two-word phrases show up in the titles of videos from channels you blocked as AI,
// compared with the titles of everything else you scroll past. Nothing is used until you approve it (settings page).
// Only counts are kept (never titles, channels or video links), in their own storage key, and only while the setting is on.

import { normalizeText } from './rules.js';

export const LEARN_KEY = 'aifLearn';
export const NAMES_MAX = 5000; // channel-name words kept
export const LEARN_MAX = 100000;
const LEARN_HARD = LEARN_MAX + 5000; // pruned back to LEARN_MAX only after passing this, so a full list is not re-sorted on every save // phrases kept (when full, phrases never seen in an AI-channel title go first, then the least seen)
const STOP = new Set(('the and for with this that you your are was were have has had not but from they them their what when where which who whom how why all any can will just out about into over than then there here its it\'s our his her she him one two '
  + 'more most some such only also very much many new now get got how part full episode video videos official').split(' '));

/** Words of a title (letters and digits, at least 3 characters, not very common words). */
export function words(title) {
  return normalizeText(String(title || '').slice(0, 150)).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !STOP.has(w));
}
/** The words and two-word phrases of one title, each once. */
export function phrases(title) {
  const w = words(title);
  const out = new Set(w);
  for (let i = 0; i + 1 < w.length; i++) out.add(w[i] + ' ' + w[i + 1]);
  return [...out].slice(0, 40);
}

/** Words of a channel's display name (a handle alone, such as "@cozystories", has no words to learn from). */
export function nameWords(channel) {
  const name = channel && typeof channel.name === 'string' ? channel.name.trim() : '';
  if (!name || name.startsWith('@') || /^UC[\w-]{20,}$/.test(name)) return [];
  return [...new Set(words(name))].slice(0, 10);
}

const emptyData = () => ({ p: {}, dismissed: [], names: {}, src: {}, ac: 0, oc: 0 });
export function cleanData(raw) {
  const out = emptyData();
  if (!raw || typeof raw !== 'object') return out;
  let np = 0; // counted as we go: asking the object for its keys on every entry made this quadratic (very slow at 20,000)
  for (const [k, v] of Object.entries(raw.p || {})) {
    if (k.length <= 60 && Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])) { out.p[k] = [Math.max(0, v[0] | 0), Math.max(0, v[1] | 0)]; np++; }
    if (np >= LEARN_HARD) break;
  }
  // channel-name words: live counts [in AI-channel names, in other names], per imported list { n, w }, and channel totals
  let nn = 0;
  for (const [k, v] of Object.entries(raw.names || {})) {
    if (k.length <= 40 && Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])) { out.names[k] = [Math.max(0, v[0] | 0), Math.max(0, v[1] | 0)]; nn++; }
    if (nn >= NAMES_MAX) break;
  }
  for (const [id, v] of Object.entries(raw.src || {}).slice(0, 20)) {
    if (!v || !Number.isFinite(v.n) || typeof v.w !== 'object') continue;
    const w = {};
    for (const [k, n] of Object.entries(v.w || {}).slice(0, 2000)) if (k.length <= 40 && Number.isFinite(n)) w[k] = n | 0;
    out.src[id] = { n: v.n | 0, w };
  }
  out.ac = Number.isFinite(raw.ac) ? raw.ac | 0 : 0;
  out.oc = Number.isFinite(raw.oc) ? raw.oc | 0 : 0;
  out.dismissed = (Array.isArray(raw.dismissed) ? raw.dismissed : []).filter((x) => typeof x === 'string' && x.length <= 60).slice(0, 500);
  return out;
}
/** Add counts ({ phrase: [aiTitles, otherTitles] }) to the saved data; the least seen phrases are dropped past the limit.
 *  `names` ({ word: [ai, other] }) and the channel totals `ac` / `oc` go with it. */
export function addCounts(data, delta, names, ac = 0, oc = 0) {
  const out = cleanData(data);
  for (const [k, v] of Object.entries(names || {})) {
    if (typeof k !== 'string' || k.length > 40 || !Array.isArray(v)) continue;
    const cur = out.names[k] || [0, 0];
    out.names[k] = [cur[0] + Math.max(0, v[0] | 0), cur[1] + Math.max(0, v[1] | 0)];
  }
  out.ac += Math.max(0, ac | 0); out.oc += Math.max(0, oc | 0);
  const nk = Object.keys(out.names);
  if (nk.length > NAMES_MAX) {
    nk.sort((a, b) => out.names[b][0] + out.names[b][1] - out.names[a][0] - out.names[a][1]);
    out.names = Object.fromEntries(nk.slice(0, NAMES_MAX).map((k) => [k, out.names[k]]));
  }
  for (const [k, v] of Object.entries(delta || {})) {
    if (typeof k !== 'string' || k.length > 60 || !Array.isArray(v)) continue;
    const cur = out.p[k] || [0, 0];
    out.p[k] = [cur[0] + Math.max(0, v[0] | 0), cur[1] + Math.max(0, v[1] | 0)];
  }
  const keys = Object.keys(out.p);
  if (keys.length > LEARN_HARD) {
    const rank = (k) => (out.p[k][0] > 0 ? 1e9 : 0) + out.p[k][0] + out.p[k][1]; // seen on the AI side: kept first
    keys.sort((a, b) => rank(b) - rank(a));
    out.p = Object.fromEntries(keys.slice(0, LEARN_MAX).map((k) => [k, out.p[k]]));
  }
  return out;
}

/** The phrases worth suggesting: seen in at least 5 AI-channel titles, and in at least 80% of the titles they appear in.
 *  `covered(phrase)` says whether the keywords already catch it. */
// Read-only callers (the suggestion lists) reuse one cleaned copy per loaded data object instead of cleaning it again each redraw.
const viewCache = new WeakMap();
function cleanView(raw) {
  if (!raw || typeof raw !== 'object') return cleanData(raw);
  if (!viewCache.has(raw)) viewCache.set(raw, cleanData(raw));
  return viewCache.get(raw);
}
export function suggest(data, covered = () => false, limit = 30) {
  const d = cleanView(data);
  const gone = new Set(d.dismissed);
  const out = [];
  for (const [phrase, [ai, other]] of Object.entries(d.p)) {
    if (ai < 5 || ai / (ai + other) < 0.8 || gone.has(phrase) || covered(phrase)) continue;
    out.push({ phrase, ai, other });
  }
  out.sort((a, b) => b.ai - a.ai || a.other - b.other);
  return out.slice(0, limit);
}

/** Channel-name words more common in AI channels than in others. Counts are compared as shares of all channels, because
 *  the AI side (a big imported list) is far larger than the channels you scroll past. Needs 100 other channels seen first. */
export function suggestNames(data, covered = () => false, limit = 20) {
  const d = cleanView(data);
  const aiChannels = d.ac + Object.values(d.src).reduce((a, v) => a + v.n, 0);
  if (aiChannels < 50 || d.oc < 100) return { ready: false, ai: aiChannels, other: d.oc, list: [] };
  const total = {};
  for (const [w, v] of Object.entries(d.names)) (total[w] ||= { ai: 0, other: 0 }), (total[w].ai += v[0]), (total[w].other += v[1]);
  for (const v of Object.values(d.src)) for (const [w, n] of Object.entries(v.w)) (total[w] ||= { ai: 0, other: 0 }).ai += n;
  const gone = new Set(d.dismissed);
  const list = [];
  for (const [word, v] of Object.entries(total)) {
    if (v.ai < 30 || gone.has('name:' + word) || covered(word)) continue;
    const aiShare = v.ai / aiChannels, otherShare = (v.other + 1) / (d.oc + 1);
    if (aiShare >= 3 * otherShare) list.push({ word, ai: v.ai, other: v.other, ratio: aiShare / otherShare });
  }
  list.sort((a, b) => b.ratio - a.ratio);
  return { ready: true, ai: aiChannels, other: d.oc, list: list.slice(0, limit) };
}

/** The paste box: titles one per line. Counts the phrases in the titles the keywords do not catch yet. */
export function analyzePasted(text, caught = () => false, limit = 25) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 500);
  const missed = lines.filter((l) => !caught(l));
  const count = new Map();
  for (const l of missed) for (const p of phrases(l)) count.set(p, (count.get(p) || 0) + 1);
  const list = [...count.entries()].filter(([, n]) => n >= 2 || missed.length === 1)
    .sort((a, b) => b[1] - a[1] || b[0].split(' ').length - a[0].split(' ').length).slice(0, limit)
    .map(([phrase, n]) => ({ phrase, n }));
  return { total: lines.length, caught: lines.length - missed.length, missed: missed.length, list };
}

// ---- saved data (called from the background queue) ----

export async function loadLearn(api = globalThis.chrome) {
  return cleanData((await api.storage.local.get(LEARN_KEY))?.[LEARN_KEY]);
}
export async function learnOp(api, op) {
  const cur = await loadLearn(api);
  let next = cur;
  if (op.op === 'learnAdd') next = addCounts(cur, op.delta, op.names, op.ac, op.oc);
  else if (op.op === 'learnSource' && typeof op.id === 'string') {
    const id = op.id.slice(0, 40), old = op.merge ? cur.src[id] : null, w = { ...(old?.w || {}) };
    for (const [k, n] of Object.entries(op.w || {})) w[k] = (w[k] || 0) + (n | 0);
    next = { ...cur, src: { ...cur.src, [id]: { n: (old?.n || 0) + (op.n | 0), w } } }; // a Replace import replaces its own counts; Add adds to them
  }
  else if (op.op === 'learnSourcePrune' && Array.isArray(op.keep)) next = { ...cur, src: Object.fromEntries(Object.entries(cur.src).filter(([id]) => op.keep.includes(id))) };
  else if (op.op === 'learnSourceRemove' && typeof op.id === 'string') { const src = { ...cur.src }; delete src[op.id]; next = { ...cur, src }; }
  else if (op.op === 'learnDismiss' && typeof op.phrase === 'string') next = { ...cur, dismissed: [...new Set([...cur.dismissed, op.phrase.slice(0, 60)])].slice(-500) };
  else if (op.op === 'learnClear') { await api.storage.local.remove(LEARN_KEY); return {}; }
  await api.storage.local.set({ [LEARN_KEY]: next });
  return {};
}
