// Everything that changes the PC. Only fixed places and entries we listed ourselves are accepted.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const checks = require('./checks');
const BUILTIN = require('./builtin');
const privacy = require('./privacy');
const updates = require('./updates');
const files = require('./files');

const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');

function changePc(...args) {
  return new Promise((resolve, reject) => {
    execFile(checks.POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', checks.script('change-pc.ps1'), ...args],
      { windowsHide: true, env: checks.cleanEnv(), timeout: 660000, encoding: 'utf8' }, (_err, out) => {
        let r; try { r = JSON.parse(out.trim().split('\n').pop()); } catch { /* no answer */ }
        if (r?.ok) resolve(); else reject(new Error(r?.error || 'Windows did not finish this change.'));
      });
  });
}

// Deletes files inside `root` that are older than `olderThan`; a folder there with anything newer inside stays whole. Links are never followed or removed, and files in use are left.
// `step` hears about every file with the numbers so far; when it answers true, the work stops there.
async function cleanFolder(root, olderThan = 0, step = () => false) {
  const r = { files: 0, bytes: 0, left: 0 }, limit = Date.now() - olderThan;
  if (!path.isAbsolute(root) || path.resolve(root).split(path.sep).filter(Boolean).length < 3) throw new Error('That place is not cleaned.'); // never a drive or a main folder
  const full = path.resolve(root);
  let top; try { top = await fs.lstat(full); } catch { return r; }
  if (!top.isDirectory() || top.isSymbolicLink()) return r;
  let stop = false;
  async function walk(dir) {
    let list; try { list = await fs.readdir(dir, { withFileTypes: true }); } catch { r.left++; return; }
    for (const e of list) {
      if (stop) return;
      const p = path.join(dir, e.name);
      if (e.isSymbolicLink()) { r.left++; continue; }
      if (e.isDirectory()) {
        if (olderThan && dir === full && await checks.inUse(p, limit)) continue;
        let old = false; try { old = checks.stale(await fs.lstat(p), limit); } catch { continue; }
        await walk(p);
        if (old && !stop) await fs.rmdir(p).catch(() => {}); // works only when it is empty
        continue;
      }
      try { const s = await fs.lstat(p); if (olderThan && !checks.stale(s, limit)) continue; await fs.unlink(p); r.files++; r.bytes += s.size; } catch { r.left++; }
      stop = Boolean(step(r));
    }
  }
  await walk(full);
  return r;
}

