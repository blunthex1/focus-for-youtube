// Autoplay off: when the video ends and the next-video countdown shows, Focus presses Cancel; the log gets lines; nothing is done when the setting is not "off".
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const out = await build({ entryPoints: [new URL('../src/page/player.js', import.meta.url).pathname], bundle: true, format: 'iife', globalName: 'P', write: false });
const b = await chromium.launch({ channel: 'chromium' });
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, x); };
for (const want of [false, true]) {
  const pg = await b.newPage();
  await pg.setContent(`<html><body><div id="movie_player"><video id="v" style="width:100px;height:60px"></video></div><button class="ytp-autonav-toggle-button" aria-checked="${want ? 'false' : 'true'}" onclick="this.setAttribute('aria-checked',String(this.getAttribute('aria-checked')!=='true'))"></button><div id="cd" style="display:none"><button class="ytp-autonav-endscreen-upnext-cancel-button" onclick="window.cancelled=(window.cancelled||0)+1">Cancel</button></div></body></html>`);
  await pg.addScriptTag({ content: out.outputFiles[0].text });
  await pg.evaluate(() => { window.logs = []; document.addEventListener('it-autolog', (e) => window.logs.push(e.detail)); });
  await pg.evaluate((w) => P.upNextAutoplay({ up_next_autoplay: w }), want); await pg.waitForTimeout(700);
  await pg.evaluate(() => { const v = document.getElementById('v'); Object.defineProperty(v, 'duration', { value: 100 }); Object.defineProperty(v, 'currentTime', { value: 85 }); v.dispatchEvent(new Event('timeupdate', { bubbles: true })); });
  await pg.waitForTimeout(200);
  await pg.evaluate(() => { document.getElementById('cd').style.display = 'block'; document.getElementById('v').dispatchEvent(new Event('ended')); });
  await pg.waitForTimeout(1500);
  const r = await pg.evaluate(() => ({ cancelled: window.cancelled || 0, logs: window.logs, sw: document.querySelector('.ytp-autonav-toggle-button').getAttribute('aria-checked') }));
  if (!want) {
    check('countdown cancelled once', r.cancelled === 1, String(r.cancelled));
    check('switch off', r.sw === 'false');
    check('log has apply, last 20 seconds, end and cancel lines', ['setting applied', 'last 20 seconds', 'video ended', 'pressed Cancel'].every((t) => r.logs.some((l) => l.includes(t))), JSON.stringify(r.logs));
    check('log lines carry no address', !r.logs.some((l) => /https?:|watch\?/.test(l)));
  } else {
    check('autoplay on: countdown left alone', r.cancelled === 0 && r.sw === 'true');
  }
  await pg.close();
}
await b.close(); process.exit(bad ? 1 : 0);
