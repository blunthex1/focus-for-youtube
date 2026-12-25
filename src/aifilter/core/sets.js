// Saving and changing the compact lists (see fingerprint.js). Used by the background script (which changes them, one
// change at a time), by the pages (which read them), and by the backup code.
//
// Storage layout (chrome.storage.local), kept apart from the readable settings so a change to one list never rewrites
// another and the readable settings stay small:
//   aifSetIndex     [{ id, label, url, count, at, mode }]  mode: 'block' (default) or 'badge' (only marks Possibly AI)  one row per imported list (small)
//   aifSet:<id>     the imported list itself (fingerprints)
//   aifArchive      your own AI channels that were moved out of the readable list after the set number of days
//   aifMigrated     2 once the old single AI list has been moved into an imported list

import { DEFAULT_SETTINGS, SETTINGS_KEY } from './defaults.js';
import { addChannel, channelEntry, sanitizeSettings } from './rules.js';
import { applyOp } from './storage.js';
import { LEARN_KEY, cleanData, learnOp } from './learn.js';
import { hitsOp } from './hits.js';
import {
  SET_MAX, buildSet, decodeSet, emptySet, encodeSet, mergeSets, setHas, setSize, setWithout, sharedCount,
} from './fingerprint.js';

export const INDEX_KEY = 'aifSetIndex';
export const SET_PREFIX = 'aifSet:';
export const ARCHIVE_KEY = 'aifArchive';
export const MIGRATED_KEY = 'aifMigrated';
export const LEGACY_ID = 'legacy';
export const BACKUP_FORMAT = 2;

export const SETS_MAX = 20; // imported lists
export const TOO_MANY = 'too many lists'; // the error of importing one more

const ID_RE = /^[a-z0-9_-]{1,40}$/;
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');

export function cleanSource(raw) {
  const id = typeof raw?.id === 'string' && ID_RE.test(raw.id) ? raw.id : null;
  if (!id) return null;
  const url = text(raw.url, 500);
  return { id, label: text(raw.label, 80) || id, url: /^https:\/\//i.test(url) ? url : '' };
}
export function cleanIndex(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for (const r of raw) {
    const s = cleanSource(r);
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ ...s, count: Number.isInteger(r.count) && r.count >= 0 ? r.count : 0, at: Number.isFinite(r.at) ? r.at : 0, mode: r.mode === 'badge' ? 'badge' : 'block' });
    if (out.length >= SETS_MAX) break;
  }
  return out;
}

const store = (api) => api.storage.local;

export async function loadSetIndex(api = globalThis.chrome) {
  return cleanIndex((await store(api).get(INDEX_KEY))?.[INDEX_KEY]);
}

/** The lists as the filter uses them: { index, imported: [{ meta, set }], archive }. */
export async function loadSets(api = globalThis.chrome) {
  const index = await loadSetIndex(api);
  const data = await store(api).get([ARCHIVE_KEY, ...index.map((m) => SET_PREFIX + m.id)]);
  return { index, imported: index.map((meta) => ({ meta, set: decodeSet(data[SET_PREFIX + meta.id]) })), archive: decodeSet(data[ARCHIVE_KEY]) };
}

/** What the settings page shows: the imported lists and how many channels are in your archive. */
export async function loadSetInfo(api = globalThis.chrome) {
  const index = await loadSetIndex(api);
  const n = (await store(api).get(ARCHIVE_KEY))?.[ARCHIVE_KEY]?.n;
  return { index, archive: Number.isInteger(n) && n > 0 ? n : 0 };
}

/** Does a storage change touch the compact lists? */
export const setsChanged = (changes) => Object.keys(changes).some((k) => k === INDEX_KEY || k === ARCHIVE_KEY || k.startsWith(SET_PREFIX));

/** channel -> the name of the list that holds it, or null. Imported lists first, then your archive. */
export function makeMatcher(sets) {
  if (!sets) return null;
  const match = (channel) => {
    for (const { meta, set } of sets.imported) if (meta.mode !== 'badge' && setHas(set, channel)) return `${meta.label} (imported)`;
    return setHas(sets.archive, channel) ? 'yours, archived' : null;
  };
  // lists set to "Badge only": never block, only mark the channel's videos as Possibly AI. Returns the list's name.
  match.warn = (channel) => {
    for (const { meta, set } of sets.imported) if (meta.mode === 'badge' && setHas(set, channel)) return meta.label;
    return null;
  };
  return match;
}

