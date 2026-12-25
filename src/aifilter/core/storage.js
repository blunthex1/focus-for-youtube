// Storage adapters. The engine and the options page only talk to this interface:
//   load() -> Promise<settings>, save(settings) -> Promise<void>, subscribe(cb)

import { SETTINGS_KEY } from './defaults.js';
import { loadLearn } from './learn.js';
import { loadHits } from './hits.js';
import { exportAiData, housekeeping, loadSetInfo, loadSets, runSetsOp, setsChanged, updateSettings } from './sets.js';
import { LIST_KEYS, addChannel, channelInList, isClean, markClean, mergeChannels, removeChannel, sanitizeSettings } from './rules.js';

/**
 * Settings changes are described as small operations instead of whole new settings, so they can be applied in
 * one place, one at a time, always on top of the newest saved settings:
 *   { op: 'patch', patch }            change simple settings, e.g. { mode: 'blur' }
 *   { op: 'setPack', id, on }         turn a keyword pack on/off
 *   { op: 'add', list, channel }      add a channel to blockedChannels/aiChannels/allowedChannels (and remove it from the others)
 *   { op: 'addMany', list, channels }  import many channels into one list (skips allowed / already blocked ones)
 *   { op: 'remove', list, channel }   remove a channel from a list
 *   { op: 'removeKey', list, key }    remove a list entry by its stored key
 *   { op: 'replace', settings }       import / reset
 */
export function applyOp(current, op) {
  const out = applyOpInner(current, op);
  // lists that were clean stay clean after these operations (entries are built by channelEntry), so they are not re-cleaned
  if (['add', 'addMany', 'remove', 'removeKey', 'removeKeys', 'moveKeys', 'removeAll'].includes(op?.op)) {
    for (const l of LIST_KEYS) if (out[l] !== current[l] && isClean(current[l])) markClean(out[l]);
  }
  return out;
}
function applyOpInner(current, op) {
  const LISTS = ['blockedChannels', 'aiChannels', 'allowedChannels', 'reviewChannels'];
  switch (op?.op) {
    case 'patch':
      return { ...current, ...op.patch };
    case 'setPack':
      return { ...current, packs: { ...current.packs, [op.id]: !!op.on } };
    case 'add': {
      // a channel lives in one list only
      const next = { ...current };
      for (const l of LISTS) next[l] = l === op.list ? addChannel(current[l], op.channel, op.list === 'aiChannels' || op.list === 'reviewChannels' ? Date.now() : undefined, op.why) : removeChannel(current[l], op.channel);
      return next;
    }
    case 'remove':
      return { ...current, [op.list]: removeChannel(current[op.list], op.channel) };
    case 'addMany': {
      // import: leaves alone channels you allowed or already blocked yourself
      const fresh = (op.channels || []).filter(
        (c) => !channelInList(c, current.allowedChannels) && !channelInList(c, current.blockedChannels) && !channelInList(c, current[op.list]),
      );
      return { ...current, [op.list]: mergeChannels(current[op.list], fresh).list };
    }
    case 'removeAll': // take a channel off every block list
      return { ...current, blockedChannels: removeChannel(current.blockedChannels, op.channel), aiChannels: removeChannel(current.aiChannels, op.channel), reviewChannels: removeChannel(current.reviewChannels, op.channel) };
    case 'removeKey':
      return { ...current, [op.list]: (current[op.list] || []).filter((e) => e.key !== op.key) };
    case 'removeKeys': { // several entries of one list at once (the bulk buttons on the settings page)
      if (!LISTS.includes(op.list)) return current;
      const gone = new Set(Array.isArray(op.keys) ? op.keys : []);
      return gone.size ? { ...current, [op.list]: (current[op.list] || []).filter((e) => !gone.has(e.key)) } : current;
    }
    case 'moveKeys': { // several entries from one list to another; a channel lives in one list only
      if (!LISTS.includes(op.from) || !LISTS.includes(op.to) || op.from === op.to) return current;
      const keys = new Set(Array.isArray(op.keys) ? op.keys : []);
      const moving = (current[op.from] || []).filter((e) => keys.has(e.key));
      if (!moving.length) return current;
      const now = Date.now(), have = new Set((current[op.to] || []).map((e) => e.key));
      const added = [];
      for (const e of moving) {
        if (have.has(e.key)) continue;
        // AI and review entries carry a time (the archive counts from it); only review entries carry a reason
        const entry = { key: e.key, name: e.name };
        if (e.id) entry.id = e.id;
        if (op.to === 'aiChannels') entry.at = now;
        else if (op.to === 'reviewChannels') { entry.at = e.at || now; if (e.why) entry.why = e.why; }
        added.push(entry);
      }
      const next = { ...current };
      for (const l of LISTS) next[l] = l === op.to ? [...(current[l] || []), ...added] : (current[l] || []).filter((e) => !keys.has(e.key));
      return next;
    }
    case 'replace':
      return op.settings;
    default:
      return current;
  }
}

