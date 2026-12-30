// PC check-up: turns facts Windows gives without administrator rights into plain advice. Changes nothing.
const checks = require('./checks');
const GB = 1024 ** 3, DAY = 86400000;
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gb = (b) => `${(b / GB).toFixed(b / GB >= 100 ? 0 : 1)} GB`;

// state: 'good', 'look' (worth attention) or 'unknown' (Windows did not say)
function findings({ pc, startup, health, busy }, now = Date.now()) {
  const out = [], add = (state, title, text, go) => out.push({ state, title, text, go });
  const free = pc.diskFree / pc.diskTotal, mem = pc.memUsed / pc.memTotal, days = Math.floor(pc.uptime / 86400), on = startup.filter((s) => s.enabled).length;
  const lowSpace = free < 0.1 || pc.diskFree < 15 * GB;
  add(lowSpace ? 'look' : 'good', 'Free space', `${gb(pc.diskFree)} free on ${pc.drive}. ${lowSpace ? 'Windows slows down when the drive is nearly full. Free up some space.' : 'That is enough for Windows to work well.'}`, lowSpace && 'clean');
  const top = busy.memory[0];
  add(mem > 0.85 ? 'look' : 'good', 'Memory', mem > 0.85 ? `${Math.round(mem * 100)}% is in use, so programs may be slow to switch.${top ? ` ${top.name} uses the most (${gb(top.bytes)}). Closing it helps most.` : ''}` : `${Math.round(mem * 100)}% is in use. There is room for more programs.`);
  add(on > 12 ? 'look' : 'good', 'Programs that start with Windows', `${many(on, 'program')} open by ${on === 1 ? 'itself' : 'themselves'}. ${on > 12 ? 'Switching some off makes signing in faster.' : 'That is a normal number.'}`, on > 12 && 'startup');
  add(days >= 14 ? 'look' : 'good', 'Last restart', days < 1 ? 'Restarted within the last day.' : `Running for ${many(days, 'day')}. ${days >= 14 ? 'A restart clears memory and finishes updates.' : 'No restart needed.'}`);
  if (!health.antivirus) add('unknown', 'Antivirus', 'This version of Windows does not say which antivirus is on.');
  else {
    const active = health.antivirus.filter((a) => a.on), old = active.filter((a) => a.old);
    if (!active.length) add('look', 'Antivirus', 'Windows does not report any antivirus as switched on. Open Windows Security to check.');
    else add(old.length === active.length ? 'look' : 'good', 'Antivirus', old.length === active.length ? `${active[0].name} is on, but it needs an update.` : `${active.find((a) => !a.old).name} is on and up to date.`);
  }
  const fw = health.firewall || [];
  add(!fw.length ? 'unknown' : fw.every(Boolean) ? 'good' : 'look', 'Firewall', !fw.length ? 'Windows did not say whether the firewall is on.' : fw.every(Boolean) ? 'On for every kind of network.' : 'The Windows firewall is off for at least one kind of network. This is fine only if another firewall is in charge.');
  const age = health.updated ? Math.floor((now - Date.parse(health.updated)) / DAY) : null;
  add(age == null || age < 0 ? 'unknown' : age > 45 ? 'look' : 'good', 'Windows updates', age == null || age < 0 ? 'Windows did not give a date for its last update.' : `The last update was installed ${age === 0 ? 'today' : many(age, 'day') + ' ago'}.${age > 45 ? ' Check for updates in Windows Settings.' : ''}`);
  const bad = health.drives.filter((d) => d.status && d.status !== 'OK');
  add(!health.drives.length ? 'unknown' : bad.length ? 'look' : 'good', 'Drives', !health.drives.length ? 'Windows did not report on the drives.' : bad.length ? `${bad[0].name} reports a problem (${bad[0].status}). Copy your important files somewhere safe now.` : `${many(health.drives.length, 'drive')} checked. Windows reports no fault.`);
  const b = health.battery;
  if (b?.design > 0 && b.full > 0) { const left = Math.min(100, Math.round(b.full / b.design * 100)); add(left < 60 ? 'look' : 'good', 'Battery', `Holds ${left}% of what it did when new${b.cycles ? `, after ${many(b.cycles, 'charge cycle')}` : ''}.${left < 60 ? ' Expect short battery life. A new battery would fix it.' : ''}`); }
  return out.sort((a, z) => ['look', 'unknown', 'good'].indexOf(a.state) - ['look', 'unknown', 'good'].indexOf(z.state));
}

async function checkup() {
  const [pc, startup, [health], [busy]] = await Promise.all([checks.pc(), checks.startup(), checks.readPc('health'), checks.readPc('busy')]);
  return { when: Date.now(), pc, busy, findings: findings({ pc, startup, health, busy }) };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const WORD = { look: 'Look at this', good: 'Good', unknown: 'Not known' };
function report({ when, pc, busy, findings: list }) {
  const row = (a, b, c = '') => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td>${esc(c)}</td></tr>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>PC check-up</title><style>body{font:16px/1.5 "Segoe UI",sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#0f172a}table{width:100%;border-collapse:collapse;margin:8px 0 28px}td{padding:10px 12px;border-top:1px solid #e2e8f0;vertical-align:top}td:first-child{font-weight:600;white-space:nowrap}p{color:#475569}</style>
<h1>PC check-up</h1><p>Made by Resource OS on ${esc(new Date(when).toLocaleString())}. Nothing was changed on the PC.</p>
<table>${list.map((f) => row(WORD[f.state], f.title, f.text)).join('')}</table>
<h2>About this PC</h2><table>${row('Windows', `${pc.windows} (${pc.build})`)}${row('Processor', pc.cpu)}${row('Memory', gb(pc.memTotal))}${row(`Drive ${pc.drive}`, `${gb(pc.diskTotal)}, ${gb(pc.diskFree)} free`)}</table>
<h2>Programs using the most memory</h2><table>${busy.memory.map((p) => row(p.name, gb(p.bytes))).join('')}</table></html>`;
}
module.exports = { checkup, findings, report };
