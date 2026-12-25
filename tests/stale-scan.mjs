import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const out = await build({ stdin: { contents: "import { createFilter } from '/home/claude/newext/src/aifilter/core/engine.js'; import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js'; window.start = (init) => { const st = memoryStorage(init); window.st = st; window.f = createFilter({ storage: st }); window.f.init(); };", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'iife', write: false });
const css = fs.readFileSync('/home/claude/newext/src/aifilter/core/filter.css', 'utf8');
const card = (id, h, n, t) => `<ytd-rich-item-renderer id="${id}" style="display:block;width:300px;height:120px"><a id="video-title" href="/watch?v=${id}" title="${t}">${t}</a><div><a href="/@${h}"><yt-avatar-shape style="display:block;width:36px;height:36px"></yt-avatar-shape></a></div><ytd-channel-name><a href="/@${h}">${n}</a></ytd-channel-name></ytd-rich-item-renderer>`;
let fails = 0;
const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
const b = await chromium.launch({ channel: 'chromium' });
const owner = (h) => `<ytd-channel-name><a href="/@${h}">${h}</a></ytd-channel-name>`;
const aiDesc = 'This video was made with AI', clean = 'My fishing trip';
const page = `<html><body><ytd-watch-flexy style="display:block;width:600px;height:400px"><ytd-watch-metadata><h1>A</h1><div id="owner">${owner('aimaker')}</div><div id="description">${aiDesc}</div></ytd-watch-metadata></ytd-watch-flexy></body></html>`;
const data = { aaa: { videoId: 'aaa', author: 'aimaker', title: 'A', description: aiDesc }, bbb: { videoId: 'bbb', author: 'fisher', title: 'B', description: clean } };
for (const first of ['owner', 'desc']) for (const playerLag of [0, 900]) {
  const p = await b.newPage();
  await p.route('https://www.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: page }));
  await p.goto('https://www.youtube.com/watch?v=aaa');
  await p.addScriptTag({ content: out.outputFiles[0].text });
  await p.evaluate((data) => { window.player = data.aaa; window.data = data; document.addEventListener('aif-video-ask', () => document.documentElement.setAttribute('data-aif-video', JSON.stringify(window.player))); window.start({ enabled: true, scanWatchPage: true }); }, data);
  await p.waitForTimeout(800);
  await p.evaluate(async ({ first, playerLag, ownerHtml, clean }) => {
    history.pushState({}, '', '/watch?v=bbb');
    setTimeout(() => { window.player = window.data.bbb; }, playerLag);
    const o = () => { document.querySelector('#owner').innerHTML = ownerHtml; };
    const d = () => { document.querySelector('#description').textContent = clean; };
    first === 'desc' ? d() : o();
    await new Promise((r) => setTimeout(r, 500));
    first === 'desc' ? o() : d();
  }, { first, playerLag, ownerHtml: owner('fisher'), clean });
  await p.waitForTimeout(2500);
  const list = await p.evaluate(async () => (await window.st.load()).aiChannels.map((e) => e.key + ' | ' + e.why));
  ok(`${first} first, player data after ${playerLag}ms: only the AI channel is added, with a reason`, list.length === 1 && list[0].startsWith('@aimaker | description had'), JSON.stringify(list));
  await p.close();
}
await b.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
