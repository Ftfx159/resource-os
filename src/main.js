const { app, BrowserWindow, nativeTheme, ipcMain, shell, Menu, dialog, Notification, powerMonitor, Tray, screen, clipboard } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const checks = require('./checks');
const write = require('./save');
const store = require('./store');
const timeline = require('./history')(app.getPath('userData'));
const actions = require('./actions')(timeline);
const { checkup, report } = require('./checkup');
const changes = require('./changes')(app.getPath('userData'));
const { check } = require('./filecheck');
const quiet = require('./quiet')(app.getPath('userData')), measure = require('./measure')(app.getPath('userData')), game = require('./game')(app.getPath('userData'), (...a) => require('./actions').changePc(...a));
const details = require('./details'), speed = require('./speed'), drivers = require('./drivers');
const insight = require('./insight'), move = require('./move');
const debloat = require('./debloat'), privacy = require('./privacy'), updates = require('./updates'), files = require('./files');
let found = null; // the last file search; only files from it can be shown or moved
// A copy started from the source code can look but not change, unless a test says so
const CAN_CHANGE = app.isPackaged || process.env.ROS_CHANGES === '1';

const PAGE = path.join(__dirname, 'ui', 'index.html'), SMALL = path.join(__dirname, 'ui', 'widget.html');
const ours = (e, page) => e.senderFrame?.url.split('#')[0] === pathToFileURL(page).href;
const handle = (name, fn, small) => ipcMain.handle(name, (e, ...a) => { if (!ours(e, PAGE) && !(small && ours(e, SMALL))) throw new Error('Not allowed'); return fn(...a); }); // the small widget may ask for almost nothing
let win = null, widget = null, tray = null, leaving = false, last = null; // last = what the last uninstalled program left behind

