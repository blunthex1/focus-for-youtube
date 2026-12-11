import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const { default: zlib } = await import('node:zlib');
const css = readFileSync(new URL('../dist/styles.css', import.meta.url).pathname, 'utf8');
const values = ['red', 'pink', 'purple', 'deep_purple', 'indigo', 'blue', 'light_blue', 'cyan', 'teal', 'green', 'light_green', 'lime', 'yellow', 'amber', 'orange', 'deep_orange', 'brown', 'blue_gray', 'white'];
const pixel = (png) => { const idat = []; let o = 8; while (o < png.length) { const len = png.readUInt32BE(o); if (png.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len)); o += 12 + len; } const r = zlib.inflateSync(Buffer.concat(idat)); return [r[1], r[2], r[3]]; };
const results = {};
for (const dark of [false, true]) {
  const b = await chromium.launch({ channel: 'chromium', args: dark ? ['--blink-settings=forceDarkModeEnabled=true'] : [] });
  const p = await b.newPage({ viewport: { width: 300, height: 100 } });
  await p.setContent(`<html data-page-type="video" style="background:#0f0f0f"><head><style>${css}</style></head><body style="margin:0;background:#0f0f0f"><div class="ytp-play-progress" style="width:200px;height:20px;margin:20px"></div></body></html>`);
  for (const v of values) { await p.evaluate(([v, dark]) => { document.documentElement.setAttribute('it-player-color', v); if (dark) document.documentElement.setAttribute('it-auto-dark-colors', 'true'); else document.documentElement.removeAttribute('it-auto-dark-colors'); }, [v, dark]); results[v] = results[v] || {}; results[v][dark ? 'dark' : 'normal'] = pixel(await p.screenshot({ clip: { x: 100, y: 30, width: 1, height: 1 } })); }
  await b.close();
}
const hex = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
console.log('colour         switch off, no auto dark   switch on, auto dark on   change');
for (const v of values) { const n = results[v].normal, d = results[v].dark; const drop = Math.round(100 * (1 - lum(d) / Math.max(1, lum(n)))); console.log(v.padEnd(13), hex(n).padEnd(26), hex(d).padEnd(26), drop > 40 ? `darker by ${drop}%  <-- affected` : 'unchanged'); }
