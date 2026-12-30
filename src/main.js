const { app, BrowserWindow, nativeTheme, ipcMain, shell, Menu, dialog, Notification, powerMonitor } = require('electron');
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
const insight = require('./insight'), move = require('./move');
const debloat = require('./debloat'), privacy = require('./privacy'), updates = require('./updates'), files = require('./files');
let found = null; // the last file search; only files from it can be shown or moved
// A copy started from the source code can look but not change, unless a test says so
const CAN_CHANGE = app.isPackaged || process.env.ROS_CHANGES === '1';

const PAGE = path.join(__dirname, 'ui', 'index.html');
const ours = (e) => e.senderFrame?.url.split('#')[0] === pathToFileURL(PAGE).href;
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (!ours(e)) throw new Error('Not allowed'); return fn(...a); });

// Live numbers for the bar on the page, at most about 12 times a second
let spoke = 0, stop = false; const sizes = {};
const tell = (name, d) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send(name, d));
const bar = (d) => { if (Date.now() - spoke > 80) { spoke = Date.now(); tell('progress', d); } };
handle('junkSize', async (id) => (sizes[id] = await checks.junkSize(id)));
handle('stop', () => { stop = true; });
for (const n of ['pc', 'junk', 'startup', 'apps', 'builtin', 'space', 'spaceSize']) handle(n, (...a) => checks[n](...a));
for (const n of ['clean', 'startup', 'uninstall', 'removeBuiltin', 'privacy', 'update', 'trash', 'install', 'debloat', 'keep', 'undo']) handle('do:' + n, async (...a) => {
  if (!CAN_CHANGE) return { error: 'This is a test copy, so nothing on this PC was changed.' };
  try {
    stop = false; spoke = 0; let moved = 0;
    const bin = async (p) => { await shell.trashItem(p); bar({ files: ++moved, part: moved / a[0].length }); };
    const done = await (n === 'install' ? actions.install(kit, a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : n === 'trash' ? actions.trash(found, a[0], bin) : n === 'clean' ? actions.clean(a[0], { sizes, report: bar, stopped: () => stop }) : n === 'debloat' || n === 'undo' ? actions[n](a[0], { report: (d) => tell('progress', d), stopped: () => stop }) : actions[n](...a));
    if (n === 'trash' && found) { const gone = new Set(done.gone); found = { ...found, big: found.big.filter((f) => !gone.has(f.path)), groups: found.groups.map((g) => g.filter((f) => !gone.has(f.path))).filter((g) => g.length > 1) }; }
    if (done?.store) await shell.openExternal('ms-windows-store://pdp/?ProductId=' + done.store);
    return { done };
  } catch (e) { return { error: e.message }; }
});
handle('privacy', () => privacy.list(checks.readPc));
handle('debloat', () => debloat.look(timeline));
// Numbers for the moving graphs. They cost almost nothing: Windows counts them anyway.
handle('live', () => ({ cores: os.cpus().map(({ times: t }) => [t.idle, t.user + t.nice + t.sys + t.idle + t.irq]), memTotal: os.totalmem(), memUsed: os.totalmem() - os.freemem() }));
handle('busy', async () => (await checks.readPc('busy'))[0]);
// Light, dark, or the same as Windows
const LOOKS = ['system', 'light', 'dark'], LOOK = path.join(app.getPath('userData'), 'look.json');
const paint = () => { const dark = nativeTheme.shouldUseDarkColors; for (const w of BrowserWindow.getAllWindows()) { w.setTitleBarOverlay({ color: dark ? '#0b1220' : '#f3f6fc', symbolColor: dark ? '#cbd5e1' : '#334155', height: 40 }); w.setBackgroundColor(dark ? '#0b1220' : '#f3f6fc'); } };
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
  const r = await dialog.showSaveDialog(BrowserWindow.getAllWindows()[0], { title: 'Save the list of programs', defaultPath: path.join(app.getPath('documents'), `My programs ${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: 'Program list', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, move.pack(list)); return { file: r.filePath, count: list.length };
});
handle('openKit', async () => {
  const r = await dialog.showOpenDialog(BrowserWindow.getAllWindows()[0], { title: 'Open a list of programs', defaultPath: app.getPath('documents'), properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Program list', extensions: ['json'] }] });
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
const front = () => { const [w] = BrowserWindow.getAllWindows(); if (!w) return; if (w.isMinimized()) w.restore(); w.show(); w.focus(); };
async function look() {
  const n = await updates.self(VERSION); if (n.failed) return n;
  news = n.version ? n : null; tell('newVersion', news?.version || null); if (!news || !CAN_CHANGE) return n;
  let told; try { told = JSON.parse(await fs.readFile(TOLD, 'utf8')).version; } catch { /* first time */ }
  if (told === n.version) return n;
  await write(TOLD, { version: n.version });
  notice = new Notification({ title: `Resource OS ${n.version} is here`, body: 'Select this to see it and update.', icon: path.join(__dirname, '..', 'build', 'icon.ico') });
  notice.on('click', () => { front(); tell('goto', 'about'); }); notice.show();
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
handle('settings', (page) => { if (['startupapps', 'privacy-webcam', 'privacy-microphone', 'privacy-location'].includes(page)) return shell.openExternal('ms-settings:' + page); });
handle('store', (cat) => store.load(app.getPath('userData'), cat));
handle('categories', () => store.CATEGORIES);
let lastCheckup = null;
handle('checkup', async () => (lastCheckup = await checkup()));
handle('saveReport', async () => {
  if (!lastCheckup) return null;
  const r = await dialog.showSaveDialog(BrowserWindow.getAllWindows()[0], { title: 'Save the report', defaultPath: path.join(app.getPath('documents'), `PC check-up ${new Date().toISOString().slice(0, 10)}.html`), filters: [{ name: 'Web page', extensions: ['html'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, report(lastCheckup)); return r.filePath;
});
handle('changes', () => changes.compare());
handle('changesReset', () => changes.reset());
handle('pickFile', async () => { const r = await dialog.showOpenDialog(BrowserWindow.getAllWindows()[0], { title: 'Choose a file to check', defaultPath: app.getPath('downloads'), properties: ['openFile', 'dontAddToRecent'] }); return r.canceled ? null : r.filePaths[0]; });
handle('checkFile', async (p) => { try { return { done: await check(p) }; } catch (e) { return { error: e.message }; } });
handle('open', (url) => { const u = store.https(url); if (u) return shell.openExternal(u); });

function open() {
  const w = new BrowserWindow({
    width: 1240, height: 800, minWidth: 900, minHeight: 600, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f3f6fc', title: 'Resource OS',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f3f6fc', symbolColor: nativeTheme.shouldUseDarkColors ? '#cbd5e1' : '#334155', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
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
  app.on('second-instance', front);
  app.whenReady().then(async () => { try { const { look } = JSON.parse(await fs.readFile(LOOK, 'utf8')); if (LOOKS.includes(look)) nativeTheme.themeSource = look; } catch { /* not chosen yet: the same as Windows */ } Menu.setApplicationMenu(null); open(); setTimeout(() => changes.start().catch(() => {}), 15000);
    fs.readdir(NEW).then((l) => l.forEach((f) => { const v = /^Resource-OS-Setup-(\d+\.\d+\.\d+)\.exe/.exec(f); if (v && !updates.newer(v[1], VERSION)) fs.rm(path.join(NEW, f), { force: true }).catch(() => {}); }), () => {}); // installers that are no longer needed
    const again = () => look().catch(() => {}); setTimeout(again, 4000); setInterval(again, 3 * 3600000); powerMonitor.on('resume', () => setTimeout(again, 20000)); });
  app.on('window-all-closed', () => app.quit());
}
module.exports = { notice: () => notice }; // for the tests
