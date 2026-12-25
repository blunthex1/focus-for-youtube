// The extension's settings page (toolbar popup and options page).
import { SETTINGS, sanitize } from '../shared/settings.js';
import { SECTIONS, DIAGNOSTICS } from './spec.js';
import { sanitizeSettings as sanitizeSponsor } from '../sponsor/core.js';
import { exportAiData } from '../aifilter/core/sets.js';
import { ERR_KEY, cleanLog } from '../shared/errlog.js';
import { TRACE_KEY, cleanTrace } from '../shared/fittrace.js';
import { CTRL_KEY } from '../shared/controlstrace.js';
const AUTO_KEY = 'focusAutoplayTrace';

const $ = (sel) => document.querySelector(sel);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let savedTimer;
const flash = () => { $('#saved').textContent = 'Saved'; clearTimeout(savedTimer); savedTimer = setTimeout(() => ($('#saved').textContent = ''), 1200); };
// Saving one setting at a time; "off" removes it, so it does nothing (see DESIGN.md: everything is opt-in).
async function save(key, value) {
  if (value === null || value === undefined) await chrome.storage.local.remove(key);
  else await chrome.storage.local.set({ [key]: value });
  flash();
}

const panes = [];
function addPane(title, content, onShow) {
  const id = 'pane-' + panes.length;
  const tab = el('button', { textContent: title, role: 'tab' });
  tab.setAttribute('aria-controls', id);
  const pane = el('section', { id, className: 'pane', hidden: true }, content);
  tab.addEventListener('click', () => { clearSearch(); select(panes.indexOf(entry)); });
  const entry = { tab, pane, title, onShow };
  panes.push(entry);
  $('#tabs').append(tab); $('#panes').append(pane);
}
function select(i) {
  panes.forEach((p, n) => { p.tab.setAttribute('aria-selected', String(n === i)); p.pane.hidden = n !== i; });
  if (panes[i]?.onShow) { panes[i].onShow(); panes[i].onShow = null; } // frames load when their tab is first opened
  try { sessionStorage.setItem('tab', String(i)); } catch {}
}

function renderItem(item, s) {
  const id = 'opt-' + item.key;
  let control;
  if (item.slider) {
    // a slider with a live dB (%) readout; stored as a string like the drop-downs, so backups stay the same shape
    const { min, max, def } = item.slider;
    const cur = s[item.key] == null || s[item.key] === '' ? def : Number(s[item.key]);
    const out = el('output', { className: 'slider-out' });
    const show = (v) => (out.textContent = v === 0 ? '0 dB (100%)' : `${v > 0 ? '+' : ''}${v} dB (${Math.round(Math.pow(10, v / 20) * 100)}%)`);
    const range = el('input', { id, type: 'range', min, max, step: 1, value: cur });
    show(cur);
    range.addEventListener('input', () => { show(Number(range.value)); save(item.key, String(range.value)); });
    return el('div', { className: 'row col' }, el('label', { htmlFor: id }, item.label + ' ', out), range);
  }
  if (item.choices) {
    // item.def: what the extension uses when nothing is chosen; show that instead of "Off" (item.noOff drops the
    // "Off" entry where off isn't meaningful, e.g. leveling strength — the switch above turns leveling off)
    const first = item.noOff ? [] : [el('option', { value: '', textContent: 'Off (YouTube default)' })];
    control = el('select', { id }, ...first, ...item.choices.map(([v, t]) => el('option', { value: v, textContent: t })));
    control.value = s[item.key] && item.choices.some(([v]) => v === s[item.key]) ? s[item.key] : (item.def || '');
    control.addEventListener('change', () => save(item.key, control.value || null));
  } else {
    control = el('input', { id, type: 'checkbox', checked: s[item.key] === item.value });
    control.addEventListener('change', () => save(item.key, control.checked ? item.value : null));
  }
  return el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: item.label }), control);
}

// a dot on every setting that is switched on / changed (everything starts off), kept up to date as settings change
const rowsByKey = new Map();
function markRow(key, v) { const r = rowsByKey.get(key); if (r) r.classList.toggle('chg', v !== null && v !== undefined && v !== ''); }
chrome.storage.onChanged.addListener((ch, area) => { if (area !== 'local') return; for (const k of Object.keys(ch)) markRow(k, ch[k].newValue); });
// search: while something is typed, matching settings from every tab show together (what doesn't match has the class "found", which
// hides it). Clicking a tab ends the search: the tab used to open with everything still hidden.
function clearSearch() {
  $('#q').value = '';
  for (const e of document.querySelectorAll('.found')) e.classList.remove('found');
}
function runSearch() {
  const q = $('#q').value.trim().toLowerCase();
  if (!q) { clearSearch(); let i = 0; try { i = Number(sessionStorage.getItem('tab')) || 0; } catch {} select(Math.min(i, panes.length - 1)); return; }
  panes.forEach((p) => { p.tab.setAttribute('aria-selected', 'false'); let n = 0; for (const r of p.pane.querySelectorAll('.row')) { const hit = r.textContent.toLowerCase().includes(q); r.classList.toggle('found', !hit); if (hit) n++; } for (const h of p.pane.querySelectorAll('.group-title, iframe')) h.classList.add('found'); p.pane.hidden = n === 0; });
}
$('#q').addEventListener('input', runSearch);

