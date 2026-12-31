// Everything that changes the PC. Only fixed places and entries we listed ourselves are accepted.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const checks = require('./checks');
const BUILTIN = require('./builtin');
const privacy = require('./privacy');
const updates = require('./updates');
const files = require('./files');
const leftovers = require('./leftovers');
const disks = require('./disks');
const os = require('node:os'), browsers = require('./browsers'), { spawn } = require('node:child_process');

// What the numbers of change-pc.ps1 mean
const WHY = { 30: 'This drive looks different now, so nothing was changed. Look again first.', 32: 'Windows needs this drive as it is, so nothing was changed.', 33: 'This is a special kind of partition. It is left alone.', 34: 'This disk is switched off or locked against changes.', 35: 'The file system of this drive needs a check first. Right-click the drive in File Explorer, then Properties, Tools, Check.', 36: 'Windows can only change the size of drives with the NTFS file system. If the drive is locked, unlock it first.', 37: 'The battery is low. Plug the PC in first, so that it cannot switch off halfway.', 40: 'This disk uses the older layout. It takes at most 4 partitions and 2 TB.', 41: 'That letter is taken. Choose another one.', 42: 'A drive needs at least 100 MB.', 44: 'The size is the same as before.', 45: 'Windows or your protection needs this service, so it was left alone.', 20: 'This Windows has no restore points.', 21: 'Restore points are switched off. Switch them on first.', 22: 'Your company or school has switched restore points off.', 24: 'Windows did not hand over the list of restore points. Wait a minute and try again.', 23: 'This drive has no moving parts. Defragmenting would only wear it out.', 3: 'Windows did not allow this.', 6: 'It is not there any more. Look again.', 7: 'The download did not finish. Check your internet connection and try again.', 8: 'Windows could not finish this. Restart the PC and try again.', 14: 'Some were installed, but not all. Look again to see which are left.', 9: 'Windows is installing something else. Try again in a few minutes.', 13: 'Windows found damaged files that it could not repair. Settings, System, Recovery offers “Fix problems using Windows Update”.' };
const FIX = {
  dns: { what: 'flushdns', title: 'Cleared the saved website addresses', text: 'The saved answers are gone. Windows asks for fresh ones from now on.' },
  chkdsk: { what: 'chkdsk', title: 'Checked the file system', text: 'Windows checked the drive and found no damage.' },
  repair: { what: 'repair', title: 'Checked the files of Windows', text: 'Windows checked its own files. They are complete.' },
  restartdevice: { what: 'restartdevice', title: 'Restarted a device', text: 'The device was started again.' },
  enabledevice: { what: 'enabledevice', title: 'Switched a device on', text: 'The device is on.' },
};
const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');

function changePc(...args) {
  return new Promise((resolve, reject) => {
    try { checks.sound(); } catch (e) { return reject(e); } checks.forget();
    execFile(checks.POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', checks.script('change-pc.ps1'), ...args],
      { windowsHide: true, env: checks.cleanEnv(), timeout: ['repair', 'chkdsk', 'component'].includes(args[1]) ? 3 * 3600000 : args[1] === 'driver' ? 1800000 : 660000, encoding: 'utf8' }, (_err, out) => {
        let r; try { r = JSON.parse(out.trim().split('\n').pop()); } catch { /* no answer */ }
        if (r?.ok) resolve(r); else reject(new Error(r?.error || 'Windows did not finish this change.'));
      });
  });
}

