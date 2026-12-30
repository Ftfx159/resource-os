// Folders an uninstalled program left behind. Only exact name matches in the usual places, and never one another program still uses.
const fs = require('node:fs/promises'), path = require('node:path');
const checks = require('./checks');
const plain = (s) => String(s).toLowerCase().replace(/\((x64|x86|64-bit|32-bit|user|current user)[^)]*\)|\b(x64|x86|64-bit|32-bit)\b/g, ' ').replace(/\b(version |v)?\d+(\.\d+)+\b.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, '');
// Folders many programs share. They are never offered, even when a program has the same name.
const SHARED = new Set(['microsoft', 'windows', 'google', 'mozilla', 'adobe', 'intel', 'amd', 'nvidia', 'nvidiacorporation', 'apple', 'commonfiles', 'packages', 'temp', 'programs', 'application', 'applications', 'data', 'update', 'updates', 'java', 'oracle', 'python', 'python3', 'nodejs', 'npm', 'git', 'steam', 'valve', 'windowsapps', 'windowspowershell', 'internetexplorer', 'connecteddevicesplatform', 'publishers', 'virtualstore', 'packagecache', 'desktop', 'documents', 'startmenu', 'templates', 'resourceos', 'users', 'default', 'public', 'system', 'driverstore', 'drivers', 'client', 'setup', 'install', 'games', 'tools']);
const roots = (e = process.env) => [...new Set([e.ProgramFiles, e['ProgramFiles(x86)'], e.ProgramW6432, e.LOCALAPPDATA, e.LOCALAPPDATA && path.join(e.LOCALAPPDATA, 'Programs'), e.APPDATA, e.ProgramData].filter(Boolean).map((p) => path.resolve(p)))];
const inside = (a, b) => { const r = path.relative(a, b); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); }; // b is a, or in a
async function find(app, rest, places = roots()) {
  const name = plain(app.name), by = plain(app.by), good = (n) => n.length >= 4 && !SHARED.has(n), hits = new Set();
  const dirs = async (p) => { try { return (await fs.readdir(p, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name); } catch { return []; } };
  if (good(name) && !rest.some((a) => plain(a.name) === name)) for (const r of places) for (const d of await dirs(r)) {
    if (plain(d) === name) hits.add(path.join(r, d));
    else if (by.length >= 3 && plain(d) === by) for (const s of await dirs(path.join(r, d))) if (plain(s) === name) hits.add(path.join(r, d, s));
  }
  if (app.place && path.isAbsolute(app.place)) { const p = path.resolve(app.place), root = places.find((r) => inside(r, p) && path.relative(r, p)); if (root && good(plain(path.basename(p)))) try { const s = await fs.lstat(p); if (s.isDirectory() && !s.isSymbolicLink()) hits.add(p); } catch { /* it is gone, as it should be */ } }
  const used = rest.map((a) => a.place).filter((p) => p && path.isAbsolute(p)).map((p) => path.resolve(p)), out = [];
  for (const p of [...hits].sort()) { if (places.includes(p) || used.some((u) => inside(p, u) || inside(u, p)) || out.some((o) => inside(o.path, p))) continue; const s = await checks.folderSize(p, { deadline: Date.now() + 8000 }); out.push({ path: p, bytes: s.bytes, files: s.files }); }
  return out;
}
module.exports = { find, plain, SHARED, roots };
