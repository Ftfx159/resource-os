// Quiet watch: looks now and then whether a program added itself to startup or to the background, and says so once.
const fs = require('node:fs/promises'), path = require('node:path');
const write = require('./save'), changes = require('./changes');
module.exports = (dir, collect = () => changes.collect({ apps: false })) => {
  const file = path.join(dir, 'quiet.json'), read = async () => { try { const s = JSON.parse(await fs.readFile(file, 'utf8')); return Array.isArray(s.known) ? s : null; } catch { return null; } };
  let busy = Promise.resolve(); const one = (fn) => (busy = busy.catch(() => {}).then(fn));
  return {
    found: async () => (await read())?.found || [],
    start: () => one(async () => { const s = await read(); await write(file, { known: await collect(), found: s?.found || [], looked: Date.now() }); }),
    look: () => one(async () => {
      const now = await collect(), s = await read(); if (!s) { await write(file, { known: now, found: [], looked: Date.now() }); return []; }
      const d = changes.diff(s.known, now), news = [...d.added, ...d.changed].map(({ kind, name, detail }) => ({ kind, name, detail, when: Date.now() }));
      // if Windows once gives no list of a kind, the old one stays, or everything would look new next time
      const known = [...now, ...s.known.filter((k) => !now.some((x) => x.kind === k.kind))];
      await write(file, { known, found: [...news, ...s.found].slice(0, 100), looked: Date.now() }); return news;
    }),
  };
};
