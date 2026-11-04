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

  // src/sponsor/options-page.js
  var $ = (id) => document.getElementById(id);
  var root = document.documentElement;
  if (new URLSearchParams(location.search).has("embed")) {
    root.classList.add("embed");
    root.style.colorScheme = "light dark";
    try {
      const cs = getComputedStyle(parent.document.querySelector(".satus-base") || parent.document.body);
      const v = (n) => cs.getPropertyValue(n).trim();
      const set = (name, value) => value && root.style.setProperty(name, value);
      set("--card", v("--satus-section-background"));
      set("--fg", v("--satus-section-foreground") || v("--satus-base-foreground"));
      set("--border", v("--satus-section-border"));
      set("--chip", v("--satus-text-field-background"));
      set("--accent", v("--satus-primary"));
      root.style.setProperty("--accent-fg", "#fff");
      root.style.setProperty("--muted", "color-mix(in srgb, var(--fg) 62%, transparent)");
    } catch {
    }
    const report = () => parent.postMessage({ type: "sps:height", height: root.scrollHeight }, location.origin);
    new ResizeObserver(report).observe(document.body);
    addEventListener("load", report);
  }
  var settings = sanitizeSettings(null);
  var savedTimer = null;
  async function save(patch) {
    settings = sanitizeSettings({ ...settings, ...patch });
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    $("saved").textContent = "Saved";
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => $("saved").textContent = "", 1200);
  }
  function build() {
    const box = $("categories");
    for (const [id, c] of Object.entries(CATEGORIES)) {
      const row = document.createElement("div");
      row.className = "cat";
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = c.color;
      const text = document.createElement("span");
      text.className = "cat-text";
      const strong = document.createElement("strong");
      strong.textContent = c.label;
      const small = document.createElement("small");
      small.textContent = c.help;
      text.append(strong, small);
      const sel = document.createElement("select");
      sel.id = "cat-" + id;
      for (const [value, name] of id === "poi_highlight" ? [["auto", "Jump there automatically"], ["button", "Show a Jump button"], ["off", "Ignore"]] : [["auto", "Skip automatically"], ["button", "Show a Skip button"], ["off", "Ignore"]]) {
        const o = document.createElement("option");
        o.value = value;
        o.textContent = name;
        sel.append(o);
      }
      sel.addEventListener("change", () => save({ categories: { ...settings.categories, [id]: sel.value } }));
      row.append(dot, text, sel);
      box.append(row);
    }
    for (const id of ["enabled", "showMarkers", "showNotice"]) {
      $(id).addEventListener("change", (e) => save({ [id]: e.target.checked }));
    }
    $("server").addEventListener("change", (e) => {
      const raw = e.target.value.trim() || DEFAULT_SERVER;
      const norm = normalizeServer(raw);
      const bad = norm === DEFAULT_SERVER && raw.replace(/\/+$/, "") !== DEFAULT_SERVER;
      $("serverError").textContent = bad ? "Needs to be a full https:// address. Using the default instead." : "";
      save({ server: norm });
    });
  }
  function render() {
    for (const id of ["enabled", "showMarkers", "showNotice"]) $(id).checked = settings[id];
    for (const id of Object.keys(CATEGORIES)) $("cat-" + id).value = settings.categories[id];
    if (document.activeElement !== $("server")) $("server").value = settings.server;
  }
  build();
  chrome.storage.local.get(SETTINGS_KEY).then((d) => {
    settings = sanitizeSettings(d?.[SETTINGS_KEY]);
    render();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[SETTINGS_KEY]) {
      settings = sanitizeSettings(changes[SETTINGS_KEY].newValue);
      render();
    }
  });
})();
