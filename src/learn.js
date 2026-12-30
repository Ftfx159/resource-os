// What is normal for this PC. A few numbers are kept on this PC only, so that a slow change is seen before it becomes a problem.
const fs = require('node:fs/promises'), path = require('node:path'), write = require('./save');
const HOUR = 3600000, DAY = 86400000, GB = 1024 ** 3, KEEP = 400;
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
// A straight line through the points: how much per day, and how well it fits (1 = exactly)
function line(p) { const n = p.length, mx = p.reduce((a, [x]) => a + x, 0) / n, my = p.reduce((a, [, y]) => a + y, 0) / n; let xy = 0, xx = 0, yy = 0; for (const [x, y] of p) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; } return xx && yy ? { slope: xy / xx, fit: xy * xy / (xx * yy) } : { slope: 0, fit: 0 }; }
module.exports = (dir) => {
  const file = path.join(dir, 'learned.json');
  const load = async () => { try { const l = JSON.parse(await fs.readFile(file, 'utf8')); return Array.isArray(l) ? l.filter((x) => x && Number.isFinite(x.t) && Number.isFinite(x.free) && Number.isFinite(x.mem) && Array.isArray(x.apps)) : []; } catch { return []; } };
  return {
    // At most one note every 20 minutes
    async add({ pc, busy }, now = Date.now()) { const l = await load(); if (l.length && now - l.at(-1).t < 20 * 60000 && now >= l.at(-1).t) return false; l.push({ t: now, free: pc.diskFree, mem: pc.memUsed / pc.memTotal, apps: busy.memory.map((p) => [p.name, p.since, p.bytes]) }); await write(file, l.slice(-KEEP)); return true; },
    async trend(now = Date.now()) {
      const l = (await load()).filter((x) => x.t <= now), last = l.at(-1); if (!last) return {};
      const day = new Map(); for (const x of l.filter((y) => now - y.t < 60 * DAY)) day.set(Math.floor(x.t / DAY), x.free);
      const f = line([...day]), daysSeen = [...day.keys()], enough = day.size >= 7 && daysSeen.at(-1) - daysSeen[0] >= 10, days = f.slope < 0 ? Math.round(last.free / -f.slope) : Infinity;
      // The same program, never closed in between, at least 3 hours and 5 looks, only ever growing, now twice as large and 1 GB more
      const growing = []; for (const [name, since, bytes] of last.apps) { if (!since) continue; const s = l.flatMap((x) => { const a = x.apps.find((y) => y[0] === name && y[1] === since); return a ? [[x.t, a[2]]] : []; }).slice(-24), hours = s.length ? Math.round((s.at(-1)[0] - s[0][0]) / HOUR) : 0; if (s.length >= 5 && hours >= 3 && bytes > s[0][1] * 2 && bytes - s[0][1] > GB && s.every(([, b], i) => !i || b >= s[i - 1][1] * 0.97)) growing.push({ name, from: s[0][1], to: bytes, hours }); }
      return { usual: l.length >= 20 ? mid(l.map((x) => x.mem)) : null, fullIn: enough && f.fit > 0.7 && days <= 90 ? days : null, growing, notes: l.length };
    },
    forget: () => fs.rm(file, { force: true }),
  };
};
