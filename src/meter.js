// The live numbers: one small helper that says every second what the drive, the network and the programs do. It runs only while the page is looked at.
const { spawn } = require('node:child_process');
const checks = require('./checks');
// Two lines of Windows' own counters become a speed. Counters that went backwards (an adapter came or went) give nothing.
function speeds(a, b) {
  const s = (b.t - a.t) / 1000; if (!(s > 0)) return null; const per = (x, y) => (y >= x ? (y - x) / s : 0), old = new Map([a.net].flat().filter(Boolean).map((n) => [n.id, n]));
  // A VPN or a virtual adapter counts the same bytes once more, so the busiest adapter is taken and not the sum
  const net = [b.net].flat().filter((n) => n && old.has(n.id)).map((n) => ({ down: per(old.get(n.id).down, n.down), up: per(old.get(n.id).up, n.up) })), span = b.stamp - a.stamp;
  return { read: per(a.read, b.read), write: per(a.write, b.write), busy: span > 0 ? Math.max(0, Math.min(1, 1 - (b.idle - a.idle) / span)) : 0, down: Math.max(0, ...net.map((n) => n.down)), up: Math.max(0, ...net.map((n) => n.up)) };
}
module.exports = (run = () => spawn(checks.POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', checks.script('read-pc.ps1'), '-What', 'stream', '-Parent', String(process.pid)], { windowsHide: true, env: checks.cleanEnv(), stdio: ['ignore', 'pipe', 'ignore'] }), idle = 6000) => {
  let child = null, last = null, now = null, timer = null;
  const stop = () => { clearTimeout(timer); child?.kill(); child = null; last = now = null; };
  const start = () => {
    checks.sound?.(); const me = child = run(); let rest = '';
    me.stdout.setEncoding('utf8').on('data', (d) => { if (me !== child) return; const l = (rest += d).split('\n'); rest = l.pop().slice(-200000); for (const x of l) { try { const n = JSON.parse(x), v = last && speeds(last, n); last = n; now = { ...now, ...v, ...(n.top ? { top: [n.top].flat() } : {}) }; } catch { /* half a line */ } } });
    me.on('error', () => { if (me === child) stop(); }).on('exit', () => { if (me === child) { child = null; last = null; } });
  };
  // Every question keeps it going for a few seconds more; when nobody asks, it ends by itself
  return { get: () => { if (!child) start(); clearTimeout(timer); timer = setTimeout(stop, idle); timer.unref?.(); return now; }, stop, on: () => Boolean(child) };
};
module.exports.speeds = speeds;
