// Fit to window size log (setting "Record a size log", off by default): for the first 15 s of a video page it notes, whenever
// something changes, how big the player's boxes are and what state the page is in. Read on the Tools tab (Diagnostics) and
// copied into a bug report. Only sizes and page states, never an address or any page content. Stays on this computer.
export const TRACE_KEY = 'focusFitTrace';
export const TRACE_MAX = 120;
const BOXES = [['flexy', 'ytd-watch-flexy'], ['fbc', '#full-bleed-container'], ['ptc', '#player-theater-container'], ['pc', '#player-container'], ['mp', '#movie_player'], ['vid', '#movie_player video'], ['mast', 'ytd-masthead']];
const box = (doc, sel) => {
  const e = doc.querySelector(sel);
  if (!e) return '-';
  const b = e.getBoundingClientRect();
  return `${Math.round(b.width)}x${Math.round(b.height)}@${Math.round(b.top)}`;
};
/** One line describing the page's state and box sizes (width x height @ top). */
export function snapshot(doc, win = doc.defaultView) {
  const root = doc.documentElement, fx = doc.querySelector('ytd-watch-flexy');
  const flag = (n, v) => (v ? n : '');
  const states = [flag('cover', root.hasAttribute('it-layout-settling')), flag('theater', fx?.hasAttribute('theater')), flag('fullbleed', fx?.hasAttribute('full-bleed-player')),
    flag('fullscreen', fx?.hasAttribute('fullscreen')), flag('hdr-hidden', root.getAttribute('it-header-position') === 'hidden_on_video_page'), root.getAttribute('it-gate-why') ? 'open:' + root.getAttribute('it-gate-why') : ''].filter(Boolean).join(',') || 'none';
  const pm = doc.querySelector('ytd-page-manager');
  const pad = pm ? win.getComputedStyle(pm).marginTop : '-';
  return `win ${win.innerWidth}x${win.innerHeight} | ${states} | pm-margin ${pad} | ` + BOXES.map(([n, s]) => `${n} ${box(doc, s)}`).join(' | ');
}
export function cleanTrace(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rows)) return null;
  return { at: Number(raw.at) || 0, v: String(raw.v || '').slice(0, 20), rows: raw.rows.filter((r) => typeof r === 'string').map((r) => r.slice(0, 1600)).slice(0, TRACE_MAX) };
}
/** Start a recording; returns a stop function. Saves with `save(trace)` now and then and at the end. */
export function recordTrace(doc, save, version, sinceMs = 0, win = doc.defaultView) {
  const rows = []; let last = '', lastSave = 0;
  const t0 = performance.now() - sinceMs;
  const push = () => {
    const t = (performance.now() - t0) / 1000;
    const s = snapshot(doc, win);
    if (s !== last && rows.length < TRACE_MAX) { rows.push(t.toFixed(1) + 's ' + s); last = s; }
    return t;
  };
  const id = setInterval(() => {
    const t = push();
    if (t > 15) { clearInterval(id); save({ at: Date.now(), v: version, rows }); } else if (t - lastSave > 3 && rows.length) { lastSave = t; save({ at: Date.now(), v: version, rows }); }
  }, 100);
  return () => clearInterval(id);
}
