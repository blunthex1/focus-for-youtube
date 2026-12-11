// AI Filter: the one place where settings and the compact lists are changed (loaded by the extension's background script).
// Every change from every YouTube tab and the settings page arrives here and is applied strictly one after
// another, each on top of the newest saved data, so two quick changes can never overwrite each other.
import { housekeeping, runSetsOp, updateSettings } from './core/sets.js';

let queue = Promise.resolve();
const enqueue = (run) => (queue = queue.then(run, run));

// Your own AI channels older than "archiveDays" move into the archive; the imported lists are never touched by this.
const startup = () => enqueue(() => housekeeping(chrome)).catch(() => {});
chrome.runtime.onInstalled.addListener(startup);
chrome.runtime.onStartup.addListener(startup);
startup();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || (msg.type !== 'aif:update' && msg.type !== 'aif:sets')) return; // not ours: let other listeners answer
  if (sender.id !== chrome.runtime.id) return;
  if (msg.type === 'aif:update') {
    enqueue(() => updateSettings(chrome, msg.op)).then((settings) => sendResponse({ ok: true, settings }), () => sendResponse({ ok: false }));
  } else {
    enqueue(() => runSetsOp(chrome, msg.op)).then((result) => sendResponse({ ok: true, result }), (e) => sendResponse({ ok: false, error: String(e?.message || e) }));
  }
  return true; // answer asynchronously
});