// ---- changes (always called from the background script's one-at-a-time queue) -------------------------------------------

/** Make or change an imported list. mode: 'replace' (the list becomes exactly these channels) or 'add' (merge).
 *  Give `entries` ([{key,name}]) or `channels` (as typed or read from a list). Returns what changed. */
export async function importSet(api, { source, channels, entries, mode }) {
  const src = cleanSource(source);
  if (!src) throw new Error('bad list id');
  const index = await loadSetIndex(api);
  const old = index.find((m) => m.id === src.id);
  if (!old && index.length >= SETS_MAX) throw new Error(TOO_MANY); // (it used to be saved, but was never used)
  let list = entries || (channels || []).map((c) => channelEntry(c)).filter((e) => e && e.key);
  const truncated = list.length > SET_MAX;
  if (truncated) list = list.slice(0, SET_MAX);
  let next = buildSet(list);
  const prev = old ? decodeSet((await store(api).get(SET_PREFIX + src.id))?.[SET_PREFIX + src.id]) : emptySet();
  if (mode === 'add' && old) next = mergeSets(prev, next);
  const kept = sharedCount(prev, next);
  const meta = { ...src, label: src.label, url: src.url || old?.url || '', count: setSize(next), at: Date.now(), mode: old?.mode === 'badge' ? 'badge' : 'block' }; // updating a list keeps its Block / Badge only choice
  const rows = old ? index.map((m) => (m.id === src.id ? meta : m)) : [...index, meta];
  await store(api).set({ [SET_PREFIX + src.id]: encodeSet(next), [INDEX_KEY]: rows });
  return { id: src.id, count: setSize(next), added: setSize(next) - kept, removed: setSize(prev) - kept, truncated, replaced: !!old };
}

/** Choose what an imported list does: 'block' (hide its channels) or 'badge' (only mark them Possibly AI). */
export async function setSourceMode(api, id, mode) {
  const index = await loadSetIndex(api);
  if (!index.some((m) => m.id === id)) return { changed: false };
  await store(api).set({ [INDEX_KEY]: index.map((m) => (m.id === id ? { ...m, mode: mode === 'badge' ? 'badge' : 'block' } : m)) });
  return { changed: true };
}

export async function removeSource(api, id) {
  const index = await loadSetIndex(api);
  if (!index.some((m) => m.id === id)) return false;
  await store(api).remove(SET_PREFIX + id);
  await store(api).set({ [INDEX_KEY]: index.filter((m) => m.id !== id) });
  return true;
}

/** Take a channel out of every compact list. Returns { fromImported, fromArchive }. */
export async function unblockInSets(api, channel) {
  const sets = await loadSets(api);
  const write = {};
  let fromImported = false, fromArchive = false;
  for (const { meta, set } of sets.imported) {
    const r = setWithout(set, channel);
    if (!r.removed) continue;
    fromImported = true;
    write[SET_PREFIX + meta.id] = encodeSet(r.set);
    write[INDEX_KEY] = (write[INDEX_KEY] || sets.index).map((m) => (m.id === meta.id ? { ...m, count: setSize(r.set) } : m));
  }
  const a = setWithout(sets.archive, channel);
  if (a.removed) { fromArchive = true; write[ARCHIVE_KEY] = encodeSet(a.set); }
  if (Object.keys(write).length) await store(api).set(write);
  return { fromImported, fromArchive };
}

/** Add entries to your archive. */
export async function archiveEntries(api, entries) {
  if (!entries.length) return;
  const old = decodeSet((await store(api).get(ARCHIVE_KEY))?.[ARCHIVE_KEY]);
  await store(api).set({ [ARCHIVE_KEY]: encodeSet(mergeSets(old, buildSet(entries))) });
}

/** The entries of "AI channels (yours)" that have been there for `days` days or more. */
export function dueForArchive(settings, now = Date.now()) {
  const days = settings.archiveDays;
  if (!days) return [];
  const limit = now - days * 86400e3;
  return (settings.aiChannels || []).filter((e) => Number.isFinite(e.at) && e.at <= limit);
}

