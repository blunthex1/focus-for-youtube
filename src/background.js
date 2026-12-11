// Background service worker: the AI Filter's settings save queue (all changes saved one at a time) and
// Sponsor Skip's private SponsorBlock lookup. Each module registers its own message listener on import.
import { ERR_KEY, addEntry } from './shared/errlog.js';
import './aifilter/background.js';
import './sponsor/background.js';

// Error log: errors reported by the pages (see shared/errlog.js) are added one at a time; the background's own errors too.
let errQueue = Promise.resolve();
const logError = (entry) => { errQueue = errQueue.then(async () => {
  const cur = (await chrome.storage.local.get(ERR_KEY))?.[ERR_KEY];
  await chrome.storage.local.set({ [ERR_KEY]: addEntry(cur, entry) });
}).catch(() => {}); };
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'focus:error' || sender.id !== chrome.runtime.id || !msg.entry) return;
  logError({ src: String(msg.entry.src || ''), msg: String(msg.entry.msg || ''), where: String(msg.entry.where || ''), page: String(msg.entry.page || '') });
});
self.addEventListener('error', (e) => logError({ src: 'Background', msg: e.message, where: (e.filename || '').split('/').pop() + (e.lineno ? ':' + e.lineno : '') }));
self.addEventListener('unhandledrejection', (e) => logError({ src: 'Background', msg: e.reason?.message || String(e.reason) }));
