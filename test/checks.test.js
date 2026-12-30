const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { folderSize } = require('../src/checks'), { tidy, load, CATEGORIES } = require('../src/store');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ros-'));

test('folder size counts nested files, skips links and new files when asked', async () => {
  const d = tmp(), other = tmp();
  fs.mkdirSync(path.join(d, 'a/b/c'), { recursive: true });
  fs.writeFileSync(path.join(d, 'a/b/c/x'), Buffer.alloc(1000)); fs.writeFileSync(path.join(d, 'y'), Buffer.alloc(500));
  fs.writeFileSync(path.join(other, 'big'), Buffer.alloc(9000)); fs.symlinkSync(other, path.join(d, 'link'), 'junction');
  assert.deepEqual(await folderSize(d), { bytes: 1500, files: 2, complete: true });
  fs.utimesSync(path.join(d, 'y'), new Date(0), new Date(0));
  assert.equal((await folderSize(d, { olderThan: 86400000 })).bytes, 0, 'made here just now, so not old');
  require('node:child_process').execFileSync('powershell.exe', ['-NoProfile', '-Command', `[IO.File]::SetCreationTime('${path.join(d, 'y')}', [DateTime]'2020-01-01')`]);
  assert.equal((await folderSize(d, { olderThan: 86400000 })).bytes, 500);
  assert.equal((await folderSize(d, { deadline: 0 })).complete, false);
  assert.equal((await folderSize(path.join(d, 'missing'))).files, 0);
});
const feed = { sections: [{ title: 'T', items: [
  { id: '1', name: 'Good', tags: ['Windows'], downloadUrl: 'https://a.example/x.exe' }, { id: '1', name: 'Twice', tags: ['Windows'], officialUrl: 'https://a.example' },
  { id: '2', name: 'Bad link', tags: ['Windows'], officialUrl: 'javascript:alert(1)' }, { id: '3', name: 'Linux', tags: ['Linux'], officialUrl: 'https://a.example' }] }] };