function renderSettings(stored) {
  const s = sanitize(stored);
  for (const section of SECTIONS) {
    let lastGroup = null;
    const rows = section.items.flatMap((item) => {
      const heading = item.group && item.group !== lastGroup ? [el('h3', { className: 'group-title', textContent: item.group })] : [];
      if (item.group) lastGroup = item.group;
      const row = renderItem(item, s); rowsByKey.set(item.key, row); markRow(item.key, stored[item.key]);
      return [...heading, row];
    });
    // the list of channels you blocked sits with the other channel settings (loaded when the tab is first opened)
    let blocked = null;
    if (section.title === 'Channels') blocked = growingFrame('Blocked channels', 'aif:height');
    addPane(section.title, el('div', {}, ...rows, ...(blocked ? [blocked] : [])), blocked ? () => { blocked.src = 'aifilter.html?embed&view=blocked'; } : undefined);
  }
}

// The AI Filter and Sponsor Skip have their own pages; shown here in a frame that grows to fit its content.
function growingFrame(title, heightMessage) {
  const frame = el('iframe', { title });
  addEventListener('message', (e) => { if (e.source === frame.contentWindow && e.data?.type === heightMessage) frame.style.height = e.data.height + 'px'; });
  return frame;
}
function framePane(title, src, heightMessage) {
  const frame = growingFrame(title, heightMessage);
  addPane(title, frame, () => { frame.src = src; });
}

