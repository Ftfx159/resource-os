// Read-only checks. Nothing in this file changes, moves or deletes anything.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createHash } = require('node:crypto'), { readFileSync } = require('node:fs');

const BUILTIN = require('./builtin');
const DAY = 86400000;

const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
// a packed app keeps its files in app.asar, which PowerShell cannot read
const script = (name) => path.join(__dirname, name).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
// a newer PowerShell passes its own module folders on, and Windows PowerShell cannot use those
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath'));

// The scripts lie beside the sealed app file. Before every use they must be exactly the ones this version was made with,
// so another program cannot put its own commands in them. A copy started from the source code has no such list.
const SEALED = __dirname.includes('app.asar');
let marks = null;
function sound(dir = path.dirname(script('read-pc.ps1')), list = null) {
  if (!SEALED && !list) return; marks ??= list ? null : require('./hashes.json');
  for (const [name, want] of Object.entries(list || marks)) { let have = ''; try { have = createHash('sha256').update(readFileSync(path.join(dir, name))).digest('hex'); } catch { /* missing */ } if (have !== want) throw new Error('A file of Resource OS was changed by something else, so nothing was run. Install it again from the official page.'); }
}
// When the mouse rests on a menu entry, its reading starts already. The page then takes that answer once, if it is only a few seconds old.
const early = new Map();
const ahead = (what) => { const e = early.get(what); if (!e || Date.now() - e.at > 6000) { const p = readNow(what); p.catch(() => {}); early.set(what, { at: Date.now(), p }); } };
const forget = () => early.clear(); // after a change nothing old is shown
function readPc(what, ...more) { const e = more.length ? null : early.get(what); if (e) { early.delete(what); if (Date.now() - e.at < 8000) return e.p.catch(() => readNow(what)); } return readNow(what, ...more); }
function readNow(what, ...more) {
  return new Promise((resolve, reject) => {
    try { sound(); } catch (e) { return reject(e); }
    execFile(POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script('read-pc.ps1'), '-What', what, ...more],
      { windowsHide: true, env: cleanEnv(), timeout: 45000, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
      (err, out) => { try { if (err) throw err; resolve(JSON.parse(out || '[]')); } catch (e) { reject(e); } });
  });
}

// Old means both made here and last changed before the limit: a file unpacked today can carry a date from years ago.
const stale = (s, limit) => Math.max(s.mtimeMs, s.birthtimeMs) < limit;
// A folder someone still works in: it, or anything inside, is newer than the limit. What cannot be read counts as in use.
async function inUse(root, limit, deadline = Infinity) {
  const queue = [root];
  while (queue.length) {
    if (Date.now() > deadline) return true;
    const dir = queue.pop();
    try {
      if ((await fs.lstat(dir)).birthtimeMs >= limit) return true;
      const list = await fs.readdir(dir, { withFileTypes: true });
      for (const e of list) if (e.isDirectory() && !e.isSymbolicLink()) queue.push(path.join(dir, e.name));
      const files = list.filter((e) => e.isFile());
      for (let i = 0; i < files.length; i += 32) if ((await Promise.all(files.slice(i, i + 32).map(async (e) => stale(await fs.lstat(path.join(dir, e.name)), limit)))).includes(false)) return true;
    } catch { return true; }
  }
  return false;
}

// Adds up a folder without following links. Stops at the deadline and says so with `complete: false`.
async function folderSize(root, { olderThan = 0, deadline = Infinity } = {}) {
  const total = { bytes: 0, files: 0, complete: true };
  const queue = [root], limit = Date.now() - olderThan;
  async function worker() {
    while (queue.length) {
      if (Date.now() > deadline) { total.complete = false; return; }
      const dir = queue.pop();
      let list; try { list = await fs.readdir(dir, { withFileTypes: true }); } catch { continue; }
      await Promise.all(list.map(async (e) => {
        const p = path.join(dir, e.name);
        if (e.isSymbolicLink()) return;
        if (e.isDirectory()) { if (!olderThan || dir !== root || !(await inUse(p, limit, deadline))) queue.push(p); return; }
        try { const s = await fs.lstat(p); if (!olderThan || stale(s, limit)) { total.bytes += s.size; total.files++; } } catch { /* in use or no access */ }
      }));
    }
  }
  // a worker can find the queue empty while others still add to it, so go round until it stays empty
  while (queue.length && total.complete) await Promise.all(Array.from({ length: 8 }, worker));
  return total;
}

async function pc() {
  const drive = (process.env.SystemDrive || 'C:') + '\\';
  const d = await fs.statfs(drive);
  return {
    windows: os.version(), build: os.release(), cpu: (os.cpus()[0]?.model || 'Unknown').trim(), cores: os.cpus().length,
    memTotal: os.totalmem(), memUsed: os.totalmem() - os.freemem(),
    diskTotal: d.blocks * d.bsize, diskFree: d.bavail * d.bsize, drive: drive.slice(0, 2), uptime: os.uptime(),
  };
}

