const { app, BrowserWindow, nativeTheme, ipcMain, shell, Menu, dialog, Notification, powerMonitor, Tray, screen, clipboard } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os'), { existsSync } = require('node:fs'), disks = require('./disks');
const { pathToFileURL } = require('node:url');
const checks = require('./checks');
const write = require('./save');
const store = require('./store');
const timeline = require('./history')(app.getPath('userData'));
const actions = require('./actions')(timeline, path.join(app.getPath('userData'), 'addons')), browsers = require('./browsers');
const { report } = require('./checkup'), diagnosis = require('./diagnose'), learn = require('./learn')(app.getPath('userData'));
const changes = require('./changes')(app.getPath('userData'));
const { check } = require('./filecheck');
const quiet = require('./quiet')(app.getPath('userData')), measure = require('./measure')(app.getPath('userData')), power = require('./power')(() => powerMonitor.isOnBatteryPower()), game = require('./game')(app.getPath('userData'), (...a) => require('./actions').changePc(...a), checks.readPc, { fast: () => (prefs.power ? power.fast() : null), back: power.back });
const meter = require('./meter')(), prompts = require('./prompts')(app.getPath('userData')), scanner = require('./scan'), lastused = require('./lastused'), startcost = require('./startcost');
const details = require('./details'), speed = require('./speed'), drivers = require('./drivers');
const insight = require('./insight'), move = require('./move');
const debloat = require('./debloat'), privacy = require('./privacy'), updates = require('./updates'), files = require('./files');
let found = null; // the last file search; only files from it can be shown or moved
// A copy started from the source code can look but not change, unless a test says so
const CAN_CHANGE = app.isPackaged || process.env.ROS_CHANGES === '1';

const PAGE = path.join(__dirname, 'ui', 'index.html'), SMALL = path.join(__dirname, 'ui', 'widget.html');
const ours = (e, page) => e.senderFrame?.url.split('#')[0] === pathToFileURL(page).href;
// Only plain, small values from the top page of our own two pages
const simple = (v, deep = 0) => v == null || ['string', 'number', 'boolean'].includes(typeof v) ? !(typeof v === 'string' && v.length > 40000) : Array.isArray(v) ? v.length <= 20000 && deep < 3 && v.every((x) => simple(x, deep + 1)) : typeof v === 'object' && deep < 3 && Object.getPrototypeOf(v) === Object.prototype && Object.keys(v).length < 200 && Object.values(v).every((x) => simple(x, deep + 1));
const handle = (name, fn, small) => ipcMain.handle(name, (e, ...a) => { if (e.senderFrame?.parent || a.length > 4 || !a.every((x) => simple(x)) || (!ours(e, PAGE) && !(small && ours(e, SMALL)))) throw new Error('Not allowed'); return fn(...a); }); // the small widget may ask for almost nothing
let win = null, widget = null, tray = null, leaving = false, last = null; // last = what the last uninstalled program left behind