/** Browser extension storage (chrome.storage.local; works in Chrome, Edge and Firefox). */
export function chromeStorage(api = globalThis.chrome) {
  return {
    async load() {
      const data = await api.storage.local.get(SETTINGS_KEY);
      return sanitizeSettings(data?.[SETTINGS_KEY]);
    },
    async save(settings) {
      await api.storage.local.set({ [SETTINGS_KEY]: sanitizeSettings(settings) });
    },
    // Sent to the extension's background script, which applies every change from every tab and the settings
    // page strictly one after another, so two changes can never overwrite each other.
    async update(op) {
      try {
        const res = await api.runtime.sendMessage({ type: 'aif:update', op });
        if (res && res.ok) return res.settings; // the background already cleaned it; the page compares before cleaning again
      } catch {}
      // Background unavailable (shouldn't happen): apply here instead.
      const next = sanitizeSettings(applyOp(sanitizeSettings((await api.storage.local.get(SETTINGS_KEY))?.[SETTINGS_KEY]), op));
      await api.storage.local.set({ [SETTINGS_KEY]: next });
      return next;
    },
    subscribe(cb) {
      api.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[SETTINGS_KEY]) cb(changes[SETTINGS_KEY].newValue); // listeners clean it (after checking if it is new)
      });
    },
    // The compact lists (imported lists and your archive); changed only by the background script (see sets.js).
    loadSets: () => loadSets(api),
    loadSetInfo: () => loadSetInfo(api),
    exportAi: () => exportAiData(api),
    loadLearn: () => loadLearn(api),
    loadHits: () => loadHits(api),
    subscribeSets(cb) {
      api.storage.onChanged.addListener((changes, area) => { if (area === 'local' && setsChanged(changes)) cb(); });
    },
    async setsOp(op) {
      const res = await api.runtime.sendMessage({ type: 'aif:sets', op });
      if (!res || !res.ok) throw new Error(res?.error || 'failed');
      return res.result;
    },
  };
}

/** In-memory storage, used by tests: the same code as the real thing, on a small stand-in for chrome.storage.local. */
export function memoryStorage(initial = {}) {
  const data = { [SETTINGS_KEY]: sanitizeSettings(initial) };
  const api = { storage: { local: {
    async get(keys) {
      const list = keys == null ? Object.keys(data) : typeof keys === 'string' ? [keys] : keys;
      const out = {};
      for (const k of list) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(obj) { for (const [k, v] of Object.entries(obj)) data[k] = structuredClone(v); },
    async remove(keys) { for (const k of [].concat(keys)) delete data[k]; },
  } } };
  const listeners = new Set(), setListeners = new Set();
  const tell = () => { for (const cb of listeners) cb(structuredClone(data[SETTINGS_KEY])); };
  const tellSets = () => { for (const cb of setListeners) cb(); };
  let queue = Promise.resolve();
  const enqueue = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
  return {
    async load() { return sanitizeSettings(data[SETTINGS_KEY]); },
    async save(settings) { data[SETTINGS_KEY] = sanitizeSettings(settings); tell(); },
    subscribe(cb) { listeners.add(cb); },
    update: (op) => enqueue(async () => { const next = await updateSettings(api, op); tell(); tellSets(); return structuredClone(next); }),
    loadSets: () => loadSets(api),
    loadSetInfo: () => loadSetInfo(api),
    exportAi: () => exportAiData(api),
    loadLearn: () => loadLearn(api),
    loadHits: () => loadHits(api),
    subscribeSets(cb) { setListeners.add(cb); },
    setsOp: (op) => enqueue(async () => { const r = await runSetsOp(api, op); tell(); tellSets(); return r; }),
    housekeeping: () => enqueue(async () => { await housekeeping(api); tell(); tellSets(); }),
    raw: data, // for tests
  };
}