const L = process.env.LOCALAPPDATA || '', W = process.env.SystemRoot || '', P = process.env.ProgramData || '';
const LIMIT = 20000;
const GROUPS = [
  { id: 'temp', name: 'Temporary files', why: 'Left behind by programs. Folders used in the last day are left alone.', dirs: [path.join(L, 'Temp')], olderThan: DAY, safe: true },
  { id: 'wintemp', name: 'Windows temporary files', why: 'Left behind by Windows and installers. Some are protected and will be left in place.', dirs: [path.join(W, 'Temp')], olderThan: DAY, safe: true },
  { id: 'reports', name: 'Error reports', why: 'Reports saved when a program crashed.', dirs: [path.join(L, 'Microsoft\\Windows\\WER'), path.join(P, 'Microsoft\\Windows\\WER'), path.join(L, 'CrashDumps')], safe: true },
  { id: 'shader', name: 'Graphics cache', why: 'Rebuilt by itself. A game may load slower the first time afterwards.', dirs: ['D3DSCache', 'NVIDIA\\DXCache', 'NVIDIA\\GLCache', 'AMD\\DxCache', 'AMD\\DxcCache', 'AMD\\VkCache', 'Intel\\ShaderCache'].map((d) => path.join(L, d)), safe: false },
  { id: 'browser', name: 'Browser cache', why: 'Close your browser first. Passwords, history and sign-ins stay.', dirs: () => browserCaches(), safe: false },
  { id: 'appcache', name: 'App caches', why: 'Stored pictures and pages of Discord, Slack, Teams, VS Code and others. Close them first. Chats, settings and sign-ins stay.', dirs: () => appCaches(), safe: false },
  { id: 'dev', name: 'Developer downloads', why: 'Packages kept by npm, pip, NuGet, Yarn and Gradle. They are downloaded again when a project needs them.', dirs: [path.join(L, 'npm-cache\\_cacache'), path.join(L, 'pip\\cache'), path.join(L, 'NuGet\\v3-cache'), path.join(L, 'Yarn\\Cache'), path.join(os.homedir(), '.gradle\\caches')], safe: false },
  { id: 'bin', name: 'Recycle Bin', why: 'Files you deleted. Once emptied, they cannot be brought back.', safe: false },
];
// Only the stored copies of web pages. Passwords, history, bookmarks and sign-ins are in other files.
async function browserCaches(local = L) {
  const out = [], inside = async (d) => { try { return (await fs.readdir(d, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name); } catch { return []; } };
  for (const b of ['Google\\Chrome', 'Microsoft\\Edge', 'BraveSoftware\\Brave-Browser', 'Vivaldi']) {
    const root = path.join(local, b, 'User Data');
    for (const p of await inside(root)) if (p === 'Default' || /^Profile \d+$/.test(p)) for (const c of ['Cache', 'Code Cache', 'GPUCache']) out.push(path.join(root, p, c));
  }
  const fox = path.join(local, 'Mozilla\\Firefox\\Profiles');
  for (const p of await inside(fox)) out.push(path.join(fox, p, 'cache2'));
  return out;
}
// Programs built like a browser keep the same kind of copies. Only these three folders, never where chats and sign-ins are.
const APPS = ['discord', 'Slack', 'Code', 'Microsoft\\Teams', 'Notion', 'Figma', 'Postman', 'obsidian', 'WhatsApp', 'Signal'];
const appCaches = (roam = process.env.APPDATA || '') => (roam ? APPS.flatMap((a) => ['Cache', 'Code Cache', 'GPUCache'].map((c) => path.join(roam, a, c))) : []);
const dirsOf = async (g) => (typeof g.dirs === 'function' ? g.dirs() : g.dirs);
const junk = () => GROUPS.map(({ id, name, why, safe }) => ({ id, name, why, safe }));

async function junkSize(id) {
  const g = GROUPS.find((x) => x.id === id);
  if (!g) throw new Error('Unknown group');
  if (id === 'bin') { const [b] = await readPc('bin'); return { ...b, complete: true }; }
  const deadline = Date.now() + LIMIT;
  const parts = await Promise.all((await dirsOf(g)).map((d) => folderSize(d, { olderThan: g.olderThan, deadline })));
  return parts.reduce((a, p) => ({ bytes: a.bytes + p.bytes, files: a.files + p.files, complete: a.complete && p.complete }), { bytes: 0, files: 0, complete: true });
}

async function space() {
  const list = await fs.readdir(os.homedir(), { withFileTypes: true });
  return list.filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name);
}
async function spaceSize(name) {
  if (!(await space()).includes(name)) throw new Error('Unknown folder');
  return folderSize(path.join(os.homedir(), name), { deadline: Date.now() + LIMIT });
}

// Any folder on a drive of this PC, one level at a time. Only names and sizes are read, links are not followed.
const local = (p) => typeof p === 'string' && /^[a-z]:\\/i.test(p) && !/[<>"|?*\0]/.test(p.slice(2)) && !p.slice(2).includes(':') && path.win32.normalize(p) === p;
async function dig(dir) {
  if (!local(dir) || (await fs.lstat(dir)).isSymbolicLink()) throw new Error('This folder cannot be shown.');
  const list = await fs.readdir(dir, { withFileTypes: true }), files = (await Promise.all(list.filter((e) => e.isFile()).map(async (e) => { try { const s = await fs.lstat(path.join(dir, e.name)); return { name: e.name, bytes: s.size }; } catch { return null; } }))).filter(Boolean).sort((a, b) => b.bytes - a.bytes);
  return { path: dir, folders: list.filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name), files: files.slice(0, 12), more: { count: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0) } };
}
const digSize = (dir) => { if (!local(dir)) throw new Error('This folder cannot be shown.'); return folderSize(dir, { deadline: Date.now() + LIMIT }); };

async function builtin() {
  const have = new Set((await readPc('builtin')).map((x) => x.id.toLowerCase())); // Windows does not care about capitals in these names
  return BUILTIN.filter((b) => have.has(b.id.toLowerCase()));
}

module.exports = { ahead, forget, local, dig, digSize, appCaches, sound, stale, inUse, dirsOf, browserCaches, readPc, POWERSHELL, script, cleanEnv, builtin, GROUPS, pc, junk, junkSize, space, spaceSize, folderSize, startup: () => readPc('startup'), apps: () => readPc('apps') };
