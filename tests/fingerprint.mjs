// Fingerprint sets must answer exactly like the readable lists (channelInList), and be small and fast.
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
const r = await build({ stdin: { contents: "export * from '/home/claude/newext/src/aifilter/core/fingerprint.js'; export * from '/home/claude/newext/src/aifilter/core/rules.js';", resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'esm', write: false });
const F = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, x); };
const entries = [
  { key: '@alpha', name: 'Alpha Channel' }, { key: 'UCabcdefghijklmnopqrstuv', name: 'Beta Show' },
  { key: 'name:funny cats', name: 'Funny Cats' }, { key: '@gamma', name: '@gamma' }, { key: '@delta', name: 'Delta' },
];
const set = F.buildSet(entries);
const probes = [
  { handle: '@alpha', name: 'x' }, { handle: '@ALPHA' }, { id: 'UCabcdefghijklmnopqrstuv' }, { name: 'Alpha Channel' }, { name: 'alpha-channel' },
  { handle: '@someoneelse', name: 'Funny Cats' }, { name: 'Funny  Cats' }, { handle: '@other', name: 'Beta Show' }, { name: 'Beta Show' },
  { name: 'Delta' }, { handle: '@nobody', name: 'Nobody' }, { name: 'name:funny cats' }, { handle: '@gamma' }, { name: 'gamma' }, {}, { name: '' },
];
let same = 0, total = 0;
for (const p of probes) { total++; const a = !!F.channelInList(p, entries), b = F.setHas(set, p); if (a === b) same++; else console.log('  differs for', JSON.stringify(p), 'list', a, 'set', b); }
check('same answers as the readable list', same === total, `${same}/${total}`);
// random names: no disagreement either way
let rnd = 0, rndSame = 0;
const names = Array.from({ length: 3000 }, (_, i) => ({ key: i % 3 === 0 ? 'name:chan ' + i : '@c' + i, name: 'Chan ' + i + (i % 5 ? '' : ' Tv') }));
const big = F.buildSet(names);
for (let i = 0; i < 6000; i++) { const p = i % 2 ? { handle: '@c' + i, name: 'Chan ' + i } : { name: 'Chan ' + i + ' Tv' }; rnd++; if (!!F.channelInList(p, names) === F.setHas(big, p)) rndSame++; }
check('same answers on 6000 random probes', rnd === rndSame, `${rndSame}/${rnd}`);
// remove
const rm = F.setWithout(set, { handle: '@alpha', name: 'Alpha Channel' });
check('remove one channel', rm.removed && !F.setHas(rm.set, { handle: '@alpha' }) && F.setHas(rm.set, { handle: '@delta' }), `size ${F.setSize(set)} -> ${F.setSize(rm.set)}`);
check('removing a channel that is not there changes nothing', F.setWithout(set, { handle: '@zzz', name: 'Zzz' }).set === set);
// save and read back
const back = F.decodeSet(JSON.parse(JSON.stringify(F.encodeSet(set))));
check('saved and read back', probes.every((p) => F.setHas(back, p) === F.setHas(set, p)));
check('damaged data gives an empty set', F.setSize(F.decodeSet({ v: 1, k: '%%%' })) === 0 && F.setSize(F.decodeSet(null)) === 0 && F.setSize(F.decodeSet({ v: 9 })) === 0);
// merge + sizes + speed at 100k and 250k
const merged = F.mergeSets(F.buildSet([{ key: '@m1', name: 'M1' }]), set);
check('merge', F.setSize(merged) === 6 && F.setHas(merged, { handle: '@m1' }) && F.setHas(merged, { handle: '@alpha' }));
for (const n of [42318, 100000, 250000]) {
  const list = Array.from({ length: n }, (_, i) => ({ key: '@channel' + i, name: 'Some Channel ' + i }));
  let t = performance.now(); const s = F.buildSet(list); const tb = performance.now() - t;
  t = performance.now(); const enc = F.encodeSet(s); const te = performance.now() - t;
  const bytes = JSON.stringify(enc).length;
  t = performance.now(); const dec = F.decodeSet(enc); const td = performance.now() - t;
  t = performance.now(); let hit = 0; for (let i = 0; i < 2000; i++) if (F.setHas(dec, { handle: '@channel' + ((i * 37) % n), name: 'x' })) hit++; const tl = (performance.now() - t) / 2000;
  check(`${n} channels`, hit === 2000 && F.setSize(dec) === n, `saved ${(bytes / 1e6).toFixed(2)} MB | build ${tb.toFixed(0)} ms | encode ${te.toFixed(0)} ms | read ${td.toFixed(0)} ms | lookup ${(tl * 1000).toFixed(1)} µs`);
}
process.exit(bad ? 1 : 0);
