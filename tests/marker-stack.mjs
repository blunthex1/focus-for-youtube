import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const b = await chromium.launch({ channel: 'chromium' }); const pg = await b.newPage({ viewport: { width: 500, height: 60 } });
await pg.goto('file:///tmp/stack.html');
const bar = await pg.evaluate(() => { const r = document.getElementById('bar').getBoundingClientRect(); return { x: r.left, y: r.top }; });
await pg.screenshot({ path: '/tmp/stack.png' });
const { default: sharp } = await import('/opt/npm-tools/node_modules/sharp/dist/index.cjs');
const px = async (x) => { const { data } = await sharp('/tmp/stack.png').extract({ left: Math.round(bar.x + x), top: Math.round(bar.y + 10), width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true }); return [...data].slice(0, 3).join(','); };
console.log('play head pixel (want red 255,0,0):', await px(110), '| mark pixel away from the head (want yellow 255,255,0):', await px(160), '| bare bar (want black layer 0,0,0):', await px(350));
await b.close();