// Live numbers for the bar on the page, at most about 12 times a second
let spoke = 0, stop = false; const sizes = {};
const tell = (name, d) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send(name, d));
const bar = (d) => { if (Date.now() - spoke > 80) { spoke = Date.now(); tell('progress', d); } };
handle('junkSize', async (id) => (sizes[id] = await checks.junkSize(id)));
handle('stop', () => { stop = true; });
for (const n of ['pc', 'junk', 'startup', 'apps', 'builtin', 'space', 'spaceSize']) handle(n, (...a) => checks[n](...a));
for (const n of ['clean', 'startup', 'uninstall', 'removeBuiltin', 'privacy', 'update', 'trash', 'install', 'debloat', 'keep', 'undo', 'memory', 'leftovers']) handle('do:' + n, async (...a) => {
  if (!CAN_CHANGE) return { error: 'This is a test copy, so nothing on this PC was changed.' };
  try {
    stop = false; spoke = 0; let moved = 0;
    const bin = async (p) => { await shell.trashItem(p); bar({ files: ++moved, part: moved / a[0].length }); };
    const done = await (n === 'install' ? actions.install(kit, a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : n === 'trash' ? actions.trash(found, a[0], bin) : n === 'leftovers' ? actions.leftovers(last, a[0], bin) : n === 'clean' ? actions.clean(a[0], { sizes, report: bar, stopped: () => stop }) : n === 'debloat' || n === 'undo' ? actions[n](a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : actions[n](...a));
    if (n === 'trash' && found) { const gone = new Set(done.gone); found = { ...found, big: found.big.filter((f) => !gone.has(f.path)), groups: found.groups.map((g) => g.filter((f) => !gone.has(f.path))).filter((g) => g.length > 1) }; }
    if (n === 'uninstall') last = done.gone ? done : null;
    if (n === 'leftovers') last = null;
    if (done?.store) await shell.openExternal('ms-windows-store://pdp/?ProductId=' + done.store);
    return { done };
  } catch (e) { return { error: e.message }; }
});
handle('privacy', () => privacy.list(checks.readPc));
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
for (const n of ['access', 'network', 'win11']) handle(n, () => insight[n]());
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
handle('findFiles', async (again) => (found = (!again && found) || await files.scan(['desktop', 'documents', 'downloads', 'music', 'pictures', 'videos'].map((n) => app.getPath(n)), { report: bar })));
handle('showFile', (p) => { if (found && [...found.big, ...found.groups.flat()].some((f) => f.path === p)) shell.showItemInFolder(p); });
handle('timeline', () => timeline.list());
handle('settings', (page) => { if (['startupapps', 'privacy-webcam', 'privacy-microphone', 'privacy-location', 'windowsupdate-optionalupdates', 'appsfeatures'].includes(page)) return shell.openExternal('ms-settings:' + page); });
handle('store', (cat) => store.load(app.getPath('userData'), cat));
handle('categories', () => store.CATEGORIES);
let lastCheckup = null;
handle('checkup', async () => (lastCheckup = await checkup()));
handle('saveReport', async () => {
  if (!lastCheckup) return null;
  const r = await dialog.showSaveDialog(win, { title: 'Save the report', defaultPath: path.join(app.getPath('documents'), `PC check-up ${new Date().toISOString().slice(0, 10)}.html`), filters: [{ name: 'Web page', extensions: ['html'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, report(lastCheckup)); return r.filePath;
});
handle('changes', () => changes.compare());
handle('changesReset', () => changes.reset());
handle('pickFile', async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose a file to check', defaultPath: app.getPath('downloads'), properties: ['openFile', 'dontAddToRecent'] }); return r.canceled ? null : r.filePaths[0]; });
handle('checkFile', async (p) => { try { return { done: await check(p) }; } catch (e) { return { error: e.message }; } });
handle('open', (url) => { const u = store.https(url); if (u) return shell.openExternal(u); });

// ---- 0.8 ----
// What the person chose: quiet watch, weekly report, widget and language
const PREFS = path.join(app.getPath('userData'), 'prefs.json'), LANGS = ['en', 'es', 'fr', 'de', 'pt', 'hi'];
let prefs = { watch: false, weekly: false, widget: false, lang: 'en', at: null };
let gaming = false; // while programs are paused the app stays, so they can go on
const stay = () => !leaving && (prefs.watch || Boolean(widget) || gaming); // go on in the background, with an icon beside the clock
const ICO = path.join(__dirname, '..', 'build', 'icon.ico');
const login = () => ({ name: 'Resource OS', path: process.execPath, args: app.isPackaged ? ['--quiet'] : [`"${path.join(__dirname, '..')}"`, '--quiet'] });
const publicPrefs = () => ({ watch: prefs.watch, weekly: prefs.weekly, widget: Boolean(widget), lang: prefs.lang });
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
    widget = new BrowserWindow({ width: w, height: h, x, y, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, show: false, title: 'Resource OS widget', backgroundColor: nativeTheme.shouldUseDarkColors ? '#111a2c' : '#ffffff', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    const me = widget; me.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); me.webContents.on('will-navigate', (e) => e.preventDefault()); me.once('ready-to-show', () => me.showInactive());
    let t; me.on('moved', () => { clearTimeout(t); t = setTimeout(() => { if (!me.isDestroyed()) { prefs.at = me.getPosition(); keepPrefs().catch(() => {}); } }, 400); });
    me.on('closed', () => { widget = null; icons(); tell('prefs', publicPrefs()); if (!win && !stay()) app.quit(); }); me.loadFile(SMALL);
  } else if (!on && widget) widget.close();
  icons(); tell('prefs', publicPrefs());
}
handle('prefs', publicPrefs);
handle('setPref', async (k, v) => {
  if (k === 'lang' && LANGS.includes(v)) { prefs.lang = v; await keepPrefs(); }
  if (k === 'widget') await setWidget(Boolean(v));
  if (k === 'weekly') { prefs.weekly = Boolean(v); await keepPrefs(); }
  if (k === 'watch') {
    if (!CAN_CHANGE) return { ...publicPrefs(), error: 'This is a test copy, so nothing on this PC was changed.' };
    app.setLoginItemSettings({ ...login(), openAtLogin: Boolean(v) }); prefs.watch = Boolean(v); await keepPrefs(); if (v) await quiet.start(); // our own entry is part of the first look
  }
  icons(); return publicPrefs();
});
handle('openMain', () => front(), true); handle('hideWidget', () => setWidget(false), true);
handle('quietFound', () => quiet.found());
const notes = []; // kept, or Windows forgets what a click on them does
const note = (title, body, page) => { const n = new Notification({ title, body, icon: ICO }); n.page = page; n.on('click', () => front(page)); notes.unshift(n); notes.length = Math.min(notes.length, 5); n.show(); return n; };
async function watchNow() {
  const news = await quiet.look(); if (!news.length) return news; const s = news.filter((x) => x.kind === 'startup'), one = (s[0] || news[0]);
  note(s.length ? `${one.name} now starts with Windows` : `New in the background: ${one.name}`, news.length > 1 ? `And ${news.length - 1} more. Select this to see them.` : 'Select this to see what it is.', 'watch'); return news;
}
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
handle('speed', async () => { stop = false; spoke = 0; try { const r = await speed.run({ report: bar, stopped: () => stop }); return { done: r.down ? { ...r, text: speed.good(r.down) } : r }; } catch (e) { return { error: e.message }; } });
// Drivers
let makers = [];
handle('drivers', async () => { const [raw] = await checks.readPc('drivers'), r = drivers.shape(raw); makers = r.makers; return { ...r, makers: r.makers.map((x) => x.id) }; });
handle('driverUpdates', async () => (await checks.readPc('driverupdates'))[0] || { ok: false, list: [] });
handle('maker', (id) => { const m = makers.find((x) => x.id === id); if (m) return shell.openExternal(m.url); });
// My setup, to share
const chosenOnes = async (ids) => (await updates.installed()).items.filter((x) => Array.isArray(ids) && ids.includes(x.id));
handle('copySetup', async (ids) => { const l = await chosenOnes(ids); if (l.length) await clipboard.writeText(move.text(l)); return l.length; });
handle('saveSetup', async (ids) => { const l = await chosenOnes(ids); return l.length ? saveAs('Save my setup as a web page', 'My setup', 'html', 'Web page', move.page(l)) : null; });

function open() {
  const w = new BrowserWindow({
    width: 1240, height: 800, minWidth: 900, minHeight: 600, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f3f6fc', title: 'Resource OS',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f3f6fc', symbolColor: nativeTheme.shouldUseDarkColors ? '#cbd5e1' : '#334155', height: 44 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win = w; w.on('closed', () => { win = null; if (!stay()) app.quit(); }); w.on('session-end', () => game.stop().catch(() => {}));
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.webContents.session.setPermissionRequestHandler((_c, _p, cb) => cb(false));
  w.once('ready-to-show', () => w.show());
  w.loadFile(PAGE);
  return w;
}

app.setAppUserModelId('com.ftfxtechsolutions.resourceos.desktop'); // Windows shows notifications under this name
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => front());
  app.on('before-quit', (e) => { leaving = true; if (app.settled) return; e.preventDefault(); Promise.race([game.stop().catch(() => {}), new Promise((r) => setTimeout(r, 20000))]).then(() => { app.settled = true; app.quit(); }); }); // nothing stays paused
  app.whenReady().then(async () => { try { const { look } = JSON.parse(await fs.readFile(LOOK, 'utf8')); if (LOOKS.includes(look)) nativeTheme.themeSource = look; } catch { /* not chosen yet: the same as Windows */ } Menu.setApplicationMenu(null);
    try { const p = JSON.parse(await fs.readFile(PREFS, 'utf8')); prefs = { watch: p.watch === true, weekly: p.weekly === true, widget: p.widget === true, lang: LANGS.includes(p.lang) ? p.lang : 'en', at: Array.isArray(p.at) && p.at.length === 2 && p.at.every(Number.isInteger) ? p.at : null }; } catch { /* nothing chosen yet */ }
    if (process.argv.includes('--quiet') && !prefs.watch) return app.quit();
    if (!process.argv.includes('--quiet')) open(); // started by Windows: stay beside the clock
    if (CAN_CHANGE) game.stop().catch(() => {}); // the app was closed the hard way while programs were paused
    if (prefs.widget) setWidget(true).catch(() => {}); icons();
    setInterval(() => { if (prefs.watch) watchNow().catch(() => {}); }, 10 * 60000); const weekly = () => { if (prefs.weekly) weekNow().catch(() => {}); }; setTimeout(weekly, 60000); setInterval(weekly, 3600000); setTimeout(() => changes.start().catch(() => {}), 15000);
    fs.readdir(NEW).then((l) => l.forEach((f) => { const v = /^Resource-OS-Setup-(\d+\.\d+\.\d+)\.exe/.exec(f); if (v && !updates.newer(v[1], VERSION)) fs.rm(path.join(NEW, f), { force: true }).catch(() => {}); }), () => {}); // installers that are no longer needed
    const again = () => look().catch(() => {}); setTimeout(again, 4000); setInterval(again, 3 * 3600000); powerMonitor.on('resume', () => setTimeout(again, 20000)); });
  app.on('window-all-closed', () => { if (!stay()) app.quit(); });
}
module.exports = { notice: () => notice, notes, watchNow, weekNow, tray: () => tray, widget: () => widget }; // for the tests
