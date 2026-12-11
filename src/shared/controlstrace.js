// Player-controls log (setting "Record when the player controls pop up", off by default). Every time YouTube shows the player
// controls (the player loses its ytp-autohide class) one line is saved: where in the video it was, how long since your last REAL
// mouse / key / touch input, whether the cursor was over the page, and what happened in the previous 2 seconds (resizes, seeks,
// buffering, things added to the player, changes to the page's it-… attributes, Focus's own quality requests, chapter changes).
// Read on the Tools tab and copied into a bug report. No addresses, titles or other page text are kept. Stays on this computer.
export const CTRL_KEY = 'focusControlsTrace';
export const CTRL_MAX = 60;
const MEDIA = ['loadedmetadata', 'durationchange', 'seeking', 'seeked', 'waiting', 'playing', 'pause', 'ratechange', 'emptied', 'loadstart', 'stalled'];

/** Starts recording; returns a stop function. `save({at, v, rows})` is called (debounced) after each new line. */
export function recordControls(doc, save, version) {
  const win = doc.defaultView, root = doc.documentElement;
  const rows = [];
  const recent = []; // { t, what }, the last few seconds
  let lastInput = { t: -1e9, what: 'none yet' }, lastMouse = { t: -1e9, what: 'none yet' }, cursor = 'unknown', chapter = null, saveTimer = 0;
  const now = () => performance.now();
  const note = (what) => {
    const t = now();
    if (recent.length && recent[recent.length - 1].what === what && t - recent[recent.length - 1].t < 150) return;
    recent.push({ t, what });
    while (recent.length > 80 || (recent.length && t - recent[0].t > 4000)) recent.shift();
  };
  const player = () => doc.getElementById('movie_player');
  const video = () => doc.querySelector('#movie_player video.html5-main-video, #movie_player video');
  const inPlayer = (n) => !!(n && n.closest && n.closest('#movie_player'));
  const label = (n) => (n && n.localName ? n.localName + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/)[0] : '') : '?');
  const listeners = [];
  const on = (target, type, fn, opts = true) => { target.addEventListener(type, fn, opts); listeners.push([target, type, fn, opts]); };

  // real input (isTrusted): what the person did. A mouse move that did not move (movement 0) is the browser's own "fake" move after a layout change.
  on(doc, 'mousemove', (e) => {
    const moved = e.movementX || e.movementY;
    const what = (e.isTrusted ? 'mouse move' : 'script mouse move') + (e.isTrusted && !moved ? ' (did not move: the browser repeating the last position)' : '');
    lastMouse = { t: now(), what };
    if (e.isTrusted && moved) lastInput = { t: now(), what: 'mouse move' };
  });
  for (const type of ['mousedown', 'keydown', 'wheel', 'touchstart']) on(doc, type, (e) => { if (e.isTrusted) lastInput = { t: now(), what: type === 'keydown' ? 'key press' : type }; });
  on(doc, 'mouseover', () => { cursor = 'over the page'; });
  on(doc, 'mouseout', (e) => { if (!e.relatedTarget) cursor = 'outside the page'; });
  on(win, 'blur', () => note('window lost focus'));
  on(win, 'focus', () => note('window got focus'));
  on(win, 'resize', (e) => note(e.isTrusted ? 'window resize (real)' : 'resize signal (sent by script)'));
  on(doc, 'visibilitychange', () => note('tab ' + doc.visibilityState));
  on(doc, 'fullscreenchange', () => note('fullscreen change'));
  for (const type of MEDIA) on(doc, type, (e) => { if (e.target && e.target.localName === 'video' && inPlayer(e.target)) note('video ' + type); });
  on(doc, 'it-settings', () => note('Focus sent its settings to the page'));
  on(doc, 'it-note', (e) => note(String(e.detail || '').slice(0, 420)));
  on(doc, 'yt-navigate-start', () => note('YouTube started a page change'));
  on(doc, 'yt-navigate-finish', () => note('YouTube finished a page change'));

  // changes in the player and to Focus's html attributes
  const onRoot = (list) => { for (const m of list) if (m.attributeName && (m.attributeName.startsWith('it-') || m.attributeName === 'dark')) note('html ' + m.attributeName + ' changed'); };
  const onPlayer = (list) => {
    for (const m of list) {
      if (m.type === 'attributes') {
        if (m.target.id === 'movie_player' && m.attributeName === 'class') {
          const was = (m.oldValue || '').split(/\s+/), is = (m.target.getAttribute('class') || '').split(/\s+/);
          if (was.includes('ad-showing') !== is.includes('ad-showing')) lastAd = { t: now(), showing: is.includes('ad-showing') };
          if (was.includes('ytp-autohide') && !is.includes('ytp-autohide')) controlsShown();
          else if (!was.includes('ytp-autohide') && is.includes('ytp-autohide')) note('controls hid');
          else { const d = [...is.filter((c) => !was.includes(c)), ...was.filter((c) => !is.includes(c))].filter((c) => !/^ytp-(autohide|progress|chrome)/.test(c)).slice(0, 3); if (d.length) note('player class ' + d.join(',')); }
        } else if (!/progress|time|scrubber|hover|ytp-tooltip|ytp-storyboard|ytp-preview/.test(String(m.target.className)) && m.attributeName !== 'style' && !/^aria-value/.test(m.attributeName)) note(label(m.target) + ' ' + m.attributeName);
      } else {
        for (const n of m.addedNodes) if (n.nodeType === 1 && !/ytp-tooltip|ytp-storyboard|ytp-ce-|ytp-chrome-bottom/.test(String(n.className))) note('added ' + label(n) + ' to ' + label(m.target));
        for (const n of m.removedNodes) if (n.nodeType === 1 && /sps-|it-/.test(String(n.className))) note('removed ' + label(n));
      }
    }
  };
  const moRoot = new MutationObserver(onRoot); moRoot.observe(root, { attributes: true });
  const moPlayer = new MutationObserver(onPlayer);
  let lastAd = null, lastRow = { t: -1e9, n: 0 };
  const adState = () => {
    const p = player(), showing = !!(p && p.classList.contains('ad-showing')), slot = doc.querySelector('.video-ads');
    const bits = [showing ? 'AD SHOWING' : 'no ad showing'];
    if (lastAd) bits.push((lastAd.showing ? 'ad started ' : 'ad ended ') + ((now() - lastAd.t) / 1000).toFixed(1) + ' s ago');
    if (slot && slot.childElementCount) bits.push(slot.childElementCount + ' ad element(s) in the player');
    return bits.join(', ');
  };
  let watched = null; // the player may be replaced by YouTube: look again now and then
  const attach = () => { const p = player(); if (p && p !== watched) { moPlayer.disconnect(); watched = p; moPlayer.observe(p, { attributes: true, attributeOldValue: true, subtree: true, childList: true }); note('player element found'); } };
  attach();
  // the chapter title changing (its text is compared, never stored)
  const iv = setInterval(() => {
    attach();
    const e = doc.querySelector('.ytp-chapter-title-content'), t = e ? (e.textContent || '').trim() : null;
    if (chapter !== null && t !== null && t !== chapter) note('chapter title changed');
    if (t !== null) chapter = t;
  }, 250);

  function controlsShown() {
    const t = now(), v = video();
    const sinceInput = (t - lastInput.t) / 1000, sinceMouse = (t - lastMouse.t) / 1000;
    const own = sinceInput > 1.5;
    const ctx = recent.filter((r) => t - r.t <= 2000).map((r) => '-' + ((t - r.t) / 1000).toFixed(1) + 's ' + r.what);
    const uniq = [...new Set(ctx.map((c) => c.replace(/^-[\d.]+s /, '')))].length;
    // YouTube changes the class several times in the same instant: one pop-up, one line (a count is added to it)
    if (rows.length && t - lastRow.t < 600) { lastRow.n++; rows[rows.length - 1] = rows[rows.length - 1].replace(/ \(x\d+ within 0\.6 s\)$/, '') + ' (x' + (lastRow.n + 1) + ' within 0.6 s)'; clearTimeout(saveTimer); saveTimer = setTimeout(() => save({ at: Date.now(), v: version, rows: rows.slice() }), 400); return; }
    lastRow = { t, n: 0 };
    const row = new Date().toLocaleTimeString() + ' | video ' + (v && isFinite(v.currentTime) ? v.currentTime.toFixed(0) + '/' + (isFinite(v.duration) ? v.duration.toFixed(0) : '?') + ' s, ' + (v.paused ? 'paused' : 'playing') : 'none') +
      ' | ' + (own ? 'ON ITS OWN' : 'after your input') + ': last real input ' + (lastInput.t > -1e8 ? sinceInput.toFixed(1) + ' s ago (' + lastInput.what + ')' : 'none yet') +
      ' | last mouse event ' + (lastMouse.t > -1e8 ? sinceMouse.toFixed(1) + ' s ago, ' + lastMouse.what : 'none') + ' | ' + adState() + ' | cursor ' + cursor + ' | page ' + (doc.hasFocus() ? 'focused' : 'not focused') +
      ' | before it: ' + (ctx.length ? ctx.slice(-12).join('; ') + (uniq > 12 ? ' ...' : '') : 'nothing noted');
    rows.push(row.slice(0, 1500));
    while (rows.length > CTRL_MAX) rows.shift();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save({ at: Date.now(), v: version, rows: rows.slice() }), 400);
  }
  return () => {
    clearInterval(iv); moRoot.disconnect(); moPlayer.disconnect(); clearTimeout(saveTimer);
    for (const [t, type, fn, opts] of listeners) t.removeEventListener(type, fn, opts);
  };
}
