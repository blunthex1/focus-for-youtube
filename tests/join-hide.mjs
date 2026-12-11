import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const css = fs.readFileSync('/home/claude/newext/src/styles/features.css', 'utf8') + fs.readFileSync('/home/claude/newext/src/styles/ported.css', 'utf8');
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
const body = `<yt-flexible-actions-view-model><button-view-model id="j1"><button aria-label="Join this channel"><div>Join</div></button></button-view-model><button-view-model id="s1"><button aria-label="Subscribe"><div>Subscribe</div></button></button-view-model></yt-flexible-actions-view-model>
<div id="below"><yt-button-view-model id="j2"><button-view-model><button aria-label="Join"><div>Join</div></button></button-view-model></yt-button-view-model></div><ytd-button-renderer id="sponsor-button">J</ytd-button-renderer>`;
for (const on of [true, false]) {
  await pg.setContent(`<html ${on ? "it-join='hidden'" : ''}><head><style>${css}</style></head><body>${body}</body></html>`);
  const v = async (s) => pg.isVisible(s);
  console.log(on ? 'join hidden:' : 'setting off:', 'channel Join', await v('#j1'), '| Subscribe', await v('#s1'), '| under-video Join', await v('#j2 button'), '| #sponsor-button', await v('#sponsor-button'));
}
await b.close();
