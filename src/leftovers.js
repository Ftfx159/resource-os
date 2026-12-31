// What an uninstalled program left behind: folders, shortcuts, services, tasks, firewall rules and registry entries.
// Folders: only exact name matches in the usual places, and never one another program still uses. The rest is searched by care.ps1: it must point into the program's own folder or carry its exact name.
const fs = require('node:fs/promises'), path = require('node:path');
const checks = require('./checks');
const plain = (s) => String(s).toLowerCase().replace(/\((x64|x86|64-bit|32-bit|user|current user)[^)]*\)|\b(x64|x86|64-bit|32-bit)\b/g, ' ').replace(/\b(version |v)?\d+(\.\d+)+\b.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, '');
// Folders many programs share. They are never offered, even when a program has the same name.
const SHARED = new Set(['microsoft', 'windows', 'google', 'mozilla', 'adobe', 'intel', 'amd', 'nvidia', 'nvidiacorporation', 'apple', 'commonfiles', 'packages', 'temp', 'programs', 'application', 'applications', 'data', 'update', 'updates', 'java', 'oracle', 'python', 'python3', 'nodejs', 'npm', 'git', 'steam', 'valve', 'windowsapps', 'windowspowershell', 'internetexplorer', 'connecteddevicesplatform', 'publishers', 'virtualstore', 'packagecache', 'desktop', 'documents', 'startmenu', 'templates', 'resourceos', 'users', 'default', 'public', 'system', 'driverstore', 'drivers', 'client', 'setup', 'install', 'games', 'tools']);
const roots = (e = process.env) => [...new Set([e.ProgramFiles, e['ProgramFiles(x86)'], e.ProgramW6432, e.LOCALAPPDATA, e.LOCALAPPDATA && path.join(e.LOCALAPPDATA, 'Programs'), e.APPDATA, e.ProgramData].filter(Boolean).map((p) => path.resolve(p)))];
const inside = (a, b) => { const r = path.relative(a, b); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); }; // b is a, or in a
const INNER = new Set(['bin', 'app', 'x64', 'x86', 'uninst', 'uninstall', 'uninstaller', 'resources', 'lib', 'application', 'program']), STORES = new Set(['packagecache', 'installshieldinstallationinformation', 'installer', 'commonfiles', 'temp']);
const nearOf = (a) => [a.near].flat().filter(Boolean), real = (p) => p && path.isAbsolute(p) ? path.resolve(p) : null;
// Folders of the programs that are still there. One that names a whole shared place, such as C:\Program Files, says nothing.
const inUse = (rest, places) => rest.flatMap((a) => [a.place, ...nearOf(a)]).map(real).filter((p) => p && !places.some((r) => inside(p, r)));
// Its name can also be the name of its maker, or the start of another program's name. Then the name alone proves nothing.
const nameSure = (app, rest) => { const n = plain(app.name); return n.length >= 4 && !SHARED.has(n) && !rest.some((a) => plain(a.name).startsWith(n) || plain(a.by) === n); };
// The program's own folders, noted before it is uninstalled
function homes(app, rest, places = roots()) {
  const out = new Set(), name = plain(app.name), by = plain(app.by), used = inUse(rest, places);
  for (let p of [app.place, ...nearOf(app)].map(real)) {
    if (!p) continue; while (INNER.has(plain(path.basename(p))) && path.dirname(p) !== p) p = path.dirname(p);
    const root = places.find((r) => inside(r, p) && path.relative(r, p)), n = plain(path.basename(p)); if (!root || places.some((r) => inside(p, r))) continue;
    if (path.relative(root, p).split(path.sep).some((s) => STORES.has(plain(s))) || n.length < 3 || SHARED.has(n) || (n === by && n !== name) || used.some((u) => inside(p, u) || inside(u, p))) continue;
    out.add(p);
  }
  return [...out];
}
const PART = { service: 'service', task: 'task', firewall: 'firewall', shortcut: 'shortcut' };
// Everything, in the order it is shown. `own` = homes(), `read` asks Windows.
async function all(app, own, rest, read, places = roots()) {
  const sure = nameSure(app, rest), b = Buffer.from(JSON.stringify({ homes: own, name: sure ? plain(app.name) : '', by: sure ? plain(app.by) : '' })).toString('base64');
  const [folders, l] = await Promise.all([find(app, rest, places), own.length || sure ? read(b) : []]), seen = new Set(), items = [];
  for (const x of l) if (x?.id && !seen.has(x.id)) { seen.add(x.id); items.push({ id: x.id, part: PART[x.group] || 'registry', name: x.name, path: x.path || x.key, where: x.key ? x.key + (x.value ? `\\${x.value}` : '') : x.path, all: Boolean(x.all), bytes: x.bytes || 0, files: x.files || 0 }); }
  const rank = ['folder', 'shortcut', 'service', 'task', 'firewall', 'registry'];
  return { search: b, items: [...folders.map((f) => ({ id: f.path, part: 'folder', name: f.path, path: f.path, all: false, bytes: f.bytes, files: f.files })), ...items].sort((a, c) => rank.indexOf(a.part) - rank.indexOf(c.part)) };
}
async function find(app, rest, places = roots()) {
  const name = plain(app.name), by = plain(app.by), good = (n) => n.length >= 4 && !SHARED.has(n), hits = new Set();
  const dirs = async (p) => { try { return (await fs.readdir(p, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name); } catch { return []; } };
  if (good(name) && nameSure(app, rest)) for (const r of places) for (const d of await dirs(r)) {
    if (plain(d) === name) hits.add(path.join(r, d));
    else if (by.length >= 3 && plain(d) === by) for (const s of await dirs(path.join(r, d))) if (plain(s) === name) hits.add(path.join(r, d, s));
  }
  if (app.place && path.isAbsolute(app.place)) { const p = path.resolve(app.place), root = places.find((r) => inside(r, p) && path.relative(r, p)); if (root && good(plain(path.basename(p)))) try { const s = await fs.lstat(p); if (s.isDirectory() && !s.isSymbolicLink()) hits.add(p); } catch { /* it is gone, as it should be */ } }
  const used = inUse(rest, places), out = [];
  for (const p of [...hits].sort()) { if (places.includes(p) || used.some((u) => inside(p, u) || inside(u, p)) || out.some((o) => inside(o.path, p))) continue; const s = await checks.folderSize(p, { deadline: Date.now() + 8000 }); out.push({ path: p, bytes: s.bytes, files: s.files }); }
  return out;
}
module.exports = { find, homes, all, plain, SHARED, roots };
