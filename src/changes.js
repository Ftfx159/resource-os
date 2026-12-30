// What changed: remembers which programs are installed or run by themselves, and shows what is different next time.
// The list stays on this PC, in the app's own folder.
const fs = require('node:fs/promises');
const path = require('node:path');
const write = require('./save');
const checks = require('./checks');

// version numbers in a name change with every update, so they are not part of what makes an entry the same
const same = (s) => String(s).toLowerCase().replace(/\{?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\}?/g, '#').replace(/\d+(\.\d+)+/g, '#');

async function now({ apps: all = true } = {}) {
  const [startup, apps, background] = await Promise.all([checks.startup(), all ? checks.apps() : [], checks.readPc('background')]);
  return [
    ...startup.map((x) => ({ kind: 'startup', key: `${x.who} ${x.key}`, name: x.name, detail: x.command })),
    ...apps.map((x) => ({ kind: 'app', key: x.name, name: x.name, detail: x.version })),
    ...background.map((x) => ({ kind: x.kind, key: x.key, name: x.name, detail: x.command })),
  ].map((x) => ({ ...x, key: `${x.kind} ${same(x.key)}` }));
}

function diff(before, after) {
  const a = new Map(before.map((x) => [x.key, x])), b = new Map(after.map((x) => [x.key, x]));
  return {
    added: [...b.values()].filter((x) => !a.has(x.key)),
    changed: [...b.values()].filter((x) => a.has(x.key) && same(a.get(x.key).detail) !== same(x.detail)).map((x) => ({ ...x, was: a.get(x.key).detail })),
    updated: [...b.values()].filter((x) => x.kind === 'app' && a.has(x.key) && a.get(x.key).detail !== x.detail && same(a.get(x.key).detail) === same(x.detail)).map((x) => ({ ...x, was: a.get(x.key).detail })),
    gone: [...a.values()].filter((x) => !b.has(x.key)),
  };
}

module.exports = (dir) => {
  const file = path.join(dir, 'watch.json');
  const save = async (list) => { const copy = { when: Date.now(), list }; await write(file, copy); return copy; };
  const read = async () => { try { const s = JSON.parse(await fs.readFile(file, 'utf8')); return Array.isArray(s.list) ? s : null; } catch { return null; } };
  return {
    async start() { if (!(await read())) await save(await now()); },
    async compare() { const list = await now(), old = await read(); if (!old) return { since: (await save(list)).when, first: true, count: list.length }; return { since: old.when, count: list.length, ...diff(old.list, list) }; },
    async reset() { return { since: (await save(await now())).when }; },
  };
};
Object.assign(module.exports, { diff, same, collect: now });
