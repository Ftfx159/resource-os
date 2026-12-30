const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const B = require('../src/browsers');
const ID = 'abcdefghijklmnopabcdefghijklmnop', PART = 'ponmlkjihgfedcbaponmlkjihgfedcba', put = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof t === 'string' ? t : JSON.stringify(t)); return f; };
// A pretend browser in a temporary folder
function pretend() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ros-care-')), D = path.join(root, 'Default'), ext = (id, v, m) => put(path.join(D, 'Extensions', id, v, 'manifest.json'), { version: v, ...m });
  ext(ID, '9.0_0', { name: 'Old name' }); ext(ID, '10.0_0', { name: '__MSG_App__', default_locale: 'en', content_scripts: [{ matches: ['*://*/*'] }] }); put(path.join(D, 'Extensions', ID, '10.0_0', '_locales', 'en', 'messages.json'), { app: { message: 'Nice\u202e tool' } }); ext(PART, '1', { name: 'Part of the browser' });
  put(path.join(D, 'Preferences'), { keep: 1, profile: { name: 'Me', content_settings: { exceptions: { notifications: { 'https://a.example:443,*': { setting: 1 }, 'https://b.example:443,*': { setting: 2 } } } } }, extensions: { settings: { [PART]: { location: 5 }, [ID]: { location: 1, disable_reasons: [1] } } } });
  put(path.join(D, 'Cache', 'x'), 'page'); put(path.join(D, 'History'), 'h'); put(path.join(D, 'Network', 'Cookies'), 'c'); put(path.join(D, 'Login Data'), 'secret'); put(path.join(D, 'Bookmarks'), 'b'); return { conf: { id: 'chrome', name: 'Pretend', root, exe: 'chrome.exe' }, D };
}
test('browsers: the add-on in use is named, parts of the browser are not listed, and who forced it is told', async () => {
  const { conf } = pretend(), [b] = await B.look([conf], [{ id: 'm1', browser: 'chrome', addon: ID, group: 'policy', all: true }, { managed: false }], [{ path: 'C:\\x\\chrome.exe', open: [] }]), p = b.profiles[0]; assert.equal(b.open, 'quiet'); assert.equal(p.addons.length, 1);
  const a = p.addons[0]; assert.equal(a.name, 'Nice  tool'); assert.equal(a.version, '10.0_0'); assert.ok(a.wide && a.off); assert.equal(a.by, 'rule'); assert.deepEqual(a.marks, [{ id: 'm1', all: true }]); assert.deepEqual(p.sites, ['a.example']); assert.ok(p.cache > 0);
});
test('browsers: cleaning takes only what was chosen, never passwords or bookmarks', async () => {
  const { conf, D } = pretend(), wipe = async (d) => { const n = fs.existsSync(d) ? fs.readdirSync(d).length : 0; fs.rmSync(d, { recursive: true, force: true }); return { files: n, bytes: n, left: 0 }; }; await B.clean(conf, ['history'], wipe); assert.ok(!fs.existsSync(path.join(D, 'History')) && fs.existsSync(path.join(D, 'Network', 'Cookies')) && fs.existsSync(path.join(D, 'Cache', 'x')));
  await B.clean(conf, ['cache', 'cookies'], wipe); assert.ok(!fs.existsSync(path.join(D, 'Network', 'Cookies')) && !fs.existsSync(path.join(D, 'Cache', 'x'))); assert.equal(fs.readFileSync(path.join(D, 'Login Data'), 'utf8'), 'secret'); assert.ok(fs.existsSync(path.join(D, 'Bookmarks'))); await assert.rejects(B.clean(conf, ['passwords'], wipe), /Nothing/);
});
test('browsers: a stopped website can come back, and other settings stay', async () => {
  const { D } = pretend(), f = path.join(D, 'Preferences'), before = JSON.parse(fs.readFileSync(f)); const was = await B.quietSites(D, ['a.example']), now = JSON.parse(fs.readFileSync(f)); assert.deepEqual(Object.keys(now.profile.content_settings.exceptions.notifications), ['https://b.example:443,*']); assert.equal(now.keep, 1);
  await assert.rejects(B.quietSites(D, ['none.example']), /Nothing/); await B.sitesBack(D, was); const o = (x) => Object.entries(x.profile.content_settings.exceptions.notifications).sort(); assert.deepEqual(o(JSON.parse(fs.readFileSync(f))), o(before));
});
test('browsers: only a profile that was found can be changed', () => { const list = [{ id: 'chrome' }]; for (const p of ['..', 'a\\..\\..', '..\\x', 'a/b']) assert.throws(() => B.find(list, 'chrome', p)); assert.throws(() => B.find([], 'chrome', 'Default')); assert.ok(B.find(list, 'chrome', 'Profile 1').dir.endsWith('Profile 1')); });