/** Move what is due into the archive and return the settings without those entries. Nothing due: the same settings. */
export async function archivePass(api, settings, now = Date.now()) {
  const due = dueForArchive(settings, now);
  if (!due.length) return settings;
  await archiveEntries(api, due);
  const gone = new Set(due.map((e) => e.key));
  return { ...settings, aiChannels: settings.aiChannels.filter((e) => !gone.has(e.key)) };
}

/** One time: the old single AI list (which had no dates) becomes an imported list called "legacy". */
export async function migrateOldList(api) {
  if ((await store(api).get(MIGRATED_KEY))?.[MIGRATED_KEY] === 2) return null;
  const raw = (await store(api).get(SETTINGS_KEY))?.[SETTINGS_KEY];
  const list = raw && Array.isArray(raw.aiChannels) ? raw.aiChannels : [];
  const undated = list.filter((e) => e && typeof e.key === 'string' && !Number.isFinite(e.at));
  let result = null;
  if (undated.length) {
    result = await importSet(api, {
      source: { id: LEGACY_ID, label: 'Your earlier AI list (converted)' },
      entries: undated.map((e) => ({ key: e.key, name: typeof e.name === 'string' ? e.name : e.key })),
      mode: 'add',
    });
    const dated = list.filter((e) => e && Number.isFinite(e.at));
    await store(api).set({ [SETTINGS_KEY]: { ...raw, aiChannels: dated } });
  }
  await store(api).set({ [MIGRATED_KEY]: 2 });
  return result || { count: 0 };
}

// ---- backup ----------------------------------------------------------------------------------------------------------------

/** Everything the AI Filter keeps, in the file format of version 1.6 (format 2). */
export async function exportAiData(api = globalThis.chrome, { learn = false } = {}) {
  const index = await loadSetIndex(api);
  const d = await store(api).get([SETTINGS_KEY, ARCHIVE_KEY, ...(learn ? [LEARN_KEY] : []), ...index.map((m) => SET_PREFIX + m.id)]);
  const sets = {};
  for (const m of index) if (d[SET_PREFIX + m.id]) sets[m.id] = d[SET_PREFIX + m.id];
  const out = { format: BACKUP_FORMAT, settings: sanitizeSettings(d[SETTINGS_KEY]), index, sets, archive: d[ARCHIVE_KEY] || null };
  if (learn && d[LEARN_KEY]) out.learn = cleanData(d[LEARN_KEY]); // optional: learned words are big, so only when asked for
  return out;
}

/** Save `write` in place of everything the AI Filter had. The new data is saved before the old lists are deleted, so nothing is lost
 *  when it can't be saved (the extension's storage is full). They used to be deleted first. */
async function replaceSets(api, write) {
  const before = [ARCHIVE_KEY, ...(await loadSetIndex(api)).map((m) => SET_PREFIX + m.id)];
  try {
    await store(api).set(write);
  } catch {
    // Perhaps there is only no room for old and new together: make room, and put the old lists back if that isn't enough either
    const old = await store(api).get(before);
    await store(api).remove(before);
    try { await store(api).set(write); } catch (e) { await store(api).set(old); throw e; }
  }
  const gone = before.filter((k) => !(k in write));
  if (gone.length) await store(api).remove(gone);
}

/** Replace everything with a format 2 export. Returns the new settings. */
export async function restoreAll(api, data) {
  const settings = sanitizeSettings(data?.settings);
  const index = cleanIndex(data?.index);
  const write = {};
  const rows = [];
  for (const m of index) {
    const raw = data?.sets?.[m.id];
    const set = decodeSet(raw);
    if (!setSize(set)) continue;
    write[SET_PREFIX + m.id] = encodeSet(set); // re-saved from what was read, so only valid sets are kept
    rows.push({ ...m, count: setSize(set) });
  }
  const archive = decodeSet(data?.archive);
  if (setSize(archive)) write[ARCHIVE_KEY] = encodeSet(archive);
  write[INDEX_KEY] = rows;
  write[SETTINGS_KEY] = settings;
  write[MIGRATED_KEY] = 2;
  if (data?.learn && typeof data.learn === 'object') write[LEARN_KEY] = cleanData(data.learn); // a backup without learned words keeps the current ones
  await replaceSets(api, write);
  await learnOp(api, { op: 'learnSourcePrune', keep: rows.map((r) => r.id) }); // learned name counts of lists that are gone
  return settings;
}

