// These tests delete files and change settings, so they run only on GitHub's throwaway PCs.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const skip = process.env.GITHUB_ACTIONS !== 'true' && 'only on a throwaway PC';
const { cleanFolder, b64 } = require('../src/actions'), checks = require('../src/checks'), history = require('../src/history');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ros-')), DAY = 86400000, old = new Date(Date.now() - 3 * DAY);
const put = (p, n, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(n)); if (t) fs.utimesSync(p, t, t); };
const ps = (c) => execFileSync(checks.POWERSHELL, ['-NoProfile', '-Command', `$PSModuleAutoLoadingPreference='None'; 'Microsoft.PowerShell.Management','Microsoft.PowerShell.Utility','Appx' | % { Import-Module "$PSHOME\\Modules\\$_" }; ` + c], { encoding: 'utf8' }).trim();
const aged = (d) => ps(`$t=(Get-Date).AddDays(-3); foreach ($i in @(Get-Item -LiteralPath '${d}') + @(Get-ChildItem -LiteralPath '${d}' -Recurse -Force)) { if ($i.PSIsContainer -or $i.LastWriteTime -lt $t.AddDays(1)) { $i.CreationTime=$t } }`); // files that were also made here days ago, like real leftovers
const change = (...a) => execFileSync(checks.POWERSHELL, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', checks.script('change-pc.ps1'), ...a], { encoding: 'utf8' }).trim();

test('cleaning removes only old files and never goes through links', { skip }, async () => {
  const d = tmp(), safe = tmp();
  put(path.join(d, 'old/a.tmp'), 100, old); put(path.join(d, 'old/deep/b.tmp'), 50, old); put(path.join(d, 'new.tmp'), 10); put(path.join(d, 'mixed/new.tmp'), 10); put(path.join(d, 'mixed/old.tmp'), 7, old);
  put(path.join(d, 'top.tmp'), 5, old); aged(d); put(path.join(d, 'project/lib/unpacked-today.js'), 9, old); put(path.join(d, 'unpacked-today.zip'), 9, old);
  put(path.join(safe, 'photo.jpg'), 999, old); fs.symlinkSync(safe, path.join(d, 'link'), 'junction');
  assert.equal((await checks.folderSize(d, { olderThan: DAY })).bytes, 155, 'the page counts the same files');
  assert.deepEqual(await cleanFolder(d, DAY), { files: 3, bytes: 155, left: 1 });
  for (const p of [path.join(safe, 'photo.jpg'), ...['link', 'new.tmp', 'mixed/new.tmp', 'mixed/old.tmp', 'project/lib/unpacked-today.js', 'unpacked-today.zip'].map((x) => path.join(d, x))]) assert.ok(fs.existsSync(p), p);
});
test('cleaning tells how far it is and stops when asked', { skip }, async () => {
  const d = tmp(), seen = []; for (let i = 0; i < 20; i++) put(path.join(d, `f${i}.tmp`), 10, old); aged(d);
  const r = await cleanFolder(d, DAY, (n) => { seen.push(n.files); return n.files === 5; }); assert.equal(r.files, 5); assert.deepEqual(seen, [1, 2, 3, 4, 5]); assert.equal(fs.readdirSync(d).length, 15);
});
test('cleaning refuses drives, main folders and unclear places, and skips a folder that is a link', { skip }, async () => {
  for (const p of ['C:\\', 'C:\\Windows', 'C:\\Users', 'Temp', '', 'C:\\Users\\x\\..\\..\\Windows']) await assert.rejects(cleanFolder(p), undefined, p);
  const safe = tmp(), l = path.join(tmp(), 'l'); put(path.join(safe, 'x'), 5, old); fs.symlinkSync(safe, l, 'junction');
  assert.equal((await cleanFolder(l)).files, 0); assert.ok(fs.existsSync(path.join(safe, 'x')));
});
test('a file in use is left and counted', { skip }, async () => {
  const d = tmp(), f = path.join(d, 'busy.tmp'); put(f, 5, old);
  const lock = spawn(checks.POWERSHELL, ['-NoProfile', '-Command', `$s=[IO.File]::Open('${f}','Open','Read','None');'ready';Start-Sleep 30`]);
  await new Promise((r) => lock.stdout.once('data', r));
  try { assert.deepEqual(await cleanFolder(d), { files: 0, bytes: 0, left: 1 }); } finally { lock.kill(); }
});
test('the timeline keeps order, marks undo and survives a damaged file', { skip }, async () => {
  const d = tmp(), t = history(d); assert.deepEqual(await t.list(), []);
  const [a] = await Promise.all([t.add({ title: 'one' }), t.add({ title: 'two' })]); await t.undone(a.id);
  assert.deepEqual((await t.list()).map((x) => [x.title, Boolean(x.undone)]), [['two', false], ['one', true]]);
  fs.writeFileSync(path.join(d, 'timeline.json'), '{broken'); assert.deepEqual(await t.list(), []); assert.ok(fs.readdirSync(d).some((f) => f.includes('damaged')));
});
test('the startup switch writes what Windows expects, and only for a known entry', { skip }, () => {
  const base = 'HKCU:\\Software\\ResourceOS-Test', name = `Test "é' $(1)`;
  ps(`New-Item '${base}\\Run' -Force | Out-Null; [Microsoft.Win32.Registry]::SetValue((Get-Item '${base}\\Run').Name,[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(name)}')),'C:\\none.exe')`);
  const run = (n, to) => JSON.parse(change('-What', 'startup', '-Name64', b64(n), '-To', to, '-Base', base)), flag = () => ps(`$k=Get-Item '${base}\\Explorer\\StartupApproved\\Run'; $b=$k.GetValue($k.GetValueNames()[0]); '' + $b[0] + ' ' + $b.Length`);
  assert.ok(run(name, 'off').ok); assert.equal(flag(), '3 12'); assert.ok(run(name, 'on').ok); assert.equal(flag(), '2 12');
  assert.match(run('Unknown', 'off').error, /no longer/);
});
test('every Windows app on the list can come back from the Store for free', { skip }, async () => {
  const list = require('../src/builtin'); assert.equal(new Set(list.map((a) => a.id)).size, list.length);
  await Promise.all(list.map(async (a) => {
    const r = await fetch(`https://displaycatalog.mp.microsoft.com/v7.0/products/lookup?alternateId=PackageFamilyName&value=${a.id}&market=US&languages=en-US&fieldsTemplate=Details`, { signal: AbortSignal.timeout(30000) });
    const p = (await r.json()).Products?.[0], av = p.DisplaySkuAvailabilities.flatMap((d) => d.Availabilities);
    assert.equal(p.ProductId, a.store, a.name); assert.equal(p.Properties.PackageFamilyName.toLowerCase(), a.id.toLowerCase(), a.name);
    assert.ok(av.some((x) => x.Actions?.includes('Purchase') && x.OrderManagementData?.Price?.ListPrice === 0), a.name + ' is not free to install');
  }));
});
test('reading the PC is quick', { skip }, async () => {
  for (const k of ['startup', 'apps', 'builtin']) { const t = Date.now(); await checks[k](); assert.ok(Date.now() - t < 10000, `${k} took ${Date.now() - t} ms`); }
});
test('apps outside the list are refused', { skip }, async () => {
  const act = require('../src/actions')(history(tmp()));
  for (const id of ['Microsoft.WindowsStore_8wekyb3d8bbwe', 'Microsoft.SecHealthUI_8wekyb3d8bbwe', '*', undefined]) await assert.rejects(act.removeBuiltin(id), /no longer installed/);
  assert.throws(() => change('-What', 'removebuiltin', '-Family', '*'));
});
test('uninstall refuses anything that is not an installed app', { skip }, () => {
  for (const k of ['HKEY_CURRENT_USER\\Software\\Other', 'HKEY_LOCAL_MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\a\\b', 'calc.exe'])
    assert.match(JSON.parse(change('-What', 'uninstall', '-Key64', b64(k))).error, /not an installed app/);
});
test('the privacy script takes only its own switches and plain numbers', { skip }, () => {
  for (const v of ['nothing=0', 'adid=0,0', 'adid=0;nothing=1']) assert.match(JSON.parse(change('-What', 'privacy', '-Set', v)).error, /not one of the switches/, v);
  for (const v of ['adid=0 ;calc', 'adid=$(calc)', 'adid', '']) assert.throws(() => change('-What', 'privacy', '-Set', v), undefined, v);
});
test('Debloat refuses anything that is not on its lists', { skip }, async () => {
  const act = require('../src/actions')(history(tmp()));
  await assert.rejects(act.debloat(), /Nothing was chosen/); await assert.rejects(act.debloat({ apps: ['Microsoft.WindowsStore_8wekyb3d8bbwe', '*'], switches: [] }), /Nothing was chosen/); await assert.rejects(act.keep(['*']), /Nothing was chosen/);
  const r = await act.debloat({ switches: ['nothing'] }); assert.equal(r.id, undefined); assert.equal(r.switches.length + r.apps.length, 0);
});
