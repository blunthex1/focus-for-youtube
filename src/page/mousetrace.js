// Player-controls log helper (only while the "Record when the player controls pop up" setting is on): when a SCRIPT (not you)
// sends a mouse move to the page, note who sent it, so the log can say whether it was YouTube's own code or an extension.
// Only file names and function names are noted, never addresses with parameters, titles or page text.
let installed = false;
let wanted = false;
const EVENTS = new Set(['mousemove', 'pointermove', 'mouseover', 'mouseenter']);
function who() {
  const lines = String(new Error().stack || '').split('\n').slice(3, 12);
  const ext = lines.find((l) => /(chrome|moz)-extension:\/\//.test(l));
  // up to 6 calls, newest first: "function in file:line:col" (file name only, no address or parameters)
  const frames = lines.map((l) => {
    const m = l.match(/^\s*at\s+(?:(.*?)\s+\()?(.*?)\)?\s*$/);
    if (!m) return null;
    const f = m[2].match(/([^\/\s]+?)(?:\?[^:\s)]*)?:(\d+:\d+)$/);
    return f ? ((m[1] || '(anonymous)').replace(/^async /, '') + ' in ' + f[1] + ':' + f[2]) : ((m[1] || '(anonymous)') + ' in ' + m[2].replace(/^[a-z-]+:\/\/[^\s)]*\//, '').slice(0, 30));
  }).filter(Boolean).slice(0, 6);
  return (ext ? 'EXTENSION CODE' : 'page code (YouTube)') + (frames.length ? ': ' + frames.join(' < ') : ': no call stack');
}
export function mouseTrace(settings) {
  wanted = settings.controls_trace === true;
  if (!wanted || installed) return;
  installed = true;
  const orig = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (e) {
    try {
      if (wanted && e && !e.isTrusted && EVENTS.has(e.type) && /MouseEvent|PointerEvent/.test(Object.prototype.toString.call(e))) {
        document.dispatchEvent(new CustomEvent('it-note', { detail: 'script sent ' + e.type + ' - ' + who() }));
      }
    } catch {}
    return orig.apply(this, arguments);
  };
}
