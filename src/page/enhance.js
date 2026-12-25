// YouTube's own on/off switches (Stable volume, Voice boost, Ambient mode, Annotations) live in the player's settings menu. This switches
// them on or off to match the Focus settings, by opening that menu invisibly, pressing the item only if it isn't
// already in the wanted state, and closing it again. Items YouTube doesn't offer for this video are skipped.
// Not an ImprovedTube feature. Matches the English menu labels.
// Ambient mode and Annotations follow the existing hide settings: hiding them with styling leaves YouTube's own switch
// on, so when "Hide YouTube's glow" / "Hide annotations" is on, the menu switch is turned off as well.
const ITEMS = [
  [(s) => s.stable_volume, /^stable volume/i],
  [(s) => s.voice_boost, /^voice boost/i],
  [(s) => (s.ambient_lighting === false ? 'off' : null), /^ambient mode/i],
  [(s) => (s.player_hide_annotations === true ? 'off' : null), /^annotations/i],
];
const wanted = (s) => ITEMS.map(([get, re]) => [get(s), re]).filter(([v]) => v === 'on' || v === 'off');

const menuOpen = (player) => {
  const m = player.querySelector('.ytp-settings-menu, .ytp-popup.ytp-settings-menu');
  return !!m && getComputedStyle(m).display !== 'none' && m.offsetHeight > 0;
};
const find = (player, re) => [...player.querySelectorAll('.ytp-panel-menu .ytp-menuitem')]
  .find((i) => re.test((i.querySelector('.ytp-menuitem-label')?.textContent || '').trim()));

// Boxes you type in. YouTube moves the focus into its menu when that opens, so while you are typing (in the search box, a
// comment, the live chat, which is a page of its own inside this one) the menu is left alone.
const isTextBox = (el) => !!el && (el.isContentEditable || !!el.matches?.('textarea, select, input:not([type=button], [type=checkbox], [type=radio], [type=range], [type=submit])'));
function typing() {
  let el = document.activeElement;
  try { for (let inner; (inner = el?.shadowRoot?.activeElement || el?.contentDocument?.activeElement);) el = inner; } catch {}
  return isTextBox(el);
}

