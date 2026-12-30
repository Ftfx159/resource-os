// The saved report of a check-up. The diagnosis itself is in diagnose.js.
const { plain } = require('./diagnose');
const gb = (b) => `${(b / 1024 ** 3).toFixed(b / 1024 ** 3 >= 100 ? 0 : 1)} GB`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const WORD = { look: 'Look at this', tip: 'Could be better', good: 'Good', unknown: 'Not known' };
function report({ when, pc, busy, findings: list }) {
  const row = (a, b, c = '') => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td>${esc(c)}</td></tr>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>PC check-up</title><style>body{font:16px/1.5 "Segoe UI",sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#0f172a}table{width:100%;border-collapse:collapse;margin:8px 0 28px}td{padding:10px 12px;border-top:1px solid #e2e8f0;vertical-align:top}td:first-child{font-weight:600;white-space:nowrap}p{color:#475569}</style>
<h1>PC check-up</h1><p>Made by Resource OS on ${esc(new Date(when).toLocaleString())}. Nothing was changed on the PC.</p>
<table>${list.map((f) => row(WORD[f.state], plain(f.title), plain(f.text))).join('')}</table>
<h2>About this PC</h2><table>${row('Windows', `${pc.windows} (${pc.build})`)}${row('Processor', pc.cpu)}${row('Memory', gb(pc.memTotal))}${row(`Drive ${pc.drive}`, `${gb(pc.diskTotal)}, ${gb(pc.diskFree)} free`)}</table>
<h2>Programs using the most memory</h2><table>${busy.memory.map((p) => row(p.name, gb(p.bytes))).join('')}</table></html>`;
}
module.exports = { report };
