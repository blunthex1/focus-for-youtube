(() => {
  // src/sponsor/core.js
  var SETTINGS_KEY = "sponsorSkipSettings";
  var DEFAULT_SERVER = "https://sponsor.ajay.app";
  var CATEGORIES = {
    sponsor: { label: "Sponsor", color: "#00d400", help: "Paid promotions and ad reads." },
    selfpromo: { label: "Self-promotion", color: "#ffff00", help: "Merch, Patreon, their other channels." },
    interaction: { label: "Interaction reminder", color: "#cc00ff", help: '"Like and subscribe" reminders.' },
    intro: { label: "Intro", color: "#00ffff", help: "Intro animations with no real content." },
    outro: { label: "Endcards / credits", color: "#0202ed", help: "End screens and credits." },
    preview: { label: "Preview / recap", color: "#008fd6", help: "Clips of what is coming up or a recap." },
    filler: { label: "Filler tangent", color: "#7300ff", help: "Off-topic tangents and jokes. Strict: off by default." },
    music_offtopic: { label: "Non-music part (music videos)", color: "#ff9900", help: "Talking parts in music videos." },
    poi_highlight: { label: "Highlight", color: "#ff1684", help: "The moment most people came for: a pink mark (SponsorBlock colour) on the progress bar, and a way to jump straight to it." }
  };
  var DEFAULT_SETTINGS = {
    enabled: true,
    categories: {
      sponsor: "auto",
      selfpromo: "auto",
      interaction: "auto",
      intro: "button",
      outro: "button",
      preview: "off",
      filler: "off",
      music_offtopic: "off",
      poi_highlight: "off"
    },
    showMarkers: true,
    // coloured segments on the progress bar
    showNotice: true,
    // "Skipped sponsor · Undo" message
    server: DEFAULT_SERVER
  };
  var ACTIONS = /* @__PURE__ */ new Set(["auto", "button", "off"]);
  function normalizeServer(value) {
    try {
      const u = new URL(String(value || "").trim());
      if (u.protocol !== "https:" || u.username || u.password) return DEFAULT_SERVER;
      return u.origin + u.pathname.replace(/\/+$/, "");
    } catch {
      return DEFAULT_SERVER;
    }
  }
  function sanitizeSettings(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const d = DEFAULT_SETTINGS;
    const bool = (v, def) => typeof v === "boolean" ? v : def;
    const categories = {};
    for (const id of Object.keys(CATEGORIES)) {
      const v = r.categories?.[id];
      categories[id] = ACTIONS.has(v) ? v : d.categories[id];
    }
    return {
      enabled: bool(r.enabled, d.enabled),
      categories,
      showMarkers: bool(r.showMarkers, d.showMarkers),
      showNotice: bool(r.showNotice, d.showNotice),
      server: normalizeServer(r.server ?? d.server)
    };
  }
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  function lookupUrl(server, prefix, settings2) {
    const cats = Object.keys(CATEGORIES).filter((c) => settings2.categories[c] !== "off");
    const qs = new URLSearchParams({
      categories: JSON.stringify(cats),
      actionTypes: JSON.stringify(["skip", "mute", "poi"]),
      service: "YouTube"
    });
    return `${normalizeServer(server)}/api/skipSegments/${prefix}?${qs}`;
  }
  function pickSegments(data, videoId2, settings2) {
    if (!Array.isArray(data)) return [];
    const entry = data.find((e) => e && e.videoID === videoId2);
    const out = [];
    for (const s of entry?.segments || []) {
      if (!s || !Array.isArray(s.segment) || s.segment.length !== 2) continue;
      const [start, end] = s.segment.map(Number);
      const poi = s.actionType === "poi" && s.category === "poi_highlight";
      if (!Number.isFinite(start) || !Number.isFinite(end) || !poi && end - start < 0.5 || start < 0) continue;
      const action = settings2.categories[s.category];
      if (!action || action === "off") continue;
      if (s.actionType !== "skip" && s.actionType !== "mute" && !poi) continue;
      out.push({
        id: String(s.UUID || `${s.category}:${start}`),
        start,
        end,
        category: s.category,
        actionType: s.actionType,
        action,
        videoDuration: Number(s.videoDuration) || 0
      });
    }
    return out.sort((a, b) => a.start - b.start);
  }
  function segmentsFitVideo(segments2, duration) {
    if (!duration || !Number.isFinite(duration)) return segments2;
    return segments2.filter((s) => !s.videoDuration || Math.abs(s.videoDuration - duration) < 5);
  }
  function segmentAt(segments2, t) {
    for (const s of segments2) if (t >= s.start && t < s.end - 0.2) return s;
    return null;
  }

  // src/sponsor/content.js
  var settings = sanitizeSettings(null);
  var videoId = null;
  var segments = [];
  var loadToken = 0;
  var undone = /* @__PURE__ */ new Set();
  var muted = { by: null };
  var cache = /* @__PURE__ */ new Map();
  var CACHE_OK = 60 * 6e4;
  var CACHE_FAIL = 2 * 6e4;
  chrome.storage.local.get(SETTINGS_KEY).then((d) => {
    settings = sanitizeSettings(d?.[SETTINGS_KEY]);
    reload(true);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[SETTINGS_KEY]) {
      settings = sanitizeSettings(changes[SETTINGS_KEY].newValue);
      reload(true);
    }
  });
  function currentVideoId() {
    if (location.pathname !== "/watch") return null;
    return new URLSearchParams(location.search).get("v");
  }
  function mainVideo() {
    return document.querySelector("#movie_player video.html5-main-video, video.html5-main-video");
  }
  function reload(force = false) {
    const id = currentVideoId();
    if (!force && id === videoId) return;
    videoId = id;
    segments = [];
    undone.clear();
    poiDone.clear();
    handledMute = null;
    restoreMute();
    hideButton();
    document.querySelectorAll(".sps-poi-button").forEach((b) => b.remove());
    renderMarkers();
    if (id && settings.enabled) load(id);
  }
  document.addEventListener("yt-navigate-finish", () => reload());
  addEventListener("popstate", () => reload());
  async function load(id) {
    const token = ++loadToken;
    let prefix;
    try {
      prefix = (await sha256Hex(id)).slice(0, 4);
    } catch {
      return;
    }
    const url = lookupUrl(settings.server, prefix, settings);
    const key = url;
    let hit = cache.get(key);
    if (!hit || hit.expires < Date.now()) {
      let data = [];
      let ok = false;
      try {
        const res = await chrome.runtime.sendMessage({ type: "sps:lookup", url });
        if (res && res.ok) {
          data = res.data;
          ok = true;
        }
      } catch {
      }
      hit = { data, expires: Date.now() + (ok ? CACHE_OK : CACHE_FAIL) };
      cache.set(key, hit);
      if (cache.size > 40) cache.delete(cache.keys().next().value);
    }
    if (token !== loadToken || id !== videoId) return;
    segments = pickSegments(hit.data, id, settings);
    renderMarkers();
  }
  var lastShownButtonFor = null;
  var handledMute = null;
  function onTime(event) {
    if (!settings.enabled) return;
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || video !== mainVideo()) return;
    if (currentVideoId() !== videoId) reload();
    if (!segments.length) return;
    if (document.querySelector(".html5-video-player.ad-showing")) return;
    const usable = segmentsFitVideo(segments, video.duration);
    if (!markersDrawn()) renderMarkers();
    highlight(video, usable);
    const seg = segmentAt(usable, video.currentTime);
    if (!seg || muted.by !== seg?.id) restoreMute();
    if (!seg) {
      hideButton();
      return;
    }
    if (undone.has(seg.id)) {
      hideButton();
      return;
    }
    if (seg.action === "auto") {
      hideButton();
      act(video, seg, true);
    } else if (seg.action === "button" && lastShownButtonFor !== seg.id) {
      showButton(video, seg);
    }
  }
  document.addEventListener("timeupdate", onTime, true);
  document.addEventListener("seeked", onTime, true);
  var poiDone = /* @__PURE__ */ new Set();
  function highlight(video, usable) {
    const poi = usable.find((s) => s.actionType === "poi");
    if (!poi || poi.action === "off" || undone.has(poi.id)) {
      document.querySelectorAll(".sps-poi-button").forEach((b) => b.remove());
      return;
    }
    const near = video.currentTime >= poi.start - 3;
    if (near) {
      document.querySelectorAll(".sps-poi-button").forEach((b) => b.remove());
      return;
    }
    if (poi.action === "auto" && !poiDone.has(poi.id) && video.currentTime < Math.min(poi.start - 1, 10)) {
      poiDone.add(poi.id);
      video.currentTime = poi.start;
      if (settings.showNotice) notice("Jumped to the highlight", () => {
        undone.add(poi.id);
        video.currentTime = 0;
        hideNotice();
      });
    } else if (poi.action === "button" && !document.querySelector(".sps-poi-button")) {
      const p = player();
      if (!p) return;
      const b = el("button", "sps-skip-button sps-poi-button", "Jump to highlight \u23ED");
      b.type = "button";
      b.style.setProperty("--sps-color", CATEGORIES.poi_highlight.color);
      b.addEventListener("click", stop(() => {
        b.remove();
        video.currentTime = poi.start;
      }));
      p.append(b);
    }
  }
  function act(video, seg, automatic) {
    if (seg.actionType === "mute") {
      if (muted.by === seg.id || handledMute === seg.id) return;
      handledMute = seg.id;
      if (!video.muted) {
        video.muted = true;
        muted.by = seg.id;
      }
      if (automatic && settings.showNotice) notice(`Muted: ${label(seg)}`, () => unmuteUndo(video, seg));
      return;
    }
    const end = Math.min(seg.end, (video.duration || seg.end) - 0.05);
    video.currentTime = end;
    if (settings.showNotice) notice(`Skipped: ${label(seg)}`, () => undo(video, seg));
  }
  function undo(video, seg) {
    undone.add(seg.id);
    video.currentTime = seg.start;
    hideNotice();
  }
  function unmuteUndo(video, seg) {
    undone.add(seg.id);
    restoreMute(video);
    hideNotice();
  }
  function restoreMute(video = mainVideo()) {
    if (muted.by && video) video.muted = false;
    muted.by = null;
  }
  var label = (seg) => CATEGORIES[seg.category]?.label || seg.category;
  function player() {
    return document.getElementById("movie_player");
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function stop(fn) {
    return (e) => {
      e.preventDefault();
      e.stopPropagation();
      fn();
    };
  }
  function showButton(video, seg) {
    hideButton();
    const p = player();
    if (!p) return;
    lastShownButtonFor = seg.id;
    const b = el("button", "sps-skip-button", `Skip ${label(seg).toLowerCase()} \u23ED`);
    b.type = "button";
    b.style.setProperty("--sps-color", CATEGORIES[seg.category]?.color || "#fff");
    b.addEventListener("click", stop(() => {
      hideButton();
      act(video, seg, false);
    }));
    p.append(b);
  }
  function hideButton() {
    document.querySelectorAll(".sps-skip-button:not(.sps-poi-button)").forEach((b) => b.remove());
    lastShownButtonFor = null;
  }
  var noticeTimer = null;
  function notice(text, onUndo) {
    hideNotice();
    const p = player();
    if (!p) return;
    const n = el("div", "sps-notice");
    n.append(el("span", "sps-notice-text", text));
    const u = el("button", "sps-notice-undo", "Undo");
    u.type = "button";
    u.addEventListener("click", stop(onUndo));
    n.append(u);
    p.append(n);
    noticeTimer = setTimeout(hideNotice, 5e3);
  }
  function hideNotice() {
    clearTimeout(noticeTimer);
    document.querySelectorAll(".sps-notice").forEach((n) => n.remove());
  }
  function progressBar() {
    return document.querySelector("#movie_player .ytp-progress-bar");
  }
  function markersDrawn() {
    if (!settings.enabled || !settings.showMarkers || !segments.length) return true;
    const bar = progressBar();
    return !!bar && !!bar.querySelector(":scope > .sps-markers");
  }
  function renderMarkers() {
    document.querySelectorAll(".sps-markers").forEach((m) => m.remove());
    const bar = progressBar();
    const video = mainVideo();
    const duration = video?.duration;
    if (!bar || !settings.enabled || !settings.showMarkers || !segments.length || !duration || !isFinite(duration)) return;
    const box = el("div", "sps-markers");
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "sps-markers-svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("preserveAspectRatio", "none");
    for (const s of segmentsFitVideo(segments, duration)) {
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("class", "sps-marker");
      r.setAttribute("x", s.start / duration * 100 + "%");
      r.setAttribute("y", "0");
      r.setAttribute("width", Math.max(s.actionType === "poi" ? 0.45 : 0.3, (s.end - s.start) / duration * 100) + "%");
      r.setAttribute("height", "100%");
      r.setAttribute("fill", CATEGORIES[s.category]?.color || "#fff");
      const t = document.createElementNS(NS, "title");
      t.textContent = label(s);
      r.appendChild(t);
      svg.appendChild(r);
    }
    box.appendChild(svg);
    bar.append(box);
  }
  document.addEventListener("loadedmetadata", (e) => e.target === mainVideo() && renderMarkers(), true);
})();
