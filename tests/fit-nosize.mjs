import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const css = readFileSync('/home/claude/newext/dist/styles.css', 'utf8');
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
const page = (vars) => `<html data-page-type="video" it-player-size="fit_to_window" it-header-position="hidden_on_video_page" style="${vars}"><head><style>${css}</style></head><body><ytd-app><ytd-watch-flexy theater><div id="container" style="width:1200px"><div class="html5-video-container"><video id="v" style="width:10px;height:10px"></video></div></div></ytd-watch-flexy></ytd-app></body></html>`;
for (const [label, vars] of [['YouTube ratios set', '--ytd-watch-flexy-width-ratio:16;--ytd-watch-flexy-height-ratio:9'], ['ratios NOT set yet (the black-screen moment)', '']]) {
  await pg.setContent(page(vars));
  const r = await pg.evaluate(() => { const v = document.getElementById('v').getBoundingClientRect(); return [Math.round(v.width), Math.round(v.height)]; });
  console.log(label, '-> video', r.join('x'));
}
await b.close();
