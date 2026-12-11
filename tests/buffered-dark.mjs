// The buffered part of the progress bar must be lighter than the unbuffered track under Brave/Chrome's automatic dark mode
// (pixels read off the rendered page), and look the same with and without auto dark once the switch is on.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';
const css = readFileSync(new URL('../dist/styles.css', import.meta.url).pathname, 'utf8');
const pixel = (png) => { const idat = []; let o = 8; while (o < png.length) { const len = png.readUInt32BE(o); if (png.toString('ascii', o + 4, o + 8) === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len)); o += 12 + len; } const r = zlib.inflateSync(Buffer.concat(idat)); return r[1]; };
const page = (sw) => `<html ${sw ? "it-auto-dark-colors='true'" : ''}><head><style>${css}</style></head><body style="margin:0;background:#555"><div style="position:relative;width:300px;height:60px;margin:20px">
<div class="ytp-progress-list" style="position:absolute;left:0;top:0;width:300px;height:10px;background:rgba(255,255,255,.2)">
 <div class="ytp-load-progress" style="position:absolute;left:0;top:0;height:10px;width:150px;background:rgba(255,255,255,.4)"></div></div></div></body></html>`;
let fails = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n, x); if (!c) fails++; };
const read = async (dark, sw) => {
  const b = await chromium.launch({ channel: 'chromium', args: dark ? ['--blink-settings=forceDarkModeEnabled=true'] : [] });
  const p = await b.newPage({ viewport: { width: 400, height: 100 } });
  await p.setContent(page(sw));
  const at = async (x) => pixel(await p.screenshot({ clip: { x, y: 25, width: 1, height: 1 } }));
  const r = { track: await at(270), buffered: await at(120) };
  await b.close();
  return r;
};
const plain = await read(false, false), off = await read(true, false), on = await read(true, true), onLight = await read(false, true);
console.log({ plain, 'auto dark, switch off': off, 'auto dark, switch on': on, 'no auto dark, switch on': onLight });
ok('without the switch, auto dark makes buffered darker than the track (the problem)', off.buffered < off.track);
ok('with the switch, buffered is clearly lighter than the track under auto dark', on.buffered - on.track >= 40, `${on.buffered} vs ${on.track}`);
ok('with the switch, auto dark looks like no auto dark', Math.abs(on.buffered - onLight.buffered) <= 3 && Math.abs(on.track - onLight.track) <= 3);
ok('close to YouTube\'s own look', Math.abs(on.buffered - plain.buffered) <= 16 && Math.abs(on.track - plain.track) <= 6);
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
