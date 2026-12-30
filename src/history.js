// The undo timeline: every change is written here, with what is needed to put it back.
const fs = require('node:fs/promises');
const path = require('node:path');

module.exports = (dir) => {
  const file = path.join(dir, 'timeline.json');
  let last = Promise.resolve(); // one write at a time
  const read = async () => {
    let text; try { text = await fs.readFile(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    try { const l = JSON.parse(text); if (!Array.isArray(l)) throw new Error('not a list'); return l.filter((e) => e && typeof e === 'object'); } catch { await fs.rename(file, `${file}.damaged-${Date.now()}`); return []; } // keep a damaged file
  };
  const change = (fn) => (last = last.catch(() => {}).then(async () => {
    const list = await read(), out = fn(list);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file + '.new', JSON.stringify(list.slice(0, 500))); await fs.rename(file + '.new', file);
    return out;
  }));
  return {
    list: read,
    add: (e) => change((l) => { const x = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, when: Date.now(), ...e }; l.unshift(x); return x; }),
    undone: (id) => change((l) => { const x = l.find((e) => e.id === id); if (x) x.undone = Date.now(); return x; }),
  };
};
