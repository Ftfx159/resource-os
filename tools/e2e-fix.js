// Real faults, repaired by the real app: a damaged Windows file, a device that is off, the drive, the DNS memory and Windows Update's drivers. Only on a throwaway PC.
if (process.env.GITHUB_ACTIONS !== 'true') { console.log('This test changes the PC, so it runs only on GitHub.'); process.exit(1); }
process.env.ROS_CHANGES = '1';
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert'), { execFileSync } = require('node:child_process'), { createHash } = require('node:crypto');
const out = path.resolve('out'); fs.mkdirSync(out, { recursive: true }); app.setPath('userData', fs.mkdtempSync(path.join(process.env.LOCALAPPDATA, 'ros-e2e-')));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ps = (c) => execFileSync('powershell.exe', ['-NoProfile', '-Command', c], { encoding: 'utf8', env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath')) }).trim();
setTimeout(() => { console.log('TIMED OUT'); app.exit(2); }, 40 * 60000);
const D = require('../src/diagnose'), realLook = D.look; let plant = null; // a pretend finding, so that the button for a fix is there; the fix itself is real
D.look = async (areas, o) => { const r = await realLook(areas, o); if (plant) r.findings = [{ area: areas[0], state: 'look', level: 2, title: 'Pretend finding', text: 'For the test.', go: null, id: 'p', fix: { kind: plant } }]; return r; };
for (const k in process.env) if (k.toLowerCase() === 'psmodulepath') delete process.env[k];
require('../src/main.js');
app.whenReady().then(async () => {
  let w; while (!(w = BrowserWindow.getAllWindows()[0])) await wait(50); await wait(1500); let bad = 0;
  const js = (c) => w.webContents.executeJavaScript(c), shot = async (n) => fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG()), dlg = `document.querySelector('#dlg')`, press = (n) => js(`${dlg}.querySelectorAll('button')[${n}].click();0`), text = () => js(`document.querySelector('#main').textContent`), dtext = () => js(`${dlg}.textContent`);
  const until = async (c, what, sec = 60) => { for (let i = 0; i < sec * 4; i++) { if (await js(`Boolean(${c})`)) return; await wait(250); } await shot('stuck'); throw new Error('Waited too long for: ' + what); };
  const go = async (id) => { await js(`show('${id}');0`); await until(`document.querySelector('[data-page="${id}"]')?.dataset.ready`, id, 120); await until(`![...document.querySelectorAll('[data-diag]')].some(e=>e.dataset.state!=='done')`, 'diagnosis', 120); };
  const step = async (name, fn) => { const t = Date.now(); try { await fn(); console.log(`ok   ${name} (${Math.round((Date.now() - t) / 1000)} s)`); } catch (e) { bad++; console.log(`FAILED ${name}\n${e.stack}`); await shot('failed-' + bad); if (await js(`${dlg}.open`)) { console.log('   note on screen:', await dtext()); await js(`${dlg}.close();0`); } } };
  // Presses the fix of the planted finding and gives back what the app says at the end
  const fix = async (kind, sec) => { plant = kind; await go('speed'); plant = null; await js(`document.querySelector('[data-fix="${kind}"]').click();0`); await until(`${dlg}.open`, 'a note'); if (kind !== 'dns') { await press((await js(`${dlg}.querySelectorAll('button').length`)) - 1); await until(`!${dlg}.open`, 'the question to close'); await until(`${dlg}.open`, 'the result', sec); } const t = await dtext(); await shot('fix-' + kind); await press(0); console.log('      the app says:', t); return t; };
  await step('the saved website addresses are cleared', async () => {
    ps(`Resolve-DnsName example.com -Type A | Out-Null`); assert.ok(Number(ps(`@(Get-DnsClientCache | ? { $_.Entry -like '*example.com*' }).Count`)) > 0, 'nothing was saved before, so this proves nothing'); assert.match(await fix('dns'), /Done/); assert.equal(Number(ps(`@(Get-DnsClientCache | ? { $_.Entry -like '*example.com*' }).Count`)), 0);
  });
  await step('a device that is switched off is found, and switched on again', async () => {
    const dev = ps(`foreach ($n in 'Microsoft Virtual Drive Enumerator','NDIS Virtual Network Adapter Enumerator','Remote Desktop Device Redirector Bus','UMBus Root Bus Enumerator') { $d = Get-PnpDevice -FriendlyName $n -ErrorAction Ignore | Select-Object -First 1; if ($d) { Disable-PnpDevice $d.InstanceId -Confirm:$false -ErrorAction Ignore; if ((Get-CimInstance Win32_PnPEntity | ? DeviceID -eq $d.InstanceId).ConfigManagerErrorCode -eq 22) { $n + '|' + $d.InstanceId; break } } }`); assert.ok(dev, 'no device could be switched off'); const [name, id] = dev.split('|'); console.log('      device:', name);
    await js(`delete once.driver;0`); await go('drivers'); const row = `document.querySelector('[data-device=${JSON.stringify(name)}]')`; await until(row, 'the device'); assert.match(await js(`${row}.textContent`), /Switched off/); await shot('device-off'); await js(`${row}.querySelector('.btn').click();0`); await until(`${dlg}.open`, 'the result', 120); assert.match(await dtext(), /Done|Restart/); await press(0);
    assert.equal(ps(`(Get-CimInstance Win32_PnPEntity | ? DeviceID -eq '${id}').ConfigManagerErrorCode`), '0'); await until(`document.querySelector('[data-page="drivers"]')?.dataset.ready && !${row}`, 'the device to leave the list', 120);
  });
  await step('a device that is not there is refused', async () => { const { fix: f } = require('../src/actions')({ add: async () => {} }, {}); await assert.rejects(f({ kind: 'restartdevice', id: 'ROOT\\NONE\\0000' }), /not there/); await assert.rejects(f({ kind: 'format' }), /Nothing/); });
  await step('Windows Update: what it offers is shown and can be installed, and an invented number is refused', async () => {
    await go('drivers'); await until(`!/Asking Windows Update/.test(document.querySelector('#main').textContent)`, 'Windows Update', 240); await shot('driver-offers'); const { driver } = require('../src/actions')({ add: async () => {} }, {}); await assert.rejects(driver([{ id: '00000000-0000-0000-0000-000000000000', name: 'x' }]), /not there|did not finish|could not|did not allow/); assert.equal(await js(`window.ros.installDriver(['00000000-0000-0000-0000-000000000000']).then(r=>r.error||'done')`), 'Nothing was chosen.');
    const l = await js(`window.ros.driverUpdates()`); console.log('      Windows Update answers:', l.ok, 'offers:', l.list.map((x) => x.name || x.title).join(', ') || 'none'); const safe = l.list.find((x) => !/net/i.test(x.kind)); if (!safe) return; console.log('      installing:', safe.name || safe.title); const r = await js(`window.ros.installDriver([${JSON.stringify(safe.id)}])`); console.log('      result:', JSON.stringify(r)); assert.ok(r.done); if (!r.done.restart) assert.ok(!(await js(`window.ros.driverUpdates()`)).list.some((x) => x.id === safe.id), 'it is still offered');
  });
  await step('Windows checks the drive', async () => { assert.match(await fix('chkdsk', 900), /found no damage|repaired it|during a restart/); });
  await step('a damaged Windows file is really repaired', async () => {
    const f = `${process.env.SystemRoot}\\System32\\winver.exe`, sum = () => createHash('sha256').update(fs.readFileSync(f)).digest('hex'), was = sum();
    ps(`takeown.exe /f '${f}' | Out-Null; icacls.exe '${f}' /grant 'Administrators:F' | Out-Null; Remove-Item '${f}' -Force; Set-Content '${f}' 'damaged'`); assert.notEqual(sum(), was); const t = await fix('repair', 1500); assert.equal(sum(), was, 'the file is not whole again'); assert.match(t, /found damage and repaired it/);
  });
  await step('every fix is in the timeline', async () => { await js(`delete once.timeline;0`); await go('time'); const t = await text(); for (const x of ['Cleared the saved website addresses', 'Switched a device on', 'Checked the file system', 'Checked the files of Windows']) assert.ok(t.includes(x), x); await shot('timeline-fixes'); });
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); app.exit(bad ? 1 : 0);
});
