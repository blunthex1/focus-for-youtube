import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const css = fs.readFileSync('/home/claude/newext/src/styles/features.css', 'utf8');
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
const body = `<ytd-masthead><div id="buttons"><ytd-button-renderer id="top"><a href="https://accounts.google.com/ServiceLogin?x=1">Sign in</a></ytd-button-renderer><ytd-button-renderer id="more"><a href="/x">other</a></ytd-button-renderer></div></ytd-masthead>
<ytd-guide-section-renderer id="sec"><ytd-guide-signin-promo-renderer id="promo">Sign in to like videos</ytd-guide-signin-promo-renderer></ytd-guide-section-renderer><ytd-guide-section-renderer id="other">Home</ytd-guide-section-renderer>`;
for (const on of [false, true]) {
  await pg.setContent(`<html ${on ? "it-hide-sign-in='true'" : ''}><head><style>${css}</style></head><body>${body}</body></html>`);
  const v = (s) => pg.evaluate((i) => { const e = document.getElementById(i); return getComputedStyle(e).display !== 'none'; }, s);
  console.log(on ? 'on ' : 'off', '| top Sign in', await v('top'), '| other button', await v('more'), '| left promo', await v('promo'), '| its section', await v('sec'), '| other section', await v('other'));
}
await b.close();
