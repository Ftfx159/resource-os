// Quiet watch: looks now and then whether a program added itself to startup or to the background, and says so once.
const fs = require('node:fs/promises'), path = require('node:path');
const write = require('./save'), changes = require('./changes');
// Programs that start by themselves, and programs that used the camera or the microphone
const checks = require('./checks');
const seen = async () => (await checks.readPc('access').catch(() => [])).filter((x) => x.what !== 'location').map((x) => { const kind = x.what === 'webcam' ? 'camera' : 'microphone'; return { kind, key: `${kind} ${changes.same(x.app)}`, name: x.name || (x.path ? path.basename(x.path) : x.app.split('_')[0]), detail: x.path }; });
const everything = async () => [...await changes.collect({ apps: false }), ...await seen()];
module.exports = (dir, collect = everything) => {
  const file = path.join(dir, 'quiet.json'), read = async () => { try { const s = JSON.parse(await fs.readFile(file, 'utf8')); return Array.isArray(s.known) ? s : null; } catch { return null; } };
  const KINDS = ['camera', 'microphone']; // new kinds since 0.9: what is there the first time is not news
  let busy = Promise.resolve(); const one = (fn) => (busy = busy.catch(() => {}).then(fn));
  return {
    found: async () => (await read())?.found || [],
    start: () => one(async () => { const s = await read(); const known = await collect(); await write(file, { known, kinds: KINDS, found: s?.found || [], looked: Date.now() }); }),
    look: () => one(async () => {
      const now = await collect(), s = await read(); if (!s) { await write(file, { known: now, kinds: KINDS, found: [], looked: Date.now() }); return []; }
      const d = changes.diff(s.known, now), fresh = KINDS.filter((k) => !(s.kinds || []).includes(k)), news = [...d.added, ...d.changed].filter((x) => !fresh.includes(x.kind)).map(({ kind, name, detail }) => ({ kind, name, detail, when: Date.now() }));
      // if Windows once gives no list of a kind, the old one stays, or everything would look new next time
      const known = [...now, ...s.known.filter((k) => !now.some((x) => x.kind === k.kind))];
      await write(file, { known, kinds: KINDS, found: [...news, ...s.found].slice(0, 100), looked: Date.now() }); return news;
    }),
  };
};