module.exports = (timeline) => ({
  // `sizes` is what was counted on the page, so the bar can show how far it really is
  async clean(ids, { sizes = {}, report = () => {}, stopped = () => false } = {}) {
    const groups = checks.GROUPS.filter((g) => Array.isArray(ids) && ids.includes(g.id));
    if (!groups.length) throw new Error('Nothing was chosen.');
    const before = (await checks.pc()).diskFree, sum = { files: 0, bytes: 0, left: 0 };
    const expect = groups.reduce((a, g) => a + (sizes[g.id]?.files || 0), 0), cleaned = [];
    const at = (g, r, busy) => { const files = sum.files + r.files, seen = files + sum.left + r.left; report({ name: g.name, step: groups.indexOf(g) + 1, steps: groups.length, files, bytes: sum.bytes + r.bytes, part: expect ? Math.min(0.99, seen / expect) : 0, busy }); };
    for (const g of groups) {
      if (stopped()) break;
      cleaned.push(g); at(g, { files: 0, bytes: 0, left: 0 }, g.id === 'bin');
      if (g.id === 'bin') { const b = await checks.junkSize('bin'); await changePc('-What', 'emptybin'); const a = await checks.junkSize('bin'); sum.files += b.files - a.files; sum.bytes += b.bytes - a.bytes; continue; }
      for (const d of await checks.dirsOf(g)) { if (stopped()) break; const r = await cleanFolder(d, g.olderThan, (n) => { at(g, n); return stopped(); }); for (const k in sum) sum[k] += r[k]; }
    }
    return timeline.add({ kind: 'clean', title: `${stopped() ? 'Stopped while cleaning' : 'Cleaned'} ${cleaned.map((g) => g.name.replace(/^(?!Windows)./, (c) => c.toLowerCase())).join(', ')}`, ...sum, stopped: stopped(), before, after: (await checks.pc()).diskFree });
  },
  async startup(id, on) {
    const x = (await checks.startup()).find((s) => s.id === id);
    if (!x) throw new Error('That program is no longer in the startup list.');
    if (x.who !== 'you') throw new Error('This one is set for everyone on the PC. Change it in Windows Settings.');
    await changePc('-What', 'startup', '-Name64', b64(x.key), '-To', on ? 'on' : 'off');
    return timeline.add({ kind: 'startup', title: `Switched ${on ? 'on' : 'off'} ${x.name} at startup`, undo: { startup: id, on: !on } });
  },
  async uninstall(id) {
    const a = (await checks.apps()).find((x) => x.id === id);
    if (!a) throw new Error('That app is no longer installed.');
    await changePc('-What', 'uninstall', '-Key64', b64(id));
    const gone = !(await checks.apps()).some((x) => x.id === id);
    if (gone) await timeline.add({ kind: 'uninstall', title: `Uninstalled ${a.name}`, version: a.version });
    return { gone };
  },
  async removeBuiltin(id) {
    const a = (await checks.builtin()).find((x) => x.id === id);
    if (!a) throw new Error('That app is no longer installed.');
    await changePc('-What', 'removebuiltin', '-Family', a.id);
    if ((await checks.builtin()).some((x) => x.id === id)) throw new Error(`Windows kept ${a.name}. Nothing was changed.`);
    return timeline.add({ kind: 'builtin', title: `Removed ${a.name}`, undo: { builtin: id } });
  },
  // Switches ad and privacy settings off or on; what was there before is kept for Undo
  async privacy(ids, off) {
    const now = (await privacy.list(checks.readPc)).filter((s) => Array.isArray(ids) && ids.includes(s.id) && s.on === Boolean(off));
    if (!now.length) throw new Error('There is nothing to change.');
    await changePc('-What', 'privacy', '-Set', now.map((s) => `${s.id}=${privacy.LIST.find((x) => x.id === s.id).set.map((v) => v[off ? 2 : 3]).join(',')}`).join(';'));
    const after = Object.fromEntries((await privacy.list(checks.readPc)).map((s) => [s.id, s])), done = {}, failed = [];
    for (const s of now) { if (after[s.id].on === Boolean(off)) failed.push(s.name); if (String(after[s.id].values) !== String(s.values)) done[s.id] = s.values; } // half-made changes can be undone too
    const names = now.filter((s) => done[s.id]).map((s) => s.name);
    if (!Object.keys(done).length) throw new Error('Windows did not allow this change.');
    await timeline.add({ kind: 'privacy', title: `Switched ${off ? 'off' : 'on'}: ${names.length > 2 ? `${names.length} Windows ad and privacy settings` : names.join(', ')}`, undo: { privacy: done } });
    return { names, failed };
  },
  async update(id) { const a = await updates.update(id); return timeline.add({ kind: 'update', title: `Updated ${a.name}`, version: a.next }); },
  // Installs programs from an opened list, one after the other. Stop works between two programs, never in the middle of one.
  async install(list, ids, { report = () => {}, stopped = () => false } = {}) {
    const todo = (Array.isArray(ids) ? ids : []).filter((id) => list?.includes(id)), done = [], failed = [];
    if (!todo.length) throw new Error('Nothing was chosen.');
    for (const id of todo) { if (stopped()) break; report({ step: done.length + failed.length + 1, steps: todo.length, name: id, part: (done.length + failed.length) / todo.length }); (await updates.install(id) ? done : failed).push(id); }
    if (done.length) await timeline.add({ kind: 'install', title: `Installed ${done.length === 1 ? done[0] : `${done.length} programs`} from a program list` });
    return { done, failed, stopped: stopped() };
  },
  async trash(found, paths, bin) {
    const r = await files.remove(found, paths, bin);
    if (r.files) await timeline.add({ kind: 'trash', title: `Moved ${r.files} file${r.files === 1 ? '' : 's'} to the Recycle Bin`, bytes: r.bytes });
    return r;
  },
  // Gives `{ store }` when Windows kept no copy of an app, so it has to come from its Microsoft Store page
  async undo(id) {
    const e = (await timeline.list()).find((x) => x.id === id);
    if (!e?.undo || e.undone) throw new Error('This change cannot be undone here.');
    if (e.undo.builtin) {
      const a = BUILTIN.find((x) => x.id === e.undo.builtin), back = async () => (await checks.builtin()).some((x) => x.id === a.id);
      if (!a) throw new Error('This change cannot be undone here.');
      if (!(await back())) { await changePc('-What', 'restorebuiltin', '-Family', a.id).catch(() => {}); if (!(await back())) return { store: a.store, name: a.name }; }
      return timeline.undone(id);
    }
    if (e.undo.privacy) {
      const old = e.undo.privacy; await changePc('-What', 'privacy', '-Set', Object.entries(old).map(([k, v]) => `${k}=${v.map((n) => n ?? 'x').join(',')}`).join(';'));
      if ((await privacy.list(checks.readPc)).some((s) => old[s.id] && String(s.values) !== String(old[s.id]))) throw new Error('Windows did not allow all of this. Some settings may still be changed.');
      return timeline.undone(id);
    }
    const x = (await checks.startup()).find((s) => s.id === e.undo.startup);
    if (!x) throw new Error('That program is no longer in the startup list.');
    await changePc('-What', 'startup', '-Name64', b64(x.key), '-To', e.undo.on ? 'on' : 'off');
    return timeline.undone(id);
  },
});
Object.assign(module.exports, { cleanFolder, b64 });
