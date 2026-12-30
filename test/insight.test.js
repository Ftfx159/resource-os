const test = require('node:test'), assert = require('node:assert');
const { users, online, fits, pretty } = require('../src/insight'), move = require('../src/move'), { parse } = require('../src/updates');
const now = Date.UTC(2026, 11, 30), MIN = 60000;

test('camera history: in use first, then the newest, with readable names', () => {
  const r = users([
    { what: 'webcam', app: 'Microsoft.WindowsCamera_8wekyb3d8bbwe', path: '', name: '', start: now - 90 * MIN, stop: now - 60 * MIN },
    { what: 'microphone', app: 'C:#x#talk.exe', path: 'C:\\x\\talk.exe', name: '', start: now - 200 * MIN, stop: 0 },
    { what: 'location', app: 'a', path: 'C:\\x\\map.exe', name: 'Map', start: now - 10 * MIN, stop: now - 10 * MIN + 5000 },
    { what: 'other', app: 'b', path: '', name: 'x', start: now, stop: now }], now);
  assert.deepEqual(r.map((x) => [x.what, x.name, x.live, x.minutes]), [['Microphone', 'talk.exe', true, 0], ['Location', 'Map', false, 0], ['Camera', 'Windows Camera', false, 30]]);
  assert.equal(pretty('Single_abc'), 'Single');
});
test('internet use: programs without a confirmed maker come first', () => {
  const x = (name, sign, path = 'C:\\a.exe') => ({ name, sign, path, count: 1, to: ['1.1.1.1'], signer: 'S' });
  assert.deepEqual(online([x('good', 'Valid'), x('hidden', '', ''), x('none', 'NotSigned'), x('changed', 'HashMismatch')]).map((r) => [r.name, r.state]), [['changed', 'bad'], ['none', 'look'], ['hidden', 'unknown'], ['good', 'good']]);
});
test('Windows 11 check: follows the published minimum and never claims to know the processor list', () => {
  const pc = { memTotal: 7.8 * 1024 ** 3, diskTotal: 255e9, drive: 'C:', cores: 8, cpu: 'Some CPU', windows: 'Windows 10 Pro', build: '10.0.19045' }, ready = { tpm: 2, uefi: true, secure: false, mhz: 2400 };
  const ok = fits({ pc, ready }); assert.equal(ok.no, 0); assert.equal(ok.now, false); assert.equal(ok.list.find((x) => x.title === 'Processor model').state, 'unknown');
  const old = fits({ pc: { ...pc, memTotal: 2 * 1024 ** 3, diskTotal: 32e9 }, ready: { tpm: 1, uefi: false, secure: false, mhz: 2400 } }); assert.equal(old.no, 4); assert.match(old.title, /4 things/);
  assert.equal(fits({ pc: { ...pc, memTotal: 3.8 * 1024 ** 3 }, ready }).no, 0, 'a 4 GB PC shows a little less');
  assert.equal(fits({ pc: { ...pc, windows: 'Windows 11 Home', build: '10.0.26100' }, ready }).now, true); assert.equal(fits({ pc: { ...pc, windows: 'Windows Server 2025 Datacenter', build: '10.0.26100' }, ready }).now, false);
});
test('a program list survives the trip, and nothing but program names is taken from a file', () => {
  const ids = ['jqlang.jq', 'VideoLAN.VLC', 'Microsoft.VisualStudioCode']; assert.deepEqual(move.unpack(move.pack(ids)), ids); assert.deepEqual(move.unpack('\uFEFF' + move.pack(ids)), ids);
  const bad = JSON.parse(move.pack(['a.b" & calc', '--manifest', 'x', '..\\..\\y.z', 'Good.App', 'Good.App'])); assert.deepEqual(move.unpack(JSON.stringify(bad)), ['Good.App']);
  bad.Sources[0].SourceDetails.Name = 'elsewhere'; assert.throws(() => move.unpack(JSON.stringify(bad)), /No programs/);
  for (const t of ['', '{', '[]', 'null', '{"Sources":5}', '{"Sources":[null,{"SourceDetails":{"Name":"winget"},"Packages":[null,5]}]}']) assert.throws(() => move.unpack(t), Error, t);
  assert.deepEqual(move.name('VideoLAN.VLC'), { id: 'VideoLAN.VLC', name: 'VLC', by: 'VideoLAN' });
});
test('installed programs are read from the table with or without newer versions', () => {
  const t = (rows) => rows.join('\r\n') + '\r\n';
  const three = t(['Name              Id             Version', '----------------------------------------', 'jq                jqlang.jq      1.7.1', 'VLC media player  VideoLAN.VLC   3.0.21']);
  assert.deepEqual(parse(three, true).map((x) => x.id), ['jqlang.jq', 'VideoLAN.VLC']); assert.deepEqual(parse(three), []);
  const four = t(['Name  Id         Version Available', '---------------------------------', 'jq    jqlang.jq  1.7.1   1.8.1', 'Vim   vim.vim    9.1']);
  assert.deepEqual(parse(four, true).map((x) => x.id), ['jqlang.jq', 'vim.vim']); assert.deepEqual(parse(four).map((x) => x.id), ['jqlang.jq']);
});
test('the TPM answer agrees with the list of devices Windows shows', async () => {
  const { execFileSync } = require('node:child_process'), checks = require('../src/checks');
  const ids = execFileSync('pnputil.exe', ['/enum-devices', '/connected'], { encoding: 'utf8', maxBuffer: 1e7 }), [r] = await checks.readPc('ready');
  assert.equal(r.tpm, /ACPI\\MSFT0101/i.test(ids) ? 2 : /ACPI\\PNP0C31/i.test(ids) ? 1 : 0); console.log('     ', JSON.stringify(r)); assert.ok(r.mhz > 500);
});
