const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const details = require('../src/details'), measure = require('../src/measure'), quiet = require('../src/quiet'), gameMode = require('../src/game'), leftovers = require('../src/leftovers'), speed = require('../src/speed'), drivers = require('../src/drivers'), move = require('../src/move');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ros-more-')), GB = 1024 ** 3;
const val = (s, id, label) => s.find((x) => x.id === id)?.rows.find((r) => r[0] === label)?.[1];

// a desktop with two kinds of cores, faster memory than it runs at, and three kinds of drive
const PC = () => ({
  cpu: { name: 'Example CPU  12-Core', maker: 'AuthenticAMD', id: 'AMD64 Family 25 Model 33 Stepping 2', cores: 12, threads: 16, count: 1, mhz: 3700, bus: 100, arch: 9, socket: 'AM4', microcode: 0xa201016, virtual: true, hyper: false, features: ['AVX2', 'NX'], parts: ['package', ...Array(4).fill('core|2|1'), ...Array(8).fill('core|1|0'), ...Array(4).fill('cache|1|2|32768|8|64'), ...Array(4).fill('cache|1|1|32768|8|64'), 'cache|3|0|33554432|16|64'] },
  ram: { seen: 31.9 * GB, slots: 4, most: 128 * GB, sticks: [{ slot: 'DIMM_A2', bank: 'BANK 1', bytes: 16 * GB, type: 26, form: 8, speed: 3600, now: 3200, volts: 1200, total: 72, width: 64, maker: 'Kingston', part: 'KF436  ' }, { slot: 'DIMM_B2', bank: 'BANK 3', bytes: 16 * GB, type: 34, form: 12, speed: 4800, now: 4800, volts: 1100, total: 64, width: 64, maker: 'Unknown', part: '' }] },
  board: { pc: 'To Be Filled By O.E.M.', pcModel: 'Default string', kind: 1, chassis: 3, maker: 'Example', model: 'B550', version: 'x.x', bios: 'F16', biosMaker: 'AMI', biosDate: '2024-01-02', smbios: '3.3' },
  gpus: [{ name: 'NVIDIA GeForce RTX 4090', maker: 'NVIDIA', bytes: 24 * GB, id: 'VEN_10DE&DEV_2684', driver: '32.0.15.6094', date: '2024-08-01', wide: 3840, high: 2160, hz: 144 }],
  disks: [{ name: 'Fast NVMe', bytes: 1000204886016, bus: 'SCSI', firmware: '1', state: 'OK', more: '17|0|41|3|1200|88|2000000|0|0' }, { name: 'Big', bytes: 4000787030016, bus: 'IDE', firmware: '2', state: 'OK', more: '11|1|||||||' }, { name: 'Bad NVMe', bytes: 512110190592, bus: 'SCSI', firmware: '3', state: 'OK', more: '17|0|70|99|9|9|9|4|1' }],
  volumes: [{ id: 'C:', name: 'Main', fs: 'NTFS', bytes: 900 * GB, free: 400 * GB }], nets: [{ name: 'LAN', on: true, bits: 2.5e9 }, { name: 'WLAN', on: false, bits: 9.22e18 }], sound: ['A', 'A'],
  windows: { name: 'Microsoft Windows 10 Pro', version: '22H2', build: '10.0.19045.1', installed: '2023-01-01', started: Date.now() - 3 * 86400000 },
});
test('PC details: every number is shown the way people know it, and placeholders are left out', () => {
  const s = details.shape(PC(), { ready: { tpm: 2, uefi: true, secure: false }, screens: [{ name: '', wide: 3840, high: 2160, hz: 143.9, scale: 1.5, main: true }], graphics: [{ name: 'NVIDIA GeForce RTX 4090', heat: '55', core: '2500', mem: '10500', watts: '90.4' }] });
  assert.equal(val(s, 'summary', 'PC'), undefined); assert.equal(val(s, 'summary', 'Type'), 'Desktop'); assert.equal(val(s, 'summary', 'Drives'), '1 TB + 4 TB + 512 GB'); assert.match(val(s, 'summary', 'Running since'), /3 days/);
  assert.equal(val(s, 'cpu', 'Maker'), 'AMD'); assert.equal(val(s, 'cpu', 'Base speed'), '3.70 GHz'); assert.equal(val(s, 'cpu', 'Kinds of core'), '4 fast + 8 efficient'); assert.equal(val(s, 'cpu', 'L1 cache (data)'), '4 × 32 KB, 8-way, 64-byte line'); assert.equal(val(s, 'cpu', 'L3 cache'), '32 MB, 16-way, 64-byte line'); assert.equal(val(s, 'cpu', 'Family, model, stepping'), '19, 21, 2 (hex)'); assert.equal(val(s, 'cpu', 'Instructions'), 'AVX2'); assert.equal(val(s, 'cpu', 'Virtualization'), 'On');
  assert.equal(val(s, 'ram', 'Slots'), '2 of 4 used'); assert.equal(val(s, 'ram', 'DIMM_A2'), '16 GB, DDR4, desktop size (DIMM), running at 3200 MT/s (made for 3600), 1.2 V, ECC, Kingston KF436'); assert.equal(val(s, 'ram', 'DIMM_B2'), '16 GB, DDR5, laptop size (SO-DIMM), running at 4800 MT/s, 1.1 V');
  assert.equal(val(s, 'board', 'Board version'), undefined); assert.equal(val(s, 'board', 'Secure Boot'), 'Off'); assert.equal(val(s, 'gpu0', 'Driver'), '32.0.15.6094 (560.94), 2024-08-01'); assert.equal(val(s, 'gpu0', 'Temperature now'), '55 °C');
  assert.equal(val(s, 'disk0', 'Kind'), 'NVMe solid state drive (SSD)'); assert.equal(val(s, 'disk0', 'Written so far'), '1 TB'); assert.equal(val(s, 'disk0', 'Life used'), '3%'); assert.equal(val(s, 'disk1', 'Kind'), 'Hard disk (HDD)'); assert.equal(val(s, 'disk1', 'Temperature now'), undefined); assert.match(val(s, 'disk2', 'State'), /Copy your files/);
  assert.equal(val(s, 'nets', 'LAN'), 'Connected, 2.5 Gbps'); assert.equal(val(s, 'nets', 'WLAN'), 'Not connected'); assert.equal(val(s, 'nets', 'Sound'), 'A'); assert.match(details.text(s), /PROCESSOR\r\nName: Example CPU 12-Core/);
});
test('PC details: a virtual PC that says almost nothing still works, and nothing is made up', () => {
  const p = PC(); Object.assign(p.board, { pc: 'Microsoft Corporation', pcModel: 'Virtual Machine' }); p.ram.sticks = []; p.gpus = []; p.disks = [{ name: 'Msft Virtual Disk', bytes: 0, bus: '', firmware: '', state: '', more: '' }]; p.cpu.parts = []; p.nets = []; p.sound = []; p.volumes = [];
  const s = details.shape(p), t = details.text(s); assert.equal(val(s, 'summary', 'Type'), 'Virtual machine'); assert.equal(val(s, 'ram', 'Slots'), undefined); assert.ok(!/undefined|NaN|null/.test(t), t);
});

