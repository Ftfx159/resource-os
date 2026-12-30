// Uses the real app like a person would: clean, switch a program off, undo it, uninstall. Only on a throwaway PC.
if (process.env.GITHUB_ACTIONS !== 'true') { console.log('This test changes the PC, so it runs only on GitHub.'); process.exit(1); }
process.env.ROS_CHANGES = '1';
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert'), { execFileSync } = require('node:child_process');
const out = path.resolve('out'); fs.mkdirSync(out, { recursive: true });
app.setPath('userData', fs.mkdtempSync(path.join(process.env.LOCALAPPDATA, 'ros-e2e-')));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ps = (c) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `$PSModuleAutoLoadingPreference='None'; 'Microsoft.PowerShell.Management','Microsoft.PowerShell.Utility','Appx' | % { Import-Module "$PSHOME\\Modules\\$_" }; ` + c], { encoding: 'utf8' }).trim();
const CV = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion', old = new Date(Date.now() - 3 * 86400000), T = path.join(process.env.LOCALAPPDATA, 'Temp', 'ros-e2e-files');
setTimeout(() => { console.log('TIMED OUT'); app.exit(2); }, 760000);
fs.mkdirSync(T, { recursive: true }); fs.writeFileSync(path.join(T, 'old.tmp'), Buffer.alloc(3e6)); fs.utimesSync(path.join(T, 'old.tmp'), old, old); 
// a folder in use: one new file, and one unpacked today that carries an old date
const T2 = path.join(process.env.LOCALAPPDATA, 'Temp', 'ros-e2e-project'); fs.mkdirSync(T2, { recursive: true }); fs.writeFileSync(path.join(T2, 'new.tmp'), 'keep me'); fs.writeFileSync(path.join(T2, 'unpacked.js'), 'keep me too'); fs.utimesSync(path.join(T2, 'unpacked.js'), old, old);
const many = (n) => { for (let i = 0; i < n; i++) { const f = path.join(T, `many-${i}.tmp`); fs.writeFileSync(f, Buffer.alloc(2000)); fs.utimesSync(f, old, old); } ps(`$t=(Get-Date).AddDays(-3); foreach ($i in @(Get-Item -LiteralPath '${T}') + @(Get-ChildItem -LiteralPath '${T}' -Recurse -Force)) { if ($i.PSIsContainer -or $i.LastWriteTime -lt $t.AddDays(1)) { $i.CreationTime=$t } }`); }, manyLeft = () => fs.readdirSync(T).filter((f) => f.startsWith('many-')).length; many(6000);
// a pretend newer version: our own small file, served in place of the website and GitHub
const electron = require('electron'), pretend = Buffer.alloc(3e6, 9), PV = '9.9.9', PURL = `https://github.com/Ftfx159/resource-os/releases/download/v${PV}/Resource-OS-Setup-${PV}.exe`, realFetch = global.fetch; let sha = '0'.repeat(64), offer = true, opened = null, quit = 0;
global.fetch = async (u, o) => (String(u).endsWith('/windows-app') && offer ? Response.json({ version: PV, url: PURL, sha256: sha }) : u === PURL ? new Response(new ReadableStream({ async start(c) { for (let i = 0; i < 30; i++) { c.enqueue(new Uint8Array(pretend.subarray(i * 1e5, (i + 1) * 1e5))); await new Promise((r) => setTimeout(r, 60)); } c.close(); } }), { headers: { 'content-length': String(pretend.length) } }) : realFetch(u, o));
ps(`$ErrorActionPreference='Stop'; if (-not (Test-Path '${CV}\\Run')) { New-Item '${CV}\\Run' -Force | Out-Null }; New-ItemProperty '${CV}\\Run' -Name 'ROS Test Program' -Value 'C:\\none\\none.exe' -Force | Out-Null; $k=New-Item '${CV}\\Uninstall\\ROS-Fake' -Force; Set-ItemProperty $k.PSPath DisplayName 'ROS Fake App'; Set-ItemProperty $k.PSPath UninstallString ('"' + $env:SystemRoot + '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -Command Import-Module Microsoft.PowerShell.Management; Remove-Item ${CV}\\Uninstall\\ROS-Fake -Recurse')`);
for (const k in process.env) if (k.toLowerCase() === 'psmodulepath') delete process.env[k];
const main = require('../src/main.js');
app.whenReady().then(async () => {
  let w; while (!(w = BrowserWindow.getAllWindows()[0])) await wait(50);
  await wait(1500); const js = (c) => w.webContents.executeJavaScript(c), shot = async (n) => fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG());
  const until = async (c, what, tries = 160) => { for (let i = 0; i < tries; i++) { if (await js(`Boolean(${c})`)) return; await wait(250); } await shot('stuck'); throw new Error('Waited too long for: ' + what); };
  const go = async (id, tries) => { await js(`show('${id}');0`); await until(`document.querySelector('[data-page="${id}"]')?.dataset.ready`, id, tries); };
  const dlg = `document.querySelector('#dlg')`, press = (n) => js(`${dlg}.querySelectorAll('button')[${n}].click();0`), row = (t) => `[...document.querySelectorAll('.row')].find(r=>r.textContent.includes(${JSON.stringify(t)}))`;
  const step = async (name, fn) => { await fn(); console.log('ok  ', name); };
  try {
    await step('Home finishes looking and shows real numbers', async () => { await go('home'); await until(`document.querySelector('.stats') && !/Looking for files|Checking/.test(document.querySelector('.hero').textContent+document.querySelector('.stats').textContent)`, 'numbers', 240); await wait(900); await shot('home'); assert.match(await js(`document.querySelector('.hero').textContent`), /\d+% ?of C: used/); });
    await step('cleaning asks first, and Cancel changes nothing', async () => {
      await go('clean'); await until(`!document.querySelector('.head .btn').disabled`, 'sizes');
      await js(`document.querySelector('.head .btn').click();0`); await until(`${dlg}.open`, 'question'); await shot('clean-question'); await press(1); await wait(500); assert.ok(fs.existsSync(path.join(T, 'old.tmp')));
    });
    await step('cleaning removes the old file and keeps the new one', async () => {
      await js(`window.seen=[];window.ros.on('progress',d=>window.seen.push(d));document.querySelector('.head .btn').click();0`); await until(`${dlg}.open`, 'question'); await press(0);
      await until(`document.querySelector('.job') && window.seen.some(d=>d.part>.25)`, 'progress', 400); await shot('clean-progress');
      await until(`document.querySelector('.job.done')`, 'result', 400); await wait(900); await shot('clean-result'); assert.match(await js(`document.querySelector('.job').textContent`), /removed/);
      const p = await js(`window.seen.map(d=>d.part)`); console.log('      live steps:', p.length, 'last', p.at(-1)); assert.ok(p.length > 3); assert.ok(p.every((x, i) => x <= 1 && (!i || x >= p[i - 1]))); assert.equal(manyLeft(), 0);
      assert.ok(!fs.existsSync(path.join(T, 'old.tmp'))); for (const f of ['new.tmp', 'unpacked.js']) assert.ok(fs.existsSync(path.join(T2, f)), f);
    });
    await step('cleaning can be stopped, and says so', async () => {
      many(6000); await js(`for(const k in once) if(k.startsWith('junk')) delete once[k];0`); await go('clean'); await until(`!document.querySelector('.head .btn').disabled && ![...document.querySelectorAll('.n')].some(n=>n.textContent==='Checking')`, 'sizes');
      await js(`window.seen=[];document.querySelector('.head .btn').click();0`); await until(`${dlg}.open`, 'question'); await press(0); await until(`window.seen.length>1 && document.querySelector('.job .btn')`, 'started'); const second = await js(`window.ros.undo('none')`); assert.match(String(second.error), /still running/, 'only one long job at a time'); await js(`document.querySelector('.job .btn').click();0`);
      await until(`document.querySelector('.job.done')`, 'stopped'); const l = manyLeft(); console.log('      files left when stopped:', l); assert.ok(l > 0 && l < 6000); assert.match(await js(`document.querySelector('.job').textContent`), /stopped it early/); await go('time'); assert.ok(await js(`Boolean(${row('Stopped while cleaning')})`));
    });
    await step('a newer version: one notification, a checked download, then the installer', async () => {
      const wantNew = async () => { for (let i = 0; i < 80 && !main.notice(); i++) await wait(250); }; await wantNew(); const n = main.notice(); assert.ok(n, 'no notification'); assert.match(n.title, /9\.9\.9/); await until(`/Update to 9.9.9/.test(document.querySelector('.side').textContent)`, 'menu button');
      await go('home'); n.emit('click'); await until(`document.querySelector('[data-page="about"]')?.dataset.ready && /Version 9.9.9 is ready/.test(document.querySelector('#main').textContent)`, 'about page'); await shot('update-ready');
      electron.shell.openPath = async (f) => { opened = f; return ''; }; const realQuit = app.quit; app.quit = () => { quit++; };
      const start = async () => { const b = `[...document.querySelectorAll('.hero .btn')].find(b=>b.textContent==='Update now')`; await until(`!${dlg}.open && Boolean(${b})`, 'Update now'); await js(`${b}.click();0`); };
      await start(); await until(`document.querySelector('.job') && /%/.test(document.querySelector('.job .ring').textContent)`, 'download'); await wait(600); await shot('update-download'); await until(`${dlg}.open`, 'refused'); assert.match(await js(`${dlg}.textContent`), /not the official one/); assert.equal(opened, null); await press(0);
      sha = require('node:crypto').createHash('sha256').update(pretend).digest('hex'); await js(`window.ros.newVersion().then(()=>0)`); await start(); await until(`document.querySelector('.job.done')`, 'installer'); await wait(900); await shot('update-done'); assert.ok(opened && fs.readFileSync(opened).equals(pretend)); await wait(1600); assert.equal(quit, 1); app.quit = realQuit;
      assert.equal(main.notice(), n, 'a second notification was shown'); offer = false; assert.ok(await js(`window.ros.newVersion().then(r=>Boolean(r.latest||r.failed))`));
    });
    await step('a finished job does not pull you back to its page', async () => { await go('store'); await wait(1500); assert.equal(await js(`document.querySelector('[data-page]').dataset.page`), 'store'); });
    await step('the Store shows all 12 categories, and search covers them all', async () => {
      const seen = []; await go('store');
      for (const id of await js(`[...document.querySelectorAll('.tabs button')].map(b=>b.dataset.cat)`)) { await js(`document.querySelector('[data-cat="${id}"]').click();0`); await until(`document.querySelector('[data-cat="${id}"]').getAttribute('aria-pressed')==='true' && /item|not saved yet|in time/.test(document.querySelector('.found').textContent)`, id, 400);
        // Some of GitHub's PCs cannot reach our website at all. Then, and only then, Giveaways has nothing to show: offers end, so no old copy is kept.
        if (id === 'giveaways' && await js(`/not saved yet|in time/.test(document.querySelector('.found').textContent)`)) { const there = await realFetch('https://ftfxtechsolutions.com/api/resource-os/giveaways', { signal: AbortSignal.timeout(15000) }).then((x) => x.ok, () => false); assert.ok(!there, 'the website can be reached, but the app shows no giveaways'); assert.ok(await js(`[...document.querySelectorAll('#main button')].some(b=>b.textContent==='Try again'&&!b.hidden)`)); console.log('      this PC cannot reach the website; the app says so and offers to try again'); await shot('store-unreachable'); seen.push(id + ' unreachable'); continue; }
        seen.push(`${id} ${await js(`document.querySelector('.found').textContent`)}`); assert.ok(await js(`document.querySelectorAll('.app').length`) >= 10, id); if (id === 'os') { await wait(800); await shot('store-os'); } }
      console.log('     ', seen.join(', ')); assert.equal(seen.length, 12);
      await js(`(()=>{const b=document.querySelector('.search');b.value='ubuntu';b.dispatchEvent(new Event('input'))})()`); await until(`/match/.test(document.querySelector('.found').textContent)`, 'search'); await wait(800); await shot('store-search'); assert.match(await js(`document.querySelector('.app').textContent`), /ubuntu/i);
    });
    await step('the check-up gives answers and saves a report', async () => {
      await go('checkup'); assert.ok(await js(`document.querySelectorAll('.state').length`) >= 8); assert.ok(await js(`document.querySelectorAll('.sec').length`) > 5, 'every part of the PC is there'); await shot('checkup');
      const f = path.join(out, 'report.html'); require('electron').dialog.showSaveDialog = async () => ({ filePath: f }); await js(`[...document.querySelectorAll('.head .btn')].at(-1).click();0`); await until(`${dlg}.open`, 'saved'); await press(0); assert.match(fs.readFileSync(f, 'utf8'), /PC check-up/);
    });
    await step('What changed notices a new startup program and task', async () => {
      await go('changes'); await js(`document.querySelector('.head .btn').click();0`); await wait(500); await until(`document.querySelector('[data-page="changes"]')?.dataset.ready && !document.querySelector('.head .btn').disabled`, 'fresh'); assert.ok(await js(`/Nothing changed/.test(document.querySelector('#main').textContent)`));
      ps(`New-ItemProperty '${CV}\\Run' -Name 'ROS New Program' -Value 'C:\\none\\new.exe' -Force | Out-Null`); execFileSync('schtasks.exe', ['/create', '/tn', 'ROS New Task', '/tr', 'C:\\Windows\\System32\\notepad.exe', '/sc', 'daily', '/f']);
      await js(`show('home').then(()=>show('changes'));0`); await until(`/ROS New Program/.test(document.querySelector('#main').textContent)`, 'noticed'); assert.ok(await js(`/ROS New Task/.test(document.querySelector('#main').textContent)`)); await shot('changes');
      await js(`${row('ROS New Task')}.querySelector('button').click();0`); await until(`document.querySelector('.verdict')`, 'checked'); assert.match(await js(`document.querySelector('.verdict').textContent`), /Signed by Microsoft/); await shot('file-good');
    });
    await step('Check a file spots a changed and a disguised program', async () => {
      const src = path.join(process.env.SystemRoot, 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'), node = execFileSync('where', ['node'], { encoding: 'utf8' }).split(/\r?\n/)[0], b = fs.readFileSync(node); b[b.length >> 1] ^= 255;
      const bad = path.join(out, 'changed.exe'), fake = path.join(out, 'holiday.jpg'); fs.writeFileSync(bad, b); fs.copyFileSync(src, fake);
      for (const [f, want] of [[bad, /changed after OpenJS/], [fake, /name says it is something else/]]) { await js(`fileToCheck=${JSON.stringify(f)};show('file');0`); await until(`document.querySelector('.verdict.bad') && document.querySelector('.val').textContent===${JSON.stringify(path.basename(f))}`, f); assert.match(await js(`document.querySelector('.verdict').textContent`), want); if (f === bad) await shot('file-bad'); fs.unlinkSync(f); }
    });
    const CDM = `${CV}\\ContentDeliveryManager`, ad = () => ps(`$k=Get-Item '${CV}\\AdvertisingInfo' -ErrorAction Ignore; if ($k) { '' + $k.GetValue('Enabled') }; $c=Get-Item '${CDM}' -ErrorAction Ignore; if ($c) { '' + ($c.GetValueNames() -contains 'SilentInstalledAppsEnabled') + $c.GetValue('SilentInstalledAppsEnabled') }`);
    await step('ads and privacy: one switch goes off, and Undo restores exactly what was there', async () => {
      ps(`$ErrorActionPreference='Stop'; if (-not (Test-Path '${CV}\\AdvertisingInfo')) { New-Item '${CV}\\AdvertisingInfo' -Force | Out-Null }; New-ItemProperty '${CV}\\AdvertisingInfo' -Name Enabled -Value 1 -PropertyType DWord -Force | Out-Null; if (Test-Path '${CDM}') { Remove-ItemProperty '${CDM}' -Name SilentInstalledAppsEnabled -ErrorAction Ignore }; exit 0`);
      const before = ad(); await go('privacy'); await shot('privacy');
      await js(`${row('Personal ads in apps')}.querySelector('button').click();0`); await until(`/Switch on/.test(${row('Personal ads in apps')}?.textContent)`, 'off'); assert.match(ad(), /^0/);
      await js(`document.querySelector('.head .btn').click();0`); await until(`${dlg}.open`, 'question'); await shot('privacy-question'); await press(0); await until(`document.querySelector('[data-page="privacy"]')?.dataset.ready && document.querySelector('.head .btn').disabled && document.querySelectorAll('.row').length === ${require('../src/privacy').LIST.length} && !document.querySelector('.row .warnt') || ${dlg}.open`, 'all off'); assert.ok(!(await js(`${dlg}.open`)), await js(`${dlg}.textContent`)); await shot('privacy-off');
      for (const t of ['Windows ad and privacy settings', 'Personal ads in apps']) { await go('time'); await js(`${row(t)}.querySelector('button').click();0`); await until(`/Undone/.test(${row(t)}?.textContent)`, 'undone ' + t); }
      assert.equal(ad(), before);
    });
    await step('Debloat: one go clears what was chosen, notices what comes back, and Undo restores it all', async () => {
      const fh = 'Microsoft.WindowsFeedbackHub_8wekyb3d8bbwe', hasFh = () => ps(`@(Get-AppxPackage | Where-Object PackageFamilyName -eq '${fh}').Count`) === '1', with1 = hasFh(), before = ad(), on = () => ps(`New-ItemProperty '${CV}\\AdvertisingInfo' -Name Enabled -Value 1 -PropertyType DWord -Force | Out-Null`);
      const run = async () => { await until(`${dlg}.open`, 'question'); await press(0); await until(`document.querySelector('.job.done') || ${dlg}.open`, 'cleared', 700); assert.ok(!(await js(`${dlg}.open`)), await js(`${dlg}.textContent`)); };
      await go('debloat'); await wait(900); await shot('debloat'); await js(`document.querySelector('.level input[value="1"]').click();0`); assert.equal(await js(`[...document.querySelectorAll('.row')].filter(r=>r.querySelector('input').checked && /Extra apps/.test(r.parentNode.previousSibling.textContent)).length`), 0, 'Light removes no app');
      if (with1) await js(`${row('Feedback Hub')}.querySelector('input').click();0`); await js(`document.querySelector('.head .btn').click();0`); await until(`${dlg}.open`, 'question'); await press(1); await wait(500); assert.equal(ad(), before, 'Cancel changes nothing');
      await js(`document.querySelector('.head .btn').click();0`); await run(); await shot('debloat-done'); console.log('     ', await js(`document.querySelector('.job .body').textContent`)); assert.match(ad(), /^0/); assert.ok(!hasFh());
      await go('debloat'); assert.ok(!(await js(`/came back/.test(document.querySelector('#main').textContent)`))); on(); await go('debloat'); await until(`/1 thing came back/.test(document.querySelector('#main').textContent)`, 'came back'); await wait(900); await shot('debloat-back'); await go('home'); await until(`document.querySelector('.band.care')`, 'home says so');
      await go('debloat'); await js(`[...document.querySelectorAll('.verdict .btn')][0].click();0`); await run(); assert.match(ad(), /^0/);
      on(); await go('debloat'); await js(`[...document.querySelectorAll('.verdict .btn')][1].click();0`); await until(`document.querySelector('[data-page="debloat"]')?.dataset.ready && !document.querySelector('.verdict')`, 'kept');
      for (let n = 2; n; n--) { await go('time'); await js(`[...document.querySelectorAll('.row')].find(r=>/Debloated Windows/.test(r.textContent) && r.querySelector('button')).querySelector('button').click();0`); await until(`[...document.querySelectorAll('.row')].filter(r=>/Debloated Windows/.test(r.textContent) && r.querySelector('button')).length === ${n - 1} && document.querySelector('[data-page="time"]')?.dataset.ready || ${dlg}.open`, 'undone', 400); assert.ok(!(await js(`${dlg}.open`)), await js(`${dlg}.textContent`)); }
      assert.equal(ad(), before); assert.equal(hasFh(), with1); await shot('debloat-undone');
    });
    await step('Live view draws real numbers, and can be paused', async () => {
      await go('live'); await until(`/%/.test(document.querySelector('.chart b').textContent) && document.querySelector('.line').getAttribute('d')?.split('L').length > 8`, 'graph'); await until(`document.querySelectorAll('.row .n').length > 1`, 'programs', 240); await shot('live');
      assert.equal(await js(`document.querySelectorAll('.core').length`), require('node:os').cpus().length); await js(`document.querySelector('.head .btn').click();0`); await wait(1200); const d = await js(`document.querySelector('.line').getAttribute('d')`); await wait(2500); assert.equal(await js(`document.querySelector('.line').getAttribute('d')`), d);
    });
    await step('dark and light can be chosen, and are remembered', async () => {
      const bg = () => js(`getComputedStyle(document.body).backgroundColor`), f = path.join(app.getPath('userData'), 'look.json'); await go('about');
      await js(`document.querySelector('[data-look="dark"]').click();0`); await until(`document.querySelector('[data-look="dark"]').getAttribute('aria-pressed')==='true'`, 'dark'); await wait(400); const dark = await bg(); assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).look, 'dark'); await go('home'); await wait(1500); await shot('home-dark'); await go('debloat'); await wait(1200); await shot('debloat-dark'); await go('live'); await wait(9000); await shot('live-dark');
      await go('about'); await js(`document.querySelector('[data-look="light"]').click();0`); await until(`document.querySelector('[data-look="light"]').getAttribute('aria-pressed')==='true'`, 'light'); await wait(400); assert.notEqual(await bg(), dark); await shot('about');
    });
    await step('duplicate files: one copy always stays, the other goes to the Recycle Bin', async () => {
      const docs = app.getPath('documents'), one = path.join(docs, 'ros-film.bin'), two = path.join(app.getPath('downloads'), 'ros-film copy.bin'), big = path.join(docs, 'ros-big.bin'); fs.mkdirSync(path.dirname(two), { recursive: true }); fs.mkdirSync(docs, { recursive: true });
      const data = require('node:crypto').randomBytes(5e6); fs.writeFileSync(one, data); fs.utimesSync(one, old, old); fs.writeFileSync(two, data); fs.writeFileSync(big, Buffer.alloc(110 * 1048576, 7));
      await go('files', 500); await js(`[...document.querySelectorAll('.dup input')].forEach(c=>{if(/ros-film/.test(c.getAttribute('aria-label')))c.click()});0`); await until(`${dlg}.open`, 'keep one'); await press(0);
      await js(`[...document.querySelectorAll('.dup input')].forEach(c=>{if(c.checked)c.click()});[...document.querySelectorAll('.dup input')].filter(c=>/ros-film/.test(c.getAttribute('aria-label'))&&!/copy/.test(c.getAttribute('aria-label')))[0].click();[...document.querySelectorAll('#main button')].find(b=>b.textContent==='Choose the newer copies').click();0`);
      assert.deepEqual(await js(`[...document.querySelectorAll('.dup input')].filter(c=>/ros-film/.test(c.getAttribute('aria-label'))).map(c=>[/copy/.test(c.getAttribute('aria-label')),c.checked]).sort()`), [[false, false], [true, true]], 'the oldest copy stays');
      await js(`[...document.querySelectorAll('.dup input')].forEach(c=>{if(c.checked)c.click()});${row('ros-film copy')}.querySelector('input').click();0`); await shot('files'); assert.match(await js(`document.querySelector('#main').textContent`), /ros-big/);
      const bin = () => Number(ps(`@((New-Object -ComObject Shell.Application).Namespace(10).Items()).Count`)), n = bin();
      await js(`document.querySelector('.head .btn').click();0`); await until(`${dlg}.open`, 'question'); await press(0); await until(`${dlg}.open && /moved/.test(${dlg}.textContent)`, 'moved'); await press(0); assert.ok(!fs.existsSync(two)); assert.ok(fs.existsSync(one)); assert.ok(fs.existsSync(big)); assert.equal(bin(), n + 1);
    });
    await step('an old program is found and updated', async () => {
      const wg = path.join(process.env.LOCALAPPDATA, 'Microsoft\\WindowsApps\\winget.exe'); let have = true; try { fs.lstatSync(wg); } catch { have = false; }
      if (!have) { await go('updates', 500); assert.match(await js(`document.querySelector('#main').textContent`), /not on this PC/); console.log('      winget is not on this PC, so only the message was checked'); return; }
      try { execFileSync(wg, ['install', '--id', 'jqlang.jq', '--version', '1.7.1', '--exact', '--source', 'winget', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'], { encoding: 'utf8', timeout: 120000 }); } catch (e) { console.log('      preparing the old program:', String(e.stdout).slice(-300)); throw e; }
      await go('updates', 500); await shot('updates'); assert.ok(await js(`Boolean(${row('jq')})`), 'the old program is listed: ' + await js(`document.querySelector('#main').textContent`)); await js(`[...document.querySelectorAll('.row')].find(r=>r.querySelector('h3').textContent.trim()==='jq').querySelector('button').click();0`); await until(`${dlg}.open`, 'question'); await press(0);
      await until(`document.querySelector('[data-page="updates"]')?.dataset.ready && ![...document.querySelectorAll('.row h3')].some(x=>x.textContent.trim()==='jq') || ${dlg}.open`, 'updated', 700); assert.ok(!(await js(`${dlg}.open`)), await js(`${dlg}.textContent`)); await go('time'); assert.ok(await js(`Boolean(${row('Updated jq')})`));
    });
    await step('camera history shows a program that is using the camera now', async () => {
      const k = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\webcam\\NonPackaged\\C:#none#ros-camera.exe";
      ps(`$k=New-Item -Path '${k}' -Force; [Microsoft.Win32.Registry]::SetValue($k.Name,'LastUsedTimeStart',[DateTime]::Now.AddMinutes(-5).ToFileTime(),'QWord'); [Microsoft.Win32.Registry]::SetValue($k.Name,'LastUsedTimeStop',[long]0,'QWord')`);
      await go('access'); assert.match(await js(`${row('ros-camera.exe')}.textContent`), /In use now/); assert.match(await js(`document.querySelector('#main').textContent`), /Camera: in use now/); await shot('access');
      ps(`[Microsoft.Win32.Registry]::SetValue((Get-Item -LiteralPath '${k}').Name,'LastUsedTimeStop',[DateTime]::Now.AddMinutes(-2).ToFileTime(),'QWord')`); await go('access'); assert.match(await js(`${row('ros-camera.exe')}.textContent`), /for 3 minutes/);
    });
    await step('internet use lists this program while it is connected', async () => {
      const c = require('node:net').connect(443, 'github.com'); await new Promise((r, no) => { c.once('connect', r); c.once('error', no); });
      try { await go('network'); const t = await js(`document.querySelector('#main').textContent`); assert.match(t, /electron/i); assert.match(t, /connection/); await shot('network'); } finally { c.destroy(); }
    });
    await step('the Windows 11 check gives an answer for every point', async () => { await go('win11'); assert.equal(await js(`document.querySelectorAll('.row .state').length`), 6); console.log('     ', await js(`[...document.querySelectorAll('.row')].map(r=>r.querySelector('.state').textContent+': '+r.querySelector('h3').textContent).join(', ')`)); await shot('win11'); });
    await step('Ctrl+K finds a tool by what it does', async () => {
      const key = (keyCode, modifiers = []) => { for (const type of ['keyDown', 'keyUp']) w.webContents.sendInputEvent({ type, keyCode, modifiers }); }; w.focus(); w.webContents.focus(); key('K', ['control']); await until(`document.querySelector('#jump').open`, 'quick search');
      await js(`(()=>{const q=document.querySelector('#jump-q');q.value='tpm';q.dispatchEvent(new Event('input'))})()`); await shot('jump'); assert.equal(await js(`document.querySelectorAll('.opt').length`), 1); key('Enter'); await until(`!document.querySelector('#jump').open && document.querySelector('[data-page="win11"]')?.dataset.ready`, 'opened');
    });
    await step('a program list is saved, opened again, and only the missing program is installed', async () => {
      const wg = path.join(process.env.LOCALAPPDATA, 'Microsoft\\WindowsApps\\winget.exe'); let have = true; try { fs.lstatSync(wg); } catch { have = false; }
      if (!have) { await go('move', 500); assert.match(await js(`document.querySelector('#main').textContent`), /not on this PC/); console.log('      winget is not on this PC, so only the message was checked'); return; }
      const f = path.join(out, 'programs.json'), d = require('electron').dialog; d.showSaveDialog = async () => ({ filePath: f }); d.showOpenDialog = async () => ({ filePaths: [f] });
      await js(`delete once.programs;0`); await go('move', 500); await shot('move'); assert.ok(await js(`Boolean(${row('jqlang.jq')})`)); await js(`document.querySelector('.bar2 .btn').click();0`); await until(`${dlg}.open`, 'saved', 400); assert.match(await js(`${dlg}.textContent`), /List saved/); await press(0);
      const j = JSON.parse(fs.readFileSync(f, 'utf8')); assert.ok(j.Sources[0].Packages.some((p) => p.PackageIdentifier === 'jqlang.jq')); j.Sources[0].Packages = ['jqlang.jq', 'sharkdp.hyperfine'].map((PackageIdentifier) => ({ PackageIdentifier })); fs.writeFileSync(f, JSON.stringify(j));
      await js(`document.querySelector('.head .btn').click();0`); await until(`${row('sharkdp.hyperfine')} && ${row('jqlang.jq')}?.textContent.includes('Already here')`, 'opened', 400); await shot('move-open'); assert.match(await js(`document.querySelector('.bar2 .btn').textContent`), /Install 1 program/);
      await js(`document.querySelector('.bar2 .btn').click();0`); await until(`${dlg}.open`, 'question'); await press(0); await until(`document.querySelector('.job.done') || ${dlg}.open`, 'installed', 900); assert.match(await js(`document.querySelector('.job')?.textContent || ${dlg}.textContent`), /1 program installed/); await wait(900); await shot('move-done');
      await go('time'); assert.ok(await js(`Boolean(${row('Installed sharkdp.hyperfine')})`)); const v = execFileSync(wg, ['import', '-i', f, '--no-upgrade', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'], { encoding: 'utf8', timeout: 120000 }); console.log('      winget itself reads our list:', v.trim().split(/\r?\n/).pop().trim().slice(0, 90));
    });
    const flag = () => ps(`(Get-Item '${CV}\\Explorer\\StartupApproved\\Run').GetValue('ROS Test Program')[0]`);
    await step('a startup program can be switched off', async () => { await go('startup'); await js(`${row('ROS Test Program')}.querySelector('button').click();0`); await until(`/Switch on/.test(${row('ROS Test Program')}?.textContent)`, 'off'); assert.equal(flag(), '3'); await shot('startup'); });
    await step('and put back from the timeline', async () => { await go('time'); await shot('timeline'); await js(`${row('ROS Test Program')}.querySelector('button').click();0`); await until(`/Undone/.test(${row('ROS Test Program')}?.textContent)`, 'undone'); assert.equal(flag(), '2'); });
    await step('an app can be uninstalled', async () => { await go('apps'); await js(`${row('ROS Fake App')}.querySelector('button').click();0`); await until(`${dlg}.open`, 'question'); await press(0); await until(`!${row('ROS Fake App')}`, 'gone'); await go('time'); assert.ok(await js(`Boolean(${row('Uninstalled ROS Fake App')})`)); await shot('timeline-after'); });
    await step('an uninstaller that hands over to a second program is waited for', async () => { // it ends at once; the real work is done some seconds later by the program it started
      const k = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ROS-Slow', reg = (...a) => require('node:child_process').execFileSync('reg.exe', a); reg('add', k, '/v', 'DisplayName', '/d', 'ROS Slow App', '/f'); reg('add', k, '/v', 'UninstallString', '/d', `"${process.env.SystemRoot}\\System32\\cmd.exe" /c start "" /min cmd /c "ping -n 7 127.0.0.1 >nul & reg delete ${k} /f"`, '/f');
      await js(`for(const k in once) delete once[k];0`); await go('apps'); await js(`${row('ROS Slow App')}.querySelector('button').click();0`); await until(`${dlg}.open`, 'question'); await press(0); await until(`!${row('ROS Slow App')}`, 'gone', 240); assert.throws(() => reg('query', k)); await go('time'); assert.ok(await js(`Boolean(${row('Uninstalled ROS Slow App')})`)); });
    // shared support parts (frameworks) come and go with the apps that use them, so they are not compared
    const has = (id) => ps(`@(Get-AppxPackage | Where-Object PackageFamilyName -eq '${id}').Count`) === '1', FH = 'Microsoft.WindowsFeedbackHub_8wekyb3d8bbwe';
    const all = () => ps(`(Get-AppxPackage | Where-Object { -not $_.IsFramework } | ForEach-Object PackageFamilyName | Sort-Object) -join ' '`), before = all();
    // Windows Server 2022 comes without Feedback Hub. Only there, the page is checked and the removal is left to the other two PCs.
    if (process.env.ImageOS === 'win22' && !has(FH)) {
      await step('Windows apps: the page shows only what is really there', async () => { await go('windows'); const t = await js(`document.querySelector('#main').textContent`), n = await js(`document.querySelectorAll('#main .row').length`); assert.ok(!/Feedback Hub/.test(t)); assert.ok(n > 0 || /Nothing to remove/.test(t)); await shot('windows-apps'); });
      console.log('      Feedback Hub is not part of this Windows, so removing it was not tested here'); console.log('ALL OK'); return app.exit(0);
    }
    await step('Windows apps: Cancel keeps the app', async () => { assert.ok(has(FH)); await go('windows'); console.log('     shown:', await js(`[...document.querySelectorAll('.row h3')].map(x=>x.textContent).join(', ')`)); await shot('windows-apps'); await js(`${row('Feedback Hub')}.querySelector('button').click();0`); await until(`${dlg}.open`, 'question'); await shot('windows-question'); await press(1); await wait(500); assert.ok(has(FH)); });
    await step('a Windows app can be removed, and only that one', async () => { await js(`${row('Feedback Hub')}.querySelector('button').click();0`); await until(`${dlg}.open`, 'question'); await press(0); await until(`document.querySelector('[data-page="windows"]')?.dataset.ready && !${row('Feedback Hub')}`, 'removed'); assert.ok(!has(FH)); assert.equal(all(), before.split(' ').filter((x) => x !== FH).join(' ')); });
    await step('and Undo puts it back', async () => { await go('time'); await shot('windows-timeline'); await js(`${row('Removed Feedback Hub')}.querySelector('button').click();0`); await until(`/Undone/.test(${row('Removed Feedback Hub')}?.textContent) || ${dlg}.open`, 'undone'); assert.ok(!(await js(`${dlg}.open`)), 'Windows kept no copy, so the Store was used'); assert.ok(has(FH)); assert.equal(all(), before); });
    console.log('ALL OK'); app.exit(0);
  } catch (e) { console.log('FAILED', e.message); await shot('failed').catch(() => {}); app.exit(1); }
});
