// Keyword hit counters: how many videos each keyword has hidden (strong) or marked "Possibly AI" (soft), so keywords that
// never catch anything can be found and dropped. Only the matched phrase and two counts are kept, on this computer.
export const HITS_KEY = 'aifHits';
export const HITS_MAX = 300;

export function cleanHits(raw) {
  const out = { p: {} };
  const src = raw && typeof raw === 'object' && raw.p && typeof raw.p === 'object' ? raw.p : {};
  let n = 0;
  for (const [k, v] of Object.entries(src)) {
    if (k.length > 80 || !Array.isArray(v)) continue;
    const a = Math.max(0, v[0] | 0), b = Math.max(0, v[1] | 0);
    if (!a && !b) continue;
    out.p[k] = [a, b];
    if (++n >= HITS_MAX + 20) break;
  }
  return out;
}
/** Add counts ({ phrase: [hidden, softMarked] }); past the limit the phrases with the fewest hits go. */
export function addHits(data, delta) {
  const out = cleanHits(data);
  for (const [k, v] of Object.entries(delta && typeof delta === 'object' ? delta : {})) {
    if (typeof k !== 'string' || !k || k.length > 80 || !Array.isArray(v)) continue;
    const cur = out.p[k] || [0, 0];
    out.p[k] = [cur[0] + Math.max(0, v[0] | 0), cur[1] + Math.max(0, v[1] | 0)];
  }
  const keys = Object.keys(out.p);
  if (keys.length > HITS_MAX) {
    keys.sort((a, b) => out.p[b][0] + out.p[b][1] - (out.p[a][0] + out.p[a][1]));
    out.p = Object.fromEntries(keys.slice(0, HITS_MAX).map((k) => [k, out.p[k]]));
  }
  return out;
}
/** The list the settings page shows: most hits first. */
export function topHits(data, limit = 50) {
  return Object.entries(cleanHits(data).p).map(([phrase, [hid, soft]]) => ({ phrase, hid, soft })).sort((a, b) => b.hid + b.soft - (a.hid + a.soft) || a.phrase.localeCompare(b.phrase)).slice(0, limit);
}
export async function loadHits(api = globalThis.chrome) {
  return cleanHits((await api.storage.local.get(HITS_KEY))?.[HITS_KEY]);
}
export async function hitsOp(api, op) {
  if (op.op === 'hitsClear') { await api.storage.local.remove(HITS_KEY); return {}; }
  if (op.op === 'hitsAdd') await api.storage.local.set({ [HITS_KEY]: addHits(await loadHits(api), op.delta) });
  return {};
}
