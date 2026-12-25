// Error log: the extension's own errors, kept (the last few, newest first) so they can be read on the Tools tab without
// opening the browser's developer tools. Stays on this computer: nothing is sent anywhere, and no page address is kept,
// only the kind of page (home, watch, search, ...). Only errors that come from this extension's own files are recorded.
export const ERR_KEY = 'focusErrorLog';
export const ERR_MAX = 30;

const FILES = {
  'early.js': 'Page features', 'page.js': 'Page script', 'aifilter.js': 'AI Filter', 'audio.js': 'Audio',
  'sponsor.js': 'Sponsor Skip', 'background.js': 'Background', 'index.js': 'Settings page', 'options.js': 'AI Filter settings',
};
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\?[^\s)'"]*/g, '').trim().slice(0, n);

/** Which part of the extension a file name (or a stack line) belongs to. */
export function sourceOf(text) {
  const m = String(text || '').match(/([\w-]+\.js)(?::\d+)?(?::\d+)?\)?\s*$|([\w-]+\.js)/);
  const file = m ? (m[1] || m[2]) : '';
  return FILES[file] || (file ? file : 'Extension');
}
/** The kind of page, from its address (the address itself is never kept). */
export function pageKind(pathname) {
  const p = String(pathname || '');
  if (p === '/' || p === '') return 'home';
  if (p.startsWith('/watch') || p.startsWith('/live/')) return 'watch';
  if (p.startsWith('/results')) return 'search';
  if (p.startsWith('/@') || /^\/(channel|c|user)\//.test(p)) return 'channel';
  if (p.startsWith('/playlist')) return 'playlist';
  if (p.startsWith('/feed')) return 'feed';
  return 'other';
}
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
export function cleanLog(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object' || !e.msg) continue;
    out.push({ src: clip(e.src, 40) || 'Extension', msg: clip(e.msg, 300), where: clip(e.where, 80), page: clip(e.page, 20), n: Math.max(1, num(e.n, 1) | 0), first: num(e.first), last: num(e.last) });
    if (out.length >= ERR_MAX) break;
  }
  return out;
}
/** Add one error to the log (newest first). The same error again only raises its count and time. */
export function addEntry(list, e, now = Date.now()) {
  const src = clip(e?.src, 40) || 'Extension', msg = clip(e?.msg, 300);
  if (!msg) return cleanLog(list);
  const log = cleanLog(list);
  const i = log.findIndex((x) => x.src === src && x.msg === msg);
  const hit = i >= 0 ? log.splice(i, 1)[0] : { src, msg, where: '', page: '', n: 0, first: now, last: now };
  hit.n += 1; hit.last = now; hit.page = clip(e?.page, 20) || hit.page; hit.where = clip(e?.where, 80) || hit.where;
  return [hit, ...log].slice(0, ERR_MAX);
}

// ---- in the page (called once, from early.js) ----
const sent = new Map();
function send(entry) {
  const key = entry.src + '|' + entry.msg;
  const t = Date.now();
  if (t - (sent.get(key) || 0) < 5000 || sent.size > 40) return; // the same error is sent at most every 5 s, and only so many different ones per page
  sent.set(key, t);
  try { chrome.runtime.sendMessage({ type: 'focus:error', entry: { ...entry, page: pageKind(location.pathname) } }).catch?.(() => {}); } catch {}
}
export function reportError(src, err, where = '') {
  send({ src, msg: (err && err.message) || String(err), where });
}
export function installErrorHooks() {
  let id = '';
  try { id = chrome.runtime.id; } catch {}
  if (!id) return;
  const ours = (s) => typeof s === 'string' && s.includes('chrome-extension://' + id);
  addEventListener('error', (e) => {
    if (!e.isTrusted || (!ours(e.filename) && !ours(e.error?.stack))) return; // only real errors: a web page can fake an event
    send({ src: sourceOf(e.filename || e.error?.stack), msg: e.message || e.error?.message, where: (e.filename || '').split('/').pop() + (e.lineno ? ':' + e.lineno : '') });
  });
  addEventListener('unhandledrejection', (e) => {
    const stack = e.reason?.stack;
    if (!e.isTrusted || !ours(stack)) return;
    const line = String(stack).split('\n').find((l) => ours(l)) || '';
    send({ src: sourceOf(line), msg: e.reason?.message || String(e.reason), where: line.trim().split('/').pop().replace(/\)$/, '') });
  });
  // errors a feature in the page script caught itself (see guard() in page/main.js) arrive as an event
  document.addEventListener('it-error', (e) => {
    try { const d = JSON.parse(e.detail); send({ src: 'Page script', msg: d.msg, where: d.name }); } catch {}
  });
}