// Backup: same file format as ImprovedTube's, so an ImprovedTube backup imports directly.
// 'aiFilter2' is the AI Filter's data in the format of version 1.6 (compact lists); 'aiFilterSettings' is the older format.
const EXTRA = ['aiFilter2', 'aiFilterSettings', 'sponsorSkipSettings'];
const MARKER = '_focusBackup';
// Diagnostics: the extension's own errors (see shared/errlog.js), newest first. Nothing leaves this computer.
function diagnosticsBox(stored) {
  const listEl = el('div', { className: 'diag-list' });
  const when = (t) => (t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const line = (e) => `${when(e.last)} · ${e.src}${e.page ? ' · ' + e.page + ' page' : ''}${e.n > 1 ? ' · ' + e.n + ' times' : ''}\n${e.msg}${e.where ? ' (' + e.where + ')' : ''}`;
  let log = [];
  async function draw() {
    log = cleanLog((await chrome.storage.local.get(ERR_KEY))[ERR_KEY]);
    listEl.replaceChildren();
    if (!log.length) { listEl.append(el('p', { className: 'diag-empty', textContent: 'No errors recorded.' })); return; }
    for (const e of log) {
      listEl.append(el('div', { className: 'diag-item' },
        el('div', { className: 'diag-head', textContent: line(e).split('\n')[0] }),
        el('div', { className: 'diag-msg', textContent: e.msg + (e.where ? ' (' + e.where + ')' : '') })));
    }
  }
  const copy = el('button', { textContent: 'Copy for a bug report' });
  copy.addEventListener('click', async () => {
    const head = `Focus for YouTube ${chrome.runtime.getManifest().version} · ${navigator.userAgent}`;
    const text = [head, ...log.map(line)].join('\n\n');
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { copy.textContent = 'Could not copy'; }
    setTimeout(() => (copy.textContent = 'Copy for a bug report'), 1500);
  });
  const clear = el('button', { textContent: 'Clear' });
  clear.addEventListener('click', async () => { await chrome.storage.local.remove(ERR_KEY); draw(); });
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[ERR_KEY]) draw(); });
  draw();
  return el('div', { className: 'diag' },
    el('h3', { textContent: 'Diagnostics' }),
    ...DIAGNOSTICS.map((item) => renderItem(item, sanitize(stored))),
    el('p', { textContent: "Errors from this extension's own code, newest first (the last 30). They stay on this computer; only the kind of page is kept, never an address. An empty list while something misbehaves usually means the problem is not in the extension." }),
    listEl, copy, clear, traceBox(), controlsBox(), autoplayBox());
}
// The size log (setting "Record a size log"): copy it into a bug report. Sizes and page states only.
function traceBox() {
  const area = el('textarea', { className: 'diag-trace', readOnly: true, rows: 8 });
  const copy = el('button', { textContent: 'Copy size log' });
  const clear = el('button', { textContent: 'Clear size log' });
  const wrap = el('div', { className: 'diag-trace-box', hidden: true },
    el('h3', { textContent: 'Size log' }), el('p', { textContent: 'The player and page box sizes during the first 15 seconds of the last video you opened with the size log setting on (switch above). Only sizes and page states, no addresses.' }), area, copy, clear);
  let text = '';
  async function draw() {
    const t = cleanTrace((await chrome.storage.local.get(TRACE_KEY))[TRACE_KEY]);
    wrap.hidden = !t;
    text = t ? [`Focus for YouTube ${t.v} · ${new Date(t.at).toLocaleString()}`, ...t.rows].join('\n') : '';
    area.value = text;
  }
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { area.select(); copy.textContent = 'Press Ctrl+C'; }
    setTimeout(() => (copy.textContent = 'Copy size log'), 1500);
  });
  clear.addEventListener('click', async () => { await chrome.storage.local.remove(TRACE_KEY); draw(); });
  chrome.storage.onChanged.addListener((ch, area2) => { if (area2 === 'local' && ch[TRACE_KEY]) draw(); });
  draw();
  return wrap;
}
// The player-controls log (setting "Record when the player controls pop up"): one line per time YouTube showed the controls.
function controlsBox() {
  const area = el('textarea', { className: 'diag-trace', readOnly: true, rows: 10 });
  const copy = el('button', { textContent: 'Copy controls log' });
  const clear = el('button', { textContent: 'Clear controls log' });
  const wrap = el('div', { className: 'diag-trace-box', hidden: true },
    el('h3', { textContent: 'Player controls log' }), el('p', { textContent: 'Each line is one time YouTube showed the player controls: where in the video, how long since your last real mouse or key input, and what happened in the 2 seconds before. Lines marked ON ITS OWN are the ones to send. No titles or addresses are kept.' }), area, el('div', {}, copy, clear));
  let text = '';
  async function draw() {
    const t = cleanTrace((await chrome.storage.local.get(CTRL_KEY))[CTRL_KEY]);
    wrap.hidden = !t;
    text = t ? [`Focus for YouTube ${t.v} · ${new Date(t.at).toLocaleString()}`, ...t.rows].join('\n') : '';
    area.value = text;
  }
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { area.select(); copy.textContent = 'Press Ctrl+C'; }
    setTimeout(() => (copy.textContent = 'Copy controls log'), 1500);
  });
  clear.addEventListener('click', async () => { await chrome.storage.local.remove(CTRL_KEY); draw(); });
  chrome.storage.onChanged.addListener((ch, area2) => { if (area2 === 'local' && ch[CTRL_KEY]) draw(); });
  draw();
  return wrap;
}
// The autoplay log (setting "Record what happens with autoplay"): what the autoplay switch showed and what Focus did.
function autoplayBox() {
  const area = el('textarea', { className: 'diag-trace', readOnly: true, rows: 10 });
  const copy = el('button', { textContent: 'Copy autoplay log' });
  const clear = el('button', { textContent: 'Clear autoplay log' });
  const wrap = el('div', { className: 'diag-trace-box', hidden: true },
    el('h3', { textContent: 'Autoplay log' }), el('p', { textContent: 'One line each time Focus applied your autoplay setting, in the last 20 seconds of a video and at its end: where in the video, what the autoplay switch showed and what Focus did. No titles or addresses are kept.' }), area, copy, clear);
  let text = '';
  async function draw() {
    const t = cleanTrace((await chrome.storage.local.get(AUTO_KEY))[AUTO_KEY]);
    wrap.hidden = !t;
    text = t ? [`Focus for YouTube ${t.v} · ${new Date(t.at).toLocaleString()}`, ...t.rows].join('\n') : '';
    area.value = text;
  }
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { area.select(); copy.textContent = 'Press Ctrl+C'; }
    setTimeout(() => (copy.textContent = 'Copy autoplay log'), 1500);
  });
  clear.addEventListener('click', async () => { await chrome.storage.local.remove(AUTO_KEY); draw(); });
  chrome.storage.onChanged.addListener((ch, area2) => { if (area2 === 'local' && ch[AUTO_KEY]) draw(); });
  draw();
  return wrap;
}
function backupPane(stored) {
  const msg = el('div', { className: 'msg' });
  const exportBtn = el('button', { textContent: 'Export settings' });
  const importBtn = el('button', { textContent: 'Import a backup' });
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  const withLearn = el('input', { type: 'checkbox', id: 'backup-learn' });
  const learnRow = el('label', { className: 'backup-learn', title: 'Off by default: they make the file bigger (a full list is about 2 MB) and rebuild by themselves as you browse.' }, withLearn, ' Include learned words in the export');
  exportBtn.addEventListener('click', async () => {
    const all = await chrome.storage.local.get([...Object.keys(SETTINGS), 'sponsorSkipSettings']);
    const out = { [MARKER]: { format: 2, version: chrome.runtime.getManifest().version } };
    for (const k of [...Object.keys(SETTINGS), 'sponsorSkipSettings']) if (all[k] !== undefined && all[k] !== null) out[k] = all[k];
    out.aiFilter2 = await exportAiData(chrome, { learn: withLearn.checked });
    const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
    const url = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    el('a', { href: url, download: `focus-for-youtube-v${out[MARKER].version}-settings-${stamp}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    msg.textContent = `Exported ${Object.keys(out).length - 1} settings in the new format (version ${out[MARKER].version})${out.aiFilter2.learn ? ', with learned words' : ''}. Older versions of this extension can't use the AI list from this file.`;
  });
  importBtn.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    let data;
    const chosen = file.files[0];
    file.value = ''; // so choosing the same file again still counts as a change
    if (!chosen) return;
    try { data = JSON.parse(await chosen.text()); } catch { msg.textContent = "That file isn't a settings backup."; return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) { msg.textContent = "That file isn't a settings backup."; return; }
    const clean = sanitize(data);
    const set = {}, remove = [];
    for (const k of Object.keys(SETTINGS)) {
      if (!(k in data)) continue; // like ImprovedTube: a backup only changes the settings it contains
      if (clean[k] === null) remove.push(k); else set[k] = clean[k];
    }
    if (data.sponsorSkipSettings && typeof data.sponsorSkipSettings === 'object') set.sponsorSkipSettings = sanitizeSponsor(data.sponsorSkipSettings);
    // the AI Filter's settings go through its save queue (background), like every other AI Filter change. They come first: they are the
    // part that can be too big for the extension's storage, and then nothing has been changed yet.
    let aiNote = '';
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const hasAi = isObj(data.aiFilter2) || isObj(data.aiFilterSettings);
    let done = 'Nothing was changed.';
    try {
      if (hasAi) {
        const op = isObj(data.aiFilter2) ? { op: 'restoreAll', data: data.aiFilter2 } : { op: 'restoreOld', settings: data.aiFilterSettings };
        const res = await chrome.runtime.sendMessage({ type: 'aif:sets', op });
        if (!res?.ok) throw new Error(res?.error || 'no answer');
        aiNote = op.op === 'restoreOld' ? ' (older format: the AI list was converted to an imported list)' : data.aiFilter2.learn ? ' (new format, with learned words)' : ' (new format)';
        done = 'Only the AI Filter part was imported.';
      }
      if (remove.length) await chrome.storage.local.remove(remove);
      await chrome.storage.local.set(set);
    } catch (e) {
      msg.textContent = `Could not save that backup${/quota/i.test(e?.message) ? ": the extension's storage (about 10 MB) is full" : ''}. ${done}`;
      return;
    }
    const ignored = Object.keys(data).filter((k) => k !== MARKER && !(k in SETTINGS) && !EXTRA.includes(k)).length;
    msg.textContent = `Imported ${Object.keys(set).length + remove.length + (hasAi ? 1 : 0)} settings${aiNote}` + (ignored ? `; ${ignored} not used by this extension were skipped.` : '.');
    setTimeout(() => location.reload(), 1200);
  });
  addPane('Tools', el('div', { className: 'backup' },
    el('p', { textContent: 'Uses the same file format as ImprovedTube, so an ImprovedTube settings backup can be imported here. Settings this extension doesn\'t have are skipped.' }),
    learnRow, exportBtn, importBtn, file, msg, diagnosticsBox(stored)));
}

if (new URLSearchParams(location.search).has('popup')) document.documentElement.classList.add('popup');

// only Focus's own settings: reading everything would also load the (large) channel lists each time this page opens
chrome.storage.local.get(Object.keys(SETTINGS)).then((stored) => {
  $('#version').textContent = 'v' + chrome.runtime.getManifest().version;
  renderSettings(stored);
  framePane('AI Filter', 'aifilter.html?embed', 'aif:height');
  framePane('AI Lists', 'aifilter.html?embed&view=lists', 'aif:height');
  framePane('Sponsor', 'sponsor.html?embed', 'sps:height');
  backupPane(stored);
  let start = 0; try { start = Number(sessionStorage.getItem('tab')) || 0; } catch {}
  select(Math.min(start, panes.length - 1));
});
