// The filter engine: watches the YouTube page, evaluates every video card and
// hides/blurs the ones that match. Runs as an extension content script or in the
// desktop app's preload — both provide a `storage` adapter:
//   storage.load()            -> Promise<settings>
//   storage.save(settings)    -> Promise<void>
//   storage.subscribe(cb)     -> cb(settings) whenever settings change anywhere

import {
  REVIEW_MAX,
  cardInList,
  channelInList,
  squashName,
  compileRules,
  evaluate,
  sameSettings,
  sanitizeSettings,
} from './rules.js';
import {
  CARD_SELECTOR,
  extractCard,
  getPageContext,
  hideTarget,
  isNestedCard,
  METADATA_ROW_SELECTOR,
} from './youtube.js';
import { applyOp } from './storage.js';
import { makeMatcher } from './sets.js';
import { nameWords, phrases } from './learn.js';

const ATTR = 'data-aif';
const OVERLAY_CLASS = 'aif-overlay';
const BAR_ID = 'aif-page-bar';
const HOME_BAR_ID = 'aif-home-bar';

function h(doc, tag, props = {}, ...children) {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const c of children) {
    if (c == null || c === false) continue;
    el.append(typeof c === 'string' ? doc.createTextNode(c) : c);
  }
  return el;
}

/** Stop clicks on our controls from also activating the YouTube link underneath. */
function guard(fn) {
  return (e) => {
    e.preventDefault();
    e.stopPropagation();
    fn(e);
  };
}

// how long a channel header or a label must stay unchanged before it counts
const STEADY_MS = 1500;
// how many different softer signals (video titles, or the channel name) put a channel on the review list
const REVIEW_AFTER = 5;

