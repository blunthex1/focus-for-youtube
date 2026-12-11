// Items YouTube doesn't offer for a video (here no Voice boost / Annotations): the menu is opened once, not four more times (each opening made the player controls pop up).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const out = await build({ entryPoints: ['/home/claude/newext/src/page/enhance.js'], bundle: true, format: 'iife', globalName: 'E', write: false });
const code = out.outputFiles[0].text;
const PAGE = `<html><body><div id="p" class="html5-video-player"><button class="ytp-settings-button" aria-expanded="false"></button><div class="ytp-popup ytp-settings-menu" style="display:none;height:50px"><div class="ytp-panel-menu">
 <div class="ytp-menuitem" role="menuitemcheckbox" aria-checked="true" id="sv"><div class="ytp-menuitem-label">Stable volume</div></div>

 <div class="ytp-menuitem" role="menuitemcheckbox" aria-checked="true" id="am"><div class="ytp-menuitem-label">Ambient mode</div></div>
</div></div></div><script>
const g=document.querySelector('.ytp-settings-button'),m=document.querySelector('.ytp-settings-menu');
g.onclick=()=>{m.style.display=m.style.display==='block'?'none':'block';window.opens=(window.opens||0)+1};
window.presses={};for(const id of ['sv','am'])document.getElementById(id).onclick=function(){window.presses[id]=(window.presses[id]||0)+1;const t=this,v=String(this.getAttribute('aria-checked')!=='true');setTimeout(()=>t.setAttribute('aria-checked',v),window.LAG||0)};
</script></body></html>`;
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
await pg.setContent(PAGE); await pg.evaluate(()=>{0}).catch(()=>{}); await pg.evaluate((l)=>{window.LAG=l},Number(process.env.LAG||0)); await pg.addScriptTag({ content: code });
await pg.evaluate(() => E.enhancements(document.getElementById('p'), { stable_volume: 'off', voice_boost: 'on', ambient_lighting: false, player_hide_annotations: true }));
await pg.waitForTimeout(Number(process.env.WAIT||15000));
const r0 = await pg.evaluate(() => window.opens);
console.log(r0 <= 2 ? 'PASS' : 'FAIL', 'items YouTube does not offer: the menu is opened once (open + close = 2 gear clicks), not retried:', r0);
const r = await pg.evaluate(() => [document.getElementById('sv').getAttribute('aria-checked'), document.getElementById('vb')?.getAttribute('aria-checked'), document.getElementById('am').getAttribute('aria-checked'), document.getElementById('an')?.getAttribute('aria-checked'), document.querySelector('.ytp-settings-menu').style.display, document.documentElement.hasAttribute('it-menu-probe'), window.opens, JSON.stringify(window.presses)]);
console.log('stable (want false), voice (want true), ambient (false), annotations (false), menu display (want none), probe off (want false), opens', r);
await pg.evaluate(() => E.enhancements(document.getElementById('p'), { stable_volume: 'off', voice_boost: 'on' })); await pg.waitForTimeout(Number(process.env.WAIT||15000));
console.log('second call does nothing, opens still', await pg.evaluate(() => window.opens));
await b.close();
