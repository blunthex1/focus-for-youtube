// Settings page, shared by the browser extension and the desktop app.

import { DEFAULT_SETTINGS, KEYWORD_PACKS } from '../defaults.js';
import {
  LIST_MAX,
  compileRules,
  evaluate,
  isRegexKeyword,
  sameSettings,
  isRiskyRegex,
  parseRegexKeyword,
  sanitizeSettings,
} from '../rules.js';
import { parseChannelHref } from '../youtube.js';
import { hash53, SET_MAX } from '../fingerprint.js';
import { SETS_MAX, TOO_MANY } from '../sets.js';
import { analyzePasted, nameWords, suggest, suggestNames } from '../learn.js';
import { topHits } from '../hits.js';

/** Turn what a user typed ("@foo", a URL, "UC…", or a name) into a channel object. */
export function parseChannelInput(input) {
  const v = input.trim();
  if (!v) return null;
  if (v.startsWith('@')) return { handle: v.split(/[/?#\s]/)[0], name: v.split(/[/?#\s]/)[0] };
  if (/^UC[\w-]{20,}$/.test(v)) return { id: v, name: v };
  if (/^(https?:\/\/)?(www\.|m\.)?youtube\.com\//i.test(v)) {
    const url = v.startsWith('http') ? v : 'https://' + v;
    const parsed = parseChannelHref(url);
    if (parsed) return { ...parsed, name: parsed.handle || parsed.id || parsed.name };
    return null;
  }
  return { name: v };
}

/** Read a list of channels from text: one per line (@handle, channel URL, UC… id or name); "#" lines are comments.
 *  Also accepts a JSON array of such strings. Returns { channels, skipped }. */
export function parseChannelList(text, limit = SET_MAX) {
  const channels = [];
  let skipped = 0;
  let lines;
  const t = String(text || '').replace(/^\uFEFF/, '').trim();
  if (t.startsWith('[')) {
    try { lines = JSON.parse(t).map((x) => (typeof x === 'string' ? x : x && (x.handle || x.id || x.key || x.name) || '')); } catch { lines = null; }
  }
  if (!lines) lines = t.split(/\r?\n/);
  for (let line of lines) {
    if (channels.length >= limit) break;
    line = String(line).trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    if (/^https?:\/\//i.test(line) && !/youtube\.com\//i.test(line)) { skipped++; continue; }
    line = line.replace(/\s+#.*$/, '').replace(/^[-*]\s+/, '').replace(/^"|",?$/g, '').trim();
    const token = line.split(/[\s,;]+/).find((p) => /^@|^UC[\w-]{20,}$|youtube\.com\//i.test(p));
    const ch = parseChannelInput(token || line);
    if (ch) channels.push(ch); else skipped++;
  }
  return { channels, skipped };
}

export function mountOptions(storage, doc = document) {
  const $ = (id) => doc.getElementById(id);
  // this page is two tabs of the Focus settings page: the settings and channel lists (main), and the imported lists, review and learning (lists)
  const view = ['lists', 'blocked'].includes(doc.documentElement.dataset.view) ? doc.documentElement.dataset.view : 'main';
  let settings = sanitizeSettings({});
  let savedTimer = null;
  let setInfo = { index: [], archive: 0 };
  const hasSets = !!storage.setsOp;

  function el(tag, props = {}, ...children) {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...children.filter((c) => c != null));
    return e;
  }

  // `op` describes the change (see storage.js); it's saved centrally on top of the newest settings, so a
  // channel you blocked on YouTube a moment ago is never overwritten by this page.
  async function save(op) {
    if (!op.op) op = { op: 'patch', patch: op };
    settings = await storage.update(op);
    const s = $('saved');
    s.textContent = 'Saved';
    s.style.opacity = '1';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (s.style.opacity = '0'), 1200);
    renderDynamic();
  }

  // ---- static controls -----------------------------------------------------

  const packsRoot = $('packs');
  for (const [id, pack] of Object.entries(KEYWORD_PACKS)) {
    const box = el('input', { type: 'checkbox', 'data-pack': id });
    box.addEventListener('change', () => save({ op: 'setPack', id, on: box.checked }));
    packsRoot.append(
      el(
        'div',
        { class: 'pack' },
        el(
          'label',
          { class: 'check' },
          box,
          el('span', {}, el('strong', {}, pack.label), el('small', {}, pack.description)),
        ),
        el(
          'details',
          {},
          el('summary', {}, `${pack.keywords.length} keywords`),
          el('p', {}, pack.keywords.join(', ')),
        ),
      ),
    );
  }

  const bools = [
    'enabled',
    'matchChannelNames',
    'matchDescriptions',
    'detectDisclosure',
    'autoBlockDisclosed',
    'showPageBar',
    'hoverBlock',
    'blockedEnabled',
    'showHomeBar',
    'skipOldVideos',
    'possible',
    'scanWatchPage',
    'scanChannelPage',
    'learnWords',
  ];
  for (const id of bools) $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
  $('reviewSearch').addEventListener('input', () => renderReview());
  $('clearArchiveBtn').addEventListener('click', async () => {
    if (!setInfo.archive) { $('archiveCount').textContent = 'The archive is empty.'; return; }
    if (!confirm(`Clear the archive? ${fmt(setInfo.archive)} archived channels will no longer be blocked.`)) return;
    await storage.setsOp({ op: 'clearArchive' });
    await refreshSets();
  });
  $('aiSearch').addEventListener('input', () => renderChannels('aiChannels', 'aiChannels', 'aiCount'));
  $('blockedSearch').addEventListener('input', () => renderChannels('blockedChannels', 'blockedChannels', 'blockedCount'));
  $('allowedSearch').addEventListener('input', () => renderChannels('allowedChannels', 'allowedChannels', 'allowedCount'));

  for (const radio of doc.querySelectorAll('input[name="mode"]')) {
    radio.addEventListener('change', () => radio.checked && save({ mode: radio.value }));
  }

  $('oldVideoYear').addEventListener('change', (e) => {
    const year = parseInt(e.target.value, 10);
    if (Number.isInteger(year) && year >= 2015 && year <= 2100) save({ oldVideoYear: year });
    else e.target.value = settings.oldVideoYear;
  });

  const lines = (v) =>
    v
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  // Each box is saved a moment after the last key, or at once when you leave it or the page closes (the popup closes as soon as you
  // click outside it; what was typed just before that used to be lost)
  const kwTimers = new Map(); // box -> its timer
  const saveBox = (id) => {
    if (!kwTimers.has(id)) return;
    clearTimeout(kwTimers.get(id));
    kwTimers.delete(id);
    save({ [id]: lines($(id).value) });
  };
  for (const id of ['customKeywords', 'ignoredKeywords', 'possibleKeywords', 'possibleNameWords']) {
    $(id).addEventListener('input', () => { clearTimeout(kwTimers.get(id)); kwTimers.set(id, setTimeout(() => saveBox(id), 400)); });
    $(id).addEventListener('change', () => saveBox(id));
  }
  doc.defaultView?.addEventListener('pagehide', () => { for (const id of [...kwTimers.keys()]) saveBox(id); });

  function channelForm(formId, inputId, listKey, otherKey) {
    $(formId).addEventListener('submit', (e) => {
      e.preventDefault();
      const ch = parseChannelInput($(inputId).value);
      if (!ch) return;
      $(inputId).value = '';
      save({ op: 'add', list: listKey, channel: ch });
    });
  }
  channelForm('blockForm', 'blockInput', 'blockedChannels', 'allowedChannels');
  // Import a list as its own imported list: from a file, or from a link you give (fetched once, only when you press the
  // button; nothing is downloaded automatically and nothing is ever sent anywhere).
  const importMode = () => doc.querySelector('input[name="importMode"]:checked')?.value === 'add' ? 'add' : 'replace';
  const fmt = (n) => n.toLocaleString('en-US');
  async function refreshSets() {
    if (!hasSets) return;
    try { setInfo = await storage.loadSetInfo(); } catch {}
    renderSources();
  }
  async function importList(text, source) {
    const out = $('aiImportResult');
    const { channels, skipped } = parseChannelList(text);
    if (!hasSets) { // no compact lists here (desktop app): the old way
      if (!channels.length) { out.textContent = 'No channels found in that list.'; return; }
      await save({ op: 'addMany', list: 'aiChannels', channels });
      out.textContent = `Read ${channels.length} channels.`;
      return;
    }
    if (!channels.length) { out.textContent = 'No channels found in that list, so nothing was changed.'; return; }
    const mode = importMode();
    const old = setInfo.index.find((m) => m.id === source.id);
    if (mode === 'replace' && old && old.count > 0 && channels.length < old.count * 0.5) {
      if (!confirm(`This list has ${fmt(channels.length)} channels, but the one it replaces has ${fmt(old.count)}. Replace it anyway?`)) { out.textContent = 'Cancelled, nothing was changed.'; return; }
    }
    const label = $('aiImportLabel').value.trim() || old?.label || source.label;
    const r = await storage.setsOp({ op: 'importSet', source: { ...source, label }, channels, mode });
    if (settings.learnWords) { // learn which words the channel names of this list share (names only; the list itself stays fingerprints)
      const w = {}; let n = 0;
      for (const c of channels) { const ws = nameWords(c); if (!ws.length) continue; n++; for (const x of ws) w[x] = (w[x] || 0) + 1; }
      const top = Object.fromEntries(Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 2000));
      try { await storage.setsOp({ op: 'learnSource', id: source.id, n, w: top, merge: mode === 'add' && !!old }); } catch {}
      refreshLearn();
    }
    $('aiImportLabel').value = '';
    await refreshSets();
    const head = r.replaced ? (mode === 'add' ? 'Added to' : 'Replaced') : 'Imported';
    out.textContent = `${head} “${label}”: ${fmt(r.count)} channels` + (r.replaced ? ` (${fmt(r.added)} new, ${fmt(r.removed)} removed)` : '') + (r.truncated ? `. The list was cut off at ${fmt(SET_MAX)}` : '') + (skipped ? `; ${fmt(skipped)} lines not understood` : '') + '.';
  }
  // the browser gives extensions about 10 MB; a full one refuses the save and keeps what was there
  const saveError = (e) => (String(e?.message).includes(TOO_MANY) ? `You already have ${SETS_MAX} imported lists, the most there can be. Remove one first; nothing was changed.`
    : /quota/i.test(String(e?.message)) ? 'Could not save that list: the extension storage (about 10 MB) is full. Remove an imported list first; nothing was changed.' : 'Could not save that list; nothing was changed.');
  async function downloadList(url) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (!res.ok) throw new Error('status ' + res.status);
      const text = await res.text();
      if (text.length > 25_000_000) throw new Error('too big');
      return text;
    } finally { clearTimeout(timer); }
  }
  const sourceFromUrl = (url) => {
    let host = 'list';
    try { host = new URL(url).pathname.split('/').filter(Boolean).slice(-1)[0] || new URL(url).host; } catch {}
    return { id: 'u' + hash53(url).toString(36), label: host.slice(0, 80), url };
  };
  $('aiImportFileBtn').addEventListener('click', () => $('aiImportFile').click());
  $('aiImportFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let text = null;
    try { text = await file.text(); } catch { $('aiImportResult').textContent = 'Could not read that file.'; }
    try { if (text !== null) await importList(text, { id: 'f' + hash53(file.name).toString(36), label: file.name.replace(/\.[^.]*$/, '').slice(0, 80) || 'file', url: '' }); }
    catch (err) { $('aiImportResult').textContent = saveError(err); }
    e.target.value = '';
  });
  async function importFromLink(url) {
    const out = $('aiImportResult');
    if (!/^https:\/\//i.test(url)) { out.textContent = 'Use a link that starts with https://'; return; }
    out.textContent = 'Downloading…';
    let text;
    try { text = await downloadList(url); }
    catch { out.textContent = 'Could not download that link (the site may not allow it, or it is over 25 MB). Download the file yourself and use "Import from file".'; return; }
    try { await importList(text, sourceFromUrl(url)); } catch (e) { out.textContent = saveError(e); }
  }
  $('aiImportLinkForm').addEventListener('submit', (e) => { e.preventDefault(); importFromLink($('aiImportUrl').value.trim()); });
  function renderSources() {
    const root = $('sources');
    root.replaceChildren();
    $('importCount').textContent = setInfo.index.length ? `(${setInfo.index.length})` : '';
    if (!setInfo.index.length) root.append(el('li', { class: 'empty' }, 'None yet.'));
    for (const m of setInfo.index) {
      const when = m.at ? new Date(m.at).toLocaleDateString() : '';
      const mode = el('select', { 'aria-label': `What “${m.label}” does`, title: 'Block hides these channels. Badge only just marks their videos “Possibly AI”.', onchange: async (e) => { await storage.setsOp({ op: 'setSourceMode', id: m.id, mode: e.target.value }); await refreshSets(); } },
        el('option', { value: 'block' }, 'Block'), el('option', { value: 'badge' }, 'Badge only'));
      mode.value = m.mode === 'badge' ? 'badge' : 'block'; // (a "selected" attribute can't be switched off, so the value is set here)
      root.append(el('li', { title: m.url || m.id },
        el('span', {}, m.label, el('small', {}, `${fmt(m.count)} channels${when ? ' · ' + when : ''}`)),
        mode,
        m.url ? el('button', { type: 'button', onclick: () => { $('aiImportUrl').value = m.url; importFromLink(m.url); } }, 'Update') : null,
        el('button', { type: 'button', 'aria-label': `Remove ${m.label}`, onclick: async () => {
          if (!confirm(`Remove the imported list “${m.label}” (${fmt(m.count)} channels)?`)) return;
          await storage.setsOp({ op: 'removeSource', id: m.id });
          await refreshSets();
        } }, '✕')));
    }
    $('archiveCount').textContent = setInfo.archive ? `${fmt(setInfo.archive)} channels are in the archive now.` : '';
  }
  $('archiveDays').addEventListener('change', (e) => {
    const n = parseInt(e.target.value, 10);
    if (Number.isInteger(n) && n >= 0 && n <= 3650) save({ archiveDays: n }).then(() => storage.setsOp?.({ op: 'archiveNow' })).then(refreshSets, () => {});
    else e.target.value = settings.archiveDays;
  });
  if (!hasSets) { $('importSection').hidden = true; $('archiveBox').hidden = true; }
  channelForm('aiForm', 'aiInput', 'aiChannels', 'allowedChannels');
  channelForm('allowForm', 'allowInput', 'allowedChannels', 'blockedChannels');

  $('tester').addEventListener('input', renderTest);

  // Export a readable list as plain text, one channel per line: @handle or channel id (a channel known only by its name is written as the name).
  function exportList(listKey, file) {
    const lines = settings[listKey].map((e) => (e.key.startsWith('name:') ? e.name : e.key));
    if (!lines.length) return;
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain' });
    const a = el('a', { href: URL.createObjectURL(blob), download: file });
    doc.body.append(a);
    a.click();
    a.remove();
  }
  $('aiExport').addEventListener('click', () => exportList('aiChannels', 'ai-channels.txt'));
  $('blockedExport').addEventListener('click', () => exportList('blockedChannels', 'blocked-channels.txt'));
  $('exportBtn').addEventListener('click', async () => {
    const data = hasSets ? { _focusBackup: { format: 2 }, aiFilter2: await storage.exportAi() } : settings;
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'ai-filter-settings.json' });
    doc.body.append(a);
    a.click();
    a.remove();
  });
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { alert('That file is not a valid AI Filter settings export.'); e.target.value = ''; return; }
    try {
      if (hasSets && data?.aiFilter2) await storage.setsOp({ op: 'restoreAll', data: data.aiFilter2 }); // new format
      else if (hasSets) await storage.setsOp({ op: 'restoreOld', settings: data?.aiFilterSettings || data }); // older format: the AI list becomes an imported list
      else await save({ op: 'replace', settings: sanitizeSettings(data) }); // import replaces everything on purpose
      settings = await storage.load();
      await refreshSets();
      renderAll();
    } catch {
      alert('Could not save those settings (the extension storage may be full). Nothing was changed.');
    }
    e.target.value = '';
  });
  $('resetBtn').addEventListener('click', async () => {
    if (!confirm('Reset all AI Filter settings, including your channel lists?')) return;
    await save({ op: 'replace', settings: DEFAULT_SETTINGS }); // reset replaces everything on purpose
    if (hasSets) { await storage.setsOp({ op: 'restoreAll', data: {} }); await refreshSets(); }
    renderAll();
  });

  // ---- rendering -------------------------------------------------------------

  // ---- bulk actions: "Select several" on the AI, Blocked and review lists ----
  const BULK = {
    blockedChannels: [['Move to AI channels', 'move', 'aiChannels'], ['Remove', 'remove']],
    aiChannels: [['Move to Blocked channels', 'move', 'blockedChannels'], ['Remove', 'remove']],
    reviewChannels: [['Block as AI', 'move', 'aiChannels'], ['Block', 'move', 'blockedChannels'], ['Always allow', 'move', 'allowedChannels'], ['Remove', 'remove']],
  };
  const picked = {}; // list -> Set of selected keys while selecting (undefined when not)
  const bulkBars = {};
  const searchOf = (listKey) => $(listKey === 'reviewChannels' ? 'reviewSearch' : listKey.replace('Channels', 'Search'));
  function matchingKeys(listKey) { // every entry the search shows, not only the first 400 drawn
    const search = searchOf(listKey);
    const q = (search && !search.hidden ? search.value : '').trim().toLowerCase();
    return settings[listKey].filter((e) => !q || `${e.name} ${e.key} ${e.why || ''}`.toLowerCase().includes(q)).map((e) => e.key);
  }
  function pickBox(listKey, key) {
    const box = el('input', { type: 'checkbox', class: 'pick', 'aria-label': 'Select' });
    box.checked = picked[listKey]?.has(key) === true;
    box.addEventListener('change', () => { if (box.checked) picked[listKey]?.add(key); else picked[listKey]?.delete(key); renderBulk(listKey); });
    return box;
  }
  async function runBulk(listKey, kind, to, label) {
    const present = new Set(settings[listKey].map((e) => e.key));
    const keys = [...(picked[listKey] || [])].filter((k) => present.has(k));
    if (!keys.length) return;
    if (!confirm(`${label}: ${keys.length} channel${keys.length === 1 ? '' : 's'}?`)) return;
    picked[listKey] = undefined;
    await save(kind === 'remove' ? { op: 'removeKeys', list: listKey, keys } : { op: 'moveKeys', from: listKey, to, keys });
  }
  function makeBulkBar(listKey) {
    const toggle = el('button', { type: 'button', class: 'bulk-toggle' }, 'Select several');
    const all = el('button', { type: 'button' }, 'Select all');
    const none = el('button', { type: 'button' }, 'Select none');
    const count = el('span', { class: 'bulk-count' });
    const acts = BULK[listKey].map(([label, kind, to]) => {
      const b = el('button', { type: 'button', class: kind === 'remove' ? 'danger' : '' }, label);
      b.addEventListener('click', () => runBulk(listKey, kind, to, label));
      return b;
    });
    const panel = el('div', { class: 'bulk-panel' }, all, none, count, ...acts);
    const bar = el('div', { class: 'bulk-bar' }, toggle, panel);
    toggle.addEventListener('click', () => { picked[listKey] = picked[listKey] ? undefined : new Set(); rerenderList(listKey); });
    all.addEventListener('click', () => { picked[listKey] = new Set(matchingKeys(listKey)); rerenderList(listKey); });
    none.addEventListener('click', () => { picked[listKey] = new Set(); rerenderList(listKey); });
    bulkBars[listKey] = { bar, toggle, panel, count, acts };
    $(listKey).before(bar);
  }
  function renderBulk(listKey) {
    if (!BULK[listKey]) return;
    if (!bulkBars[listKey]) makeBulkBar(listKey);
    const b = bulkBars[listKey], list = settings[listKey];
    b.bar.hidden = list.length < 2;
    const on = !!picked[listKey];
    b.toggle.textContent = on ? 'Done selecting' : 'Select several';
    b.panel.hidden = !on;
    if (on) {
      const present = new Set(list.map((e) => e.key));
      for (const k of picked[listKey]) if (!present.has(k)) picked[listKey].delete(k); // gone meanwhile
      const n = picked[listKey].size;
      b.count.textContent = `${fmt(n)} selected`;
      for (const a of b.acts) a.disabled = n === 0;
    }
  }
  function rerenderList(listKey) {
    if (listKey === 'reviewChannels') renderReview();
    else renderChannels(listKey, listKey, listKey === 'aiChannels' ? 'aiCount' : 'blockedCount');
  }

  function renderChannels(listKey, rootId, countId) {
    const root = $(rootId);
    root.replaceChildren();
    const list = settings[listKey];
    renderBulk(listKey);
    // a full list silently stops taking new channels, so say so
    $(countId).textContent = list.length ? `(${list.length}${list.length >= LIST_MAX && listKey !== 'allowedChannels' ? ' — full, new ones are not added' : ''})` : '';
    // A long list scrolls inside a fixed-height box (and can be searched) instead of making the page taller and taller.
    const search = $(rootId.replace('Channels', 'Search'));
    if (search) search.hidden = list.length < 8;
    const q = (search && !search.hidden ? search.value : '').trim().toLowerCase();
    if (!list.length) {
      root.append(el('li', { class: 'empty' }, 'None yet.'));
      return;
    }
    // a long list shows the newest 400; search finds the rest (a 50,000 entry list is not copied just to show 400)
    let shown, total;
    if (!q) { shown = list.slice(-400).reverse(); total = list.length; }
    else {
      shown = []; total = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (!`${e.name} ${e.key} ${e.why || ''}`.toLowerCase().includes(q)) continue;
        total++;
        if (shown.length < 400) shown.push(e);
      }
    }
    const hiddenCount = Math.max(0, total - shown.length);
    if (!shown.length) root.append(el('li', { class: 'empty' }, 'No match.'));
    if (hiddenCount) root.append(el('li', { class: 'empty' }, `…and ${hiddenCount} more (use the search box to find them).`));
    for (const entry of shown) {
      const label = entry.key.startsWith('name:') ? entry.name : entry.key;
      root.append(
        el(
          'li',
          { title: entry.key },
          picked[listKey] ? pickBox(listKey, entry.key) : null,
          entry.name && entry.name.toLowerCase() !== label.toLowerCase()
            ? el('span', {}, entry.name, el('small', {}, label), entry.why ? el('small', {}, entry.why) : null)
            : el('span', {}, label, entry.why ? el('small', {}, entry.why) : null),
          el(
            'button',
            {
              type: 'button',
              'aria-label': `Remove ${entry.name}`,
              onclick: () => save({ op: 'removeKey', list: listKey, key: entry.key }),
            },
            '✕',
          ),
        ),
      );
    }
  }

  function renderReview() {
    const root = $('reviewChannels');
    root.replaceChildren();
    const list = settings.reviewChannels;
    renderBulk('reviewChannels');
    $('reviewCount').textContent = list.length ? `(${list.length})` : '';
    const search = $('reviewSearch');
    search.hidden = list.length < 8;
    const q = (!search.hidden ? search.value : '').trim().toLowerCase();
    if (!list.length) { root.append(el('li', { class: 'empty' }, 'Nothing to review yet.')); return; }
    const shown = [...list].reverse().filter((e) => !q || `${e.name} ${e.key} ${e.why || ''}`.toLowerCase().includes(q)).slice(0, 400);
    if (!shown.length) root.append(el('li', { class: 'empty' }, 'No match.'));
    for (const e of shown) {
      const ch = e.key.startsWith('@') ? { handle: e.key, id: e.id, name: e.name } : e.key.startsWith('name:') ? { name: e.name } : { id: e.key, name: e.name };
      root.append(el('li', { title: e.key },
        picked.reviewChannels ? pickBox('reviewChannels', e.key) : null,
        el('span', {}, e.name, el('small', {}, e.why || e.key)),
        el('button', { type: 'button', title: 'Block as AI', onclick: () => save({ op: 'add', list: 'aiChannels', channel: ch }) }, 'AI'),
        el('button', { type: 'button', title: 'Always allow', onclick: () => save({ op: 'add', list: 'allowedChannels', channel: ch }) }, 'OK'),
        el('button', { type: 'button', 'aria-label': `Remove ${e.name}`, onclick: () => save({ op: 'removeKey', list: 'reviewChannels', key: e.key }) }, '✕')));
    }
  }

  // ---- learned words and the paste box ----
  let learnData = { p: {}, dismissed: [] };
  const hasLearn = !!storage.loadLearn;
  async function refreshLearn() {
    if (!hasLearn) return;
    try { learnData = await storage.loadLearn(); } catch {}
    renderLearn();
  }
  let matcherFor = null, matcherCache = null;
  function matchers() {
    if (matcherFor !== settings) { // built once per change of settings, not on every redraw
      const c = compileRules({ ...settings, enabled: true, possible: true });
      matcherCache = { strong: c.matchText, weak: c.matchWeak };
      matcherFor = settings;
    }
    return matcherCache;
  }
  const addKeyword = (key, phrase) => save({ [key]: [...new Set([...settings[key], phrase])] }).then(() => { renderLearn(); renderPaste(); });
  function phraseRow(phrase, detail, onDismiss) {
    return el('li', { title: phrase },
      el('span', {}, phrase, el('small', {}, detail)),
      el('button', { type: 'button', title: 'Add as a softer keyword (Possibly AI badge)', onclick: () => addKeyword('possibleKeywords', phrase) }, 'Soft'),
      el('button', { type: 'button', title: 'Add as a keyword that hides the video', onclick: () => addKeyword('customKeywords', phrase) }, 'Hide'),
      onDismiss ? el('button', { type: 'button', 'aria-label': `Dismiss ${phrase}`, onclick: onDismiss }, '✕') : null);
  }
  function renderLearn() {
    const root = $('learnList');
    root.replaceChildren();
    const m = matchers();
    const list = suggest(learnData, (p) => !!(m.strong(p) || m.weak?.(p)));
    $('learnCount').textContent = list.length ? `(${list.length})` : '';
    $('learnNote').textContent = !settings.learnWords ? 'Turned off.'
      : `${fmt(Object.keys(learnData.p).length)} words and phrases counted so far. A suggestion needs at least 5 AI-channel titles and 80% of its uses to be on them.` + (!settings.possible ? ' Turn on “Possibly AI” for Soft keywords to have an effect.' : '');
    renderNames();
    if (!list.length) root.append(el('li', { class: 'empty' }, 'No suggestions yet.'));
    for (const x of list) {
      root.append(phraseRow(x.phrase, `${x.ai} AI-channel titles, ${x.other} others`, async () => { await storage.setsOp({ op: 'learnDismiss', phrase: x.phrase }); await refreshLearn(); }));
    }
  }
  function renderNames() {
    const root = $('nameList');
    root.replaceChildren();
    const r = suggestNames(learnData, (w) => settings.possibleNameWords.includes(w));
    $('nameNote').textContent = !settings.learnWords ? ''
      : r.ready ? `Words that are much more common in the names of ${fmt(r.ai)} AI channels than in ${fmt(r.other)} other channels you have seen.`
        : `Needs 100 normal channels seen while browsing first (${fmt(r.other)} so far) and at least 50 AI channels with names (${fmt(r.ai)} so far).`;
    if (!settings.learnWords) return;
    if (r.ready && !r.list.length) root.append(el('li', { class: 'empty' }, 'No suggestions yet.'));
    for (const x of r.list) {
      root.append(el('li', { title: x.word },
        el('span', {}, x.word, el('small', {}, `${fmt(x.ai)} AI channels, ${fmt(x.other)} others`)),
        el('button', { type: 'button', title: 'Mark channels with this word in their name as Possibly AI', onclick: () => save({ possibleNameWords: [...new Set([...settings.possibleNameWords, x.word])] }).then(renderNames) }, 'Add'),
        el('button', { type: 'button', 'aria-label': `Dismiss ${x.word}`, onclick: async () => { await storage.setsOp({ op: 'learnDismiss', phrase: 'name:' + x.word }); await refreshLearn(); } }, '✕')));
    }
  }
  function renderPaste() {
    const root = $('pasteList');
    root.replaceChildren();
    const text = $('pasteTitles').value;
    if (!text.trim()) { $('pasteNote').textContent = ''; return; }
    const m = matchers();
    const r = analyzePasted(text, (t) => !!(m.strong(t) || m.weak?.(t)));
    $('pasteNote').textContent = `${r.total} titles: ${r.caught} already caught by your keywords, ${r.missed} not.` + (r.missed && !r.list.length ? ' No phrase appears in more than one of them.' : '');
    for (const x of r.list) root.append(phraseRow(x.phrase, `in ${x.n} of the ${r.missed} titles`, null));
  }
  $('pasteGo').addEventListener('click', renderPaste);
  $('learnRefresh').addEventListener('click', refreshLearn);
  $('learnClear').addEventListener('click', async () => {
    if (!confirm('Clear all learned words?')) return;
    await storage.setsOp({ op: 'learnClear' });
    await refreshLearn();
  });
  if (!hasLearn) $('learnSection').hidden = true;

  function renderTest() {
    const title = $('tester').value;
    const out = $('testResult');
    if (!title.trim()) {
      out.textContent = '';
      out.className = 'test-result';
      return;
    }
    const verdict = evaluate({ title }, compileRules({ ...settings, enabled: true }));
    out.textContent = verdict.blocked ? `Would be filtered — ${verdict.reason}` : 'Would be shown.';
    out.className = 'test-result ' + (verdict.blocked ? 'blocked' : 'ok');
  }

  function renderDynamic() {
    if (view === 'main') {
      const bad = settings.customKeywords.filter((k) => isRegexKeyword(k) && !parseRegexKeyword(k));
      const risky = settings.customKeywords.filter((k) => isRegexKeyword(k) && parseRegexKeyword(k) && isRiskyRegex(k));
      $('keywordErrors').textContent = [
        bad.length ? `Invalid regex: ${bad.join(', ')}` : '',
        risky.length ? `Not used (could freeze the page): ${risky.join(', ')}. Avoid repeats inside repeats like (a+)+.` : '',
      ]
        .filter(Boolean)
        .join(' ');
      $('autoBlockDisclosed').disabled = !settings.detectDisclosure;
      $('oldVideoYear').disabled = !settings.skipOldVideos;
      if (doc.activeElement !== $('oldVideoYear')) $('oldVideoYear').value = settings.oldVideoYear;
      renderChannels('aiChannels', 'aiChannels', 'aiCount');
      renderChannels('allowedChannels', 'allowedChannels', 'allowedCount');
      renderTest();
    } else if (view === 'blocked') {
      renderChannels('blockedChannels', 'blockedChannels', 'blockedCount');
    } else {
      if (doc.activeElement !== $('archiveDays')) $('archiveDays').value = settings.archiveDays;
      renderReview();
      if (hasLearn) renderLearn();
    }
  }

  function renderAll() {
    for (const id of bools) $(id).checked = settings[id];
    for (const radio of doc.querySelectorAll('input[name="mode"]'))
      radio.checked = radio.value === settings.mode;
    for (const box of doc.querySelectorAll('[data-pack]')) box.checked = !!settings.packs[box.dataset.pack];
    // Don't clobber a textarea the user is typing in.
    for (const id of ['customKeywords', 'ignoredKeywords', 'possibleKeywords', 'possibleNameWords']) {
      if (doc.activeElement !== $(id) && !kwTimers.has(id)) $(id).value = settings[id].join('\n'); // (not one that is still to be saved)
    }
    renderDynamic();
  }

  // Keyword hit counters (AI Filter tab): read when the box is opened, so they cost nothing otherwise
  if (view === 'main' && $('hitsBox') && storage.loadHits) {
    const draw = async () => {
      let data = null;
      try { data = await storage.loadHits(); } catch {}
      const list = topHits(data, 40), root = $('hitList');
      root.replaceChildren();
      $('hitsCount').textContent = list.length ? `(${list.length})` : '';
      if (!list.length) root.append(el('li', { class: 'empty' }, 'Nothing counted yet.'));
      for (const x of list) root.append(el('li', { title: x.phrase }, el('span', {}, x.phrase, el('small', {}, `hid ${fmt(x.hid)} · badge ${fmt(x.soft)}`))));
    };
    $('hitsBox').addEventListener('toggle', () => { if ($('hitsBox').open) draw(); });
    $('hitsRefresh').addEventListener('click', draw);
    $('hitsClear').addEventListener('click', async () => { if (confirm('Reset all keyword counts?')) { await storage.setsOp({ op: 'hitsClear' }); draw(); } });
  }

  storage.load().then((s) => {
    settings = s;
    renderAll();
    if (view === 'lists') { refreshSets(); refreshLearn(); }
  });
  if (hasSets && view === 'lists') storage.subscribeSets?.(() => refreshSets());
  storage.subscribe((s) => {
    if (sameSettings(s, settings)) return; // our own save comes back as a storage event: nothing new to draw
    settings = sanitizeSettings(s);
    renderAll();
  });
}
