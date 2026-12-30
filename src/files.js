// Finds large files and exact copies in the personal folders. Looking only reads. Removing means the Recycle Bin, and one copy always stays.
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const MB = 1024 * 1024, SKIP = new Set(['node_modules', '$recycle.bin', 'appdata']);

async function walk(roots, deadline, report) {
  const queue = [...new Set(roots.map((r) => path.resolve(r)))], seen = new Set(), files = []; let complete = true;
  async function worker() {
    while (queue.length) {
      if (Date.now() > deadline) { complete = false; return; }
      const dir = queue.pop(); if (seen.has(dir.toLowerCase())) continue; seen.add(dir.toLowerCase());
      let list; try { list = await fs.readdir(dir, { withFileTypes: true }); } catch { continue; }
      await Promise.all(list.map(async (e) => {
        if (e.isSymbolicLink()) return;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (!SKIP.has(e.name.toLowerCase()) && !e.name.startsWith('.')) queue.push(p); return; }
        // no space used on the disk = a cloud file that is not on this PC; reading it would download it
        try { const s = await fs.lstat(p, { bigint: true }); if (s.isFile() && s.size >= MB && s.blocks > 0n) files.push({ path: p, bytes: Number(s.size), time: Number(s.mtimeMs), ino: `${s.dev}-${s.ino}` }); report({ files: files.length }); } catch { /* no access */ }
      }));
    }
  }
  while (queue.length && complete) await Promise.all(Array.from({ length: 8 }, worker));
  return { files, complete };
}
const hash = (p, end) => new Promise((resolve) => { const h = createHash('sha256'); createReadStream(p, end ? { end } : {}).on('data', (d) => h.update(d)).on('error', () => resolve(null)).on('end', () => resolve(h.digest('hex'))); });
const groupBy = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (k != null) m.set(k, [...(m.get(k) || []), x]); } return [...m.values()].filter((g) => g.length > 1); };

async function scan(roots, { limit = 90000, big = 100 * MB, report = () => {} } = {}) {
  const deadline = Date.now() + limit, { files, complete } = await walk(roots, deadline, report); let all = complete; const groups = [];
  const one = [...new Map(files.map((f) => [f.ino, f])).values()]; // two names for one file are not a copy
  const same = groupBy(one, (f) => f.bytes).sort((a, b) => b[0].bytes * (b.length - 1) - a[0].bytes * (a.length - 1));
  const work = same.reduce((a, g) => a + g.length, 0); let done = 0;
  for (const g of same) {
    if (Date.now() > deadline) { all = false; break; }
    report({ files: files.length, part: done / work }); done += g.length;
    for (const f of g) f.start = await hash(f.path, 65535);
    for (const s of groupBy(g, (f) => f.start)) {
      if (Date.now() > deadline) { all = false; break; }
      for (const f of s) f.hash = await hash(f.path);
      for (const c of groupBy(s, (f) => f.hash)) groups.push(c.sort((a, b) => a.time - b.time));
    }
  }
  const plain = ({ path: p, bytes, time }) => ({ path: p, name: path.basename(p), folder: path.dirname(p), bytes, time });
  return { complete: all, count: files.length, big: one.filter((f) => f.bytes >= big).sort((a, b) => b.bytes - a.bytes).slice(0, 100).map(plain), groups: groups.sort((a, b) => b[0].bytes * (b.length - 1) - a[0].bytes * (a.length - 1)).slice(0, 100).map((g) => g.map(plain)) };
}

// Moves chosen files from the last search to the Recycle Bin. A file that changed since then is left alone.
async function remove(found, paths, trash) {
  const chosen = new Set(Array.isArray(paths) ? paths : []), known = new Map([...(found?.big || []), ...(found?.groups || []).flat()].map((f) => [f.path, f]));
  if (!chosen.size) throw new Error('Nothing was chosen.');
  for (const p of chosen) if (!known.has(p)) throw new Error('Search again first: that file was not in the list.');
  const same = async (f) => { try { const s = await fs.lstat(f.path); return s.isFile() && s.size === f.bytes && Math.abs(s.mtimeMs - f.time) < 2; } catch { return false; } };
  for (const g of found.groups) {
    if (!g.some((f) => chosen.has(f.path))) continue;
    const stay = g.filter((f) => !chosen.has(f.path));
    if (!(await Promise.all(stay.map(same))).some(Boolean)) throw new Error(`Keep at least one copy of ${g[0].name}. Nothing was moved.`);
  }
  const r = { files: 0, bytes: 0, left: 0, gone: [] };
  for (const p of chosen) { const f = known.get(p); if (!(await same(f))) { r.left++; continue; } try { await trash(p); r.files++; r.bytes += f.bytes; r.gone.push(p); } catch { r.left++; } }
  return r;
}
module.exports = { scan, remove };
