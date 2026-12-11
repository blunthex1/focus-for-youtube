// Volume slider with the browser's auto dark mode on: the built stylesheet, switch on vs off (screen pixels).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const { default: zlib } = await import('node:zlib');
const css = readFileSync(new URL('../dist/styles.css', import.meta.url), 'utf8');
const px = (png) => { const idat = []; let o = 8; while (o < png.length) { const len = png.readUInt32BE(o); if (png.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len)); o += 12 + len; } const r = zlib.inflateSync(Buffer.concat(idat)); return [r[1], r[2], r[3]]; };
const YT = `.ytp-volume-slider{position:relative;width:80px;height:40px}.ytp-volume-slider-handle{position:absolute;top:50%;left:40px;width:12px;height:12px;margin-top:-6px;border-radius:6px;background:#fff;transform:translateX(0)}.ytp-volume-slider-handle::before,.ytp-volume-slider-handle::after{content:'';position:absolute;top:4px;height:4px;width:64px}.ytp-volume-slider-handle::before{left:-58px;background:#fff}.ytp-volume-slider-handle::after{left:6px;background:rgba(255,255,255,.2)}`;
const b = await chromium.launch({ channel: 'chromium', args: ['--blink-settings=forceDarkModeEnabled=true'] });
const p = await b.newPage({ viewport: { width: 200, height: 60 } });
let pass = 0, fail = 0;
for (const on of [false, true]) {
  await p.setContent(`<html ${on ? "it-auto-dark-colors='true'" : ''}><head><style>body{margin:0;background:#000}${YT}</style><style>${css}</style></head><body><div class="ytp-volume-slider"><div class="ytp-volume-slider-handle"></div></div></body></html>`);
  const knob = px(await p.screenshot({ clip: { x: 42, y: 20, width: 1, height: 1 } })), bar = px(await p.screenshot({ clip: { x: 15, y: 20, width: 1, height: 1 } }));
  const unfilled = px(await p.screenshot({ clip: { x: 70, y: 20, width: 1, height: 1 } })); // right of the knob
  const knobRight = px(await p.screenshot({ clip: { x: 49, y: 20, width: 1, height: 1 } })); // right half of the knob, where the unfilled bar starts
  const light = (c) => c[0] > 180 && c[1] > 180 && c[2] > 180;
  const ok = on ? light(knob) && light(bar) && light(knobRight) && unfilled[0] >= 40 && unfilled[0] <= 90 : !light(knob);
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  switch ${on ? 'on ' : 'off'} with auto dark: knob rgb(${knob}) filled bar rgb(${bar}) knob right half rgb(${knobRight}) unfilled bar rgb(${unfilled})${on ? '  (should be light)' : '  (dark: the problem the switch fixes)'}`);
}
await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