// The switches pressed for the video that's open. A press can restart the stream, during which the switch reads wrong
// for a few seconds; pressing it again then switches it back (seen: Voice boost sending the video back to 0:00 again
// and again). So each switch is pressed at most once per video, whoever asks (once more after you change the setting).
const pressed = { href: '', keys: new Set() };
let running = false; // one pass at a time: overlapping passes would press the same switch twice
let settings = {}, redo = false; // what a pass that is still waiting has to go by, and whether it has to start afresh
/** `again`: start afresh (another video was opened, the same one was opened again, or one of these settings changed). */
export function enhancements(player, s, again = false) {
  if (!player) return;
  settings = s;
  redo ||= again;
  if (running) return;
  if (redo) delete player.dataset.itEnh;
  if (!wanted(s).length || player.dataset.itEnh === location.href) { redo = false; return; }
  running = true;
  let tries = 0;
  const root = document.documentElement;
  const finish = () => { running = false; if (redo) enhancements(player, settings, true); };
  // You clicked into a text box while the menu is in use: YouTube moves the focus into the menu when it opens, and to the player when
  // it closes (seen up to half a second later, sometimes by way of nothing at all). So in that time a text box that loses the focus
  // without a click or key of yours gets it back.
  let own = -1e9, returned = 0;
  const byHand = (e) => {
    if (e.type === 'focusin') { if (isTextBox(e.target)) own = -1e9; } // (your click was the one that went into the box)
    else if (e.isTrusted && (e.type === 'pointerdown' || /^(Tab|Escape|Enter)$/.test(e.key))) own = performance.now();
  };
  const keepFocus = ({ target: box }) => {
    if (!isTextBox(box) || performance.now() - own < 500) return;
    queueMicrotask(() => { if (box.isConnected && document.hasFocus() && !typing() && returned++ < 10) box.focus({ preventScroll: true }); });
  };
  const guard = (on) => {
    const f = on ? 'addEventListener' : 'removeEventListener';
    for (const type of ['pointerdown', 'keydown', 'focusin']) document[f](type, byHand, true);
    document[f]('focusout', keepFocus, true);
  };
  // Make sure the menu is closed and visible again, whatever state YouTube left it in.
  const closeMenu = (gear, done) => {
    if (menuOpen(player)) gear.click();
    setTimeout(() => {
      if (menuOpen(player)) { // still open: ask the player to close it the way Escape does
        player.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      }
      setTimeout(() => {
        // let the controls hide again: take the focus off the player (only there: it used to be taken from the search box
        // too, in the middle of a word) and tell the player the pointer isn't on it
        try { const el = document.activeElement; if (player.contains(el)) el.blur(); } catch {}
        setTimeout(guard, 1200, false); // (the next try is later than that)
        for (const t of [gear, player]) for (const type of ['mouseout', 'mouseleave']) t.dispatchEvent(new MouseEvent(type, { bubbles: type === 'mouseout' }));
        root.removeAttribute('it-menu-probe');
        done();
      }, 200);
    }, 250);
  };
  const state = (item) => item.getAttribute('aria-checked') === 'true';
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (...a) => console.debug('[Focus for YouTube] switches:', ...a);
  let busy = false;
  const attempt = async () => {
    if (busy) return;
    // leave the menu alone while the person is using it, while an ad plays and while you are typing: wait until that is over
    if (menuOpen(player) || player.classList.contains('ad-showing') || typing()) return setTimeout(attempt, 1000);
    const gear = player.querySelector('.ytp-settings-button');
    if (!gear) return retry();
    const todo = wanted(settings);
    if (redo || pressed.href !== location.href) { pressed.href = location.href; pressed.keys.clear(); }
    redo = false;
    if (!todo.length) return finish();
    busy = true;
    root.setAttribute('it-menu-probe', '');
    guard(true);
    gear.click();
    await wait(450);
    let ok = true;
    for (const [i, [value, re]] of todo.entries()) {
      const key = String(re);
      let item = find(player, re);
      // A menu with other items but not this one means YouTube doesn't offer it for this video: skip it for good. Only a menu
      // with no items at all is "not ready yet" and worth another try. (Retrying for an item that never appears opened the
      // menu four more times, each time making the player controls pop up on their own.)
      if (!item) { if (!player.querySelector('.ytp-panel-menu .ytp-menuitem')) ok = false; log(key, 'not in the menu', ok ? '(not offered for this video)' : '(menu not ready yet)'); continue; }
      const want = value === 'on';
      if (state(item) === want) continue;
      if (pressed.keys.has(key)) { log(key, 'already pressed for this video; not pressing again'); continue; }
      pressed.keys.add(key);
      item.click();
      // YouTube updates the switch a moment later (a press can restart the stream, which can take several seconds); wait
      // for it, and if it never shows the wanted state, leave it (no second press)
      for (let n = 0; n < 40; n++) { await wait(250); item = find(player, re); if (item && state(item) === want) break; }
      if (!item || state(item) !== want) log(key, 'did not show', value, 'after 10 s; leaving it');
      else log(key, 'switched', value);
      if (!menuOpen(player) && i < todo.length - 1) { // the press or a restart closed the menu: reopen it for the next switch
        if (typing()) { ok = false; break; } // (the others at the next try, once you are done typing)
        gear.click(); await wait(450);
      }
    }
    closeMenu(gear, () => {
      busy = false;
      if (ok || tries >= 4) { player.dataset.itEnh = location.href; finish(); }
      else retry();
    });
  };
  const retry = () => { if (++tries <= 4) setTimeout(attempt, 3500); else finish(); };
  // start once the video has data (the menu is incomplete before that, and a restarting stream drops the clicks)
  let waited = 0;
  const start = () => {
    const v = player.querySelector('video');
    if ((v && v.readyState >= 2) || ++waited > 20) setTimeout(attempt, 800);
    else setTimeout(start, 500);
  };
  setTimeout(start, 1000);
}