// Live numbers for the bar on the page, at most about 12 times a second
let spoke = 0, stop = false; const sizes = {};
const tell = (name, d) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send(name, d));
const bar = (d) => { if (Date.now() - spoke > 80) { spoke = Date.now(); tell('progress', d); } };
handle('junkSize', async (id) => (sizes[id] = await checks.junkSize(id)));
handle('stop', () => { stop = true; });
for (const n of ['pc', 'junk', 'startup', 'apps', 'builtin', 'space', 'spaceSize']) handle(n, (...a) => checks[n](...a));
// These report how far they are and can be stopped. Two at once would mix up their numbers and their Stop buttons.
const LONG = new Set(['clean', 'install', 'updateAll', 'update', 'debloat', 'undo', 'trash', 'leftovers', 'deep', 'fragRun', 'disk']), ONE = 'Something else is still running. Wait until it is finished, then try again.'; let running = false;
for (const n of ['clean', 'startup', 'uninstall', 'removeBuiltin', 'privacy', 'update', 'trash', 'install', 'debloat', 'keep', 'undo', 'memory', 'leftovers', 'fix', 'driver', 'makerTool', 'close', 'block', 'component', 'updateAll', 'points', 'pointOn', 'pointMake', 'pointDrop', 'pointRoom', 'registry', 'deep', 'sleepFile', 'fragLook', 'fragRun', 'browserClean', 'addon', 'siteQuiet', 'disk', 'admin']) handle('do:' + n, async (...a) => {
  if (!CAN_CHANGE) return { error: 'This is a test copy, so nothing on this PC was changed.' };
  const long = LONG.has(n); if (long && running) return { error: ONE };
  try {
    if (long) { running = true; stop = false; spoke = 0; } let moved = 0;
    const bin = async (p) => { await shell.trashItem(p); bar({ files: ++moved, part: moved / a[0].length }); };
    const done = await (n === 'install' ? actions.install(kit, a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : n === 'updateAll' ? actions.updateAll(a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : n === 'block' ? (onlineNow.has(a[0]) ? actions.block(a[0], Boolean(a[1]), onlineNow.get(a[0])) : Promise.reject(new Error('Look again first, then choose the program.'))) : n === 'fix' ? fix(a[0]) : n === 'driver' ? actions.driver(offers.filter((o) => Array.isArray(a[0]) && a[0].includes(o.id))) : n === 'makerTool' ? actions.makerTool(makers.some((m) => m.id === a[0]) ? drivers.TOOLS[a[0]] : null) : n === 'trash' ? actions.trash(found, a[0], bin) : n === 'leftovers' ? actions.leftovers(last, a[0], bin) : n === 'clean' ? actions.clean(a[0], { sizes, report: bar, stopped: () => stop }) : ['browserClean', 'addon', 'siteQuiet'].includes(n) ? actions[n](...a, lastBrowsers) : n === 'disk' ? actions.disk(a[0], { report: (d) => tell('progress', d) }) : n === 'admin' ? actions.admin(a[0], a[1]) : n === 'deep' ? actions.deep(a[0], { report: (d) => tell('progress', d) }) : n === 'fragRun' ? actions.fragRun(a[0], a[1], { report: (d) => tell('progress', d), stopped: () => stop }) : n === 'debloat' || n === 'undo' ? actions[n](a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : actions[n](...a));
    if (n === 'trash' && found) { const gone = new Set(done.gone); found = { ...found, big: found.big.filter((f) => !gone.has(f.path)), groups: found.groups.map((g) => g.filter((f) => !gone.has(f.path))).filter((g) => g.length > 1) }; }
    if (n === 'uninstall') last = done.gone ? done : null;
    if (n === 'leftovers') last = null;
    if (done?.store) await shell.openExternal('ms-windows-store://pdp/?ProductId=' + done.store);
    return { done };
  } catch (e) { return { error: e.message }; } finally { if (long) running = false; }
});
handle('privacy', () => privacy.list(checks.readPc));
// Care for Windows: what is there, without changing anything
let lastBrowsers = null;
for (const n of ['dead', 'volumes']) handle(n, () => checks.readPc(n)); handle('guard', async () => (await checks.readPc('guard'))[0]);
handle('disks', async () => disks.shape((await checks.readPc('disks'))[0] || {}));
for (const n of ['services', 'tasks']) handle(n, () => checks.readPc(n)); handle('people', async () => (await checks.readPc('people'))[0]);
// Windows' own tools. Only these, only from Windows' own folder, and only the ones this Windows has.
const SYS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), TOOLS = { diskmgmt: 'diskmgmt.msc', devmgmt: 'devmgmt.msc', eventvwr: 'eventvwr.msc', services: 'services.msc', taskschd: 'taskschd.msc', compmgmt: 'compmgmt.msc', lusrmgr: 'lusrmgr.msc', gpedit: 'gpedit.msc', secpol: 'secpol.msc', wf: 'wf.msc', perfmon: 'perfmon.exe', resmon: 'resmon.exe', msinfo32: 'msinfo32.exe', taskmgr: 'Taskmgr.exe', fsmgmt: 'fsmgmt.msc', certmgr: 'certmgr.msc' };
handle('tools', () => Object.keys(TOOLS).filter((k) => existsSync(path.join(SYS, TOOLS[k])))); handle('tool', async (k) => Object.hasOwn(TOOLS, k) && !(await shell.openPath(path.join(SYS, TOOLS[k]))));
handle('deepLook', async () => Object.fromEntries((await checks.readPc('deep')).map((x) => [x.id, x])));
handle('browsers', async () => { lastBrowsers = await browsers.look(); return lastBrowsers.map((b) => ({ ...b, exe: undefined, profiles: b.profiles.map((p) => ({ ...p, addons: p.addons.map(({ files: _f, marks, ...a }) => ({ ...a, all: marks.some((m) => m.all) })) })) })); });
handle('goBack', async () => !(await shell.openPath(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\rstrui.exe')))); // Windows' own window for going back. Only opened this way Windows can ask for permission.
handle('debloat', () => debloat.look(timeline));
// Numbers for the moving graphs. They cost almost nothing: Windows counts them anyway.
let room = null, roomAt = 0; const drive = async () => { if (Date.now() - roomAt > 20000) { roomAt = Date.now(); const p = await checks.pc(); room = { free: p.diskFree, total: p.diskTotal, drive: p.drive }; } return room; };
handle('live', async () => ({ disk: await drive(), cores: os.cpus().map(({ times: t }) => [t.idle, t.user + t.nice + t.sys + t.idle + t.irq]), memTotal: os.totalmem(), memUsed: os.totalmem() - os.freemem() }), true);
handle('busy', async () => (await checks.readPc('busy'))[0]);
// Light, dark, or the same as Windows
const LOOKS = ['system', 'light', 'dark'], LOOK = path.join(app.getPath('userData'), 'look.json');
const paint = () => { const dark = nativeTheme.shouldUseDarkColors; if (!win) return; win.setTitleBarOverlay({ color: dark ? '#0b1220' : '#f3f6fc', symbolColor: dark ? '#cbd5e1' : '#334155', height: 44 }); win.setBackgroundColor(dark ? '#0b1220' : '#f3f6fc'); };
nativeTheme.on('updated', paint);
handle('look', async (to) => { if (LOOKS.includes(to)) { nativeTheme.themeSource = to; await write(LOOK, { look: to }); } return nativeTheme.themeSource; });
handle('updates', () => updates.list());
for (const n of ['access', 'win11']) handle(n, () => insight[n]());
// Programs that were really seen online, or that this app blocked: only these can be blocked or allowed
const onlineNow = new Map(), WIN = (process.env.SystemRoot || 'C:\\Windows').toLowerCase() + '\\';
handle('network', async () => { const [list, [w]] = await Promise.all([insight.network(), checks.readPc('blocked').catch(() => [])]), shut = [w?.paths].flat().filter(Boolean), has = new Set(shut.map((p) => p.toLowerCase())); onlineNow.clear();
  for (const x of list) if (x.path && !x.path.toLowerCase().startsWith(WIN) && /\.exe$/i.test(x.path)) onlineNow.set(x.path, x.name); for (const p of shut) onlineNow.set(p, onlineNow.get(p) || path.basename(p));
  return { wall: Boolean(w?.on), list: list.map((x) => ({ ...x, can: onlineNow.has(x.path), shut: has.has(String(x.path).toLowerCase()) })), shut: shut.map((p) => ({ path: p, name: onlineNow.get(p) })) }; });
// The reading of a page starts while the mouse rests on its menu entry
const AHEAD = { battery: 'batteries', drivers: 'drivers', access: 'access', network: 'network', startup: 'startup', apps: 'apps', windows: 'builtin', details: 'details', memory: 'procs', game: 'running' };
handle('ahead', (id) => { if (Object.hasOwn(AHEAD, id)) checks.ahead(AHEAD[id]); });
handle('flow', () => meter.get());
const inWindows = (p) => p.toLowerCase().startsWith(WIN);
handle('procs', async () => (await checks.readPc('procs')).map((p) => ({ path: p.path, name: p.name, bytes: Math.min(p.bytes, p.now), cpu: p.cpu, can: Boolean(p.open?.length) && !inWindows(p.path) && p.path.toLowerCase() !== process.execPath.toLowerCase() })).sort((a, b) => b.bytes - a.bytes));
handle('startupCost', async () => { const list = await checks.startup(), [procs, gone] = await Promise.all([checks.readPc('procs'), startcost.missing(list)]); return startcost.cost(list, procs, gone); });
handle('lastUsed', async () => { const [apps, notes] = await Promise.all([checks.apps(), checks.readPc('lastused').catch(() => [])]); return { known: notes.length > 0, used: Object.fromEntries(lastused.match(apps, notes).filter((a) => a.used).map((a) => [a.id, a.used])) }; });
// Folders: from the drives and the person's own folder downwards, only to places already shown
const shown = new Set(), low = (p) => String(p).toLowerCase(), seenFolder = (p) => { if (!shown.has(low(p))) throw new Error('This folder cannot be shown.'); return p; };
handle('drives', async () => { const list = (await checks.readPc('drives')).map((d) => ({ ...d, path: d.id + '\\' })); list.forEach((d) => shown.add(low(d.path))); for (let p = os.homedir(); ; p = path.dirname(p)) { shown.add(low(p)); if (path.dirname(p) === p) break; } return { home: os.homedir(), list }; });
handle('dig', async (p) => { const r = await checks.dig(seenFolder(p)); for (const f of r.folders) shown.add(low(path.join(p, f))); if (shown.size > 200000) shown.clear(); return r; });
const scales = require('./weigh')(); handle('weigh', (p) => { scales.start(seenFolder(p)); }); handle('weighed', (p) => scales.get(p));
handle('digSize', (p) => checks.digSize(seenFolder(p)));
handle('showFolder', (p) => shell.openPath(seenFolder(p)));
// Prompts
handle('prompts', () => prompts.list()); handle('keepPrompt', (p) => prompts.add(p)); handle('dropPrompt', (id) => prompts.remove(id));
handle('copyText', (t) => { if (typeof t === 'string' && t) clipboard.writeText(t); return Boolean(t); });
// The list of programs for a new PC: only names from a file the person opened can be installed
let kit = null;
const mine = async () => { const r = await updates.installed(); return { ...r, items: r.items.map(({ id, name }) => ({ id, name })) }; };
handle('programs', mine);
handle('saveKit', async (ids) => {
  const have = new Set((await updates.installed()).items.map((x) => x.id)), list = (Array.isArray(ids) ? ids : []).filter((id) => have.has(id)); if (!list.length) return null;
  const r = await dialog.showSaveDialog(win, { title: 'Save the list of programs', defaultPath: path.join(app.getPath('documents'), `My programs ${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: 'Program list', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, move.pack(list)); return { file: r.filePath, count: list.length };
});
handle('openKit', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open a list of programs', defaultPath: app.getPath('documents'), properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Program list', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    if ((await fs.stat(r.filePaths[0])).size > 1e6) throw new Error('This is not a program list made by Resource OS or winget.');
    const ids = move.unpack(await fs.readFile(r.filePaths[0], 'utf8')), now = await updates.installed(), have = new Map(now.items.map((x) => [x.id, x.name])); kit = ids;
    return { missing: now.missing, items: ids.map((id) => ({ ...move.name(id), ...(have.has(id) ? { name: have.get(id), here: true } : {}) })) };
  } catch (e) { return { error: e.code ? 'This file could not be read.' : e.message }; }
});
// A newer Resource OS: Windows shows a notification once for each version, and the person decides.
const VERSION = require('../package.json').version;
let news = null, notice = null;
const TOLD = path.join(app.getPath('userData'), 'told.json'), NEW = path.join(app.getPath('userData'), 'updates');
const front = (page) => { if (!win) { open(); if (typeof page === 'string') win.webContents.once('did-finish-load', () => setTimeout(() => tell('goto', page), 600)); return; } const w = win; if (typeof page === 'string') tell('goto', page); if (w.isMinimized()) w.restore(); w.show(); w.focus(); };
async function look() {
  const n = await updates.self(VERSION); if (n.failed) return n;
  news = n.version ? n : null; tell('newVersion', news?.version || null); if (!news || !CAN_CHANGE) return n;
  let told; try { told = JSON.parse(await fs.readFile(TOLD, 'utf8')).version; } catch { /* first time */ }
  if (told === n.version) return n;
  await write(TOLD, { version: n.version });
  notice = new Notification({ title: `Resource OS ${n.version} is here`, body: 'Select this to see it and update.', icon: path.join(__dirname, '..', 'build', 'icon.ico') });
  notice.on('click', () => front('about')); notice.show();
  return n;
}
handle('about', () => ({ version: VERSION, engine: process.versions.electron, news: news?.version || null }));
handle('newVersion', look);
handle('getNew', async () => {
  if (!CAN_CHANGE) return { error: 'This is a test copy, so nothing was downloaded.' };
  try {
    if (!news) throw new Error('This is already the newest version.');
    spoke = 0; const file = await updates.download(news, NEW, bar), problem = await shell.openPath(file); if (problem) throw new Error('Windows did not open the installer. ' + problem);
    setTimeout(() => app.quit(), 1500); return { done: true };
  } catch (e) { return { error: e.message }; }
});
const LINKS = { page: 'https://ftfxtechsolutions.com/resource-os/windows', cpus: 'https://learn.microsoft.com/windows-hardware/design/minimum/windows-processor-requirements', code: 'https://github.com/Ftfx159/resource-os', problem: 'https://github.com/Ftfx159/resource-os/issues/new/choose' };
handle('link', (k) => { if (Object.hasOwn(LINKS, k)) return shell.openExternal(LINKS[k]); });
handle('findFiles', async (again) => (found = (!again && found) || await files.scan(['desktop', 'documents', 'downloads', 'music', 'pictures', 'videos'].map((n) => app.getPath(n)), { report: (d) => bar({ ...d, finding: true }) })));
handle('showFile', (p) => { if (found && [...found.big, ...found.groups.flat()].some((f) => f.path === p)) shell.showItemInFolder(p); });
handle('timeline', () => timeline.list());
handle('settings', (page) => { if (['startupapps', 'privacy-webcam', 'privacy-microphone', 'privacy-location', 'windowsupdate-optionalupdates', 'appsfeatures', 'storagesense', 'otherusers'].includes(page)) return shell.openExternal('ms-settings:' + page); });
handle('store', (cat) => store.load(app.getPath('userData'), cat));
handle('categories', () => store.CATEGORIES);
let lastCheckup = null;
// The diagnosis, for one page or for the whole PC. The page only gets a number for each fix; what it does stays here.
const fixes = new Map(); let turnNo = 0;
async function diagnose(areas) {
  const r = await diagnosis.look(areas, { learn, report: (d) => tell('progress', { look: areas.length > 1 ? 'all' : areas[0], ...d }) }), run = ++turnNo;
  const findings = r.findings.map((f) => { const id = `${run}-${f.id}`; if (f.fix) { fixes.set(id, f.fix); while (fixes.size > 300) fixes.delete(fixes.keys().next().value); } return { ...f, id, fix: f.fix ? f.fix.kind === 'page' ? f.fix.to : f.fix.kind : null }; });
  return { ...r, findings };
}
const PAGES = { powersleep: 'ms-settings:powersleep', 'network-status': 'ms-settings:network-status', 'network-proxy': 'ms-settings:network-proxy', windowsupdate: 'ms-settings:windowsupdate', windowsdefender: 'windowsdefender:', scanner: 'https://learn.microsoft.com/defender-endpoint/safety-scanner-download' };
async function fix(id) {
  const f = fixes.get(id); if (!f) throw new Error('Look again first, then choose the fix.');
  if (f.kind === 'page') { await shell.openExternal(PAGES[f.to]); return { opened: true }; }
  if (f.kind === 'memtest') { const p = await shell.openPath(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\mdsched.exe')); if (p) throw new Error(p); return { opened: true }; }
  return actions.fix(f);
}
handle('diagnose', async (area) => { if (!diagnosis.AREAS.includes(area)) throw new Error('Not allowed'); const { findings, failed } = await diagnose([area]); return { findings, failed }; });
handle('checkup', async () => { const { when, facts: { pc, busy }, findings, failed } = await diagnose(diagnosis.AREAS); if (!pc || !busy) throw new Error('Windows did not answer.'); return (lastCheckup = { when, pc, busy, findings, failed }); });
handle('forget', async () => { await learn.forget(); return true; }); handle('learned', async () => (await learn.trend()).notes || 0);
handle('saveReport', async () => {
  if (!lastCheckup) return null;
  const r = await dialog.showSaveDialog(win, { title: 'Save the report', defaultPath: path.join(app.getPath('documents'), `PC check-up ${new Date().toISOString().slice(0, 10)}.html`), filters: [{ name: 'Web page', extensions: ['html'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, report(lastCheckup)); return r.filePath;
});
handle('changes', () => changes.compare());
handle('changesReset', () => changes.reset());
handle('pickFile', async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose a file to check', defaultPath: app.getPath('downloads'), properties: ['openFile', 'dontAddToRecent'] }); return r.canceled ? null : r.filePaths[0]; });
let checked = null; // only the file that was just checked can be scanned
handle('scan', async () => { try { if (!checked) throw new Error('Choose a file on this PC.'); return { done: await scanner.scan(checked) }; } catch (e) { return { error: e.message }; } });
handle('checkFile', async (p) => { try { checked = null; const done = await check(p); checked = p; return { done }; } catch (e) { return { error: e.message }; } });
handle('open', (url) => { const u = store.https(url); if (u) return shell.openExternal(u); });

// ---- 0.8 ----
// What the person chose: quiet watch, weekly report, widget and language
const PREFS = path.join(app.getPath('userData'), 'prefs.json'), LANGS = ['en', 'de', 'fr', 'ja', 'ko', 'hi', 'es', 'pt'];
const FLAGS = ['watch', 'weekly', 'widget', 'trim', 'tidy', 'power']; let prefs = { ...Object.fromEntries(FLAGS.map((k) => [k, false])), lang: 'en', at: null };
const alone = () => prefs.watch || prefs.trim || prefs.tidy; // these need the app to go on without a window
let gaming = false; // while programs are paused the app stays, so they can go on
const stay = () => !leaving && (alone() || Boolean(widget) || gaming); // go on in the background, with an icon beside the clock
const ICO = path.join(__dirname, '..', 'build', 'icon.ico');
const login = () => ({ name: 'Resource OS', path: process.execPath, args: app.isPackaged ? ['--quiet'] : [`"${path.join(__dirname, '..')}"`, '--quiet'] });
const publicPrefs = () => ({ ...Object.fromEntries(FLAGS.map((k) => [k, prefs[k]])), widget: Boolean(widget), lang: prefs.lang });
function icons() {
  if (stay() && !tray) { tray = new Tray(ICO); tray.setToolTip('Resource OS'); tray.on('click', () => front()); }
  if (tray && !stay()) { tray.destroy(); tray = null; }
  tray?.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Resource OS', click: () => front() }, { label: 'Small widget', type: 'checkbox', checked: Boolean(widget), click: () => setWidget(!widget) }, { type: 'separator' }, { label: 'Close completely', click: () => { leaving = true; app.quit(); } }]));
}
const keepPrefs = () => write(PREFS, prefs);
async function setWidget(on) {
  prefs.widget = Boolean(on); await keepPrefs();
  if (on && !widget) {
    const area = screen.getPrimaryDisplay().workArea, w = 252, h = 150, seen = prefs.at && screen.getAllDisplays().some(({ workArea: d }) => prefs.at[0] >= d.x - 20 && prefs.at[1] >= d.y - 20 && prefs.at[0] + 60 < d.x + d.width && prefs.at[1] + 40 < d.y + d.height), [x, y] = seen ? prefs.at : [area.x + area.width - w - 24, area.y + 24];
    widget = new BrowserWindow({ width: w, height: h, x, y, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, show: false, title: 'Resource OS widget', backgroundColor: nativeTheme.shouldUseDarkColors ? '#111a2c' : '#ffffff', webPreferences: SHUT });
    const me = widget; me.once('ready-to-show', () => me.showInactive());
    let t; me.on('moved', () => { clearTimeout(t); t = setTimeout(() => { if (!me.isDestroyed()) { prefs.at = me.getPosition(); keepPrefs().catch(() => {}); } }, 400); });
    me.on('closed', () => { widget = null; icons(); tell('prefs', publicPrefs()); if (!win && !stay()) app.quit(); }); me.loadFile(SMALL);
  } else if (!on && widget) widget.close();
  icons(); tell('prefs', publicPrefs());
}
handle('prefs', publicPrefs);
handle('setPref', async (k, v) => {
  if (k === 'lang' && LANGS.includes(v)) { prefs.lang = v; await keepPrefs(); }
  if (k === 'widget') await setWidget(Boolean(v));
  if (k === 'weekly' || k === 'power') { prefs[k] = Boolean(v); await keepPrefs(); }
  if (['watch', 'trim', 'tidy'].includes(k)) {
    if (!CAN_CHANGE) return { ...publicPrefs(), error: 'This is a test copy, so nothing on this PC was changed.' };
    prefs[k] = Boolean(v); app.setLoginItemSettings({ ...login(), openAtLogin: Boolean(alone()) }); await keepPrefs(); if (v && prefs.watch) await quiet.start(); // our own entry is part of the first look
  }
  icons(); return publicPrefs();
});
handle('openMain', () => front(), true); handle('hideWidget', () => setWidget(false), true);
handle('quietFound', () => quiet.found());
const notes = []; // kept, or Windows forgets what a click on them does
const note = (title, body, page) => { const n = new Notification({ title, body, icon: ICO }); n.page = page; n.on('click', () => front(page)); notes.unshift(n); notes.length = Math.min(notes.length, 5); n.show(); return n; };
async function watchNow() {
  const news = await quiet.look(); if (!news.length) return news; const eye = news.find((x) => x.kind === 'camera' || x.kind === 'microphone'); if (eye) { note(`${eye.name} used your ${eye.kind} for the first time`, 'If you did not expect this, select it to see when.', 'access'); if (news.every((x) => x.kind === 'camera' || x.kind === 'microphone')) return news; } const s = news.filter((x) => x.kind === 'startup'), one = (s[0] || news[0]);
  note(s.length ? `${one.name} now starts with Windows` : `New in the background: ${one.name}`, news.length > 1 ? `And ${news.length - 1} more. Select this to see them.` : 'Select this to see what it is.', 'watch'); return news;
}
// Free memory by itself: only when it is nearly full twice in a row, and at most every 15 minutes
let tight = 0, eased = 0, easing = false;
async function easeNow({ used = 1 - os.freemem() / os.totalmem(), now = Date.now() } = {}) {
  tight = used > .85 ? tight + 1 : 0; if (tight < 2 || easing || now - eased < 15 * 60000 || (await game.isOn())) return null;
  easing = true; try { const r = await actions.memory('trim'); eased = now; tight = 0; lastEase = { when: now, bytes: Math.max(0, r.after - r.before) }; return lastEase; } finally { easing = false; }
}
let lastEase = null; handle('lastEase', () => lastEase);
// Once a week, only the three safe groups, and it is written in the timeline
const TIDY = path.join(app.getPath('userData'), 'tidy.json');
async function tidyNow(force) { let last = 0; try { last = JSON.parse(await fs.readFile(TIDY, 'utf8')).when; } catch { /* first time */ } if (!force && Date.now() - last < 7 * 86400000) return null; await write(TIDY, { when: Date.now() }); return actions.clean(checks.GROUPS.filter((g) => g.safe).map((g) => g.id)); }
async function weekNow() { const w = await measure.week(timeline); if (w) note('Your weekly PC report is ready', 'Select this to see what changed on your PC.', 'score'); return w; }
handle('quietLook', watchNow);
handle('score', () => measure.score()); handle('measure', (fresh) => measure.measure(Boolean(fresh))); handle('weeks', () => measure.weeks()); handle('week', () => measure.week(timeline, true));
// Game mode
const may = (fn) => async (...a) => { if (!CAN_CHANGE) return { error: 'This is a test copy, so nothing on this PC was changed.' }; try { return { done: await fn(...a) }; } catch (e) { return { error: e.message }; } };
handle('game', () => game.look()); handle('gameStart', may(async (p) => { const r = await game.start(p); gaming = true; icons(); return r; })); handle('gameStop', may(async () => { const r = await game.stop(); gaming = false; icons(); return r; }));
game.onEnd(() => { gaming = false; icons(); note('Game mode has ended', 'After 4 hours the paused programs were started again.', 'game'); tell('goto', 'game'); });
// PC details
const displays = () => { const main = screen.getPrimaryDisplay().id; return screen.getAllDisplays().map((d) => ({ name: d.label, wide: Math.round(d.size.width * d.scaleFactor), high: Math.round(d.size.height * d.scaleFactor), hz: d.displayFrequency, scale: d.scaleFactor, main: d.id === main })); };
let lastDetails = null;
handle('details', async () => { const [[raw], [ready], graphics] = await Promise.all([checks.readPc('details'), checks.readPc('ready'), checks.readPc('graphics').catch(() => [])]); return (lastDetails = details.shape(raw, { ready, graphics, screens: displays() })); });
handle('clock', async () => (await checks.readPc('clock'))[0] || null);
handle('copyDetails', async () => { if (lastDetails) await clipboard.writeText(details.text(lastDetails)); return Boolean(lastDetails); });
const saveAs = async (title, name, ext, kind, data) => { const r = await dialog.showSaveDialog(win, { title, defaultPath: path.join(app.getPath('documents'), `${name} ${new Date().toISOString().slice(0, 10)}.${ext}`), filters: [{ name: kind, extensions: [ext] }] }); if (r.canceled || !r.filePath) return null; await fs.writeFile(r.filePath, data); return r.filePath; };
handle('saveDetails', () => (lastDetails ? saveAs('Save the PC details', 'PC details', 'txt', 'Text file', '\uFEFF' + details.text(lastDetails)) : null));
handle('memory', async () => (await checks.readPc('memory'))[0] || null);
handle('battery', async () => (await checks.readPc('batteries'))[0] || null);
// Internet
handle('wifi', async () => { const [r] = await checks.readPc('wifi'); return { wifi: speed.wifi(r.wifi), wired: r.wired.filter((w) => !r.wifi.some((l) => l.startsWith(w.name + '|')) && w.bits > 1e7 && w.bits < 1e12 && !/bluetooth/i.test(w.name)) }; });
handle('speed', async () => { if (running) return { error: ONE }; running = true; stop = false; spoke = 0; try { const r = await speed.run({ report: bar, stopped: () => stop }); return { done: r.down ? { ...r, text: speed.good(r.down) } : r }; } catch (e) { return { error: e.message }; } finally { running = false; } });
// Drivers
let makers = [], offers = [], broken = []; // only what was really found can be installed, restarted or opened
handle('drivers', async () => { const [raw] = await checks.readPc('drivers'), r = drivers.shape(raw); makers = r.makers; broken = r.problems;
  return { ...r, makers: r.makers.map((x) => ({ id: x.id, tool: drivers.TOOLS[x.id]?.[1] || null })), problems: r.problems.map(({ id, hw, again, ...p }, i) => { const f = id && (p.off || again) ? `device-${++turnNo}-${i}` : null; if (f) fixes.set(f, { kind: p.off ? 'enabledevice' : 'restartdevice', id }); return { ...p, n: i, fix: f, catalog: Boolean(p.missing && drivers.catalog(hw)) }; }) }; });
handle('driverUpdates', async () => { const r = (await checks.readPc('driverupdates').catch(() => []))[0] || { ok: false, list: [] }; offers = drivers.match(r.list.filter((o) => /^[0-9a-f-]{36}$/i.test(o.id)), broken); return { ok: r.ok, list: offers.map(({ hw: _hw, ...o }) => o) }; });
handle('catalog', (n) => { const u = drivers.catalog(broken[n]?.hw); if (u) return shell.openExternal(u); });
handle('maker', (id) => { const m = makers.find((x) => x.id === id); if (m) return shell.openExternal(m.url); });
// My setup, to share
const chosenOnes = async (ids) => (await updates.installed()).items.filter((x) => Array.isArray(ids) && ids.includes(x.id));
handle('copySetup', async (ids) => { const l = await chosenOnes(ids); if (l.length) await clipboard.writeText(move.text(l)); return l.length; });
handle('saveSetup', async (ids) => { const l = await chosenOnes(ids); return l.length ? saveAs('Save my setup as a web page', 'My setup', 'html', 'Web page', move.page(l)) : null; });

// Nothing in the app opens another page, a hidden frame, a camera or a developer window
const SHUT = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, devTools: !app.isPackaged, spellcheck: false, navigateOnDragDrop: false };
app.on('web-contents-created', (_e, c) => { c.on('will-attach-webview', (e) => e.preventDefault()); c.on('will-navigate', (e) => e.preventDefault()); c.on('will-frame-navigate', (e) => e.preventDefault()); c.setWindowOpenHandler(() => ({ action: 'deny' })); });
function guard() {
  const { session } = require('electron'), s = session.defaultSession; s.setPermissionRequestHandler((_c, _p, cb) => cb(false)); s.setPermissionCheckHandler(() => false); s.on('will-download', (e) => e.preventDefault());
  // The pages may load their own files and pictures over https, and nothing else
  s.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith('file:') || d.url.startsWith('data:') || (d.url.startsWith('https:') && d.resourceType === 'image') || (!app.isPackaged && d.url.startsWith('devtools:'))) }));
}
// Another program could start the app with a door open for remote control. The finished app refuses to start like that.
const DOORS = ['remote-debugging-port', 'remote-debugging-pipe', 'inspect', 'inspect-brk', 'load-extension', 'disable-web-security', 'no-sandbox', 'js-flags', 'renderer-cmd-prefix', 'utility-cmd-prefix', 'gpu-launcher', 'host-rules', 'ignore-certificate-errors'];
const tampered = () => app.isPackaged && DOORS.some((d) => app.commandLine.hasSwitch(d));

function open() {
  const w = new BrowserWindow({
    width: 1240, height: 800, minWidth: 900, minHeight: 600, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f3f6fc', title: 'Resource OS',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f3f6fc', symbolColor: nativeTheme.shouldUseDarkColors ? '#cbd5e1' : '#334155', height: 44 },
    webPreferences: SHUT,
  });
  win = w; w.on('closed', () => { win = null; if (!stay()) app.quit(); }); w.on('session-end', () => game.stop().catch(() => {}));
  w.once('ready-to-show', () => w.show());
  w.loadFile(PAGE);
  return w;
}

app.setAppUserModelId('com.ftfxtechsolutions.resourceos.desktop'); // Windows shows notifications under this name
if (tampered()) app.exit(3);
else if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => front());
  app.on('before-quit', (e) => { leaving = true; if (app.settled) return; e.preventDefault(); Promise.race([game.stop().catch(() => {}), new Promise((r) => setTimeout(r, 20000))]).then(() => { app.settled = true; app.quit(); }); }); // nothing stays paused
  app.whenReady().then(async () => { try { const { look } = JSON.parse(await fs.readFile(LOOK, 'utf8')); if (LOOKS.includes(look)) nativeTheme.themeSource = look; } catch { /* not chosen yet: the same as Windows */ } Menu.setApplicationMenu(null); guard();
    try { const p = JSON.parse(await fs.readFile(PREFS, 'utf8')); prefs = { ...Object.fromEntries(FLAGS.map((k) => [k, p[k] === true])), lang: LANGS.includes(p.lang) ? p.lang : 'en', at: Array.isArray(p.at) && p.at.length === 2 && p.at.every(Number.isInteger) ? p.at : null }; } catch { /* nothing chosen yet */ }
    if (process.argv.includes('--quiet') && !alone()) return app.quit();
    if (!process.argv.includes('--quiet')) open(); // started by Windows: stay beside the clock
    if (CAN_CHANGE) game.stop().catch(() => {}); // the app was closed the hard way while programs were paused
    if (prefs.widget) setWidget(true).catch(() => {}); icons();
    setInterval(() => { if (prefs.watch) watchNow().catch(() => {}); }, 10 * 60000); setInterval(() => { if (prefs.trim && CAN_CHANGE) easeNow().catch(() => {}); }, 60000); const weekly = () => { if (prefs.weekly) weekNow().catch(() => {}); if (prefs.tidy && CAN_CHANGE) tidyNow().catch(() => {}); }; setTimeout(weekly, 60000); setInterval(weekly, 3600000); setTimeout(() => changes.start().catch(() => {}), 15000);
    const lesson = async () => { const [pc, [busy]] = await Promise.all([checks.pc(), checks.readPc('busy')]); await learn.add({ pc, busy }); }; setTimeout(() => lesson().catch(() => {}), 90000); setInterval(() => lesson().catch(() => {}), 30 * 60000); // what is normal for this PC
    fs.readdir(NEW).then((l) => l.forEach((f) => { const v = /^Resource-OS-Setup-(\d+\.\d+\.\d+)\.exe/.exec(f); if (v && !updates.newer(v[1], VERSION)) fs.rm(path.join(NEW, f), { force: true }).catch(() => {}); }), () => {}); // installers that are no longer needed
    const again = () => look().catch(() => {}); setTimeout(again, 4000); setInterval(again, 3 * 3600000); powerMonitor.on('resume', () => setTimeout(again, 20000)); });
  app.on('window-all-closed', () => { if (!stay()) app.quit(); });
}
app.on('will-quit', () => { meter.stop(); scales.stop(); });
module.exports = { notice: () => notice, notes, watchNow, weekNow, easeNow, tidyNow, tray: () => tray, widget: () => widget }; // for the tests
