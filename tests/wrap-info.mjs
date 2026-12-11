import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const css = readFileSync('/home/claude/newext/src/styles/features.css', 'utf8');
const row = `<div class="yt-content-metadata-view-model-wiz__metadata-row" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:150px"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block">Max Velocity - Severe Weather Center</span><span> 755K views 10 hours ago</span></div>`;
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
for (const on of [false, true]) {
  await pg.setContent(`<html ${on ? "it-wrap-video-info='true'" : ''}><head><style>${css}</style></head><body>${row}</body></html>`);
  const h = await pg.evaluate(() => { const r = document.querySelector('.yt-content-metadata-view-model-wiz__metadata-row'); return [r.scrollWidth > r.clientWidth, r.getBoundingClientRect().height]; });
  console.log(on ? 'wrap ON ' : 'wrap OFF', 'text cut off:', h[0], 'row height', h[1]);
}
await b.close();
