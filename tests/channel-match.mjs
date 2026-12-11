import { channelInList, addChannel, removeChannel, squashName } from '../src/aifilter/core/rules.js';
const list = [
  { key: 'name:whistlindiesel', name: 'WhistlinDiesel' },
  { key: '@whistlindiesel1000', name: 'WhistlinDiesel 1000' },
  { key: '@mrbeast', name: 'MrBeast' },
  { key: 'UCabcdefghijk123', name: 'Funny Cats' },
];
const t = (label, got, want) => console.log(got === want ? 'PASS' : 'FAIL', label, '->', got, '(want ' + want + ')');
const hit = (ch, l = list) => channelInList(ch, l)?.key ?? null;
t('name-only card, spaced name matches name entry', hit({ name: 'Whistlin Diesel' }), 'name:whistlindiesel');
t('name-only card matches a handle entry by saved name', hit({ name: 'Mr Beast' }), '@mrbeast');
t('card with handle matches its handle', hit({ handle: '@MrBeast', name: 'x' }), '@mrbeast');
t('card with a DIFFERENT handle and same name as a handle entry is not blocked', hit({ handle: '@otherfunny', name: 'Funny Cats' }), null);
t('card with channel ID matches', hit({ id: 'UCabcdefghijk123' }), 'UCabcdefghijk123');
t('similar but different channel (Whistlin Diesel 1000) is its own', hit({ name: 'WhistlinDiesel 1000' }), '@whistlindiesel1000');
t('unrelated name', hit({ name: 'Somebody Else' }), null);
t('empty list / no channel', hit(null) ?? hit({ name: 'a' }, []), null);
t('squash ignores punctuation, case and spaces', squashName('Whistlin-Diesel!'), 'whistlindiesel');
const added = addChannel(list, { name: 'Whistlin Diesel' });
t('re-blocking a spaced name does not duplicate the saved entry', added.filter((e) => squashName(e.name) === 'whistlindiesel').length, 1);
t('unblock removes it', hit({ name: 'Whistlin Diesel' }, removeChannel(list, { name: 'Whistlin Diesel' })), null);
const big = Array.from({ length: 5000 }, (_, i) => ({ key: '@ch' + i, name: 'Channel ' + i }));
const t0 = performance.now(); let n = 0; for (let i = 0; i < 2000; i++) if (channelInList({ handle: '@ch' + (i * 2), name: 'Channel ' + i }, big)) n++;
console.log('2000 cards against 5000 entries:', Math.round(performance.now() - t0), 'ms, matched', n);
const t1 = performance.now(); addChannel(big, { handle: '@new', name: 'New' }); removeChannel(big, { handle: '@ch5', name: 'Channel 5' });
console.log('add + remove on 5000 entries:', Math.round(performance.now() - t1), 'ms');
