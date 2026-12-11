import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const out = await build({ stdin: { contents: `
import { memoryStorage } from '/home/claude/newext/src/aifilter/core/storage.js';
import { makeMatcher, restoreAll, restoreOld, exportAiData, migrateOldList, dueForArchive } from '/home/claude/newext/src/aifilter/core/sets.js';
import { SETTINGS_KEY } from '/home/claude/newext/src/aifilter/core/defaults.js';
export { memoryStorage, makeMatcher, restoreAll, restoreOld, exportAiData, migrateOldList, dueForArchive, SETTINGS_KEY };
`, resolveDir: '/home/claude/newext', loader: 'js' }, bundle: true, format: 'esm', write: false, platform: 'node' });
fs.writeFileSync('/tmp/sets-bundle.mjs', out.outputFiles[0].text);
const m = await import('/tmp/sets-bundle.mjs');
let fails = 0;
const ok = (name, cond, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name, extra); if (!cond) fails++; };
const ch = (h) => ({ handle: '@' + h, name: h });
const names = (n, p = 'a') => Array.from({ length: n }, (_, i) => '@' + p + i);
const matcher = async (s) => m.makeMatcher(await s.loadSets());

// import: new, replace, add, safeguard counts
{
  const s = m.memoryStorage({});
  const src = { id: 'u1', label: 'list one', url: 'https://x.test/a.txt' };
  let r = await s.setsOp({ op: 'importSet', source: src, channels: names(100).map((h) => ({ handle: h, name: h })), mode: 'replace' });
  ok('first import', r.count === 100 && !r.replaced);
  r = await s.setsOp({ op: 'importSet', source: src, channels: names(90, 'a').concat(names(20, 'b')).map((h) => ({ handle: h, name: h })), mode: 'replace' });
  ok('replace: 20 new, 10 removed', r.count === 110 && r.added === 20 && r.removed === 10, JSON.stringify(r));
  let mt = await matcher(s);
  ok('removed upstream channel no longer matches', !mt({ handle: '@a95' }) && mt({ handle: '@a5' }) && mt({ handle: '@b3' }));
  r = await s.setsOp({ op: 'importSet', source: src, channels: [{ handle: '@zzz', name: 'zzz' }], mode: 'add' });
  mt = await matcher(s);
  ok('add keeps old and adds new', r.count === 111 && mt({ handle: '@a5' }) && mt({ handle: '@zzz' }));
  await s.setsOp({ op: 'importSet', source: { id: 'u2', label: 'two' }, channels: [{ handle: '@two', name: 'two' }], mode: 'replace' });
  ok('two sources are separate', (await s.loadSetInfo()).index.length === 2);
  await s.setsOp({ op: 'removeSource', id: 'u2' });
  mt = await matcher(s);
  ok('remove one list leaves the other', !mt({ handle: '@two' }) && mt({ handle: '@a5' }) && (await s.loadSetInfo()).index.length === 1);
  ok('label of match', mt({ handle: '@a5' }).includes('list one'));
  // the readable settings never get the imported channels
  ok('imports stay out of the readable list', (await s.load()).aiChannels.length === 0);
}

// unblock across lists: allowed beats, imported -> also allowed, yours -> just removed
{
  const s = m.memoryStorage({});
  await s.setsOp({ op: 'importSet', source: { id: 'u1', label: 'L' }, channels: [ch('bad'), ch('other')], mode: 'replace' });
  await s.update({ op: 'add', list: 'aiChannels', channel: ch('mine') });
  ok('your block is stamped', Number.isFinite((await s.load()).aiChannels[0].at));
  await s.update({ op: 'removeAll', channel: ch('bad') });
  let set = await s.load(), mt = await matcher(s);
  ok('unblock imported channel: gone from list', !mt(ch('bad')) && mt(ch('other')));
  ok('...and put on Allowed (so Replace import cannot resurrect it)', set.allowedChannels.some((e) => e.key === '@bad'));
  await s.update({ op: 'removeAll', channel: ch('mine') });
  set = await s.load();
  ok('unblock your own channel: not added to Allowed', set.aiChannels.length === 0 && !set.allowedChannels.some((e) => e.key === '@mine'));
}

