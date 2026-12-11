// Fit to window without theater mode: the player spans the window, the side list sits under it beside the info; theater untouched.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const css = ['ported.css', 'features.css'].map((f) => fs.readFileSync(new URL('../src/styles/' + f, import.meta.url), 'utf8')).join('\n');
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage({ viewport: { width: 1600, height: 900 } });
const body = `<ytd-app><ytd-watch-flexy default-layout><div id="columns" style="display:flex;padding:0 24px;max-width:1280px;margin:0 auto"><div id="primary" style="width:900px"><div id="primary-inner"><div id="player"><div id="player-container-outer" style="max-width:854px"><div id="player-container-inner" style="padding-top:56.25%;position:relative"><div id="player-container" style="position:absolute;inset:0"><ytd-player style="display:block"><div id="container"><div id="movie_player" style="width:854px;height:480px"><div class="html5-video-container"><video style="width:854px;height:480px"></video></div></div></div></ytd-player></div></div></div></div><div id="below" style="height:300px">info</div></div></div><div id="secondary" style="width:400px;height:700px">side list</div></div></ytd-watch-flexy></ytd-app>`;
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
for (const [label, attrs, flexy] of [['off', '', ''], ['on', "it-fit-without-theater='true'", ''], ['on, theater', "it-fit-without-theater='true'", ' theater full-bleed-player']]) {
  await pg.setContent(`<html data-page-type="video" it-player-size="fit_to_window" ${attrs}><head><style>${css}</style></head><body style="margin:0">${body.replace('default-layout', 'default-layout' + flexy)}</body></html>`);
  const r = await pg.evaluate(() => { const g = (q) => { const x = document.querySelector(q).getBoundingClientRect(); return { l: Math.round(x.left), t: Math.round(x.top), w: Math.round(x.width), h: Math.round(x.height) }; }; return { outer: g('#player-container-outer'), video: g('video'), below: g('#below'), side: g('#secondary'), scrollW: document.documentElement.scrollWidth }; });
  if (label === 'off' || label === 'on, theater') check(label + ': layout untouched', r.outer.w === 854 && r.side.l > r.below.l + 800 - 1, JSON.stringify(r.outer));
  else {
    check('on: player spans the window', r.outer.l === 0 && r.outer.w === 1600 && r.outer.h === 900, JSON.stringify(r.outer));
    check('on: picture is 16:9 at window height', r.video.h === 900 && r.video.w === 1600, JSON.stringify(r.video));
    check('on: info under the player, side list beside it', r.below.t >= 900 && r.side.t >= 900 && r.side.l > r.below.l + r.below.w - 1, JSON.stringify({ below: r.below, side: r.side }));
    check('on: no sideways scroll', r.scrollW <= 1600, 'scrollWidth ' + r.scrollW);
  }
}
await pg.setContent(`<html it-disable-page-transition='true'><head><style>${css}</style></head></html>`);
check('transition rule parsed', await pg.evaluate(() => [...document.styleSheets[0].cssRules].some((r) => r.cssText.includes('view-transition-group'))));
await b.close(); process.exit(bad ? 1 : 0);
