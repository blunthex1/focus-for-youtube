import { createFilter } from './core/engine.js';
import { chromeStorage } from './core/storage.js';

// AI Filter for the ImprovedTube personal build. Its settings live in the ImprovedTube menu
// (AI Filter tile), so there's no separate popup to talk to.
const filter = createFilter({ storage: chromeStorage() });

function boot() {
  filter.init();
}
if (document.documentElement) boot();
else document.addEventListener('DOMContentLoaded', boot, { once: true });
