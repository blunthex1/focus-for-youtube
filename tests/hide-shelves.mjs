import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const EXT = new URL('../dist', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext('/tmp/shelf' + Date.now(), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await new Promise((r) => setTimeout(r, 600));
const HOME = `<html><body><ytd-app><ytd-rich-grid-renderer id="g">
<ytd-rich-section-renderer id="explore"><div id="content"><ytd-chips-shelf-with-video-shelf-renderer>Explore more topics</ytd-chips-shelf-with-video-shelf-renderer></div></ytd-rich-section-renderer>
<ytd-rich-section-renderer id="movies"><div id="content"><ytd-rich-shelf-renderer><div id="rich-shelf-header-container"></div>posters</ytd-rich-shelf-renderer></div></ytd-rich-section-renderer>
<ytd-rich-section-renderer id="news"><div id="content"><ytd-rich-shelf-renderer><div id="rich-shelf-header-container"></div>stories</ytd-rich-shelf-renderer></div></ytd-rich-section-renderer>
<ytd-rich-section-renderer id="other"><div id="content"><ytd-rich-shelf-renderer><div id="rich-shelf-header-container">Latest posts</div>other shelf</ytd-rich-shelf-renderer></div></ytd-rich-section-renderer>
</ytd-rich-grid-renderer></ytd-app><script>setTimeout(()=>{document.querySelector('#movies #rich-shelf-header-container').textContent='Free Primetime movies by YouTube Movies & TV';},1200);setTimeout(()=>{document.querySelector('#news #rich-shelf-header-container').textContent='Top news';},1600)</script></body></html>`;
await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: HOME }));
const vis = (p, id) => p.evaluate((i) => { const e = document.getElementById(i); const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.height > 0; }, id);
for (const [label, set] of [['both off', {}], ['explore only', { hide_explore_topics: true }], ['both on', { hide_explore_topics: true, hide_free_movies: true }], ['news only', { hide_top_news: true }], ['all on', { hide_explore_topics: true, hide_free_movies: true, hide_top_news: true }]]) {
  await sw.evaluate((s) => chrome.storage.local.clear().then(() => chrome.storage.local.set(s)), set);
  const p = await ctx.newPage(); await p.goto('https://www.youtube.com/'); await p.waitForTimeout(3500);
  console.log(label.padEnd(13), '| explore', await vis(p, 'explore'), '| free movies', await vis(p, 'movies'), '| news', await vis(p, 'news'), '| other shelf', await vis(p, 'other'));
  await p.close();
}
await ctx.close();
