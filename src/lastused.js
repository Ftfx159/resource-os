// When was a program last opened? Windows notes it for its own Start menu. If there is no note, the app says “not known” and never “never”.
const path = require('node:path');
const plain = (s) => String(s).toLowerCase().replace(/\.(exe|lnk)$/, '').replace(/\((x64|x86|64-bit|32-bit|user)[^)]*\)/g, '').replace(/\b\d+(\.\d+)+\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function match(apps, notes) {
  const list = notes.filter((n) => n && n.when > 0).map((n) => ({ ...n, low: String(n.name).toLowerCase(), plain: plain(path.win32.basename(String(n.name))) }));
  return apps.map((a) => {
    const place = String(a.place || '').toLowerCase().replaceAll('"', '').replace(/\\+$/, ''), name = plain(a.name), real = place.split('\\').length >= 3; // never a whole drive or “Program Files” itself
    const hit = list.filter((n) => (real && n.low.startsWith(place + '\\')) || (name.length > 2 && n.plain === name)); const when = Math.max(0, ...hit.map((n) => n.when));
    return { ...a, used: when || null, times: hit.reduce((x, n) => x + (n.times || 0), 0) };
  });
}
module.exports = { match, plain };
