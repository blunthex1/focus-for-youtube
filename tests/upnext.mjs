// Up next autoplay: forced to the chosen state, and no longer forced once the setting is switched back to "YouTube default".
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const out = await build({ entryPoints: [new URL('../src/page/player.js', import.meta.url).pathname], bundle: true, format: 'iife', globalName: 'P', write: false });
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
await pg.setContent(`<html><body><div id="movie_player"></div><button class="ytp-autonav-toggle-button" aria-checked="true"></button><script>
document.querySelector('.ytp-autonav-toggle-button').onclick=function(){window.clicks=(window.clicks||0)+1;this.setAttribute('aria-checked',String(this.getAttribute('aria-checked')!=='true'))}</script></body></html>`);
await pg.addScriptTag({ content: out.outputFiles[0].text });
const state = () => pg.evaluate(() => document.querySelector('.ytp-autonav-toggle-button').getAttribute('aria-checked'));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, x); };
await pg.evaluate(() => P.upNextAutoplay({ up_next_autoplay: false })); await pg.waitForTimeout(900);
check('switched off when the setting says off', (await state()) === 'false');
await pg.evaluate(() => P.upNextAutoplay({ up_next_autoplay: null }));
await pg.evaluate(() => document.querySelector('.ytp-autonav-toggle-button').click()); // you turn it on yourself
await pg.waitForTimeout(1500);
check('left alone after the setting is back to default', (await state()) === 'true', 'state ' + await state());
await pg.evaluate(() => P.upNextAutoplay({ up_next_autoplay: true })); await pg.waitForTimeout(900);
check('forced on again when the setting says on', (await state()) === 'true');
await b.close(); process.exit(bad ? 1 : 0);
