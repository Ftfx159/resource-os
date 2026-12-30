// Newer versions of installed programs, from winget, the updater that is part of Windows.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createHash } = require('node:crypto');
const WINGET = path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\WindowsApps\\winget.exe');
const ID = /^[A-Za-z0-9][\w.+-]{2,127}$/;

const winget = (args, timeout) => new Promise((resolve) => execFile(WINGET, [...args, '--source', 'winget', '--disable-interactivity'], { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }, (err, out) => resolve({ code: err ? (typeof err.code === 'number' ? err.code >>> 0 : 1) : 0, out: out || '' })));

// winget only prints a table. The columns start where the words of its first line start, whatever the language.
// With `all`, programs without a newer version are kept too.
function parse(text, all = false) {
  const lines = text.split('\n').map((l) => l.replace(/\r+$/, '').split('\r').pop()), at = lines.findIndex((l) => /^-{20,}\s*$/.test(l));
  if (at < 1) return [];
  const top = lines[at - 1], starts = (re) => [...top.matchAll(re)].map((m) => m.index + m[0].length - 1);
  let c = starts(/(?:^|\s)\S/g); if (c.length > 5) c = starts(/(?:^|\s{2,})\S/g);
  if (c.length < (all ? 3 : 4)) return [];
  const out = [];
  for (const l of lines.slice(at + 1)) {
    if (!l.trim()) break;
    const [name, id, version, next] = c.map((s, i) => l.slice(s, c[i + 1]).trim());
    if (name && ID.test(id) && id.includes('.') && (all || /\d/.test(next || ''))) out.push({ id, name, version, next }); // a line that does not fit the table is left out
  }
  return out;
}

// winget also ends with a number when there is simply nothing to update. Anything else without a list means that it could not look.
const NONE = [0, 0x8a150014, 0x8a15002b], unread = (r, items) => !items.length && !NONE.includes(r.code);
async function list() {
  try { fs.lstatSync(WINGET); } catch { return { missing: true, items: [] }; } // it is a special link that existsSync cannot follow
  if (!process.env.LOCALAPPDATA) return { missing: true, items: [] };
  const r = await winget(['upgrade'], 90000), items = parse(r.out);
  return { missing: false, items: items.sort((a, b) => a.name.localeCompare(b.name)), failed: unread(r, items) };
}
const run = (id) => { if (!ID.test(id)) throw new Error('That is not a program name.'); return winget(['upgrade', '--id', id, '--exact', '--silent', '--accept-package-agreements'], 900000); };
const OFFLINE = 'The list of updates did not load. Check your internet connection and try again.';
async function update(id) {
  const now = await list(); if (now.failed) throw new Error(OFFLINE); const a = now.items.find((x) => x.id === id);
  if (!a) throw new Error('There is no update for that program any more.');
  const r = await run(a.id);
  const after = await list(); if (after.failed ? r.code : after.items.some((x) => x.id === id && x.next === a.next)) throw new Error(r.code ? `${a.name} was not updated. Close it and try again, or update it from inside the program.` : `${a.name} says it was updated, but Windows still sees the old version. Restart the PC and look again.`);
  return a;
}

// Is there a newer Resource OS? Nothing about this PC is sent.
const newer = (a, b) => { const [x, y] = [a, b].map((v) => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function self(version, get = fetch) {
  try {
    const r = await get('https://ftfxtechsolutions.com/api/resource-os/windows-app', { signal: AbortSignal.timeout(10000) }), j = await r.json();
    if (!r.ok || !/^\d+\.\d+\.\d+$/.test(j.version)) return { failed: true };
    return newer(j.version, version) ? { version: j.version, url: j.url, sha256: j.sha256 } : { latest: true };
  } catch { return { failed: true }; }
}
// The installer comes from our GitHub releases, its fingerprint from our website. Both must agree before the file is kept.
const official = (n) => new RegExp(`^https://github\\.com/Ftfx159/resource-os[a-z-]*/releases/download/v${n.version.replaceAll('.', '\\.')}/Resource-OS-Setup-${n.version.replaceAll('.', '\\.')}\\.exe$`).test(n.url) && /^[0-9a-f]{64}$/.test(n.sha256);
const hashOf = (file) => new Promise((resolve) => { const h = createHash('sha256'); fs.createReadStream(file).on('data', (d) => h.update(d)).on('error', () => resolve(null)).on('end', () => resolve(h.digest('hex'))); });
async function download(n, dir, report = () => {}, get = fetch) {
  if (!n?.version || !official(n)) throw new Error('This version can only be downloaded from the website.');
  const file = path.join(dir, `Resource-OS-Setup-${n.version}.exe`), part = file + '.part';
  if (await hashOf(file) === n.sha256) return file;
  await fs.promises.mkdir(dir, { recursive: true });
  const h = createHash('sha256'); let got = 0;
  try {
    const r = await get(n.url, { signal: AbortSignal.timeout(1800000) }); if (!r.ok || !r.body) throw new Error('no file');
    const total = Number(r.headers.get('content-length')) || 0, out = await fs.promises.open(part, 'w');
    try { for await (const c of r.body) { got += c.length; if (got > 5e8) throw new Error('too large'); h.update(c); await out.appendFile(c); report({ bytes: got, total, part: total ? got / total : 0 }); } } finally { await out.close(); }
  } catch { await fs.promises.rm(part, { force: true }); throw new Error('The download did not finish. Check your internet connection and try again.'); }
  if (h.digest('hex') !== n.sha256) { await fs.promises.rm(part, { force: true }); throw new Error('The downloaded file is not the official one, so it was deleted. Nothing was installed.'); }
  await fs.promises.rename(part, file); return file;
}
// Installed programs that winget knows, so it can install them again on another PC
async function installed() {
  try { fs.lstatSync(WINGET); } catch { return { missing: true, items: [] }; }
  const r = await winget(['list'], 90000), items = [...new Map(parse(r.out, true).filter((x) => !x.id.startsWith('ARP\\') && !x.id.startsWith('MSIX\\')).map((x) => [x.id, x])).values()];
  return { items, failed: unread(r, items) };
}
async function install(id) {
  if (!ID.test(id)) throw new Error('That is not a program name.');
  const r = await winget(['install', '--id', id, '--exact', '--silent', '--accept-package-agreements'], 900000);
  const now = await installed(); return now.failed ? r.code === 0 : now.items.some((x) => x.id === id);
}
module.exports = { unread, OFFLINE, run, ID, installed, install, parse, list, update, newer, self, official, download };
