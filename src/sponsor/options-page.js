import { CATEGORIES, DEFAULT_SERVER, SETTINGS_KEY, normalizeServer, sanitizeSettings } from './core.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;

// Embedded inside the ImprovedTube menu: borrow its theme colours and report height (same as the AI Filter page).
if (new URLSearchParams(location.search).has('embed')) {
  root.classList.add('embed');
  root.style.colorScheme = 'light dark'; // match the settings page, which follows the system light/dark mode
  try {
    const cs = getComputedStyle(parent.document.querySelector('.satus-base') || parent.document.body);
    const v = (n) => cs.getPropertyValue(n).trim();
    const set = (name, value) => value && root.style.setProperty(name, value);
    set('--card', v('--satus-section-background'));
    set('--fg', v('--satus-section-foreground') || v('--satus-base-foreground'));
    set('--border', v('--satus-section-border'));
    set('--chip', v('--satus-text-field-background'));
    set('--accent', v('--satus-primary'));
    root.style.setProperty('--accent-fg', '#fff');
    root.style.setProperty('--muted', 'color-mix(in srgb, var(--fg) 62%, transparent)');
  } catch {}
  const report = () => parent.postMessage({ type: 'sps:height', height: root.scrollHeight }, location.origin);
  new ResizeObserver(report).observe(document.body);
  addEventListener('load', report);
}

let settings = sanitizeSettings(null);
let savedTimer = null;

async function save(patch) {
  settings = sanitizeSettings({ ...settings, ...patch });
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  $('saved').textContent = 'Saved';
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($('saved').textContent = ''), 1200);
}

function build() {
  const box = $('categories');
  for (const [id, c] of Object.entries(CATEGORIES)) {
    const row = document.createElement('div');
    row.className = 'cat';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = c.color;
    const text = document.createElement('span');
    text.className = 'cat-text';
    const strong = document.createElement('strong');
    strong.textContent = c.label;
    const small = document.createElement('small');
    small.textContent = c.help;
    text.append(strong, small);
    const sel = document.createElement('select');
    sel.id = 'cat-' + id;
    for (const [value, name] of id === 'poi_highlight'
      ? [['auto', 'Jump there automatically'], ['button', 'Show a Jump button'], ['off', 'Ignore']]
      : [['auto', 'Skip automatically'], ['button', 'Show a Skip button'], ['off', 'Ignore']]) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = name;
      sel.append(o);
    }
    sel.addEventListener('change', () => save({ categories: { ...settings.categories, [id]: sel.value } }));
    row.append(dot, text, sel);
    box.append(row);
  }
  for (const id of ['enabled', 'showMarkers', 'showNotice', 'seekBack']) {
    $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }));
  }
  $('server').addEventListener('change', (e) => {
    const raw = e.target.value.trim() || DEFAULT_SERVER;
    const norm = normalizeServer(raw);
    const bad = norm === DEFAULT_SERVER && raw.replace(/\/+$/, '') !== DEFAULT_SERVER;
    $('serverError').textContent = bad ? 'Needs to be a full https:// address. Using the default instead.' : '';
    save({ server: norm });
  });
}

function render() {
  for (const id of ['enabled', 'showMarkers', 'showNotice', 'seekBack']) $(id).checked = settings[id];
  for (const id of Object.keys(CATEGORIES)) $('cat-' + id).value = settings.categories[id];
  if (document.activeElement !== $('server')) $('server').value = settings.server;
}

build();
chrome.storage.local.get(SETTINGS_KEY).then((d) => {
  settings = sanitizeSettings(d?.[SETTINGS_KEY]);
  render();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[SETTINGS_KEY]) {
    settings = sanitizeSettings(changes[SETTINGS_KEY].newValue);
    render();
  }
});
