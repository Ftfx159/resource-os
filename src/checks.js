// Read-only checks. Nothing in this file changes, moves or deletes anything.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const BUILTIN = require('./builtin');
const DAY = 86400000;

const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe');
// a packed app keeps its files in app.asar, which PowerShell cannot read
const script = (name) => path.join(__dirname, name).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
// a newer PowerShell passes its own module folders on, and Windows PowerShell cannot use those
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'psmodulepath'));

function readPc(what, ...more) {
  return new Promise((resolve, reject) => {
    execFile(POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script('read-pc.ps1'), '-What', what, ...more],
      { windowsHide: true, env: cleanEnv(), timeout: 45000, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
      (err, out) => { try { if (err) throw err; resolve(JSON.parse(out || '[]')); } catch (e) { reject(e); } });
  });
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
        if (e.isDirectory()) { queue.push(p); return; }
        try { const s = await fs.lstat(p); if (!olderThan || s.mtimeMs < limit) { total.bytes += s.size; total.files++; } } catch { /* in use or no access */ }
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
  { id: 'temp', name: 'Temporary files', why: 'Left behind by programs. Only files older than one day are counted.', dirs: [path.join(L, 'Temp')], olderThan: DAY, safe: true },
  { id: 'wintemp', name: 'Windows temporary files', why: 'Left behind by Windows and installers. Some are protected and will be left in place.', dirs: [path.join(W, 'Temp')], olderThan: DAY, safe: true },
  { id: 'reports', name: 'Error reports', why: 'Reports saved when a program crashed.', dirs: [path.join(L, 'Microsoft\\Windows\\WER'), path.join(P, 'Microsoft\\Windows\\WER'), path.join(L, 'CrashDumps')], safe: true },
  { id: 'shader', name: 'Graphics cache', why: 'Rebuilt by itself. A game may load slower the first time afterwards.', dirs: [path.join(L, 'D3DSCache')], safe: false },
  { id: 'browser', name: 'Browser cache', why: 'Close your browser first. Passwords, history and sign-ins stay.', dirs: () => browserCaches(), safe: false },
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

async function builtin() {
  const have = new Set((await readPc('builtin')).map((x) => x.id));
  return BUILTIN.filter((b) => have.has(b.id));
}

module.exports = { dirsOf, browserCaches, readPc, POWERSHELL, script, cleanEnv, builtin, GROUPS, pc, junk, junkSize, space, spaceSize, folderSize, startup: () => readPc('startup'), apps: () => readPc('apps') };
