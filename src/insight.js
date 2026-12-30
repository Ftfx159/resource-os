// Facts Windows already keeps, said in plain words: who used the camera, who is on the internet now, and whether Windows 11 fits. Changes nothing.
const path = require('node:path');
const checks = require('./checks');
const WHAT = { webcam: 'Camera', microphone: 'Microphone', location: 'Location' };

// "Microsoft.WindowsCamera_8wekyb3d8bbwe" becomes "Windows Camera"
const pretty = (family) => family.split('_')[0].split('.').slice(1).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() || family.split('_')[0];
function users(rows, now = Date.now()) {
  return rows.map((r) => ({ what: WHAT[r.what], name: r.name || (r.path ? path.win32.basename(r.path) : pretty(r.app)), path: r.path, when: r.stop || r.start, live: !r.stop, minutes: r.stop > r.start ? Math.round((r.stop - r.start) / 60000) : 0 }))
    .filter((r) => r.what && r.when <= now + 60000).sort((a, b) => b.live - a.live || b.when - a.when);
}

function online(rows) {
  return rows.map((r) => ({ name: r.name, path: r.path, count: r.count, to: r.to, state: !r.path ? 'unknown' : r.sign === 'Valid' ? 'good' : r.sign === 'HashMismatch' ? 'bad' : 'look', by: r.signer }))
    .sort((a, b) => ['bad', 'look', 'unknown', 'good'].indexOf(a.state) - ['bad', 'look', 'unknown', 'good'].indexOf(b.state) || b.count - a.count);
}

// Whole families that Microsoft lists. Anything less clear answers false, and then the person is sent to the list itself.
function supported(cpu) {
  const c = String(cpu).replace(/\((?:R|TM)\)|[®™]/gi, ' ').replace(/\s+/g, ' '); if (/\bCore Ultra [3579]\b/i.test(c) || /\bIntel Core [3579] (?:processor )?[123]\d\d[A-Z]*\b/i.test(c) || /\bRyzen AI\b/i.test(c) || /\bSnapdragon (?:X\b|8cx|7c)/i.test(c)) return true;
  const i = /\bi[3579][- ](\d{4,5})(?!\d)/i.exec(c); if (i) { const n = i[1]; return n.length === 5 ? Number(n.slice(0, 2)) >= 10 : /^1[0-4]/.test(n) || n[0] === '8' || n[0] === '9'; } // 8th generation from 2017 and later
  const r = /\bRyzen (?:Threadripper )?(?:[3579] )?(?:PRO )?(\d{4})(?!\d)/i.exec(c); return Boolean(r && Number(r[1]) >= 3000);
}

// Microsoft's published minimum for Windows 11. Clear processor families are told, the rest is linked and never guessed.
function fits({ pc, ready }) {
  const out = [], add = (state, title, text, link) => out.push({ state, title, text, link }), gb = (b) => `${Math.round(b / 1e9)} GB`, ram = Math.round(pc.memTotal / 1024 ** 3);
  add(ready.tpm === 2 ? 'good' : 'look', 'Security chip (TPM 2.0)', ready.tpm === 2 ? 'Found, and Windows can use it.' : ready.tpm ? 'This PC has the older TPM 1.2. Windows 11 needs 2.0.' : 'Not found. Many PCs have one that is only switched off. Look for “TPM”, “PTT” or “fTPM” in the PC’s startup (BIOS) settings.');
  add(!ready.uefi ? 'look' : 'good', 'Secure Boot', !ready.uefi ? 'This PC starts in the older BIOS mode. Windows 11 needs UEFI. Ask someone who knows before changing it: Windows may not start afterwards.' : ready.secure ? 'Available and switched on.' : 'Available, but switched off. That is enough to install Windows 11, and switching it on makes the PC safer.');
  add(ram >= 4 ? 'good' : 'look', 'Memory', `${ram} GB. Windows 11 needs 4 GB${ram >= 4 && ram < 8 ? ', and runs better with 8 GB' : ''}.`);
  add(pc.diskTotal >= 63e9 ? 'good' : 'look', 'Drive', `${pc.drive} is ${gb(pc.diskTotal)}. Windows 11 needs 64 GB.`);
  add(pc.cores >= 2 && ready.mhz >= 1000 ? 'good' : 'look', 'Processor speed', `${pc.cores} threads${ready.mhz ? `, ${(ready.mhz / 1000).toFixed(1)} GHz` : ''}. Windows 11 needs 2 cores and 1 GHz.`);
  const chip = supported(pc.cpu); if (chip) add('good', 'Processor model', `${pc.cpu}. It is of a kind that Microsoft supports.`); else add('unknown', 'Processor model', `${pc.cpu}. Microsoft also has a list of processors it supports. Look yours up there.`, 'cpus');
  const now = /Windows 11/i.test(pc.windows) || (!/server/i.test(pc.windows) && Number(pc.build.split('.')[2]) >= 22000), no = out.filter((x) => x.state === 'look').length;
  return { now, no, title: now ? 'This PC already runs Windows 11' : no ? `${no} thing${no === 1 ? '' : 's'} in the way` : 'Everything this app can check fits', list: out };
}
module.exports = {
  users, online, fits, pretty, supported,
  access: async () => users(await checks.readPc('access')),
  network: async () => online(await checks.readPc('network')),
  win11: async () => { const [pc, [ready]] = await Promise.all([checks.pc(), checks.readPc('ready')]); return fits({ pc, ready }); },
};
