// Before and after: real numbers, taken twice and compared. And once a week, if the person wants that.
const fs = require('node:fs/promises'), path = require('node:path');
const checks = require('./checks'), write = require('./save');
const GB = 1024 ** 3, WEEK = 7 * 86400000, SETTLE = 600000;

// The program file inside a startup command
const exe = (d, env = process.env) => { const s = String(d || '').replace(/%([^%]+)%/g, (m, k) => env[Object.keys(env).find((x) => x.toLowerCase() === k.toLowerCase())] ?? m); return (/^\s*"([^"]+?\.exe)"/i.exec(s) || /^\s*([a-z]:\\.+?\.exe)(?=\s|$)/i.exec(s) || [])[1]?.toLowerCase() || ''; };
// How long after signing in the last startup program had opened. Programs opened by hand much later do not count.
function settle(m, startup) {
  if (!m.signin) return null;
  const want = new Set(startup.filter((s) => s.enabled).map((s) => exe(s.command)).filter(Boolean)), at = m.programs.filter((p) => want.has(p.path.toLowerCase())).map((p) => p.start - m.signin).filter((t) => t >= 0 && t <= SETTLE);
  return at.length ? Math.round(Math.max(...at) / 1000) : null;
}
async function take() {
  const [pc, startup, [m]] = await Promise.all([checks.pc(), checks.startup(), checks.readPc('measure')]);
  return { when: Date.now(), signin: m.signin, free: pc.diskFree, total: pc.diskTotal, drive: pc.drive, mem: pc.memUsed / pc.memTotal, startup: startup.filter((s) => s.enabled).length, programs: m.programs.length, services: m.services, bios: m.bios, settle: settle(m, startup) };
}
const gb = (b) => `${(b / GB).toFixed(1)} GB`, secs = (s) => (s == null ? 'Not known' : `${s} second${s === 1 ? '' : 's'}`);
// better: 1 = improved, -1 = worse, 0 = the same or cannot be compared
function compare(a, b) {
  const line = (name, x, y, show, { up = false, slack = 0, note = '' } = {}) => ({ name, before: show(x), after: show(y), better: x == null || y == null || Math.abs(y - x) <= slack ? 0 : (y > x) === up ? 1 : -1, note });
  const same = a.signin === b.signin;
  return [
    line('Startup programs all open after', a.settle, b.settle, secs, { slack: 1, note: same ? 'Sign in again to see a new time.' : '' }),
    line('Before Windows starts (BIOS)', a.bios || null, b.bios || null, (n) => (n == null ? 'Not known' : `${(n / 1000).toFixed(1)} seconds`), { slack: 300 }),
    line('Programs that start with Windows', a.startup, b.startup, String), line('Programs running now', a.programs, b.programs, String), line('Background services not from Windows', a.services, b.services, String),
    line('Memory in use', a.mem, b.mem, (n) => `${Math.round(n * 100)}%`, { slack: 0.02 }), line(`Free space on ${b.drive}`, a.free, b.free, gb, { up: true, slack: 0.1 * GB }),
  ].filter((r) => r.before !== 'Not known' || r.after !== 'Not known');
}
module.exports = (dir) => {
  const F = path.join(dir, 'measure.json'), W = path.join(dir, 'weeks.json'), read = async (f, or) => { try { return JSON.parse(await fs.readFile(f, 'utf8')) ?? or; } catch { return or; } };
  const weeks = async () => { const l = await read(W, []); return Array.isArray(l) ? l : []; };
  return {
    async score() { const s = await read(F, {}); return { before: s.before || null, after: s.after || null, rows: s.before && s.after ? compare(s.before, s.after) : null }; },
    async measure(fresh) { const now = await take(), s = await read(F, {}); await write(F, fresh || !s.before ? { before: now } : { before: s.before, after: now }); return this.score(); },
    async weeks() { const l = await weeks(); return l.map((x, i) => ({ when: x.when, changes: x.changes, rows: l[i + 1] ? compare(l[i + 1], x) : compare(x, x).map((r) => ({ ...r, before: '' })) })); },
    // `force` is the button; otherwise a new one is made only when a week has passed
    async week(timeline, force = false, now = Date.now()) {
      const l = await weeks(), last = l[0]?.when || 0; if (!force && now - last < WEEK) return null;
      const x = { ...(await take()), changes: (await timeline.list()).filter((e) => e.when > (last || now - WEEK) && !e.undone).length }; await write(W, [x, ...l].slice(0, 60)); return x;
    },
  };
};
Object.assign(module.exports, { compare, settle, exe, WEEK });
