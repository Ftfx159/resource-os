// What a startup program costs: the memory and processor time its own processes took since they were opened, and whether its file is still there.
const fs = require('node:fs/promises'), path = require('node:path').win32;
const plain = (s) => String(s).replace(/%([^%]+)%/g, (m, n) => process.env[n] || process.env[Object.keys(process.env).find((k) => k.toLowerCase() === n.toLowerCase())] || m);
// The program inside a command, or null when it cannot be told for sure
function exe(command) { const c = plain(command).trim(), m = /^"([a-z]:\\[^"]+\.(?:exe|com|bat|cmd))"/i.exec(c) || /^([a-z]:\\.+?\.(?:exe|com|bat|cmd))(?=\s|$)/i.exec(c); return m ? path.normalize(m[1]) : null; }
const SHARED = /^[a-z]:\\(?:windows(?:\\.*)?|program files(?: \(x86\))?|programdata|users(?:\\[^\\]+(?:\\appdata(?:\\(?:local|roaming)(?:\\programs)?)?)?)?)?$/i; // many programs live here, so the folder says nothing
function cost(list, procs, gone = new Set()) {
  return Object.fromEntries(list.map((x) => {
    const e = exe(x.target || x.command); if (!e) return [x.id, { known: false }]; if (gone.has(e.toLowerCase())) return [x.id, { known: true, missing: true }];
    const dir = path.dirname(e).toLowerCase(), own = path.basename(e).replace(/\.\w+$/, '').toLowerCase(), hit = procs.filter((p) => { if (!p.path) return p.name.toLowerCase() === own; const q = p.path.toLowerCase(); return q === e.toLowerCase() || (!SHARED.test(dir) && q.startsWith(dir + '\\')); });
    return [x.id, { known: true, running: hit.length > 0, bytes: hit.reduce((n, p) => n + Math.min(p.bytes, p.now), 0), cpu: hit.some((p) => p.cpu == null) ? null : hit.reduce((n, p) => n + p.cpu, 0) }];
  }));
}
async function missing(list) { const out = new Set(); await Promise.all(list.map(async (x) => { const e = exe(x.target || x.command); if (!e) return; try { await fs.access(e); } catch (err) { if (err.code === 'ENOENT') { try { await fs.access(path.parse(e).root); out.add(e.toLowerCase()); } catch { /* the whole drive is away, so nothing is known */ } } } })); return out; }
module.exports = { exe, cost, missing };
