// Sponsor Skip: the SponsorBlock lookup, made from the extension's background instead of the YouTube page.
// (Brave blocks this cross-site request when a content script makes it from inside youtube.com.)
// Only one kind of request is accepted: GET <your segment server>/api/skipSegments/<4 hex characters>?...
// so this can't be used to fetch anything else. Still no cookies, no referrer, and only the 4-character prefix.
import { SETTINGS_KEY, normalizeServer, sanitizeSettings } from './core.js';

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'sps:lookup') return; // not ours
  if (sender.id !== chrome.runtime.id) return;
  (async () => {
    try {
      const settings = sanitizeSettings((await chrome.storage.local.get(SETTINGS_KEY))?.[SETTINGS_KEY]);
      const server = normalizeServer(settings.server);
      const url = new URL(String(msg.url));
      const base = new URL(server);
      const okPath = url.pathname.startsWith(base.pathname.replace(/\/$/, '') + '/api/skipSegments/') &&
        /^[0-9a-f]{4}$/.test(url.pathname.split('/').pop());
      if (url.origin !== base.origin || !okPath || url.protocol !== 'https:') {
        sendResponse({ ok: false, error: 'refused' });
        return;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(url.href, {
        method: 'GET',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.status === 404) return sendResponse({ ok: true, data: [] }); // no segments for this prefix
      if (!res.ok) return sendResponse({ ok: false, error: 'http ' + res.status });
      sendResponse({ ok: true, data: await res.json() });
    } catch (e) {
      sendResponse({ ok: false, error: String(e && e.message || e) });
    }
  })();
  return true; // answer asynchronously
});