test('the store keeps only safe links and shows each item once', () => assert.deepEqual(tidy(feed).items.map((i) => i.name), ['Good', 'Linux']));
test('the store works offline from the saved copy', async () => {
  const d = tmp(), down = async () => { throw new Error('offline'); };
  assert.deepEqual((await load(d, 'giveaways', down)).items, []);
  assert.equal((await load(d, 'giveaways', async () => ({ ok: true, json: async () => feed }))).offline, false);
  const r = await load(d, 'giveaways', down); assert.equal(r.offline, true); assert.equal(r.items.length, 2);
  assert.ok((await load(d, 'os', down)).items.length > 40, 'the copy inside the app'); await assert.rejects(load(d, '../x', down));
});
test('a list the website is still making is asked for once more, and only when nothing is saved', async () => {
  const d = tmp(), late = () => { throw new DOMException('slow', 'TimeoutError'); }; let n = 0;
  const r = await load(d, 'giveaways', async () => { if (!n++) late(); return { ok: true, json: async () => feed }; }, 0); assert.equal(n, 2); assert.equal(r.fresh, true);
  n = 0; assert.equal((await load(d, 'giveaways', async () => { n++; late(); }, 0)).items.length, 2); assert.equal(n, 1);
  n = 0; const g = await load(tmp(), 'giveaways', async () => { n++; return { ok: false, status: 503 }; }, 0); assert.equal(n, 2); assert.equal(g.offline, false);
  n = 0; assert.equal((await load(tmp(), 'giveaways', async () => { n++; throw new TypeError('fetch failed'); }, 0)).offline, true); assert.equal(n, 1);
});
test('many saves of one file at the same time all work, and the last one stays', async () => {
  const save = require('../src/save'), f = path.join(tmp(), 'new folder', 'x.json');
  await Promise.all(Array.from({ length: 60 }, (_, n) => save(f, { n }))); assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).n, 59); assert.deepEqual(fs.readdirSync(path.dirname(f)), ['x.json']);
});
test('a new version is kept only from our releases and only with the right fingerprint', async () => {
  const updates = require('../src/updates'), { createHash } = require('node:crypto'), data = Buffer.alloc(300000, 5), sha256 = createHash('sha256').update(data).digest('hex'), d = path.join(tmp(), 'updates');
  const url = 'https://github.com/Ftfx159/resource-os/releases/download/v9.9.9/Resource-OS-Setup-9.9.9.exe', n = { version: '9.9.9', url, sha256 }; let asked = 0; const seen = [];
  const get = async () => { asked++; return new Response(new Blob([data]).stream(), { headers: { 'content-length': String(data.length) } }); };
  for (const u of [url.replace('Ftfx159', 'other'), url.replace('https', 'http'), url + '?x', url.replace('v9.9.9', 'v9.9.8'), 'https://github.com.evil.example/Ftfx159/resource-os/releases/download/v9.9.9/Resource-OS-Setup-9.9.9.exe', undefined]) await assert.rejects(updates.download({ ...n, url: u }, d, () => {}, get), /only be downloaded from the website/);
  await assert.rejects(updates.download({ ...n, sha256: undefined }, d, () => {}, get)); assert.equal(asked, 0);
  await assert.rejects(updates.download({ ...n, sha256: '0'.repeat(64) }, d, () => {}, get), /not the official one/); assert.deepEqual(fs.readdirSync(d), []);
  await assert.rejects(updates.download(n, d, () => {}, async () => { throw new Error('offline'); }), /did not finish/); assert.deepEqual(fs.readdirSync(d), []);
  const f = await updates.download(n, d, (p) => seen.push(p.part), get); assert.equal(fs.statSync(f).size, data.length); assert.equal(seen.at(-1), 1); assert.deepEqual(fs.readdirSync(d), ['Resource-OS-Setup-9.9.9.exe']);
  const was = asked; await updates.download(n, d, () => {}, get); assert.equal(asked, was); fs.writeFileSync(f, 'changed'); await updates.download(n, d, () => {}, get); assert.equal(asked, was + 1); assert.equal(fs.statSync(f).size, data.length);
});
test('the Store has 11 lists before the website ever answers, and no offer that can expire', async () => {
  const d = tmp(), dead = async () => { throw new Error('offline'); };
  for (const c of CATEGORIES.filter((x) => x.id !== 'giveaways')) { const x = await load(d, c.id, dead, 1); assert.ok(x.items.length >= 10 && x.sections.length && x.saved, c.name); assert.ok(x.items.every((i) => !i.ends && i.link.startsWith('https://')), c.name); }
});
test('all 12 categories show something', async () => {
  const d = tmp(), r = await Promise.all(CATEGORIES.map((c) => load(d, c.id)));
  assert.equal(r.length, 12); r.forEach((x, i) => { console.log('    ', CATEGORIES[i].name, x.items.length, x.fresh ? 'live' : 'saved'); assert.ok(x.items.length >= 10 && x.sections.length, CATEGORIES[i].name); assert.ok(x.items.every((y) => y.link.startsWith('https://') && y.label)); });
});
const { findings, report } = require('../src/checkup'), { diff } = require('../src/changes'), { judge } = require('../src/filecheck');
const GB = 1024 ** 3, now = Date.parse('2026-12-30');
const ok = () => ({ pc: { diskFree: 200 * GB, diskTotal: 500 * GB, drive: 'C:', memUsed: 8 * GB, memTotal: 16 * GB, uptime: 90000 }, startup: [{ enabled: true }], busy: { memory: [{ name: 'Big', bytes: 5 * GB }], cpu: [] }, health: { antivirus: [{ name: 'AV', on: true, old: false }], firewall: [true, true, true], updated: '2026-12-20', drives: [{ name: 'D', status: 'OK' }], battery: { design: 100, full: 90, cycles: 5 } } });
const state = (d) => Object.fromEntries(findings(d, now).map((f) => [f.title, f.state]));
test('the check-up praises a healthy PC and finds each problem', () => {
  assert.ok(Object.values(state(ok())).every((s) => s === 'good'));
  const cases = { 'Free space': (d) => { d.pc.diskFree = GB; }, Memory: (d) => { d.pc.memUsed = 15.5 * GB; }, 'Programs that start with Windows': (d) => { d.startup = Array(20).fill({ enabled: true }); }, 'Last restart': (d) => { d.pc.uptime = 20 * 86400; }, Antivirus: (d) => { d.health.antivirus = []; }, Firewall: (d) => { d.health.firewall = [true, false, true]; }, 'Windows updates': (d) => { d.health.updated = '2026-09-01'; }, Drives: (d) => { d.health.drives[0].status = 'Pred Fail'; }, Battery: (d) => { d.health.battery.full = 30; } };
  for (const [k, f] of Object.entries(cases)) { const d = ok(); f(d); const s = state(d); assert.equal(s[k], 'look', k); assert.equal(Object.values(s).filter((x) => x === 'look').length, 1, k); }
  const d = ok(); d.health = { antivirus: null, firewall: [], updated: null, drives: [], battery: null }; assert.equal(Object.values(state(d)).filter((x) => x === 'unknown').length, 4);
});
test('the saved report cannot carry code', () => { const d = ok(); d.busy.memory[0].name = '<script>x</script>'; assert.ok(!report({ when: now, pc: { ...d.pc, windows: 'W', build: '1', cpu: 'C' }, busy: d.busy, findings: findings(d, now) }).includes('<script')); });
test('what changed: new, changed, updated and gone, without noise from version numbers', () => {
  const x = (key, name, detail, kind = 'task') => ({ kind, key, name, detail });
  const r = diff([x('a', 'A', 'a.exe'), x('b', 'B', 'b.exe'), x('g', 'G', 'C:\\1.2.3\\g.exe'), x('p', 'P', '1.0', 'app')], [x('a', 'A', 'evil.exe'), x('g', 'G', 'C:\\1.2.4\\g.exe'), x('n', 'N', 'n.exe'), x('p', 'P', '1.1', 'app')]);
  assert.deepEqual([r.added, r.changed, r.updated, r.gone].map((l) => l.map((i) => i.name).join()), ['N', 'A', 'P', 'B']);
});
test('check a file: every kind of answer', () => {
  const j = (name, o = {}) => judge({ name, program: false, sign: '', signer: '', ...o }).state;
  assert.equal(j('invoice.pdf.exe', { program: true, sign: 'Valid', signer: 'X' }), 'bad'); assert.equal(j('photo.jpg', { program: true }), 'bad'); assert.equal(j('a.exe', { program: true, sign: 'HashMismatch', signer: 'X' }), 'bad');
  assert.equal(j('a.exe', { program: true, sign: 'Valid', signer: 'X' }), 'good'); assert.equal(j('a.exe', { program: true, sign: 'NotSigned' }), 'care'); assert.equal(j('a.exe', { program: true, sign: 'UnknownError', signer: 'X' }), 'care'); assert.equal(j('a.bat'), 'care'); assert.equal(j('photo.jpg'), 'info');
});