export function createFilter({ storage, doc = document, win = window, debounceMs = 120 }) {
  let settings = null;
  let compiled = null;
  let version = 0;
  const weakSeen = new Map(); // channel -> the different softer signals seen for it this session (title of a video, or its name)
  const reviewDone = new Set(); // channels already sent to the review list / page-scanned this session
  let matcher = null; // channel -> name of the compact list (imported / archive) that holds it, or null
  const cardState = new WeakMap(); // card -> { sig, target }
  const revealed = new Set(); // video ids the user chose to show this session
  // card -> what it's counted as in "N AI videos hidden" (only blocked cards are in here)
  const blockedCards = new Map(); // card -> { key, plain }: plain = hidden only because its channel is on your Blocked list
  const hoverMiss = new WeakMap(); // card -> when its channel was last looked for in vain (so moving over it doesn't re-read it every time)
  const hoverChannel = new WeakMap(); // card -> channel it could be blocked as (only when the hover button is on)
  // Cards to (re)check on the next scan. Normally only cards that are new or changed are checked; a full pass over
  // every card happens on load, on navigation, and when settings change (fullScan).
  const dirtyCards = new Set();
  let fullScan = true;
  let barKey = '';
  const armed = { key: null, until: 0, timer: null }; // "Click again to block" state
  let autoBlocked = new Set();
  let timer = null;
  let observer = null;

  // ---- settings ----------------------------------------------------------

  function applySettings(next) {
    // The same settings arrive several times per change (applied here at once, then confirmed by the saved copy and
    // by the storage change event). Each application re-checks every card, so identical repeats are skipped,
    // and are recognised before the (slow, with long lists) cleaning step.
    if (settings && sameSettings(next, settings)) return;
    const clean = sanitizeSettings(next);
    if (settings && sameSettings(clean, settings)) return;
    settings = clean;
    compiled = compileRules(settings);
    compiled.setMatch = (ch) => (matcher ? matcher(ch) : null);
    compiled.setWarn = (ch) => (matcher?.warn ? matcher.warn(ch) : null);
    version++;
    barKey = '';
    scheduleScan(0, true);
  }

  const inAiList = (ch) => cardInList(ch, settings.aiChannels) || !!(matcher && (matcher(ch) || (ch.first && matcher({ name: ch.first }))));
  async function reloadSets() {
    try { matcher = makeMatcher(await storage.loadSets?.()); } catch { matcher = null; }
    version++;
    barKey = '';
    scheduleScan(0, true);
  }

  // Every change is sent as a small operation (see storage.js) and saved centrally, one at a time.
  async function update(op) {
    // Apply at once on our own copy (the card hides right away), then confirm with the saved result
    if (settings) { try { applySettings(applyOp(settings, op)); } catch {} }
    let next;
    try { next = await storage.update(op); } catch { next = await storage.load().catch(() => settings); } // save failed: show what is really stored
    applySettings(next);
  }

  const actions = {
    blockChannel: (channel) => update({ op: 'add', list: 'blockedChannels', channel }),
    blockAiChannel: (channel, why) => update({ op: 'add', list: 'aiChannels', channel, why }),
    reviewChannel: (channel, why) => update({ op: 'add', list: 'reviewChannels', channel, why }),
    allowChannel: (channel) => update({ op: 'add', list: 'allowedChannels', channel }),
    unblockChannel: (channel) => update({ op: 'removeAll', channel }),
    unallowChannel: (channel) => update({ op: 'remove', list: 'allowedChannels', channel }),
  };

  // ---- Undo: what you do by hand (not what the filter does by itself) shows a small box with an Undo button for a few seconds.
  const LISTS = ['blockedChannels', 'aiChannels', 'allowedChannels', 'reviewChannels'];
  let undoBox = null, undoTimer = 0;
  function hideUndo() {
    win.clearTimeout(undoTimer); undoTimer = 0;
    undoBox?.remove(); undoBox = null;
  }
  function showUndo(message, undo) {
    hideUndo();
    const body = doc.body;
    if (!body) return;
    const btn = h(doc, 'button', { type: 'button', class: 'aif-undo-btn' }, 'Undo');
    undoBox = h(doc, 'div', { class: 'aif-undo', role: 'status' }, h(doc, 'span', {}, message), btn);
    btn.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); hideUndo(); Promise.resolve(undo()).catch(() => {}); });
    undoBox.addEventListener('mouseenter', () => { win.clearTimeout(undoTimer); undoTimer = 0; });
    undoBox.addEventListener('mouseleave', () => { if (!undoTimer) undoTimer = win.setTimeout(hideUndo, 3000); });
    body.append(undoBox);
    undoTimer = win.setTimeout(hideUndo, 8000);
  }
  // the list a channel is on now, with its entry (so Undo can put it back exactly where it was)
  function where(channel) {
    for (const l of LISTS) { const e = channelInList(channel, settings?.[l]); if (e) return { list: l, entry: e }; }
    return null;
  }
  const label = (channel) => `“${channel?.name || channel?.handle || channel?.id || 'channel'}”`;
  // run one hand-made change and offer to take it back: Undo restores the list the channel was on before, or takes it off the list it was put on
  async function withUndo(message, toList, run, channel) {
    const before = where(channel);
    await run();
    showUndo(message, () => update(before
      ? { op: 'add', list: before.list, channel, why: before.entry.why }
      : toList ? { op: 'remove', list: toList, channel } : { op: 'removeAll', channel }));
  }
  const userActions = {
    blockChannel: (c) => withUndo(`Blocked ${label(c)}.`, 'blockedChannels', () => actions.blockChannel(c), c),
    blockAiChannel: (c, why) => withUndo(`Blocked ${label(c)} as AI.`, 'aiChannels', () => actions.blockAiChannel(c, why), c),
    allowChannel: (c) => withUndo(`Always allowing ${label(c)}.`, 'allowedChannels', () => actions.allowChannel(c), c),
    unallowChannel: (c) => withUndo(`Removed ${label(c)} from the allowed list.`, null, () => actions.unallowChannel(c), c),
    unblockChannel: async (c) => {
      const before = where(c), inSet = !!(matcher && matcher(c));
      await actions.unblockChannel(c);
      // a channel that was only on an imported list is put on your allowed list instead: Undo takes it off again
      showUndo(`Unblocked ${label(c)}.`, () => update(before && before.list !== 'allowedChannels'
        ? { op: 'add', list: before.list, channel: c, why: before.entry.why }
        : inSet ? { op: 'remove', list: 'allowedChannels', channel: c } : { op: 'removeAll', channel: c }));
    },
  };

  // ---- cards -------------------------------------------------------------

  function clearCard(card, target) {
    target.removeAttribute(ATTR);
    if (target !== card) card.removeAttribute(ATTR);
    for (const o of target.querySelectorAll(':scope > .' + OVERLAY_CLASS)) o.remove();
    for (const o of card.querySelectorAll('.aif-hoverblock, .aif-possible')) o.remove();
    card.removeAttribute('data-aif-hb');
    for (const o of card.querySelectorAll('[data-aif-hb-host]')) o.removeAttribute('data-aif-hb-host');
  }

  function buildOverlay(meta, verdict) {
    const reveal = guard(() => {
      if (meta.videoId) revealed.add(meta.videoId);
      version++; // force re-evaluation
      scheduleScan(0, true);
    });
    const allow = guard(() => userActions.allowChannel(meta.channel));
    const blockBtn = meta.channel && verdict.kind !== 'channel' ? buildHoverBlock(null, meta.channel, 'aif-overlay-block') : null;
    return h(
      doc,
      'div',
      { class: OVERLAY_CLASS, role: 'note' },
      h(doc, 'div', { class: 'aif-overlay-title' }, verdict.kind === 'channel' ? (String(verdict.reason).startsWith('AI channel') ? 'AI channel' : 'Blocked channel') : 'Hidden by AI Filter'),
      h(doc, 'div', { class: 'aif-overlay-reason' }, verdict.reason || ''),
      h(
        doc,
        'div',
        { class: 'aif-overlay-actions' },
        meta.videoId ? h(doc, 'button', { type: 'button', onclick: reveal }, 'Show') : null,
        meta.channel ? h(doc, 'button', { type: 'button', onclick: allow }, 'Allow channel') : null,
        blockBtn,
      ),
    );
  }

  // "Block channel" on hover: two clicks (the first turns it into "Click again to block"), so a stray click can't
  // hide a whole channel. Works from the video lists, without opening the video or the channel.
  function buildHoverBlock(card, channel, cls = 'aif-hoverblock') {
    if (card) card.setAttribute('data-aif-hb', '');
    const label = cls === 'aif-hoverblock' ? '⛔' : 'Block channel';
    const who = channel.name || channel.handle || 'this channel';
    const b = h(
      doc,
      'button',
      { type: 'button', class: cls, title: `Block channel: hide every video from ${who}` },
      h(doc, 'span', { class: 'aif-l1' }, label),
      h(doc, 'span', { class: 'aif-l3' }, 'Block as AI'),
      h(doc, 'span', { class: 'aif-l2' }, 'Block'),
    );
    b.querySelector('.aif-l2').setAttribute('data-act', 'block');
    b.querySelector('.aif-l3').setAttribute('data-act', 'ai');
    if (!settings.enabled) b.querySelector('.aif-l3').remove(); // AI filter off: only the plain Block choice
    let timer = null;
    // inside a video card, a click would otherwise also open the video (watch-page lists make the whole card a link)
    for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'dblclick']) {
      b.addEventListener(type, (ev) => { ev.stopPropagation(); }, true);
    }
    // First click only arms it (CSS shows the two choices, no page change to re-check); the second click picks one:
    // "Block" (don't want to see) or "Block as AI" (goes to the AI channels list).
    b.addEventListener('click', guard((ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (b.classList.contains('aif-confirm')) {
        win.clearTimeout(timer);
        const act = ev.target.closest?.('[data-act]')?.getAttribute('data-act');
        if (act === 'ai') userActions.blockAiChannel(channel, cls === 'aif-hoverblock' ? 'you: ⛔ button on a video' : 'you: button on a hidden video'); else userActions.blockChannel(channel);
        return;
      }
      b.classList.add('aif-confirm');
      timer = win.setTimeout(() => b.classList.remove('aif-confirm'), 4000);
    }));
    return b;
  }

  doc.addEventListener('mouseover', (e) => {
    if (!settings?.hoverBlock) return;
    let card = e.target.closest?.(CARD_SELECTOR);
    while (card && !hoverChannel.has(card)) {
      if (Date.now() - (hoverMiss.get(card) || 0) < 2000) { card = card.parentElement?.closest(CARD_SELECTOR); continue; }
      // not scanned yet (or scanned before the settings arrived): read the channel now, so the button never depends on timing
      const ch = extractCard(card, null).channel;
      if (ch && !cardInList(ch, settings.allowedChannels) && !(settings.blockedEnabled && cardInList(ch, settings.blockedChannels)) && !(settings.enabled && inAiList(ch))) { hoverChannel.set(card, ch); break; }
      hoverMiss.set(card, Date.now());
      card = card.parentElement?.closest(CARD_SELECTOR);
    }
    if (!card || card.querySelector('.aif-hoverblock')) return;
    // Sits in the channel-name line (always inside the text area, never over the thumbnail, where YouTube's hover
    // preview would cover it, and never over the title / upload time). Falls back to the card's corner.
    const b = buildHoverBlock(card, hoverChannel.get(card));
    // Best spot: a small badge on the channel's round picture (takes no room in the text lines, and YouTube's hover
    // preview only covers the thumbnail). Otherwise the channel-name line, otherwise the card's corner.
    const avatar = card.querySelector('yt-avatar-shape, yt-decorated-avatar-view-model, ytd-channel-thumbnail-with-link, #avatar, [class*="avatar" i]');
    const avatarBox = avatar && !avatar.closest('a[href*="watch"]') ? (avatar.closest('a') || avatar).parentElement : null;
    const host = card.querySelector('ytd-channel-name') || card.querySelectorAll(METADATA_ROW_SELECTOR)[0];
    if (avatarBox && avatarBox !== card) { avatarBox.setAttribute('data-aif-hb-host', ''); b.classList.add('aif-hoverblock-badge'); avatarBox.append(b); }
    else if (host) { host.setAttribute('data-aif-hb-host', ''); b.classList.add('aif-hoverblock-inline'); host.append(b); }
    else { card.setAttribute('data-aif-hb-host', ''); b.classList.add('aif-hoverblock-corner'); card.append(b); }
  }, true);

  // ---- "Possibly AI": a small badge, and a channel that shows several different softer signals goes to the review list ----

  const chanId = (ch) => String(ch.handle || ch.id || ch.name || '').toLowerCase();
  function noteWeak(ch, verdict, videoId, title) {
    if (!verdict.weak || !chanId(ch)) return;
    const id = chanId(ch);
    if (reviewDone.has(id) || channelInList(ch, settings.reviewChannels) || settings.reviewChannels.length >= REVIEW_MAX) return;
    const seen = weakSeen.get(id) || new Map(); // signal -> what to show for it
    if (verdict.weak === 'name') seen.set('name', 'channel name');
    else seen.set('title:' + (videoId || title), `“${verdict.hit}” in “${String(title || '').slice(0, 45)}”`);
    weakSeen.set(id, seen);
    if (seen.size >= REVIEW_AFTER) {
      reviewDone.add(id);
      const titles = [...seen].filter(([k]) => k !== 'name').map(([, v]) => v);
      actions.reviewChannel(ch, `${seen.has('name') ? 'channel name and ' : ''}${titles.length} softer titles: ${titles.join('; ')}`);
    }
  }
  function addPossibleBadge(card, ch, verdict) {
    if (card.querySelector('.aif-possible')) return;
    const stop = (ev) => ev.stopPropagation();
    const btn = (label, title, fn) => {
      const b = h(doc, 'button', { type: 'button', title }, label);
      for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'dblclick']) b.addEventListener(type, stop, true);
      b.addEventListener('click', guard((ev) => { ev.preventDefault(); ev.stopPropagation(); fn(); }));
      return b;
    };
    const badge = h(doc, 'span', { class: 'aif-possible', title: verdict.reason || 'Possibly AI' },
      'Possibly AI',
      btn('AI', 'Block this channel as AI', () => userActions.blockAiChannel(ch, 'you: “Possibly AI” badge')),
      btn('Block', 'Block this channel (not as AI)', () => userActions.blockChannel(ch)),
      btn('OK', 'Always allow this channel', () => userActions.allowChannel(ch)));
    const host = card.querySelector('ytd-channel-name') || card.querySelectorAll(METADATA_ROW_SELECTOR)[0] || card;
    host.append(badge);
  }
  // ---- is the page text really about what is open? -----------------------------
  // YouTube swaps one video for the next piece by piece, so for a moment a new channel name can sit above the old
  // description. Nothing is added by itself until the page is known to match.
  let askedFor = '', asks = 0, askTimer = 0;
  function askAgain(key) {
    if (askedFor !== key) { askedFor = key; asks = 0; }
    if (askTimer || asks >= 10) return;
    asks++;
    askTimer = win.setTimeout(() => { askTimer = 0; scheduleScan(0); }, 800);
  }
  // The open video's own data from the player (page/videoinfo.js), only when it is for this address and this channel.
  function playerVideo(ctx) {
    doc.dispatchEvent(new win.CustomEvent('aif-video-ask'));
    let info = null;
    try { info = JSON.parse(doc.documentElement.getAttribute('data-aif-video')); } catch {}
    const ch = ctx.channel;
    const same = info && info.videoId === ctx.videoId && ch &&
      ((ch.id && ch.id === info.channelId) || (squashName(ch.name) && squashName(ch.name) === squashName(info.author)));
    if (!same) { askAgain('w:' + ctx.videoId); return null; }
    return info;
  }
  // Channel page: the header must show the @name from the address, and stay the same for a moment.
  let steady = { key: '', since: 0 };
  function steadyFor(key) {
    const now = Date.now();
    if (steady.key !== key) steady = { key, since: now };
    if (now - steady.since >= STEADY_MS) return true;
    win.setTimeout(() => scheduleScan(0), STEADY_MS - (now - steady.since) + 20);
    return false;
  }
  function channelPageText(ctx) {
    const handle = ctx.channel.handle;
    if (handle && !ctx.header.toLowerCase().includes(handle.toLowerCase())) return null;
    return steadyFor('c:' + chanId(ctx.channel) + ':' + ctx.description) ? ctx.description : null;
  }

  // Opt-in: read the description and hashtags of the video you opened, or the description of the channel page you opened.
  // Strong keywords add the channel to "AI channels (yours)"; softer ones put it on the review list.
  function scanPageText(ctx) {
    const watch = ctx.type === 'watch';
    const on = (watch && settings.scanWatchPage) || (ctx.type === 'channel' && settings.scanChannelPage);
    if (!on || !settings.enabled || !ctx.channel) return;
    const id = ctx.type + ':' + chanId(ctx.channel);
    if (!chanId(ctx.channel) || reviewDone.has(id)) return;
    if (channelInList(ctx.channel, settings.allowedChannels) || channelInList(ctx.channel, settings.blockedChannels) || inAiList(ctx.channel)) return;
    const info = watch ? playerVideo(ctx) : null;
    const description = watch ? info?.description : ctx.description && channelPageText(ctx);
    if (!description) return;
    reviewDone.add(id);
    const where = watch ? 'description' : 'channel page';
    const strong = compiled.matchText(description);
    if (strong) { actions.blockAiChannel(ctx.channel, `${where} had “${strong}”${watch ? ` (video: ${info.title})` : ''}`); return; }
    const weak = settings.possible && compiled.matchWeak ? compiled.matchWeak(description) : null;
    if (weak && !channelInList(ctx.channel, settings.reviewChannels) && settings.reviewChannels.length < REVIEW_MAX) actions.reviewChannel(ctx.channel, `${where} has “${weak}”`);
  }

  // ---- learned words (opt-in): counts only, sent to the background in small batches ----
  const learnSeen = new Set(); // video ids counted this session
  let learnDelta = {};
  let learnNames = {}, learnAc = 0, learnOc = 0;
  const learnChannels = new Set(); // channels whose name was counted this session
  let learnTimer = null;
  function learnFrom(meta, verdict) {
    if (!settings.enabled || !settings.learnWords || !storage.setsOp || !meta.title || !meta.videoId || learnSeen.has(meta.videoId)) return;
    // AI side: videos of channels you blocked as AI. Other side: videos nothing flagged. Videos hidden by a keyword are left out
    // (they would only teach the keyword back).
    const side = verdict.blocked ? (verdict.kind === 'channel' && verdict.ai ? 0 : -1) : verdict.kind === 'allowed' || verdict.listed ? -1 : 1; // Badge only lists teach nothing either way
    if (side < 0) return;
    learnSeen.add(meta.videoId);
    if (learnSeen.size > 5000) learnSeen.clear();
    const cid = meta.channel && chanId(meta.channel);
    if (cid && !learnChannels.has(cid)) {
      learnChannels.add(cid);
      if (learnChannels.size > 5000) learnChannels.clear();
      if (side === 0) learnAc++; else learnOc++;
      for (const w of nameWords(meta.channel)) (learnNames[w] ||= [0, 0])[side]++;
    }
    for (const p of phrases(meta.title)) (learnDelta[p] ||= [0, 0])[side]++;
    if (!learnTimer) learnTimer = win.setTimeout(flushLearn, 45000);
  }
  // Keyword hit counters: which keyword hid a video (or gave it a "Possibly AI" badge), counted once per video and phrase
  // while the page is open; sent to be saved every 45 s, like the learned words.
  let hitDelta = {}, hitTimer = null;
  const hitSeen = new Set();
  function countHit(meta, verdict) {
    if (!verdict.hit || !settings.enabled || !storage.setsOp || !meta.videoId) return;
    const phrase = String(verdict.hit).toLowerCase().slice(0, 80);
    const key = meta.videoId + '|' + phrase;
    if (hitSeen.has(key)) return;
    hitSeen.add(key);
    if (hitSeen.size > 5000) hitSeen.clear();
    (hitDelta[phrase] ||= [0, 0])[verdict.blocked ? 0 : 1]++;
    if (!hitTimer) hitTimer = win.setTimeout(flushHits, 45000);
  }
  function flushHits() {
    hitTimer = null;
    const delta = hitDelta;
    hitDelta = {};
    if (!Object.keys(delta).length) return;
    Promise.resolve(storage.setsOp({ op: 'hitsAdd', delta })).catch(() => {});
  }
  function flushLearn() {
    learnTimer = null;
    const delta = learnDelta, names = learnNames, ac = learnAc, oc = learnOc;
    learnDelta = {}; learnNames = {}; learnAc = 0; learnOc = 0;
    if (!Object.keys(delta).length && !ac && !oc) return;
    Promise.resolve(storage.setsOp({ op: 'learnAdd', delta, names, ac, oc })).catch(() => {});
  }
  win.addEventListener?.('pagehide', () => { if (learnTimer) { win.clearTimeout(learnTimer); flushLearn(); } if (hitTimer) { win.clearTimeout(hitTimer); flushHits(); } });

  function processCard(card, pageChannel) {
    const meta = extractCard(card, pageChannel);
    const ch = meta.channel;
    const sig = [version, meta.title, meta.description, meta.videoId, ch?.handle, ch?.id, ch?.name].join(
      '\u0001',
    );

    const prev = cardState.get(card);
    const target = hideTarget(card);
    if (prev && prev.sig === sig && prev.target === target) {
      if (prev.counted) blockedCards.set(card, { key: prev.key, plain: prev.plain });
      else blockedCards.delete(card);
      return;
    }
    if (prev) clearCard(card, prev.target);
    clearCard(card, target);

    let verdict = { blocked: false };
    if (meta.title || ch) verdict = evaluate(meta, compiled);
    if (verdict.blocked && meta.videoId && revealed.has(meta.videoId)) verdict = { blocked: false };

    // What we count in the home strip: the video ID (so duplicates count once), else the title, else the card itself
    // (cards hidden only for their channel can have neither). Videos hidden only because of the plain Block button
    // are counted apart from AI videos ("N from blocked channels").
    const key = meta.videoId || meta.title || card;
    const plain = verdict.blocked && verdict.kind === 'channel' && !verdict.ai;
    const counted = verdict.blocked;
    if (counted) blockedCards.set(card, { key, plain });
    if (verdict.blocked) {
      target.setAttribute(ATTR, settings.mode);
      if (settings.mode === 'blur') target.append(buildOverlay(meta, verdict));
    }
    if (!counted) blockedCards.delete(card);
    learnFrom(meta, verdict);
    countHit(meta, verdict);
    if (!verdict.blocked && verdict.kind === 'possible' && ch) {
      addPossibleBadge(card, ch, verdict);
      noteWeak(ch, verdict, meta.videoId, meta.title);
    }
    // The Block channel button is only created when the pointer reaches the card (see 'mouseover' below), not for
    // every card on the page.
    if (!verdict.blocked && settings.hoverBlock && ch && !cardInList(ch, settings.allowedChannels)) hoverChannel.set(card, ch);
    else hoverChannel.delete(card);
    cardState.set(card, { sig, target, blocked: verdict.blocked, counted, plain, key });
  }

  // ---- page bar (watch & channel pages) ------------------------------------

  function removeBar() {
    doc.getElementById(BAR_ID)?.remove();
    barKey = '';
  }

  function renderBar(ctx) {
    if ((!settings.enabled && !settings.hoverBlock) || !settings.showPageBar || !ctx.channel || !ctx.anchor) {
      removeBar();
      return;
    }
    const channel = ctx.channel;
    const name = channel.name || channel.handle || 'this channel';
    const blocked = (settings.blockedEnabled && channelInList(channel, settings.blockedChannels)) || (settings.enabled && inAiList(channel));
    const allowed = channelInList(channel, settings.allowedChannels);
    const verdict =
      ctx.type === 'watch' && !blocked && !allowed
        ? evaluate({ title: ctx.title, channel, description: ctx.description, newestUploadDate: ctx.newestUploadDate }, compiled)
        : { blocked: false };

    const inline = ctx.placement === 'append';
    let tone = 'neutral';
    let message = name;
    const buttons = [];
    const btn = (label, fn, primary = false) =>
      h(doc, 'button', { type: 'button', class: primary ? 'aif-primary' : '', onclick: guard(fn) }, label);
    // Blocking hides every video from the channel, so it takes two clicks: the first turns the
    // button into "Click again to block", which resets after a few seconds.
    const blockBtn = (label, primary = false, asAi = false) => {
      // The armed state lives outside the button, so it survives the bar being redrawn (e.g. when a setting
      // changes in another tab between the two clicks).
      const armKey = channel.handle || channel.id || channel.name;
      const isArmed = () => armed.key === armKey && armed.until > Date.now();
      const b = h(doc, 'button', { type: 'button', class: primary ? 'aif-primary' : '' }, label);
      const showArmed = () => {
        b.textContent = 'Click again to block';
        b.classList.add('aif-confirm');
        win.clearTimeout(armed.timer);
        armed.timer = win.setTimeout(() => {
          armed.key = null;
          b.textContent = label;
          b.classList.remove('aif-confirm');
        }, Math.max(0, armed.until - Date.now()));
      };
      if (isArmed()) showArmed();
      b.addEventListener(
        'click',
        guard(() => {
          if (isArmed()) {
            armed.key = null;
            win.clearTimeout(armed.timer);
            if (asAi) userActions.blockAiChannel(channel, 'you: AI Filter bar button'); else userActions.blockChannel(channel);
            return;
          }
          armed.key = armKey;
          armed.until = Date.now() + 4000;
          showArmed();
        }),
      );
      return b;
    };

    if (blocked) {
      tone = 'blocked';
      message = `${name} is on your block list — its videos are hidden everywhere.`;
      buttons.push(btn(inline ? 'Unblock' : 'Unblock channel', () => userActions.unblockChannel(channel)));
    } else if (allowed) {
      tone = 'allowed';
      message = `${name} is always allowed.`;
      buttons.push(btn(inline ? 'Remove' : 'Remove from allow list', () => userActions.unallowChannel(channel)));
    } else if (ctx.disclosed && settings.detectDisclosure) {
      tone = 'warn';
      message = 'The creator labeled this video as altered or synthetic content.';
      buttons.push(blockBtn(`Block ${name}`, true, true));
      buttons.push(btn('Always allow', () => userActions.allowChannel(channel)));
    } else if (verdict.blocked) {
      tone = 'warn';
      message = `Looks AI-generated (${verdict.reason}).`;
      buttons.push(blockBtn(`Block ${name}`, true, true));
      buttons.push(btn('Always allow', () => userActions.allowChannel(channel)));
    } else {
      buttons.push(blockBtn(settings.enabled ? (inline ? 'Block as AI' : `Block ${name} as AI`) : (inline ? 'Block' : `Block ${name}`), false, settings.enabled));
    }

    if (inline) {
      // Compact version for the channel header row.
      if (blocked) message = 'Blocked';
      else if (allowed) message = 'Always allowed';
      else message = '';
    }
    const key = [version, ctx.type, ctx.placement, tone, message, name].join('|');
    const existing = doc.getElementById(BAR_ID);
    const inPlace =
      !!existing &&
      (ctx.placement === 'append'
        ? existing.parentElement === ctx.anchor
        : ctx.placement === 'after'
          ? existing.previousElementSibling === ctx.anchor
          : existing.nextElementSibling === ctx.anchor);
    if (key === barKey && inPlace) return;

    const bar = h(
      doc,
      'div',
      { id: BAR_ID, class: `aif-tone-${tone}${inline ? ' aif-inline' : ''}` },
      h(doc, 'span', { class: 'aif-bar-badge' }, 'AI Filter'),
      ...(message ? [h(doc, 'span', { class: 'aif-bar-message' }, message)] : []),
      h(doc, 'span', { class: 'aif-bar-actions' }, ...buttons),
    );
    existing?.remove();
    if (ctx.placement === 'append') ctx.anchor.append(bar);
    else if (ctx.placement === 'after') ctx.anchor.after(bar);
    else ctx.anchor.before(bar);
    barKey = key;
  }

  function handlePage() {
    const ctx = getPageContext(doc, win.location);
    if (
      ctx.type === 'watch' &&
      ctx.disclosed &&
      settings.enabled &&
      settings.detectDisclosure &&
      settings.autoBlockDisclosed &&
      ctx.channel &&
      !channelInList(ctx.channel, settings.allowedChannels) &&
      !channelInList(ctx.channel, settings.blockedChannels) &&
      !inAiList(ctx.channel) &&
      ctx.labeled &&
      !autoBlocked.has(ctx.videoId)
    ) {
      // the label is only on the page, so also wait for it to stay put once the player agrees on the video
      const info = playerVideo(ctx);
      if (info && steadyFor('l:' + ctx.videoId)) {
        autoBlocked.add(ctx.videoId);
        actions.blockAiChannel(ctx.channel, `YouTube “altered or synthetic” label (video: ${info.title})`);
      }
    }
    scanPageText(ctx);
    renderBar(ctx);
    return ctx;
  }

  // ---- scanning ------------------------------------------------------------

  function scan() {
    timer = null;
    if (!settings || !doc.documentElement) return;
    const ctx = handlePage();
    const pageChannel = ctx.type === 'channel' ? ctx.channel : null;
    const cards = fullScan ? doc.querySelectorAll(CARD_SELECTOR) : Array.from(dirtyCards);
    if (fullScan) blockedCards.clear();
    fullScan = false;
    dirtyCards.clear();
    for (const card of cards) {
      if (!card.isConnected || isNestedCard(card)) continue;
      processCard(card, pageChannel);
    }
    renderHomeBar(ctx);
  }

  // ---- home page strip -------------------------------------------------------
  // A slim strip between the topic chips and the videos: how many videos were hidden,
  // Hide/Blur, and Pause/Resume.

  let homeKey = '';
  // How many different videos are hidden right now (cards YouTube has removed no longer count).
  // `root`: only cards inside it count (the page being shown; YouTube can keep older, out-of-view feeds in the document).
  // Returns { ai, plain }: AI videos, and videos hidden only because you blocked their channel.
  function hiddenCount(root = null) {
    const ai = new Set(), plain = new Set();
    for (const [card, { key, plain: isPlain }] of blockedCards) {
      if (!card.isConnected) { blockedCards.delete(card); continue; }
      if (root && !root.contains(card)) continue;
      (isPlain ? plain : ai).add(key);
    }
    return { ai: ai.size, plain: plain.size };
  }
  function renderHomeBar(ctx) {
    const existing = doc.getElementById(HOME_BAR_ID);
    if (ctx.type !== 'home' || !settings.showHomeBar || !ctx.anchor) {
      existing?.remove();
      homeKey = '';
      return;
    }
    const { ai: n, plain: p } = hiddenCount(ctx.anchor?.closest?.('ytd-browse') || null);
    const key = [version, settings.enabled, settings.mode, n, p].join('|');
    const inPlace =
      !!existing &&
      (ctx.placement === 'after'
        ? existing.previousElementSibling === ctx.anchor
        : existing.nextElementSibling === ctx.anchor);
    if (key === homeKey && inPlace) return;

    const btn = (label, fn, cls = '') =>
      h(doc, 'button', { type: 'button', class: cls, onclick: guard(fn) }, label);
    const setMode = (mode) => update({ op: 'patch', patch: { mode } });
    const setEnabled = (enabled) => update({ op: 'patch', patch: { enabled } });

    const did = settings.mode === 'blur' ? 'blurred' : 'hidden';
    const aiText = n === 0 ? 'No AI videos found on this page' : `${n} AI ${n === 1 ? 'video' : 'videos'} ${did}`;
    const blockedText = p ? ` · ${p} from blocked ${p === 1 ? 'channel' : 'channels'} ${did}` : '';
    const status = settings.enabled ? aiText + blockedText : 'AI filter paused' + (p ? ` · ${p} from blocked ${p === 1 ? 'channel' : 'channels'} hidden` : ': showing everything');

    const bar = h(
      doc,
      'div',
      { id: HOME_BAR_ID, class: settings.enabled ? '' : 'aif-paused' },
      h(doc, 'span', { class: 'aif-bar-badge' }, 'AI Filter'),
      h(doc, 'span', { class: 'aif-bar-message' }, status),
      h(
        doc,
        'span',
        { class: 'aif-bar-actions' },
        settings.enabled
          ? h(
              doc,
              'span',
              { class: 'aif-seg', role: 'group', 'aria-label': 'When a video matches' },
              btn('Hide', () => setMode('hide'), settings.mode === 'hide' ? 'aif-on' : ''),
              btn('Blur', () => setMode('blur'), settings.mode === 'blur' ? 'aif-on' : ''),
            )
          : null,
        settings.enabled ? btn('Pause', () => setEnabled(false)) : btn('Resume', () => setEnabled(true), 'aif-primary'),
      ),
    );
    existing?.remove();
    if (ctx.placement === 'after') ctx.anchor.after(bar);
    else ctx.anchor.before(bar);
    homeKey = key;
  }

  function scheduleScan(delay = debounceMs, full = false) {
    if (full) fullScan = true;
    if (timer) {
      if (delay > 0) return;
      win.clearTimeout(timer);
    }
    timer = win.setTimeout(scan, delay);
  }

  function start() {
    // Ignore changes inside the video player (its time counter changes every second) and in our own bars;
    // nothing there affects which videos should be hidden.
    const ignorable = (node) => {
      const el = node.nodeType === 1 ? node : node.parentElement;
      if (!el?.closest) return false;
      if (el.closest('.ytp-endscreen-content, [class*="videowall-still"]')) return false; // end-screen suggestions
      return !!el.closest('.html5-video-player, #' + BAR_ID + ', #' + HOME_BAR_ID);
    };
    const addsCard = (m) => { if (m.type !== 'childList') return false; for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches(CARD_SELECTOR) || (n.firstElementChild && n.querySelector(CARD_SELECTOR)))) return true; return false; };
    // The outermost card an element belongs to (cards can be nested inside other cards).
    const cardOf = (node) => {
      let el = node && (node.nodeType === 1 ? node : node.parentElement);
      let card = el?.closest?.(CARD_SELECTOR) || null;
      while (card && card.parentElement) {
        const outer = card.parentElement.closest(CARD_SELECTOR);
        if (!outer) break;
        card = outer;
      }
      return card;
    };
    observer = new win.MutationObserver((mutations) => {
      let relevant = false;
      for (const m of mutations) {
        if (ignorable(m.target) && !addsCard(m)) continue; // the end screen's video grid is built inside the player
        relevant = true;
        // Only cards that were added or changed need checking again.
        const own = cardOf(m.target);
        if (own) dirtyCards.add(own);
        if (m.type === 'childList') {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.matches(CARD_SELECTOR)) dirtyCards.add(cardOf(n) || n);
            else if (n.firstElementChild) for (const c of n.querySelectorAll(CARD_SELECTOR)) dirtyCards.add(c);
          }
        }
      }
      if (relevant) scheduleScan();
    });
    observer.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'hidden', 'title'],
      characterData: true,
    });
    doc.addEventListener('yt-navigate-finish', () => scheduleScan(0, true));
    scheduleScan(0, true);
  }

  return {
    async init() {
      applySettings(await storage.load());
      storage.subscribe((next) => applySettings(next));
      if (storage.loadSets) {
        try { matcher = makeMatcher(await storage.loadSets()); } catch {}
        storage.subscribeSets?.(() => reloadSets());
        if (matcher) { version++; barKey = ''; }
      }
      start();
    },
    stop() {
      observer?.disconnect();
      if (timer) win.clearTimeout(timer);
      if (learnTimer) { win.clearTimeout(learnTimer); learnTimer = null; }
      if (hitTimer) { win.clearTimeout(hitTimer); hitTimer = null; }
      if (askTimer) { win.clearTimeout(askTimer); askTimer = 0; }
    },
    scanNow: scan,
    getStats() {
      return { enabled: !!settings?.enabled, hiddenOnPage: hiddenCount().ai, mode: settings?.mode };
    },
    getPageChannel() {
      return getPageContext(doc, win.location).channel || null;
    },
    actions,
  };
}
