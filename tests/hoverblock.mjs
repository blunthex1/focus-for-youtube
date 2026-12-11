import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const out = await build({ stdin: { contents: "import { createFilter } from '/home/claude/newext/src/aifilter/core/engine.js'; import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js'; window.start = (init) => { const f = createFilter({ storage: memoryStorage(init) }); f.init(); return f; };", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const css = (await import('node:fs')).readFileSync('/home/claude/newext/src/aifilter/core/filter.css', 'utf8');
const card = (id, h, n) => `<ytd-rich-item-renderer id="${id}" style="display:block;width:300px;height:120px"><a href="/watch?v=${id}">video ${id}</a><div><a href="/@${h}"><yt-avatar-shape style="display:block;width:36px;height:36px"></yt-avatar-shape></a></div><ytd-channel-name><a href="/@${h}">${n}</a></ytd-channel-name></ytd-rich-item-renderer>`;
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage();
await pg.setContent(`<html><head><style>${css}</style></head><body>${card('aaa', 'bad', 'Bad Channel')}${card('bbb', 'good', 'Good Channel')}<ytd-rich-item-renderer id="ccc" style="display:block;width:300px;height:120px"><yt-lockup-view-model><a href="/watch?v=ccc">v</a><div class="ytLockupMetadataViewModelAvatar" style="width:36px;height:36px"></div><div class="ytContentMetadataViewModelMetadataRow"><span class="ytContentMetadataViewModelMetadataText">Combat Debrief</span><span aria-hidden="true"> </span><span class="ytContentMetadataViewModelMetadataText">and War Debrief</span><span class="ytContentMetadataViewModelMetadataText">305K</span></div></yt-lockup-view-model></ytd-rich-item-renderer><ytd-compact-video-renderer id="ddd" style="display:block;width:300px;height:100px"><a href="#navigated" id="wrap" style="display:block"><span id="video-title">side video</span><ytd-channel-name><yt-formatted-string id="text">Side Channel</yt-formatted-string></ytd-channel-name></a></ytd-compact-video-renderer></body></html>`);
await pg.addScriptTag({ content: out.outputFiles[0].text });
await pg.evaluate(() => window.start({ enabled: false, hoverBlock: true }));
await pg.waitForTimeout(500);
await pg.hover('#aaa'); const vis1 = await pg.isVisible('#aaa .aif-hoverblock'); const badge = await pg.evaluate(() => !!document.querySelector('#aaa .aif-hoverblock-badge'));
const hid0 = await pg.isVisible('#bbb a');
await pg.click('#aaa .aif-hoverblock'); const label = await pg.evaluate(() => document.querySelector('#aaa .aif-hoverblock').classList.contains('aif-confirm') ? 'armed' : 'not armed');
await pg.click('#aaa .aif-confirm .aif-l2'); await pg.waitForTimeout(500);
const hidden = !(await pg.isVisible('#aaa')), other = await pg.isVisible('#bbb');
console.log('button on hover (true)', vis1, '| on avatar badge (true)', badge, '| first click label', label, '| blocked card hidden with AI filter OFF (true)', hidden, '| other channel still shown (true)', other);
await pg.hover('#ccc'); const cb = await pg.isVisible('#ccc .aif-hoverblock'); console.log('collab card button (true)', cb);
if (cb) { await pg.click('#ccc .aif-hoverblock'); await pg.click('#ccc .aif-confirm .aif-l2'); await pg.waitForTimeout(400); console.log('collab card blocked (true)', !(await pg.isVisible('#ccc'))); }
await pg.hover('#ddd'); const sb = await pg.isVisible('#ddd .aif-hoverblock'); console.log('watch-page card (name only, inside a link) button (true)', sb);
if (sb) { await pg.click('#ddd .aif-hoverblock'); await pg.click('#ddd .aif-confirm .aif-l2'); await pg.waitForTimeout(400); console.log('side card blocked (true)', !(await pg.isVisible('#ddd')), '| page did not navigate (true)', !(await pg.evaluate(() => location.hash === '#navigated'))); }
await pg.evaluate(() => { const l = document.createElement('yt-lockup-view-model'); l.id = 'eee'; l.style.cssText = 'display:block;width:300px;height:100px'; l.innerHTML = '<a href="/watch?v=eee">v</a><div class="ytContentMetadataViewModelMetadataRow">Row Channel</div><div class="ytContentMetadataViewModelMetadataRow">1M views</div>'; document.body.append(l); });
await pg.waitForTimeout(500); await pg.hover('#eee'); await pg.click('#eee .aif-hoverblock'); await pg.waitForTimeout(600);
console.log('row-host lockup: still there after first click, armed (true)', await pg.evaluate(() => { const b = document.querySelector('#eee .aif-hoverblock'); return !!b && b.classList.contains('aif-confirm'); }));
await pg.evaluate(() => { const l = document.createElement('ytd-compact-video-renderer'); l.id = 'fff'; l.style.cssText = 'display:block;width:300px;height:80px'; l.innerHTML = '<span id="video-title">t</span><ytd-channel-name><yt-formatted-string id="text">Bad  Channel</yt-formatted-string></ytd-channel-name>'; document.body.append(l); });
await pg.waitForTimeout(600);
console.log('name-only sidebar card of a channel blocked by handle is hidden (true)', !(await pg.isVisible('#fff')));
await b.close();