// archive: entries older than archiveDays move; recent stay; 0 = never; archive survives Replace
{
  const s = m.memoryStorage({});
  const now = Date.now(), day = 86400e3;
  s.raw[m.SETTINGS_KEY] = { ...s.raw[m.SETTINGS_KEY], archiveDays: 30, aiChannels: [
    { key: '@old', name: 'old', at: now - 31 * day }, { key: '@new', name: 'new', at: now - 2 * day }, { key: '@nodate', name: 'nodate' } ] };
  await s.housekeeping();
  let set = await s.load(), mt = await matcher(s);
  ok('old entry moved to archive, recent kept', set.aiChannels.map((e) => e.key).join() === '@new' && mt(ch('old')) && mt(ch('nodate')).includes('converted'));
  ok('archived label', mt(ch('old')) === 'yours, archived');
  ok('archive count', (await s.loadSetInfo()).archive === 1);
  await s.setsOp({ op: 'importSet', source: { id: 'u1', label: 'L' }, channels: [ch('x')], mode: 'replace' });
  await s.setsOp({ op: 'importSet', source: { id: 'u1', label: 'L' }, channels: [ch('y')], mode: 'replace' });
  ok('Replace import does not touch the archive', (await matcher(s))(ch('old')) === 'yours, archived');
  s.raw[m.SETTINGS_KEY] = { ...s.raw[m.SETTINGS_KEY], archiveDays: 0, aiChannels: [{ key: '@older', name: 'older', at: now - 400 * day }] };
  await s.housekeeping();
  ok('0 days = never', (await s.load()).aiChannels.length === 1);
}

// migration of the old single list
{
  const s = m.memoryStorage({});
  s.raw[m.SETTINGS_KEY] = { ...s.raw[m.SETTINGS_KEY], aiChannels: names(500).map((h) => ({ key: h, name: h })) };
  await s.housekeeping();
  const set = await s.load(), info = await s.loadSetInfo();
  ok('old list converted to an imported list', set.aiChannels.length === 0 && info.index.length === 1 && info.index[0].count === 500, JSON.stringify(info.index));
  ok('converted channels still match', !!(await matcher(s))(ch('a42')));
  await s.housekeeping();
  ok('runs once', (await s.loadSetInfo()).index.length === 1);
}

// backup: new format round trip, old format conversion
{
  const s = m.memoryStorage({ blockedChannels: [{ key: '@blk', name: 'blk' }] });
  await s.setsOp({ op: 'importSet', source: { id: 'u1', label: 'L', url: 'https://x.test/a' }, channels: names(50).map((h) => ({ handle: h, name: h })), mode: 'replace' });
  await s.update({ op: 'add', list: 'aiChannels', channel: ch('mine') });
  const file = JSON.parse(JSON.stringify({ aiFilter2: await s.exportAi() }));
  const t = m.memoryStorage({});
  await t.setsOp({ op: 'restoreAll', data: file.aiFilter2 });
  const set = await t.load(), mt = await matcher(t), info = await t.loadSetInfo();
  ok('new format round trip', set.blockedChannels.length === 1 && set.aiChannels.length === 1 && info.index[0].count === 50 && info.index[0].url === 'https://x.test/a' && !!mt(ch('a7')));
  const old = { aiChannels: names(30).map((h) => ({ key: h, name: h })), blockedChannels: [{ key: '@o', name: 'o' }], mode: 'blur' };
  await t.setsOp({ op: 'restoreOld', settings: old });
  const set2 = await t.load(), info2 = await t.loadSetInfo();
  ok('old backup: list becomes an imported list', set2.aiChannels.length === 0 && set2.blockedChannels.length === 1 && set2.mode === 'blur' && info2.index.length === 1 && info2.index[0].count === 30);
  await t.setsOp({ op: 'restoreAll', data: {} });
  ok('reset clears lists', (await t.loadSetInfo()).index.length === 0 && (await t.load()).mode !== 'blur');
}
// learned name counts of lists that are gone after a restore / reset
{
  const s = m.memoryStorage({});
  await s.setsOp({ op: 'importSet', source: { id: 'u1', label: 'L' }, channels: [ch('a')], mode: 'replace' });
  await s.setsOp({ op: 'learnSource', id: 'u1', n: 5, w: { cozy: 5 } });
  await s.setsOp({ op: 'learnSource', id: 'gone', n: 9, w: { old: 9 } });
  const file = await s.exportAi();
  await s.setsOp({ op: 'restoreAll', data: file });
  let d = await s.loadLearn();
  ok('restore keeps learned counts of lists that exist and drops the others', !!d.src.u1 && !d.src.gone, Object.keys(d.src).join());
  await s.setsOp({ op: 'restoreAll', data: {} });
  d = await s.loadLearn();
  ok('reset drops learned counts of removed lists', Object.keys(d.src).length === 0);
}
// the start-up check does not touch anything when nothing is due
{
  const s = m.memoryStorage({});
  await s.housekeeping();
  const before = JSON.stringify(s.raw);
  await s.housekeeping();
  ok('housekeeping with nothing to do changes nothing', JSON.stringify(s.raw) === before);
}
// clear archive
{
  const s = m.memoryStorage({});
  s.raw[m.SETTINGS_KEY] = { ...s.raw[m.SETTINGS_KEY], archiveDays: 1, aiChannels: [{ key: '@old', name: 'old', at: Date.now() - 5 * 86400e3 }] };
  await s.housekeeping();
  ok('archived before clearing', (await s.loadSetInfo()).archive === 1);
  await s.setsOp({ op: 'clearArchive' });
  ok('clear archive: count 0 and no longer blocked', (await s.loadSetInfo()).archive === 0 && !(await matcher(s))(ch('old')));
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
