// Debloat: everything extra in Windows on one page. Three levels only choose what is ticked; the person can change every tick.
const BUILTIN = require('./builtin'), privacy = require('./privacy'), checks = require('./checks');

// What this app switched off or removed and the person did not undo. If it is there again, something put it back: often a Windows update.
function wanted(timeline) {
  const off = new Set(), gone = new Set();
  for (const e of [...timeline].reverse()) {
    if (e.undone) continue;
    const u = e.undo?.debloat || e.undo || {}, back = e.kind === 'privacy' && /^Switched on/.test(e.title);
    for (const id of Object.keys(u.privacy || {})) if (back) off.delete(id); else off.add(id);
    for (const id of u.apps || (u.builtin ? [u.builtin] : [])) gone.add(id);
    for (const id of e.keep || []) { off.delete(id); gone.delete(id); }
  }
  return { off, gone };
}
const returned = (timeline, switches, apps) => { const w = wanted(timeline); return { switches: switches.filter((s) => s.on && w.off.has(s.id)), apps: apps.filter((a) => w.gone.has(a.id)) }; };

async function look(timeline) {
  const [switches, apps, list] = await Promise.all([privacy.list(checks.readPc), checks.builtin(), timeline.list()]);
  return { switches: switches.map(({ id, name, text, on, level, group }) => ({ id, name, text, on, level, group })), apps, back: returned(list, switches, apps), known: BUILTIN.length };
}
module.exports = { wanted, returned, look };
