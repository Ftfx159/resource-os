// The prompts a person chose to keep. They stay in one file on this PC and are never sent anywhere.
const fs = require('node:fs/promises'), path = require('node:path');
const write = require('./save'), MOST = 100;
module.exports = (dir) => {
  const file = path.join(dir, 'prompts.json'); let busy = Promise.resolve();
  const read = async () => { try { const l = JSON.parse(await fs.readFile(file, 'utf8')); return Array.isArray(l) ? l.filter((x) => typeof x?.id === 'string' && typeof x.text === 'string') : []; } catch { return []; } };
  const change = (fn) => (busy = busy.catch(() => {}).then(async () => { const l = fn(await read()).slice(0, MOST); await write(file, l); return l; }));
  // The choices behind a prompt, so that it opens again as it was. Anything too large or odd is left out.
  const choices = (x) => { try { const t = JSON.stringify(x); return x && typeof x === 'object' && t.length <= 40000 ? JSON.parse(t) : undefined; } catch { return undefined; } };
  return {
    list: read,
    add: ({ name, wish, text, set } = {}) => { if (typeof text !== 'string' || !text.trim()) throw new Error('Nothing was chosen.'); return change((l) => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, when: Date.now(), name: String(name || 'Prompt').replace(/\s+/g, ' ').trim().slice(0, 80), wish: String(wish || '').slice(0, 24000), text: text.slice(0, 60000), set: choices(set) }, ...l.filter((x) => x.text !== text)]); },
    remove: (id) => change((l) => l.filter((x) => x.id !== id)),
  };
};
