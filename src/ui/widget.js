'use strict';
let was = null;
const put = (id, part, text) => { const e = document.getElementById(id); e.querySelector('b').textContent = text; e.querySelector('i').style.width = `${Math.max(1, part * 100)}%`; e.querySelector('.meter').classList.toggle('warn', part > .9); };
async function tick() {
  const n = await window.ros.live(), p = was; was = n;
  if (p) { const use = n.cores.map(([i, t], k) => { const a = t - p.cores[k][1]; return a > 0 ? Math.min(1, Math.max(0, 1 - (i - p.cores[k][0]) / a)) : 0; }), all = use.reduce((a, b) => a + b, 0) / use.length; put('cpu', all, `${Math.round(all * 100)}%`); }
  put('mem', n.memUsed / n.memTotal, `${Math.round(n.memUsed / n.memTotal * 100)}%`); if (n.disk) put('disk', 1 - n.disk.free / n.disk.total, `${Math.round(n.disk.free / 1024 ** 3)} GB free`);
}
document.getElementById('open').onclick = () => window.ros.openMain(); document.getElementById('hide').onclick = () => window.ros.hideWidget();
tick().catch(() => {}); setTimeout(() => tick().catch(() => {}), 500); setInterval(() => tick().catch(() => {}), 2000);