// The same, for work that tells how far it is. `hear` gets every line; `stopped` ends it, which these Windows tools allow at any time.
function changeLive(hear, stopped, ...args) {
  return new Promise((resolve, reject) => {
    try { checks.sound(); } catch (e) { return reject(e); } checks.forget();
    const c = spawn(checks.POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', checks.script('change-pc.ps1'), ...args], { windowsHide: true, env: checks.cleanEnv(), stdio: ['ignore', 'pipe', 'ignore'] }); let rest = '', end = null, cut = false;
    const kill = () => { cut = true; execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\taskkill.exe'), ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true }, () => c.kill()); };
    const look = setInterval(() => { if (stopped() && !cut) kill(); }, 300), most = setTimeout(kill, 12 * 3600000), over = () => { clearInterval(look); clearTimeout(most); };
    c.stdout.setEncoding('utf8').on('data', (d) => { const l = (rest += d).split('\n'); rest = l.pop(); for (const x of l) { let o; try { o = JSON.parse(x); } catch { continue; } if ('ok' in o || 'error' in o) end = o; else hear(o); } });
    c.on('error', (e) => { over(); reject(e); }).on('close', () => { over(); if (end?.ok) return resolve(end); if (cut) return resolve({ ok: true, stopped: true, code: 0 }); reject(new Error(end?.error || 'Windows did not finish this change.')); });
  });
}
const right = ({ code, data }) => { if (code) throw new Error(WHY[code] || 'Windows could not finish this. Restart the PC and try again.'); return data; };
// The same for disks and services, where Windows may add its own words
const plainly = ({ code, data }) => { const why = String(data?.why || '').slice(0, 300); if (code === 31) throw new Error(`Windows can make it no smaller than ${disks.gb(data.min)}. Some files cannot be moved.`); if (code === 38) throw new Error(`Windows can make it no larger than ${disks.gb(data.max)}.`); if (code === 43) throw new Error(`Stop these first: ${why}.`); if (code === 39) throw new Error(`Windows did not do this. It says: ${why}`); return right({ code, data }); };
const layout = async () => disks.shape((await checks.readPc('disks'))[0] || {});
// Takes chosen entries out of the registry: the person's own ones first, then, with permission, those for everyone. `undo` holds what brings them back.
async function takeOut(entries, search) {
  const stamp = String(Date.now()), sides = [], done = new Set(); let refused = null;
  for (const [side, all] of [['HKCU', false], ['HKLM', true]]) {
    const ids = entries.filter((e) => e.all === all).map((e) => e.id).slice(0, 400); if (!ids.length) continue;
    try { const d = right(await changePc('-What', search ? 'traceclean' : 'regclean', '-Side', side, '-Stamp', stamp, '-Marks', ids.join(','), ...(search ? ['-Name64', search] : []))), l = [d.done].flat().filter(Boolean); if (l.length) sides.push(side); l.forEach((i) => done.add(i)); } catch (e) { refused = e; }
  }
  if (!done.size) throw refused || new Error('Windows did not allow this change.'); return { undo: { stamp, sides }, done, refused: refused?.message };
}
async function putBack({ stamp, sides }) { for (const side of sides) { const { code, data } = await changePc('-What', 'regback', '-Side', side, '-Stamp', stamp); if (code) throw new Error(code === 6 ? 'The backup of this change is no longer there.' : WHY[code]); if (data.left) throw new Error('Windows did not allow all of this. Some settings may still be changed.'); } }
// A browser must be closed first. One that only goes on in the background, without a window, is ended.
async function shut(conf, procs = () => checks.readPc('procs')) {
  const mine = async () => (await procs()).filter((p) => path.win32.basename(p.path || '').toLowerCase() === conf.exe); let l = await mine(); if (!l.length) return;
  if (l.some((p) => p.open?.length)) throw new Error(`Close all windows of ${conf.name} first, then try again.`);
  for (const p of l) await changePc('-What', 'endquiet', '-Key64', b64(p.path)); await new Promise((r) => setTimeout(r, 1200)); l = await mine(); if (l.length) throw new Error(`Close all windows of ${conf.name} first, then try again.`);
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

const NOTHING = 'There is nothing to change.';
// Changes the switches and looks afterwards what really changed. `done` keeps what was there before.
async function flip(ids, off) {
  const now = (await privacy.list(checks.readPc)).filter((s) => Array.isArray(ids) && ids.includes(s.id) && s.on === Boolean(off));
  if (!now.length) throw new Error(NOTHING);
  await changePc('-What', 'privacy', '-Set', now.map((s) => `${s.id}=${privacy.LIST.find((x) => x.id === s.id).set.map((v) => v[off ? 2 : 3]).join(',')}`).join(';'));
  const after = Object.fromEntries((await privacy.list(checks.readPc)).map((s) => [s.id, s])), done = {}, failed = [];
  for (const s of now) { if (after[s.id].on === Boolean(off)) failed.push(s.name); if (String(after[s.id].values) !== String(s.values)) done[s.id] = s.values; } // half-made changes can be undone too
  return { done, failed, names: now.filter((s) => done[s.id]).map((s) => s.name) };
}
async function setBack(old) {
  if (!Object.keys(old).length) return;
  await changePc('-What', 'privacy', '-Set', Object.entries(old).map(([k, v]) => `${k}=${v.map((n) => n ?? 'x').join(',')}`).join(';'));
  if ((await privacy.list(checks.readPc)).some((s) => old[s.id] && String(s.values) !== String(old[s.id]))) throw new Error('Windows did not allow all of this. Some settings may still be changed.');
}
// Puts Windows apps back. Answers with the first one Windows kept no copy of; its Store page is opened then.
async function appsBack(ids, report = () => {}) {
  const list = ids.map((id) => BUILTIN.find((x) => x.id === id)); if (list.includes(undefined)) throw new Error('This change cannot be undone here.');
  const have = async () => new Set((await checks.builtin()).map((x) => x.id)); let now = await have(), n = 0;
  for (const a of list) { report({ step: ++n, steps: list.length, name: a.name, part: (n - 1) / list.length }); if (!now.has(a.id)) await changePc('-What', 'restorebuiltin', '-Family', a.id).catch(() => {}); }
  now = await have(); const left = list.filter((a) => !now.has(a.id));
  return left.length ? { store: left[0].store, name: left[0].name, left: left.length } : null;
}

module.exports = (timeline, hold = '') => ({
  // Changes one drive. The order is made from what Windows says at this moment, never from what the page remembers.
  async disk(wish, { report = () => {}, back = false } = {}) {
    const now = await layout(), o = disks.order(wish, now), answer = await changeLive((x) => { if (x.step) report({ step: x.step }); }, () => false, '-What', 'disk', '-Name64', b64(JSON.stringify(o)));
    if (answer.code === 31) disks.learn(wish.id, answer.data.min); // so the slider starts there next time
    const b = now.disks.find((d) => d.n === o.disk).blocks.find((x) => x.id === wish.id), d = plainly(answer), who = b?.letter ? `drive ${b.letter}` : 'a drive', g = disks.gb;
    if (back) return d; const undo = (x) => ({ disk: { id: wish.id, ...x } });
    const entry = o.do === 'resize' ? { title: `Changed ${who} from ${g(d.before)} to ${g(d.size)}`, undo: undo({ do: 'resize', size: d.size, to: d.before }) } : o.do === 'split' ? { title: `Made drive ${d.letter} with ${g(d.size)} from ${who}` } : o.do === 'label' ? { title: `Renamed ${who} to ${d.label || 'no name'}`, undo: undo({ do: 'label', label: b.label }) }
      : o.do === 'letter' ? { title: b.letter ? `Changed ${who} to ${d.letter}` : `Gave a drive the letter ${d.letter}`, undo: b.letter ? undo({ do: 'letter', letter: b.letter }) : undefined } : o.do === 'format' ? { title: `Erased drive ${d.letter}` } : o.do === 'delete' ? { title: `Deleted drive ${d.letter}` } : d.online ? { title: `Switched disk ${o.disk} on` } : { title: `Made drive ${d.letter} with ${g(d.size)}` };
    await timeline.add({ kind: 'drive', ...entry }); return { ...d, do: o.do };
  },
  // Services and planned tasks
  async admin(id, to, { back = false } = {}) {
    if (typeof id !== 'string' || !['start', 'stop', 'restart', 'Auto', 'Later', 'Manual', 'Disabled', 'taskon', 'taskoff'].includes(to)) throw new Error('Nothing was chosen.'); const task = to.startsWith('task'), was = (await checks.readPc(task ? 'tasks' : 'services')).find((x) => x.id === id); if (!was) throw new Error(WHY[6]);
    const d = plainly(await changePc('-What', 'admin', '-Name64', b64(JSON.stringify({ id, do: to })))); if (back) return d;
    const mode = { Auto: 'start with Windows', Later: 'start a little later', Manual: 'start only when needed', Disabled: 'never start' }, entry = task ? { title: `Switched the task ${was.name} ${to === 'taskon' ? 'on' : 'off'}`, undo: { admin: { id, to: to === 'taskon' ? 'taskoff' : 'taskon' } } } : mode[to] ? { title: `Set ${was.name} to ${mode[to]}`, undo: mode[was.mode] ? { admin: { id, to: was.mode } } : undefined } : { title: `${{ start: 'Started', stop: 'Stopped', restart: 'Restarted' }[to]} the service ${was.name}` };
    await timeline.add({ kind: 'admin', ...entry }); return d;
  },
  // Restore points: looking at them already needs permission, that is how Windows guards them
  async points() { return right(await changePc('-What', 'points')); },
  async pointOn() { const r = right(await changePc('-What', 'pointon')); if (!r.same) await timeline.add({ kind: 'point', title: 'Switched restore points on' }); return r; },
  async pointMake(name) { const text = String(name || '').trim().slice(0, 60) || 'Resource OS', r = right(await changePc('-What', 'pointmake', '-Name64', b64(text))); await timeline.add({ kind: 'point', title: `Made a restore point: ${text}` }); return r; },
  async pointRoom() { const r = right(await changePc('-What', 'pointroom')); await timeline.add({ kind: 'point', title: 'Set aside more room for restore points' }); return r; },
  async pointDrop(seqs) {
    const l = (Array.isArray(seqs) ? seqs : []).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200); if (!l.length) throw new Error('Nothing was chosen.');
    const r = right(await changePc('-What', 'pointdrop', '-Seq', l.join(','))), n = l.length - r.kept; if (n < 1) throw new Error('Windows kept them. The newest restore point always stays.');
    await timeline.add({ kind: 'point', title: `Deleted ${n} older restore point${n === 1 ? '' : 's'}` }); return { ...r, gone: n };
  },
  // Dead entries of the registry, each copied before it is taken out
  async registry(ids) {
    const l = (await checks.readPc('dead')).filter((e) => Array.isArray(ids) && ids.includes(e.id)); if (!l.length) throw new Error('Nothing was chosen.'); const r = await takeOut(l);
    await timeline.add({ kind: 'registry', title: `Cleaned ${r.done.size} dead registry entr${r.done.size === 1 ? 'y' : 'ies'}`, undo: { registry: r.undo } }); return { done: r.done.size, left: l.length - r.done.size, why: r.refused };
  },
  async deep(ids, { report = () => {} } = {}) {
    const know = ['updates', 'delivery', 'dumps', 'logs'], l = know.filter((k) => Array.isArray(ids) && ids.includes(k)); if (!l.length) throw new Error('Nothing was chosen.'); const before = (await checks.pc()).diskFree;
    const { groups } = right(await changeLive((o) => { if (o.at) report({ at: o.at, step: l.indexOf(o.at) + 1, steps: l.length }); }, () => false, '-What', 'deep', '-Groups', l.join(','))), sum = { files: 0, bytes: 0, left: 0 }; for (const g of Object.values(groups)) for (const k in sum) sum[k] += g[k] || 0;
    const after = (await checks.pc()).diskFree; await timeline.add({ kind: 'clean', title: 'Deep clean of Windows files', ...sum, before, after }); return { ...sum, before, after, waits: Boolean(groups.updates?.wait) };
  },
  async sleepFile(on) { const before = (await checks.pc()).diskFree; right(await changePc('-What', on ? 'sleepon' : 'sleepoff')); const after = (await checks.pc()).diskFree; await timeline.add({ kind: 'sleep', title: `Switched hibernation ${on ? 'on' : 'off'}`, undo: { sleep: !on } }); return { before, after }; },
  async fragLook(drive) { if (!/^[A-Z]:$/.test(drive)) throw new Error('Nothing was chosen.'); return right(await changePc('-What', 'fraglook', '-Drive', drive)); },
  async fragRun(drive, mode, { report = () => {}, stopped = () => false } = {}) {
    if (!/^[A-Z]:$/.test(drive) || !['best', 'deep'].includes(mode)) throw new Error('Nothing was chosen.');
    const r = await changeLive((o) => { if (o.step) report({ step: o.step, steps: o.steps, percent: o.percent }); }, stopped, '-What', 'fragrun', '-Drive', drive, '-Mode', mode); if (r.stopped) return { stopped: true };
    const d = right(r); await timeline.add({ kind: 'drive', title: `Optimized drive ${drive}` }); return d;
  },
  async browserClean(id, what, last) {
    const conf = browsers.LIST.find((b) => b.id === id); if (!conf || !last?.some((b) => b.id === id)) throw new Error('Look again first, then choose.'); await shut(conf); const before = (await checks.pc()).diskFree, r = await browsers.clean(conf, what, cleanFolder);
    await timeline.add({ kind: 'clean', title: `Cleaned ${conf.name}: ${['cache', 'history', 'cookies'].filter((k) => what.includes(k)).map((k) => ({ cache: 'stored pages', history: 'history', cookies: 'cookies' })[k]).join(', ')}`, ...r, before, after: (await checks.pc()).diskFree }); return r;
  },
  async addon(id, profile, addon, last) {
    const { b, conf } = browsers.find(last || [], id, profile), a = b.profiles.find((p) => p.id === profile)?.addons.find((x) => x.id === addon); if (!a) throw new Error('Look again first, then choose.'); await shut(conf);
    let reg = null; if (a.marks.length) { const r = await takeOut(a.marks); if (r.done.size < a.marks.length) { await putBack(r.undo).catch(() => {}); throw new Error(r.refused || 'Windows did not allow this change.'); } reg = r.undo; }
    const moved = []; try { for (const f of a.files) { const to = path.join(hold, `${Date.now()}`, path.basename(f)); await browsers.shift(f, to); moved.push({ from: f, to }); } } catch { for (const m of moved) await browsers.shift(m.to, m.from).catch(() => {}); if (reg) await putBack(reg).catch(() => {}); throw new Error(`Close all windows of ${conf.name} first, then try again.`); }
    await timeline.add({ kind: 'addon', title: `Removed the add-on ${a.name} from ${conf.name}`, undo: { addon: { browser: id, moved, reg } } }); return { name: a.name };
  },
  async siteQuiet(id, profile, sites, last) {
    const { b, conf, dir } = browsers.find(last || [], id, profile), l = (b.profiles.find((p) => p.id === profile)?.sites || []).filter((s) => Array.isArray(sites) && sites.includes(s)); if (!l.length || conf.fox) throw new Error('Nothing was chosen.'); await shut(conf);
    const was = await browsers.quietSites(dir, l); await timeline.add({ kind: 'sites', title: `Stopped messages from ${l.length === 1 ? l[0] : `${l.length} websites`} in ${conf.name}`, undo: { sites: { browser: id, profile, was } } }); return { count: l.length };
  },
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
    const have = await checks.apps(), a = have.find((x) => x.id === id);
    if (!a) throw new Error('That app is no longer installed.');
    await changePc('-What', 'uninstall', '-Key64', b64(id));
    const rest = await checks.apps(), gone = !rest.some((x) => x.id === id);
    if (!gone) return { gone, left: [] };
    await timeline.add({ kind: 'uninstall', title: `Uninstalled ${a.name}`, version: a.version });
    const l = await leftovers.all(a, leftovers.homes(a, rest), rest, (b) => checks.readPc('traces', '-Path64', b)).catch(() => null);
    return { gone, name: a.name, left: l ? l.items : [], search: l?.search, unsure: !l };
  },
  // What the last uninstalled program left behind: only what was found and chosen. Files go to the Recycle Bin, the rest is copied first and can be undone.
  async leftovers(last, ids, bin) {
    const todo = (last?.left || []).filter((x) => Array.isArray(ids) && ids.includes(x.id)), files = todo.filter((x) => x.part === 'folder' || x.part === 'shortcut'), inside = todo.filter((x) => !files.includes(x)), gone = [], failed = []; let undo = null, why = null; if (!todo.length) throw new Error('Nothing was chosen.');
    // First what Windows runs, so that its files are free afterwards
    if (inside.length) try { const r = await takeOut(inside, last.search); undo = r.undo; why = r.refused || null; for (const x of inside) (r.done.has(x.id) ? gone : failed).push(x); } catch (e) { why = e.message; failed.push(...inside); }
    for (const x of files) { try { await bin(x.path); gone.push(x); } catch { failed.push(x); } }
    const n = (...p) => gone.filter((x) => p.includes(x.part)).length, words = [[n('folder'), 'folder', 'folders'], [n('shortcut'), 'shortcut', 'shortcuts'], [n('service'), 'service', 'services'], [n('task'), 'scheduled task', 'scheduled tasks'], [n('firewall'), 'firewall rule', 'firewall rules'], [n('registry'), 'registry entry', 'registry entries']].filter(([c]) => c).map(([c, one, more]) => `${c} ${c === 1 ? one : more}`);
    if (gone.length) await timeline.add({ kind: 'leftovers', title: `Removed what ${last.name} left behind`, detail: `${words.join(', ')}${n('folder', 'shortcut') ? '. Files are in the Recycle Bin.' : ''}`, bytes: gone.reduce((s, x) => s + x.bytes, 0), ...(undo ? { undo: { registry: undo } } : {}) });
    return { gone: gone.length, trashed: n('folder', 'shortcut'), failed: failed.map((x) => x.name), why, undo: Boolean(undo) };
  },
  // Frees memory and measures what it really gave. Nothing is closed.
  async memory(kind) {
    const what = { trim: 'trim', standby: 'standby', combine: 'combine' }[kind]; if (!what) throw new Error('Nothing was chosen.');
    const before = os.freemem(), r = await changePc('-What', what); await new Promise((f) => setTimeout(f, 1500));
    return { kind, before, after: os.freemem(), total: os.totalmem(), programs: r.programs };
  },
  // One fix for something the diagnosis found. `f` comes from our own list, never from the page.
  async fix(f) {
    const x = Object.hasOwn(FIX, f?.kind || '') ? FIX[f.kind] : null; if (!x) throw new Error('Nothing was chosen.');
    const { code = 0 } = await changePc('-What', x.what, ...(f.id ? ['-Key64', b64(f.id)] : [])); if (WHY[code]) throw new Error(WHY[code]);
    await timeline.add({ kind: 'fix', title: x.title });
    return { restart: code === 10 || code === 12, text: code === 15 ? 'Windows finished the check, but left no record of what it found.' : code === 11 ? 'Windows found damage and repaired it.' : code === 12 ? 'Windows found damage that it repairs during a restart. Restart the PC soon.' : code === 10 ? 'Done. Restart the PC to finish it.' : code ? `Windows answered with ${code}.` : x.text };
  },
  async driver(offers) {
    if (!offers?.length) throw new Error('Nothing was chosen.');
    const { code } = await changePc('-What', 'driver', '-Update', offers.map((o) => o.id).join(',')); if (code !== 0 && code !== 10) throw new Error(WHY[code] || 'Windows could not finish this. Restart the PC and try again.');
    await timeline.add({ kind: 'driver', title: offers.length === 1 ? `Installed a driver: ${offers[0].name || offers[0].title}` : `Installed ${offers.length} drivers: ${offers.map((o) => o.name || o.title).join(', ')}`.slice(0, 300) }); return { restart: code === 10, count: offers.length };
  },
  // The maker's own updater. winget fetches it from the maker and checks its fingerprint.
  async makerTool(tool) {
    if (!tool) throw new Error('Nothing was chosen.');
    if ((await updates.installed()).missing) throw new Error('winget, the updater of Windows, is not on this PC. Open the maker’s page instead.');
    if (!(await updates.install(tool[0]))) throw new Error(`${tool[1]} was not installed. Open the maker’s page instead.`);
    return timeline.add({ kind: 'install', title: `Installed ${tool[1]}` });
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
    const { names, failed, done } = await flip(ids, off);
    if (!Object.keys(done).length) throw new Error('Windows did not allow this change.');
    await timeline.add({ kind: 'privacy', title: `Switched ${off ? 'off' : 'on'}: ${names.length > 2 ? `${names.length} Windows ad and privacy settings` : names.join(', ')}`, undo: { privacy: done } });
    return { names, failed };
  },
  // Many extras in one go, written down as one change, so one Undo brings everything back
  async debloat({ switches = [], apps = [] } = {}, { report = () => {}, stopped = () => false } = {}) {
    const todo = (await checks.builtin()).filter((a) => Array.isArray(apps) && apps.includes(a.id)), some = Array.isArray(switches) && switches.length > 0, steps = todo.length + (some ? 1 : 0), gone = [], failed = [];
    if (!steps) throw new Error('Nothing was chosen.');
    let step = 0, set = { names: [], done: {} };
    const at = (name) => report({ step: ++step, steps, name, part: (step - 1) / steps }), write = () => timeline.add({ kind: 'debloat', title: `Debloated Windows: ${[set.names.length && `${set.names.length} setting${set.names.length === 1 ? '' : 's'}`, gone.length && `${gone.length} app${gone.length === 1 ? '' : 's'}`].filter(Boolean).join(' and ')}`, detail: [...set.names, ...gone.map((a) => a.name)].join(', '), undo: { debloat: { privacy: set.done, apps: gone.map((a) => a.id) } } });
    if (some) { at('Ad and tracking settings'); try { set = await flip(switches, true); failed.push(...set.failed); } catch (e) { failed.push(e.message === NOTHING ? 'Settings (already off)' : 'Settings'); } }
    for (const a of todo) { if (stopped()) break; at(a.name); try { await changePc('-What', 'removebuiltin', '-Family', a.id); gone.push(a); } catch { failed.push(a.name); } }
    const still = new Set((await checks.builtin()).map((a) => a.id));
    for (const a of [...gone]) if (still.has(a.id)) { gone.splice(gone.indexOf(a), 1); failed.push(a.name); }
    const entry = Object.keys(set.done).length || gone.length ? await write() : null;
    return { id: entry?.id, switches: set.names, apps: gone.map((a) => a.name), failed, stopped: stopped() };
  },
  // The person likes what came back, so the app stops mentioning it
  async keep(ids) {
    const names = [...privacy.LIST, ...BUILTIN].filter((x) => Array.isArray(ids) && ids.includes(x.id)); if (!names.length) throw new Error('Nothing was chosen.');
    return timeline.add({ kind: 'keep', title: `Kept: ${names.map((x) => x.name).join(', ')}`, keep: names.map((x) => x.id) });
  },
  // Asks a program to close, as its own X does, and looks whether it really did. It may still ask to save something.
  async close(file, { list = () => checks.readPc('procs'), wait = 6000 } = {}) {
    const p = (await list()).find((x) => x.path === file); if (!p) throw new Error('That program is no longer open.'); if (!p.open?.length) throw new Error('This program has no window to close.');
    const { done } = await changePc('-What', 'close', '-Ids', [p.open].flat().join(',')); if (![done].flat().filter(Boolean).length) throw new Error('Windows did not allow this.');
    let still = p; for (const end = Date.now() + wait; still && Date.now() < end;) { await new Promise((r) => setTimeout(r, 700)); still = (await list()).find((x) => x.path === file && x.open?.length); }
    if (!still) await timeline.add({ kind: 'close', title: `Closed ${p.name}` }); return { name: p.name, bytes: p.now, closed: !still };
  },
  // Keeps one program away from the internet with a rule of Windows Firewall, and takes the rule away again
  async block(file, on, name) {
    const [w] = await checks.readPc('blocked'), has = [w?.paths].flat().filter(Boolean).some((p) => p.toLowerCase() === String(file).toLowerCase());
    if (on && !w?.on) throw new Error('Windows Firewall is switched off, so a rule would do nothing. Switch it on first.'); if (has === Boolean(on)) throw new Error(NOTHING);
    const { code } = await changePc('-What', on ? 'block' : 'unblock', '-Key64', b64(file)); if (code) throw new Error(WHY[code] || 'Windows did not allow this.');
    return timeline.add({ kind: 'block', title: `${on ? 'Blocked the internet for' : 'Allowed the internet for'} ${name || path.basename(file)}`, ...(on ? { undo: { block: file } } : {}) });
  },
  // Several updates, one after the other. Stop works between two programs, never in the middle of one.
  async updateAll(ids, { report = () => {}, stopped = () => false } = {}) {
    const seen = await updates.list(); if (seen.failed) throw new Error(updates.OFFLINE); const todo = seen.items.filter((x) => Array.isArray(ids) && ids.includes(x.id)); if (!todo.length) throw new Error('Nothing was chosen.'); let n = 0; const tried = [];
    for (const a of todo) { if (stopped()) break; report({ step: ++n, steps: todo.length, name: a.name, part: (n - 1) / todo.length }); tried.push({ ...a, code: (await updates.run(a.id)).code }); }
    const after = await updates.list(), left = new Map(after.items.map((x) => [x.id, x.next])), done = tried.filter((a) => (after.failed ? a.code === 0 : left.get(a.id) !== a.next)), failed = tried.filter((a) => !done.includes(a)); // what Windows sees now counts, not what the installer says
    if (done.length) await timeline.add({ kind: 'update', title: done.length === 1 ? `Updated ${done[0].name}` : `Updated ${done.length} programs: ${done.map((a) => a.name).join(', ')}`.slice(0, 300) });
    return { done: done.map((a) => a.name), failed: failed.map((a) => a.name), stopped: stopped() };
  },
  // Old Windows update files, with the free space before and after
  async component() {
    const before = (await checks.pc()).diskFree, { code } = await changePc('-What', 'component'); if (code && code !== 10) throw new Error(WHY[code] || 'Windows could not finish this. Restart the PC and try again.');
    const after = (await checks.pc()).diskFree; await timeline.add({ kind: 'clean', title: 'Removed old Windows update files', files: 0, bytes: Math.max(0, after - before), left: 0, before, after }); return { before, after, restart: code === 10 };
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
  async undo(id, { report = () => {} } = {}) {
    const e = (await timeline.list()).find((x) => x.id === id);
    if (!e?.undo || e.undone) throw new Error('This change cannot be undone here.');
    if (e.undo.builtin) return (await appsBack([e.undo.builtin])) || timeline.undone(id);
    if (e.undo.debloat) { await setBack(e.undo.debloat.privacy); return (await appsBack(e.undo.debloat.apps, report)) || timeline.undone(id); }
    if (e.undo.privacy) { await setBack(e.undo.privacy); return timeline.undone(id); }
    if (e.undo.disk) { await this.disk(e.undo.disk, { back: true }); return timeline.undone(id); }
    if (e.undo.admin) { await this.admin(e.undo.admin.id, e.undo.admin.to, { back: true }); return timeline.undone(id); }
    if (e.undo.registry) { await putBack(e.undo.registry); return timeline.undone(id); }
    if ('sleep' in e.undo) { right(await changePc('-What', e.undo.sleep ? 'sleepon' : 'sleepoff')); return timeline.undone(id); }
    if (e.undo.sites) { const { conf, dir } = browsers.find([{ id: e.undo.sites.browser }], e.undo.sites.browser, e.undo.sites.profile); await shut(conf); await browsers.sitesBack(dir, e.undo.sites.was); return timeline.undone(id); }
    if (e.undo.addon) {
      const { browser, moved, reg } = e.undo.addon, conf = browsers.LIST.find((b) => b.id === browser), under = (p, root) => path.resolve(p).toLowerCase().startsWith(path.resolve(root).toLowerCase() + path.sep); if (!conf || !moved.every((m) => under(m.from, conf.root) && under(m.to, hold))) throw new Error('This change cannot be undone here.'); await shut(conf);
      for (const m of moved) { if (await browsers.there(m.from)) continue; if (!(await browsers.there(m.to))) throw new Error('The backup of this change is no longer there.'); await browsers.shift(m.to, m.from); } if (reg) await putBack(reg); return timeline.undone(id);
    }
    if (e.undo.block) { const { code } = await changePc('-What', 'unblock', '-Key64', b64(e.undo.block)); if (code && code !== 6) throw new Error(WHY[code] || 'Windows did not allow this.'); return timeline.undone(id); } // 6 = the rule is gone already
    const x = (await checks.startup()).find((s) => s.id === e.undo.startup);
    if (!x) throw new Error('That program is no longer in the startup list.');
    await changePc('-What', 'startup', '-Name64', b64(x.key), '-To', e.undo.on ? 'on' : 'off');
    return timeline.undone(id);
  },
});
Object.assign(module.exports, { cleanFolder, b64, changePc, changeLive, shut });
