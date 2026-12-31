// What is on every disk, what could be done with it, and the exact order for the part with administrator rights. Changes nothing.
const { drive, clean } = require('./details');
const floors = new Map(); // the smallest size Windows itself named for a drive, for a few minutes: files may move or go
const learn = (id, bytes) => floors.set(id, { bytes, until: Date.now() + 600000 });
const MB = 1048576, GB = 1024 * MB, SMALL = 100 * MB;
const EXTENDED = /^ext/i, STARTER = /GPT: (System|EFI)/i, HIDDEN = /unknown|recovery|reserved|OEM/i;

// One disk as a row of blocks from left to right: drives, hidden parts and free places
function blocks(d) {
  const ext = d.parts.find((p) => EXTENDED.test(p.type)), real = d.parts.filter((p) => !EXTENDED.test(p.type)).sort((a, b) => a.offset - b.offset), out = [], gpt = real.some((p) => /^GPT/.test(p.type));
  const inExt = (at) => ext && at >= ext.offset && at < ext.offset + ext.bytes;
  // The place between two partitions. A small one is only alignment, or a part that Windows keeps for itself.
  const gap = (from, to) => {
    const cuts = ext ? [from, ...[ext.offset, ext.offset + ext.bytes].filter((x) => x > from && x < to), to] : [from, to]; let n = 0;
    for (let i = 0; i + 1 < cuts.length; i++) { const bytes = cuts[i + 1] - cuts[i]; if (bytes < SMALL || (gpt && bytes <= 128 * MB && !out.some((b) => b.kind === 'drive'))) continue; out.push({ id: `${d.n}:${cuts[i]}`, kind: 'free', offset: cuts[i], bytes, inside: Boolean(inExt(cuts[i])) }); n += bytes; } return n;
  };
  let at = MB; const end = d.bytes - (gpt ? MB : 0);
  for (const p of real) { gap(at, p.offset); out.push({ ...p, id: `${d.n}:${p.offset}`, kind: p.letter ? 'drive' : STARTER.test(p.type) || (p.start && !p.letter) ? 'starter' : HIDDEN.test(p.type) ? 'hidden' : 'plain' }); at = Math.max(at, p.offset + p.bytes); }
  gap(at, end); return out;
}
// What the page may offer for a block, with the reason when something is not possible
function offers(b, i, list) {
  if (b.kind === 'free') return { create: !b.inside };
  if (b.kind !== 'drive' && b.kind !== 'plain') return {};
  const next = list[i + 1], windows = b.busy === 'windows', need = b.total - b.free, room = next?.kind === 'free' && !(b.inside ^ next.inside) ? next.bytes : 0, r = { letter: !b.busy, label: b.kind === 'drive' && b.total > 0, erase: b.kind === 'drive' && !b.busy, more: 0, least: b.bytes, wall: '' };
  if (['NTFS', 'ReFS'].includes(b.fs)) { r.more = Math.floor(room / MB) * MB; if (!room) r.wall = !next ? 'end' : next.kind === 'drive' || next.kind === 'plain' ? 'drive' : 'hidden'; } else r.wall = b.fs ? 'kind' : 'locked';
  if (b.fs === 'NTFS') { const spare = windows ? 10 * GB : Math.min(GB, b.total * 0.05); r.least = Math.min(b.bytes, Math.ceil((need + spare) / MB) * MB); const f = floors.get(b.id); if (f && f.until > Date.now()) r.least = Math.min(b.bytes, Math.max(r.least, Math.ceil(f.bytes / MB) * MB)); if (b.bytes - r.least < SMALL) r.least = b.bytes; }
  return r;
}
function shape(raw) {
  return { used: raw.used || [], letters: [...'DEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => !(raw.used || []).includes(l)), disks: (raw.disks || []).map((d) => {
    const x = drive(d), list = blocks(d).map((b, i, l) => ({ ...b, inside: b.inside || Boolean(d.parts.find((p) => EXTENDED.test(p.type) && b.offset >= p.offset && b.offset < p.offset + p.bytes)) })), all = list.map((b, i) => ({ ...b, can: offers(b, i, list) }));
    return { n: d.n, name: clean(d.name) || `Disk ${d.n}`, bytes: d.bytes, kind: x.kind || (/removable|external/i.test(d.kind) ? 'Removable drive' : 'Drive'), link: x.link, bad: Boolean(x.warning) || /pred fail|error/i.test(d.state), empty: !d.parts.length, windows: list.some((b) => b.busy === 'windows'), blocks: all };
  }) };
}

const WHAT = { init: 1, create: 1, resize: 1, split: 1, label: 1, letter: 1, format: 1, delete: 1 };
const num = (n) => Number.isSafeInteger(n) && n > 0;
const name = (s) => String(s ?? '').replace(/[\x00-\x1f*?/\\|.,;:+=<>[\]"]/g, '').trim().slice(0, 32);
// Turns a wish of the page into the order, built only from what Windows says right now. Anything unclear is refused.
function order(wish, now) {
  const no = (t) => { throw new Error(t); }, again = 'This drive looks different now. Look again first.', d = now.disks.find((x) => x.n === Number(String(wish?.id).split(':')[0])), b = d?.blocks.find((x) => x.id === wish.id), w = wish?.do;
  if (!Object.hasOwn(WHAT, String(w)) || !d) no(again); const o = { do: w, disk: d.n, dsize: d.bytes }, at = (k) => { o.offset = b.offset; o[k] = b.bytes; };
  const letter = () => { if (!now.letters.includes(wish.letter)) no('That letter is taken. Choose another one.'); o.letter = wish.letter; }, fresh = () => { letter(); o.label = name(wish.label); o.fs = wish.fs === 'exFAT' ? 'exFAT' : 'NTFS'; };
  if (w === 'init') { if (!d.empty || d.windows) no(again); fresh(); return o; }
  if (!b) no(again);
  if (w === 'create') { if (!b.can.create) no(again); const want = num(wish.bytes) ? Math.min(wish.bytes, b.bytes) : b.bytes; if (want < SMALL) no('A drive needs at least 100 MB.'); at('bytes'); o.bytes = want; fresh(); return o; }
  if (!['drive', 'plain'].includes(b.kind) || (num(wish.size) && wish.size !== b.bytes)) no(again); at('size');   // the starter, hidden and free parts end here
  if (w === 'resize') { if (!num(wish.to) || wish.to > b.bytes + b.can.more + 16 * MB || wish.to < MB || /* Windows names the disk a little too small here, the other part knows the exact end */ !['NTFS', 'ReFS'].includes(b.fs)) no(again); o.to = wish.to; return o; }
  if (w === 'split') { if (b.fs !== 'NTFS' || !num(wish.to) || b.bytes - wish.to < SMALL || wish.to < b.can.least) no(again); o.to = wish.to; fresh(); return o; }
  if (w === 'label') { if (!b.can.label) no(again); o.label = name(wish.label); return o; }
  if (w === 'letter') { if (!b.can.letter) no('Windows needs this drive as it is.'); letter(); return o; }
  if (!b.can.erase) no('Windows needs this drive as it is.'); if (wish.word !== b.letter) no('That is not the letter of this drive, so nothing was changed.');
  o.word = b.letter; if (w === 'format') { o.label = name(wish.label); o.fs = wish.fs === 'exFAT' ? 'exFAT' : 'NTFS'; } return o;
}
const gb = (n) => (n >= 1024 * GB ? `${(n / 1024 / GB).toFixed(2)} TB` : n >= GB ? `${(n / GB).toFixed(1)} GB` : `${Math.round(n / MB)} MB`);
module.exports = { learn, shape, order, name, gb };