/** Replace everything with an export from before 1.6 (one readable AI list). The AI list becomes the "legacy" imported list. */
export async function restoreOld(api, rawSettings) {
  const raw = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
  const list = Array.isArray(raw.aiChannels) ? raw.aiChannels : [];
  const settings = sanitizeSettings({ ...raw, aiChannels: [] });
  const entries = list.filter((e) => e && typeof e.key === 'string' && e.key).map((e) => ({ key: e.key, name: typeof e.name === 'string' ? e.name : e.key }));
  const write = { [SETTINGS_KEY]: settings, [MIGRATED_KEY]: 2, [INDEX_KEY]: [] };
  if (entries.length) {
    const set = buildSet(entries.slice(0, SET_MAX));
    write[SET_PREFIX + LEGACY_ID] = encodeSet(set);
    write[INDEX_KEY] = [{ id: LEGACY_ID, label: 'Your earlier AI list (converted)', url: '', count: setSize(set), at: Date.now(), mode: 'block' }];
  }
  await replaceSets(api, write);
  await learnOp(api, { op: 'learnSourcePrune', keep: entries.length ? [LEGACY_ID] : [] });
  return settings;
}

// ---- the two kinds of change the background script (or, in tests, the in-memory storage) applies ----------------------------

const readSettings = async (api) => sanitizeSettings((await store(api).get(SETTINGS_KEY))?.[SETTINGS_KEY]);

/** Move what is due to the archive (and the old single list into an imported list, once). Called at start-up. */
export async function housekeeping(api) {
  // The service worker runs this every time it wakes, so first a cheap look at the raw settings: when the old list was
  // already converted and nothing is old enough to archive, nothing is read or cleaned (the lists can hold 50,000 entries).
  const got = await store(api).get([MIGRATED_KEY, SETTINGS_KEY]);
  if (got[MIGRATED_KEY] === 2) {
    const raw = got[SETTINGS_KEY];
    const days = Number.isInteger(raw?.archiveDays) ? raw.archiveDays : DEFAULT_SETTINGS.archiveDays;
    if (!dueForArchive({ archiveDays: days, aiChannels: Array.isArray(raw?.aiChannels) ? raw.aiChannels : [] }).length) return;
  }
  await migrateOldList(api);
  const current = await readSettings(api);
  const next = await archivePass(api, current);
  if (next !== current) await store(api).set({ [SETTINGS_KEY]: sanitizeSettings(next) });
}

/** A change to the readable settings (see storage.js). Returns the saved settings. */
export async function updateSettings(api, op) {
  let current = await readSettings(api);
  if (op?.op === 'removeAll') {
    // Unblock: out of every list. A channel that was in an imported list is also put on Allowed, so the next
    // Replace import of that list can't bring it back.
    const r = await unblockInSets(api, op.channel);
    if (r.fromImported) current = { ...current, allowedChannels: addChannel(current.allowedChannels, op.channel) };
  }
  current = await archivePass(api, current);
  const next = sanitizeSettings(applyOp(current, op));
  await store(api).set({ [SETTINGS_KEY]: next });
  return next;
}

/** A change to the compact lists. Returns what happened. */
export async function runSetsOp(api, op = {}) {
  switch (op.op) {
    case 'importSet': return importSet(api, op);
    case 'setSourceMode': return setSourceMode(api, op.id, op.mode);
    case 'removeSource': { const removed = await removeSource(api, op.id); await learnOp(api, { op: 'learnSourceRemove', id: op.id }); return { removed }; }
    case 'restoreAll': await restoreAll(api, op.data); return {};
    case 'restoreOld': await restoreOld(api, op.settings); return {};
    case 'learnAdd': case 'learnDismiss': case 'learnClear': case 'learnSource': case 'learnSourceRemove': case 'learnSourcePrune': return learnOp(api, op);
    case 'hitsAdd': case 'hitsClear': return hitsOp(api, op);
    case 'clearArchive': await store(api).remove(ARCHIVE_KEY); return {};
    case 'archiveNow': await housekeeping(api); return {};
    default: throw new Error('unknown');
  }
}
