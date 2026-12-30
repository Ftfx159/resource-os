// Refreshes the lists that come with the app: node tools/lists.js. Offers that end are left out, so an old copy never shows an expired one.
const fs = require('node:fs'), path = require('node:path'), { CATEGORIES, SITE, tidy } = require('../src/store'), dir = path.join(__dirname, '..', 'src', 'store-data');
Promise.all(CATEGORIES.filter((c) => c.id !== 'giveaways').map(async ({ id }) => {
  const r = await fetch(`${SITE}/api/resource-os/${id}`, { signal: AbortSignal.timeout(55000) }); if (!r.ok) throw new Error(`${id} ${r.status}`);
  const all = tidy(await r.json()), items = all.items.filter((i) => !i.ends && i.section !== 'sponsored'), sections = all.sections.filter((s) => items.some((i) => i.section === s.id));
  if (items.length < 10) throw new Error(`${id} is too short`);
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ items, sections, saved: Date.now() })); console.log(id, items.length, all.items.length - items.length ? `(${all.items.length - items.length} left out)` : '');
})).catch((e) => { console.error(e.message); process.exit(1); });
