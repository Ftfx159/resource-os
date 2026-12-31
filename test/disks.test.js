const test = require('node:test'), assert = require('node:assert'), D = require('../src/disks'), G = 1024 ** 3, M = 1024 ** 2;
const p = (offset, bytes, type, letter = '', o = {}) => ({ offset, bytes, type, start: false, letter, label: '', fs: letter ? 'NTFS' : '', total: letter ? bytes : 0, free: letter ? bytes / 2 : 0, busy: '', ...o }), disk = (parts, o = {}) => ({ n: 0, name: 'Test', bytes: 1000 * G, kind: 'Fixed hard disk media', state: 'OK', more: '', parts, ...o });
const C = p(117 * M, 400 * G, 'GPT: Basic Data', 'C', { busy: 'windows' }), E = p(M, 100 * M, 'GPT: System'), after = 117 * M + 400 * G, shape = (parts, o) => D.shape({ used: ['C', 'D'], disks: [disk(parts, o)] }), at = (s, l) => s.disks[0].blocks.find((b) => b.letter === l), kinds = (s) => s.disks[0].blocks.map((b) => b.kind).join();

test('disks: the usual layouts of a PC are read right, and the small part Windows reserves is no free space', () => {
  assert.equal(kinds(shape([E, C])), 'starter,drive,free'); assert.equal(at(shape([E, C]), 'C').can.more, Math.floor((1000 * G - M - after) / M) * M);
  let s = shape([E, { ...C, bytes: 1000 * G - 117 * M - 1600 * M }, p(1000 * G - 1600 * M, 1500 * M, 'GPT: Unknown')]); assert.equal(kinds(s), 'starter,drive,hidden'); assert.equal(at(s, 'C').can.wall, 'hidden'); assert.equal(at(s, 'C').can.more, 0); assert.ok(at(s, 'C').can.least < at(s, 'C').bytes, 'it can still give space');
  s = shape([E, C, p(after, 1000 * G - after - 2 * M, 'GPT: Basic Data', 'D')]); assert.equal(at(s, 'C').can.wall, 'drive'); assert.equal(at(s, 'D').can.wall, 'end'); assert.equal(at(s, 'D').can.erase, true);
  // The older layout with a container: free space inside belongs only to the drives inside
  s = shape([p(M, 300 * G, 'Installable File System', 'C', { busy: 'windows' }), p(M + 300 * G, 500 * G, 'Extended w/Extended Int 13'), p(2 * M + 300 * G, 200 * G, 'Installable File System', 'D')]); assert.equal(kinds(s), 'drive,drive,free,free'); assert.equal(at(s, 'C').can.more, 0); assert.ok(at(s, 'D').can.more > 299 * G && at(s, 'D').can.more <= 300 * G); assert.deepEqual(s.disks[0].blocks.filter((b) => b.kind === 'free').map((b) => b.can.create), [false, true]);
});
test('disks: Windows, the page file and personal folders are never offered for erasing or another letter', () => {
  for (const busy of ['windows', 'pagefile', 'folders', 'app']) { const b = at(shape([E, { ...C, busy }]), 'C'); assert.equal(b.can.erase, false); assert.equal(b.can.letter, false); for (const w of ['format', 'delete', 'letter']) assert.throws(() => D.order({ do: w, id: b.id, word: 'C', letter: 'F' }, shape([E, { ...C, busy }])), /needs this drive/); }
  for (const b of shape([E, C, p(after, G, 'GPT: Unknown')]).disks[0].blocks.filter((x) => ['starter', 'hidden'].includes(x.kind))) for (const w of ['resize', 'split', 'label', 'letter', 'format', 'delete', 'create']) assert.throws(() => D.order({ do: w, id: b.id, word: '', letter: 'F', to: 10 * M }, shape([E, C, p(after, G, 'GPT: Unknown')])), undefined, `${w} ${b.kind}`);
  const keep = at(shape([E, C]), 'C'); assert.ok(keep.can.least >= 200 * G + 10 * G, 'Windows keeps room for its updates');
});
test('disks: an order is made only from what is there now, and only with the right letter typed', () => {
  const s = shape([E, C, p(after, 100 * G, 'GPT: Basic Data', 'D', { label: 'Data' })]), d = at(s, 'D'), go = (w) => D.order({ id: d.id, ...w }, s);
  assert.deepEqual(go({ do: 'delete', word: 'D' }), { do: 'delete', disk: 0, dsize: 1000 * G, offset: after, size: 100 * G, word: 'D' }); for (const word of ['', 'd', 'C', undefined, ['D']]) assert.throws(() => go({ do: 'delete', word }), /not the letter/);
  assert.throws(() => go({ do: 'resize', to: 90 * G, size: 99 * G }), /different now/); assert.throws(() => go({ do: 'resize', to: 5000 * G }), /different now/); assert.equal(go({ do: 'resize', to: 90 * G, size: 100 * G }).to, 90 * G); for (const to of [NaN, -1, 0, '5', 1.5, Infinity]) assert.throws(() => go({ do: 'resize', to }));
  for (const letter of ['C', 'D', 'A', 'dd', '', null, 'F:']) assert.throws(() => go({ do: 'split', to: 60 * G, letter }), /letter/); const o = go({ do: 'split', to: 60 * G, letter: 'F', label: 'a"b|c\n' }); assert.equal(o.label, 'abc'); assert.equal(o.fs, 'NTFS');
  for (const id of ['9:1', '0:5', '', null, '0', {}]) assert.throws(() => D.order({ do: 'resize', id, to: G }, s)); for (const w of ['', 'wipe', 'constructor', '__proto__', null]) assert.throws(() => go({ do: w, word: 'D' }));
  assert.throws(() => D.order({ do: 'init', id: '0:0', letter: 'F' }, s), /different now/, 'a disk with something on it is never set up again'); assert.equal(D.order({ do: 'init', id: '0:0', letter: 'F' }, shape([])).disk, 0);
});
test('disks: the old size can come back although Windows names the disk a little too small, and a smallest size named by Windows counts', () => {
  const s = shape([E, C]), b = at(s, 'C'), go = (to) => D.order({ id: b.id, do: 'resize', size: b.bytes, to }, s); assert.equal(go(b.bytes + b.can.more + 8 * M).to, b.bytes + b.can.more + 8 * M); assert.throws(() => go(b.bytes + b.can.more + 50 * M), /different now/);
  const x = [p(M, 300 * G, 'GPT: Basic Data', 'D')]; assert.ok(at(shape(x), 'D').can.least < 160 * G); D.learn(`0:${M}`, 200 * G); assert.equal(at(shape(x), 'D').can.least, 200 * G);
});
test('disks: locked, foreign and full drives get an honest answer', () => {
  let b = at(shape([E, { ...C, letter: 'D', busy: '', fs: '', total: 0, free: 0 }]), 'D'); assert.equal(b.can.wall, 'locked'); assert.equal(b.can.more, 0); assert.equal(b.can.least, b.bytes); b = at(shape([E, { ...C, letter: 'D', busy: '', fs: 'exFAT' }]), 'D'); assert.equal(b.can.wall, 'kind'); b = at(shape([E, { ...C, free: 2 * G }]), 'C'); assert.equal(b.can.least, b.bytes, 'a full drive cannot give anything'); assert.deepEqual(D.shape({}).disks, []);
});
