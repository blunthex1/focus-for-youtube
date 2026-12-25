import { parseUploadAge } from '/home/claude/newext/src/aifilter/core/youtube.js';
let fails = 0;
const now = Date.UTC(2026, 11, 21);
for (const [t, year] of [['6y ago', 2020], ['1.3M 6y ago', 2020], ['6 years ago', 2020], ['3mo ago', 2026], ['5d ago', 2026], ['2w ago', 2026], ['10m ago', 2026], ['570K', null], ['Part 2 of 5m rod', null]]) {
  const d = parseUploadAge(t, now), got = d ? new Date(d).getUTCFullYear() : null;
  console.log((got === year ? 'PASS ' : 'FAIL ') + t, '->', got);
  if (got !== year) fails++;
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails ? 1 : 0);