const updates = require('../src/updates'), files = require('../src/files'), privacy = require('../src/privacy'), checks = require('../src/checks');
test('the update list is read from the table, and odd lines are left out', () => {
  const t = ['\r   - \r                 \rName          Id              Version  Available', '-------------------------------------------------', 'Git           Git.Git         2.56.0.4 2.56.1.2', 'Some App 2    Maker.App_x-1   < 1.0    2.0', 'A name th…    Maker.Long…     1.0      2.0', 'Broken line', '2 upgrades available.', '', 'Later table   X.Y             1        2'].join('\r\n');
  assert.deepEqual(updates.parse(t), [{ id: 'Git.Git', name: 'Git', version: '2.56.0.4', next: '2.56.1.2' }, { id: 'Maker.App_x-1', name: 'Some App 2', version: '< 1.0', next: '2.0' }]);
  assert.deepEqual(updates.parse('No installed package found.'), []); assert.deepEqual(updates.parse(''), []);
});
test('a newer Resource OS is noticed, and nonsense is ignored', async () => {
  assert.ok(updates.newer('0.10.0', '0.9.9')); assert.ok(!updates.newer('0.4.0', '0.4.0')); assert.ok(!updates.newer('0.3.9', '0.4.0'));
  const say = (v, ok = true) => async () => ({ ok, json: async () => ({ version: v }) });
  assert.equal((await updates.self('0.4.0', say('0.5.0'))).version, '0.5.0'); assert.ok((await updates.self('0.4.0', say('0.4.0'))).latest); assert.ok((await updates.self('0.4.0', say('<b>9.0.0'))).failed); assert.ok((await updates.self('0.4.0', say('9.0.0', false))).failed);
  assert.ok((await updates.self('0.4.0', async () => { throw new Error('offline'); })).failed);
});
test('copies are found by content, never by name, link or folder shortcut', async () => {
  const d = tmp(), MB = 1048576, put = (p, b, t) => { const f = path.join(d, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); if (t) fs.utimesSync(f, t, t); return f; };
  const a = require('node:crypto').randomBytes(2 * MB), b = Buffer.from(a); b[b.length - 1] ^= 1;
  const first = put('a/one.bin', a, new Date(2020, 1, 1)), copy = put('b/two.dat', a), almost = put('b/one.bin', b); put('small1', 'x'); put('small2', 'x'); put('node_modules/c.bin', a);
  fs.linkSync(first, path.join(d, 'hardlink.bin')); fs.symlinkSync(path.join(d, 'a'), path.join(d, 'j'), 'junction');
  const r = await files.scan([d, path.join(d, 'a')], { big: 2 * MB });
  assert.equal(r.complete, true); assert.equal(r.groups.length, 1); assert.equal(r.groups[0].length, 2); assert.ok(r.groups[0].some((f) => f.path === copy)); assert.ok(!r.groups[0].some((f) => f.path === almost)); assert.equal(r.big.length, 3);
  // moving: pretend bin, so nothing is really removed
  const bin = [], trash = async (p) => { bin.push(p); }, [x, y] = r.groups[0].map((f) => f.path);
  await assert.rejects(files.remove(r, [x, y], trash), /at least one copy/); await assert.rejects(files.remove(r, ['C:\\Windows\\explorer.exe'], trash), /not in the list/); await assert.rejects(files.remove(r, [], trash)); await assert.rejects(files.remove(null, [x], trash)); assert.deepEqual(bin, []);
  assert.deepEqual(await files.remove(r, [y], trash), { files: 1, bytes: 2 * MB, left: 0, gone: [y] });
  fs.appendFileSync(y, 'changed'); assert.equal((await files.remove(r, [y], trash)).left, 1, 'a changed file stays');
  await assert.rejects(files.remove(r, [x], trash), /at least one copy/, 'the other copy is no longer the same');
  assert.equal((await files.scan([d], { limit: -1 })).complete, false);
});
test('browser cleaning only touches cache folders', async () => {
  const d = tmp(); for (const p of ['Google\\Chrome\\User Data\\Default', 'Google\\Chrome\\User Data\\Profile 2', 'Google\\Chrome\\User Data\\System Profile', 'Mozilla\\Firefox\\Profiles\\ab.default']) fs.mkdirSync(path.join(d, p), { recursive: true });
  const l = (await checks.browserCaches(d)).map((p) => path.relative(d, p)); assert.equal(l.length, 7); assert.ok(l.every((p) => /\\(Cache|Code Cache|GPUCache|cache2)$/.test(p))); assert.ok(!l.some((p) => p.includes('System Profile')));
  assert.deepEqual(await checks.browserCaches(path.join(d, 'none')), []);
});
test('the privacy switches are well formed and stay in the settings of this person', async () => {
  assert.equal(new Set(privacy.LIST.map((s) => s.id)).size, privacy.LIST.length);
  for (const s of privacy.LIST) { assert.match(s.id, /^[a-z]+$/); assert.ok([1, 2, 3].includes(s.level) && ['ads', 'track', 'calm'].includes(s.group), s.id); for (const [place, name, off, on] of s.set) { assert.match(place, /^(Software\\Microsoft\\(Windows\\CurrentVersion\\|Siuf\\Rules$|InputPersonalization$)|System\\GameConfigStore$|Control Panel\\International\\)/); assert.ok(name); assert.notEqual(off, on); assert.ok(!/Defender|WindowsUpdate|Policies/i.test(place + name)); } }
  const l = await privacy.list(checks.readPc); assert.equal(l.length, privacy.LIST.length); for (const s of l) assert.equal(s.values.length, privacy.LIST.find((x) => x.id === s.id).set.length, s.id);
});
test('Debloat remembers what was cleared, and notices when it comes back', () => {
  const { wanted, returned } = require('../src/debloat'), sw = (id, on = true) => ({ id, name: id, on }), app = (id) => ({ id, name: id });
  // newest first, like the timeline
  const t = [
    { kind: 'keep', title: 'Kept: c', keep: ['c'] },
    { kind: 'privacy', title: 'Switched on: b', undo: { privacy: { b: [0] } } },
    { kind: 'builtin', title: 'Removed x', undo: { builtin: 'x' } },
    { kind: 'debloat', title: 'Debloated Windows', undone: 5, undo: { debloat: { privacy: { d: [1] }, apps: ['y'] } } },
    { kind: 'debloat', title: 'Debloated Windows', undo: { debloat: { privacy: { a: [1], b: [1], c: [null] }, apps: ['z', 'w'] } } },
    { kind: 'clean', title: 'Cleaned' },
  ];
  const w = wanted(t); assert.deepEqual([...w.off], ['a']); assert.deepEqual([...w.gone].sort(), ['w', 'x', 'z']);
  const r = returned(t, [sw('a'), sw('b'), sw('c'), sw('d')], [app('x'), app('y')]); assert.deepEqual(r.switches.map((s) => s.id), ['a']); assert.deepEqual(r.apps.map((a) => a.id), ['x']);
  assert.deepEqual(returned(t, [sw('a', false)], []), { switches: [], apps: [] }); assert.deepEqual(returned([], [sw('a')], [app('x')]), { switches: [], apps: [] });
});
test('the Debloat list never holds a part Windows needs, and mail, chat and music are not chosen by themselves', () => {
  const list = require('../src/builtin'); for (const a of list) assert.ok([2, 3].includes(a.level), a.name);
  assert.ok(!list.some((a) => /WindowsStore|SecHealth|Photos|Calculator|Notepad|WindowsCamera|WindowsTerminal|DesktopAppInstaller|VCLibs|Edge/i.test(a.id)));
  for (const n of ['WhatsApp', 'Spotify', 'Outlook (new)', 'Phone Link', 'Movies & TV']) assert.equal(list.find((a) => a.name === n).level, 3, n);
});