const M = (o) => ({ when: 1, signin: 1, free: 50 * GB, total: 100 * GB, drive: 'C:', mem: 0.6, startup: 10, programs: 80, services: 12, bios: 9000, settle: 40, ...o });
test('before and after: better, worse, the same and not known', () => {
  const r = Object.fromEntries(measure.compare(M(), M({ signin: 2, free: 60 * GB, startup: 4, programs: 90, settle: null, mem: 0.61 })).map((x) => [x.name, x]));
  assert.equal(r['Free space on C:'].better, 1); assert.equal(r['Free space on C:'].after, '60.0 GB'); assert.equal(r['Programs that start with Windows'].better, 1); assert.equal(r['Programs running now'].better, -1); assert.equal(r['Memory in use'].better, 0); assert.deepEqual([r['Startup programs all open after'].better, r['Startup programs all open after'].after], [0, 'Not known']);
  assert.match(measure.compare(M(), M())[0].note, /Sign in again/);
});
test('startup time: only startup programs count, and one opened by hand later does not', () => {
  const st = [{ enabled: true, command: '"C:\\A b\\one.exe" --x' }, { enabled: true, command: '%PF%\\two.exe /y' }, { enabled: false, command: 'C:\\off.exe' }], p = (x, s) => ({ path: x, start: 1000 + s * 1000 }), env = { pf: 'C:\\PF' };
  assert.equal(measure.exe('%PF%\\two.exe /y', env), 'c:\\pf\\two.exe'); process.env.PF = 'C:\\PF';
  assert.equal(measure.settle({ signin: 1000, programs: [p('C:\\a B\\one.exe', 12), p('C:\\PF\\two.exe', 31), p('C:\\off.exe', 50), p('C:\\else.exe', 90), p('C:\\A b\\one.exe', 5000)] }, st), 31); assert.equal(measure.settle({ signin: 1000, programs: [] }, st), null); assert.equal(measure.settle({ signin: 0, programs: [] }, st), null);
});
test('quiet watch: the first look is the start, news is told once, and it is remembered', async () => {
  const d = tmp(), a = { key: 'a', kind: 'startup', name: 'A', detail: 'a.exe' }, b = { key: 'b', kind: 'task', name: 'B', detail: 'b.exe' }; let list = [a]; const q = quiet(d, async () => list);
  assert.deepEqual(await q.look(), []); assert.deepEqual(await q.look(), []); list = [a, b]; assert.deepEqual((await q.look()).map((x) => x.name), ['B']); assert.deepEqual(await q.look(), []); list = []; assert.deepEqual(await q.look(), []); list = [a, b]; assert.deepEqual(await q.look(), [], 'one failed look is not news'); assert.deepEqual((await quiet(d, async () => list).found()).map((x) => x.name), ['B']);
  fs.writeFileSync(path.join(d, 'quiet.json'), '{broken'); assert.deepEqual(await q.look(), []);
});
test('game mode: only what was held is let go, also after a crash, and a refusal leaves nothing paused', async () => {
  const d = tmp(), calls = []; let allow = (ids) => ids; const change = async (...a) => { calls.push([a[5], a[3]]); return { done: a[5] === 'on' ? allow(a[3].split(',')) : a[3].split(',') }; }, read = async () => [{ path: 'C:\\x.exe', name: 'X', bytes: 1, ids: ['1-100', '2-100'] }, { path: 'C:\\y.exe', name: 'Y', bytes: 1, ids: ['3-100'] }], g = gameMode(d, change, read);
  await assert.rejects(g.start(['C:\\none.exe']), /Nothing/); allow = (ids) => ids.filter((i) => i !== '3-100'); assert.deepEqual((await g.start(['C:\\x.exe', 'C:\\y.exe'])).left, ['Y']); await assert.rejects(g.start(['C:\\x.exe']), /already/);
  const again = gameMode(d, change, read); assert.equal(await again.isOn(), true); assert.equal((await again.stop()).count, 1); assert.deepEqual(calls.at(-1), ['off', '1-100,2-100']); assert.equal((await again.stop()).count, 0);
  allow = () => []; await assert.rejects(g.start(['C:\\y.exe']), /did not allow/); assert.equal(await g.isOn(), false);
  const bad = gameMode(tmp(), async (...a) => { calls.push([a[5]]); if (a[5] === 'on') throw new Error('no'); return {}; }, read); await assert.rejects(bad.start(['C:\\x.exe']), /no/); assert.deepEqual(calls.at(-1), ['off']); assert.equal(await bad.isOn(), false);
});
test('leftovers: only exact names in the usual places, never shared, used or linked folders', async () => {
  const r = tmp(), pf = path.join(r, 'PF'), loc = path.join(r, 'Local'), out = path.join(r, 'elsewhere'), mk = (...p) => { const f = path.join(...p); fs.mkdirSync(f, { recursive: true }); fs.writeFileSync(path.join(f, 'x'), 'abc'); return f; }, P = [pf, loc];
  const hit = mk(pf, 'Great Tool'), deep = mk(loc, 'Maker Inc', 'GreatTool'), inst = mk(pf, 'GTool'); mk(pf, 'Great Tool Pro'); mk(loc, 'Microsoft'); mk(out, 'Great Tool'); fs.symlinkSync(out, path.join(loc, 'Great-Tool'), 'junction');
  const app = { name: 'Great Tool 2.1.0 (x64)', by: 'Maker Inc.', place: inst }, l = await leftovers.find(app, [{ name: 'Other', place: '' }], P); assert.deepEqual(l.map((x) => x.path).sort(), [hit, inst, deep].sort()); assert.equal(l[0].bytes, 3);
  assert.deepEqual((await leftovers.find(app, [{ name: 'Other', place: path.join(hit, 'sub') }, { name: 'Z', place: inst }], P)).map((x) => x.path), [deep], 'a folder another program uses stays'); assert.deepEqual(await leftovers.find({ ...app, place: '' }, [{ name: 'Great Tool' }], P), [], 'still installed in another form');
  for (const a of [{ name: 'Microsoft', by: '', place: '' }, { name: 'x', by: '', place: pf }, { name: 'Zed Tool', by: '', place: path.join(out, 'Great Tool') }, { name: 'abc', by: '', place: '' }]) assert.deepEqual(await leftovers.find(a, [], P), [], a.name);
});
test('leftovers: the program’s own folders are noted before, and never a shared one', async () => {
  const pf = 'C:\\PF', P = [pf, 'C:\\Local'], own = (a, rest = []) => leftovers.homes({ name: 'Great Tool', by: 'Maker', place: '', ...a }, rest, P);
  assert.deepEqual(own({ place: 'C:\\PF\\Great Tool\\' }), ['C:\\PF\\Great Tool']); assert.deepEqual(own({ near: ['C:\\PF\\Maker\\GTool\\bin', 'C:\\PF\\Maker\\GTool\\uninst'] }), ['C:\\PF\\Maker\\GTool'], 'one answer, and not the folder of the maker');
  for (const p of ['C:\\PF', 'C:\\', 'C:\\PF\\Maker', 'C:\\PF\\Maker\\bin', 'C:\\Local\\Package Cache\\{1234-abcd}', 'C:\\PF\\Common Files\\Great Tool', 'C:\\Windows\\Great Tool', 'D:\\Great Tool', 'Great Tool', 'C:\\PF\\Microsoft']) assert.deepEqual(own({ place: p }), [], p);
  assert.deepEqual(own({ place: 'C:\\PF\\Great Tool' }, [{ name: 'Other', near: 'C:\\PF\\Great Tool\\Other' }]), [], 'another program lives in it'); assert.deepEqual(own({ place: 'C:\\PF\\Great Tool' }, [{ name: 'Other', place: 'C:\\PF\\' }]), ['C:\\PF\\Great Tool'], 'a program that names a whole shared place says nothing');
  let sent; const read = async (b) => { sent = JSON.parse(Buffer.from(b, 'base64')); return [{ id: 'b', group: 'class', name: 'x', key: 'HKCU\\a' }, { id: 'a', group: 'service', name: 's', path: 'p', key: 'HKLM\\s', all: true }, { id: 'a', group: 'service', name: 's' }]; };
  const app = { name: 'Great Tool 2.0', by: 'Maker', place: '' }, r = await leftovers.all(app, ['C:\\PF\\Great Tool'], [], read, []); assert.deepEqual(r.items.map((x) => [x.id, x.part]), [['a', 'service'], ['b', 'registry']]); assert.deepEqual(sent, { homes: ['C:\\PF\\Great Tool'], name: 'greattool', by: 'maker' });
  for (const rest of [[{ name: 'Great Tool Plugins' }], [{ name: 'Zed', by: 'Great Tool' }]]) { await leftovers.all(app, ['x'], rest, read, []); assert.equal(sent.name, '', 'the name alone proves nothing then'); }
});
test('internet speed: real bytes over real time, stops when asked, and says plainly why it failed', async () => {
  const slow = (n) => new Response(new ReadableStream({ async pull(c) { if (n <= 0) return c.close(); await new Promise((r) => setTimeout(r, 20)); const b = Math.min(n, 25000); n -= b; c.enqueue(new Uint8Array(b)); } })); // each of the 4 connections gets 25,000 bytes about every 20-30 ms
  const up = []; const get = async (u, o) => { if (o?.method === 'POST') { up.push(o.body.length); await new Promise((r) => setTimeout(r, 50)); return new Response(''); } return slow(Number(/bytes=(\d+)/.exec(u)[1])); };
  const seen = [], r = await speed.run({ get, time: 1500, report: (d) => seen.push(d.part) }); assert.ok(r.down > 10 && r.down < 41, String(r.down)); assert.ok(r.up > 20, String(r.up)); assert.ok(r.used > 1e6); assert.ok(seen.every((x) => x >= 0 && x <= 1));
  assert.equal(speed.rate([[0, 0], [1000, 5e6], [2000, 6e6], [3000, 7e6]]), 8, 'the start-up burst does not count');
  let n = 0; assert.deepEqual(await speed.run({ get, time: 1500, stopped: () => ++n > 12 }), { stopped: true });
  await assert.rejects(speed.run({ get: async () => { throw new Error('x'); } }), /could not be reached/); await assert.rejects(speed.run({ get: async () => new Response('', { status: 429 }) }), /short break/);
});
test('Wi-Fi lines become plain words', () => {
  const [a, b, c] = speed.wifi(['Card|1|Home|82|866000|400000|10|9|44|-51|0', 'Card|1||0|0|0|0|0|0|0|5', 'Card|4||0|0|0|0|0|0|0|0']); assert.deepEqual([a.on, a.kind, a.safe, a.band, a.down, a.dbm, a.weak], [true, 'Wi-Fi 6 (802.11ax)', 'WPA3', '5 or 6 GHz', 866, -51, false]); assert.equal(b.blocked, true); assert.equal(c.on, false);
});
test('drivers: official makers only, repeats once, and unplugged devices are not problems', () => {
  const r = drivers.shape({ pc: 'Dell Inc.', model: 'XPS', makers: ['NVIDIA', 'GenuineIntel'], list: [{ name: 'Z', by: 'b', version: '1', date: '', kind: 'SYSTEM' }, { name: 'G', by: 'b', version: '1', date: '', kind: 'DISPLAY' }, { name: 'G', by: 'b', version: '1', date: '', kind: 'DISPLAY' }], problems: [{ name: 'gone', code: 45 }, { name: 'off', code: 22 }, { name: 'none', code: 28 }, { name: 'odd', code: 77 }] });
  assert.deepEqual(r.makers.map((m) => m.id), ['Dell', 'NVIDIA', 'Intel']); assert.deepEqual(r.list.map((x) => x.name), ['G', 'Z']); assert.deepEqual(r.problems.map((p) => [p.name, p.off]), [['off', true], ['none', false], ['odd', false]]); for (const [, , u] of drivers.MAKERS) assert.match(u, /^https:\/\/(www|support)\.[a-z]+\.com\//);
});
test('my setup: names are made safe for a web page', () => { const p = move.page([{ id: 'A.B', name: '<img src=x onerror=alert(1)>' }]); assert.ok(!p.includes('<img')); assert.match(p, /winget install --id A\.B --exact/); assert.match(move.text([{ id: 'A.B', name: 'N' }]), /1 program\r\n/); });
test('languages: every line is complete, and every menu entry is translated', () => {
  const c = vm.createContext({ document: { documentElement: {} } }), src = fs.readFileSync(path.join(__dirname, '../src/ui/lang.js'), 'utf8'), app = ['ui/app', 'ui/more', 'ui/care', 'ui/drives', 'ui/start', 'ui/write', 'ui/prompt', 'ui/deep', 'checks', 'details', 'diagnose', 'drivers', 'updates', 'main'].map((f) => fs.readFileSync(path.join(__dirname, `../src/${f}.js`), 'utf8')).join('\n');
  vm.runInContext(src + ';globalThis.L=LINES;globalThis.IDS=Object.keys(LANGS)', c); assert.equal(c.IDS.join(), 'en,de,fr,ja,ko,hi,es,pt'); for (const l of c.L) { assert.equal(l.length, 8, l[0]); for (const x of l) assert.deepEqual([...x.matchAll(/\{\d\}/g)].map(String).sort(), [...l[0].matchAll(/\{\d\}/g)].map(String).sort(), 'a number is missing: ' + x); assert.ok(l.every((x) => x.trim()), l[0]); assert.ok(app.includes(l[0].replace("'", "\\'")), 'not used any more: ' + l[0]); } const keys = c.L.map((l) => l[0]); assert.equal(new Set(keys).size, keys.length, 'a line is there twice');
  for (const [, t] of app.matchAll(/^(?: {2}[a-z0-9]+:|PAGES\.[a-z]+ =) \['([^']+)', async/gm)) assert.ok(keys.includes(t), 'title without a translation: ' + t);
});
