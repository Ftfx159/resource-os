// Lets Microsoft Defender, the antivirus in Windows, look at one file. It only looks: nothing is removed, opened or sent by this app.
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises'), path = require('node:path');
async function tool() {
  const base = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows Defender\\Platform'), num = (n) => n.split(/[.-]/).map(Number);
  const list = await fs.readdir(base).catch(() => []), newest = list.filter((n) => /^\d+(\.\d+)+(-\d+)?$/.test(n)).sort((a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 6; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; });
  for (const f of [...newest.map((n) => path.join(base, n, 'MpCmdRun.exe')), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender\\MpCmdRun.exe')]) { try { await fs.access(f); return f; } catch { /* the next one */ } }
  return null;
}
// Its number alone is not enough: 2 can mean “found something” or “could not look”
function answer(code, out) {
  const name = /^\s*Threat\s*:\s*(.+?)\s*$/im.exec(out)?.[1];
  if (name || /found [1-9]\d* threats?/i.test(out)) return { state: 'bad', name: name || null };
  if (code === 0 && !/failed with hr/i.test(out)) return { state: 'good' };
  return { state: 'unknown' };
}
async function scan(file, { find = tool, run } = {}) {
  const exe = await find(); if (!exe) return { state: 'unknown' };
  run ||= (args) => new Promise((r) => execFile(exe, args, { windowsHide: true, timeout: 300000, encoding: 'utf8', maxBuffer: 4e6 }, (e, out) => r([e ? (typeof e.code === 'number' ? e.code : 1) : 0, String(out || '')])));
  return answer(...await run(['-Scan', '-ScanType', '3', '-File', file, '-DisableRemediation']));
}
module.exports = { scan, answer, tool };
