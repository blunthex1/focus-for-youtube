// Compact channel lists ("fingerprint sets"): a channel is stored as a 53-bit fingerprint of its key instead of its
// name, about 8 bytes instead of ~60, and looked up by binary search in a sorted array. A set can't be read back as a
// list of names (that is the point), only asked "is this channel in you?" and told to drop one.
//
// What is stored per channel (same matching rules as the readable lists, see channelInList in rules.js):
//   keys      the entry's key ("@handle", "UC…" id, or "name:<display name>")
//   namesAll  its display name squashed to letters and digits (a card that shows only a name matches these), and the ID of a
//             channel known by its @name and its ID (kept apart from the keys, so a channel is counted once)
//   namesOnly the same, only for entries saved without a handle or id (those match by name on any card)
// A 53-bit fingerprint is wrong about one lookup in 10^11 at 100,000 entries, which is why exact sets are used and
// not an approximate (Bloom) filter: an exact set can also drop a single channel.

import { channelKeys, squashName } from './rules.js';

export const SET_MAX = 250000; // channels per imported list

/** cyrb53: a fast 53-bit string hash (public domain, by bryc). */
export function hash53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

const sortedUnique = (nums) => {
  const a = Float64Array.from(nums);
  a.sort();
  let n = 0;
  for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[i - 1]) a[n++] = a[i];
  return a.subarray(0, n).slice(); // copy: drop the unused tail
};

export const emptySet = () => ({ keys: new Float64Array(0), namesAll: new Float64Array(0), namesOnly: new Float64Array(0) });
export const setSize = (set) => (set ? set.keys.length : 0);

function entryHashes(entry) {
  const key = String(entry.key);
  const nameOnly = key.startsWith('name:');
  const sq = squashName(entry.name || (nameOnly ? key.slice(5) : ''));
  return { key: hash53(key), all: sq ? hash53('a:' + sq) : null, only: nameOnly && sq ? hash53('o:' + sq) : null, id: entry.id ? hash53('i:' + entry.id) : null };
}

/** Build a set from [{ key, name }] entries (as made by channelEntry). */
export function buildSet(entries) {
  const keys = [], all = [], only = [];
  for (const e of entries || []) {
    if (!e || typeof e.key !== 'string' || !e.key) continue;
    const h = entryHashes(e);
    keys.push(h.key);
    if (h.all !== null) all.push(h.all);
    if (h.id !== null) all.push(h.id);
    if (h.only !== null) only.push(h.only);
  }
  return { keys: sortedUnique(keys), namesAll: sortedUnique(all), namesOnly: sortedUnique(only) };
}

export function has(sorted, value) {
  let lo = 0, hi = sorted.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = sorted[mid];
    if (v === value) return true;
    if (v < value) lo = mid + 1; else hi = mid - 1;
  }
  return false;
}

/** Is `channel` ({ handle, id, name }) in the set? Same rules as channelInList. */
export function setHas(set, channel) {
  if (!set || !set.keys.length || !channel) return false;
  const keys = channelKeys(channel);
  if (!keys.size) return false;
  for (const k of keys) if (has(set.keys, hash53(k))) return true;
  if (channel.id && has(set.namesAll, hash53('i:' + channel.id))) return true;
  const sq = channel.name ? squashName(channel.name) : '';
  if (!sq) return false;
  if (has(set.namesOnly, hash53('o:' + sq))) return true;
  if (!channel.handle && !channel.id) return has(set.namesAll, hash53('a:' + sq));
  return false;
}

const dropFrom = (sorted, values) => {
  const gone = new Set(values);
  let any = false;
  const kept = [];
  for (let i = 0; i < sorted.length; i++) { if (gone.has(sorted[i])) any = true; else kept.push(sorted[i]); }
  return any ? Float64Array.from(kept) : sorted;
};

/** The set without `channel`. Returns { set, removed } (the same set when the channel wasn't in it). */
export function setWithout(set, channel) {
  if (!setHas(set, channel)) return { set, removed: false };
  const keyHashes = [...channelKeys(channel)].map((k) => hash53(k));
  const sq = channel.name ? squashName(channel.name) : '';
  const out = {
    keys: dropFrom(set.keys, keyHashes),
    namesAll: dropFrom(set.namesAll, [...(sq ? [hash53('a:' + sq)] : []), ...(channel.id ? [hash53('i:' + channel.id)] : [])]),
    namesOnly: sq ? dropFrom(set.namesOnly, [hash53('o:' + sq)]) : set.namesOnly,
  };
  return { set: out, removed: true };
}

/** Everything in a or b. */
export function mergeSets(a, b) {
  const join = (x, y) => { const z = new Float64Array(x.length + y.length); z.set(x); z.set(y, x.length); return sortedUnique(z); };
  return { keys: join(a.keys, b.keys), namesAll: join(a.namesAll, b.namesAll), namesOnly: join(a.namesOnly, b.namesOnly) };
}

/** How many channels two sets share, by key: used to say what a Replace import added and removed. */
export function sharedCount(a, b) {
  let n = 0, i = 0, j = 0;
  while (i < a.keys.length && j < b.keys.length) {
    if (a.keys[i] === b.keys[j]) { n++; i++; j++; } else if (a.keys[i] < b.keys[j]) i++; else j++;
  }
  return n;
}

// ---- saved form: one text string per array (base64 of the raw numbers), so it fits in extension storage ------------

function toBase64(f64) {
  const bytes = new Uint8Array(f64.buffer, f64.byteOffset, f64.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(str) {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float64Array(bytes.buffer, 0, bytes.length >> 3);
}

export function encodeSet(set) {
  return { v: 1, n: set.keys.length, k: toBase64(set.keys), a: toBase64(set.namesAll), o: toBase64(set.namesOnly) };
}
/** Read a saved set; anything damaged or not ours gives an empty set. */
export function decodeSet(raw) {
  try {
    if (!raw || raw.v !== 1 || typeof raw.k !== 'string') return emptySet();
    const keys = fromBase64(raw.k), namesAll = fromBase64(raw.a || ''), namesOnly = fromBase64(raw.o || '');
    return { keys, namesAll, namesOnly };
  } catch {
    return emptySet();
  }
}
