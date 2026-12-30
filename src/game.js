// Game mode: chosen programs are held still while you play, and go on where they were afterwards.
// What is held is written down first, so even after a crash the app lets everything go on at its next start.
const fs = require('node:fs/promises'), path = require('node:path');
const write = require('./save'), checks = require('./checks');
const LONGEST = 4 * 3600000;
module.exports = (dir, changePc, read = checks.readPc, power = null) => {
  const file = path.join(dir, 'game.json'); let timer = null, ended = () => {};
  const state = async () => { try { const s = JSON.parse(await fs.readFile(file, 'utf8')); return s.items?.length ? s : null; } catch { return null; } };
  const api = {
    LONGEST, onEnd: (fn) => { ended = fn; },
    look: async () => { const s = await state(); return { on: s, list: s ? [] : (await read('running')).map(({ path: p, name, bytes, ids }) => ({ path: p, name, bytes, parts: ids.length })) }; },
    async start(paths) {
      if (await state()) throw new Error('Game mode is already on.');
      const list = (await read('running')).filter((x) => Array.isArray(paths) && paths.includes(x.path)); if (!list.length) throw new Error('Nothing was chosen.');
      const items = list.map(({ path: p, name, ids }) => ({ path: p, name, ids })); await write(file, { since: Date.now(), items });
      let done; try { done = new Set([(await changePc('-What', 'hold', '-Ids', items.flatMap((x) => x.ids).join(','), '-To', 'on')).done].flat()); } catch (e) { await api.stop(); throw e; }
      const held = items.map((x) => ({ ...x, ids: x.ids.filter((i) => done.has(i)) })).filter((x) => x.ids.length), left = items.filter((x) => !held.some((h) => h.path === x.path)).map((x) => x.name);
      if (!held.length) { await write(file, {}); throw new Error('Windows did not allow these programs to be paused.'); }
      const plan = await (async () => power?.fast())().catch(() => null), // the plan is extra: if it fails, the pause still counts
        s = { since: Date.now(), items: held, ...(plan ? { plan } : {}) }; await write(file, s); clearTimeout(timer); timer = setTimeout(() => api.stop().then(() => ended()).catch(() => {}), LONGEST); timer.unref?.();
      return { ...s, left };
    },
    async stop() {
      clearTimeout(timer); const s = await state(); if (!s) return { count: 0 };
      await changePc('-What', 'hold', '-Ids', s.items.flatMap((x) => x.ids).join(','), '-To', 'off'); if (s.plan) await (async () => power?.back(s.plan))().catch(() => {}); await write(file, {}); return { count: s.items.length };
    },
    isOn: async () => Boolean(await state()),
  };
  return api;
};
