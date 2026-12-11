// AI Filter settings, for embedding inside the ImprovedTube popup menu (ai-filter/options.html?embed).
// When embedded, the page borrows ImprovedTube's current theme colors so it blends into the menu.
import { mountOptions } from './core/options/options.js';
import { chromeStorage } from './core/storage.js';

{ const v = new URLSearchParams(location.search).get('view'); document.documentElement.dataset.view = v === 'lists' || v === 'blocked' ? v : 'main'; }

if (new URLSearchParams(location.search).has('embed')) {
  const root = document.documentElement;
  root.classList.add('embed');
  // Same color-scheme as the menu, otherwise the browser paints an opaque backdrop behind the frame.
  root.style.colorScheme = 'light dark'; // match the settings page, which follows the system light/dark mode
  try {
    const p = parent.document;
    const cs = getComputedStyle(p.querySelector('.satus-base') || p.body);
    const v = (n) => cs.getPropertyValue(n).trim();
    const set = (name, value) => value && root.style.setProperty(name, value);
    set('--card', v('--satus-section-background'));
    set('--fg', v('--satus-section-foreground') || v('--satus-base-foreground'));
    set('--border', v('--satus-section-border'));
    set('--chip', v('--satus-text-field-background'));
    set('--accent', v('--satus-primary'));
    root.style.setProperty('--accent-fg', '#fff');
    root.style.setProperty('--muted', 'color-mix(in srgb, var(--fg) 62%, transparent)');
  } catch {
    // not inside the ImprovedTube menu; keep the page's own colors
  }
  // Tell the menu how tall the content is so it can size the frame (no inner scrollbar).
  const report = () => parent.postMessage({ type: 'aif:height', height: root.scrollHeight }, location.origin);
  new ResizeObserver(report).observe(document.body);
  addEventListener('load', report);
}

mountOptions(chromeStorage());
