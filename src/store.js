// The store: every Resource OS category, read from the website when online and from the saved copy when offline.
const fs = require('node:fs/promises');
const path = require('node:path');
const write = require('./save');
const SITE = 'https://ftfxtechsolutions.com';
const CATEGORIES = [
  ['software', 'Software'], ['drivers', 'Drivers'], ['os', 'Operating systems'], ['rescue', 'Rescue & USB'], ['office', 'MS Office'], ['directory', 'App directory'],
  ['mobile', 'Mobile apps'], ['games', 'Games'], ['ai', 'AI tools'], ['skills', 'Skills'], ['courses', 'Courses'], ['giveaways', 'Giveaways'],
].map(([id, name]) => ({ id, name }));

const https = (u) => { try { return new URL(u).protocol === 'https:' ? u : null; } catch { return null; } };
const short = (t, other) => (t && t.length <= 24 ? t : other);

function tidy(feed) {
  const seen = new Set(), items = [], sections = [];
  // lists found automatically come after the hand-picked ones
  const auto = (s) => /gems|trending/.test(s.id || '');
  for (const s of [...(feed?.sections || [])].sort((a, b) => auto(a) - auto(b))) {
    let n = 0;
    for (const i of s.items || []) {
      const file = https(i.downloadUrl), page = https(i.officialUrl), link = file || page;
      if (!i.name || !link || seen.has(i.id)) continue;
      seen.add(i.id); n++;
      items.push({
        id: i.id, name: String(i.name), by: i.by || '', text: i.description || '', image: https(i.image), version: i.version || '', link, section: s.id,
        logo: /^[\w\s.,+-]+$/.test(i.logo?.path || '') ? i.logo.path : null, label: file ? 'Download' : short(i.officialLabel, 'Official page'),
        ad: Boolean(i.sponsored) || (i.tags || []).includes('Sponsored'), ends: i.endsAt || null, note: i.endsAt ? i.dateLabel || '' : '', windows: (i.tags || []).includes('Windows'),
      });
    }
    if (n) sections.push({ id: s.id, title: s.title || s.id });
  }
  return { items, sections };
}

async function load(dir, cat, get = fetch, pause = 2000) {
  if (!CATEGORIES.some((c) => c.id === cat)) throw new Error('Unknown category');
  const file = path.join(dir, `store-${cat}.json`);
  // the copy saved last time, else the one that came with the app
  let kept = { items: [], sections: [], saved: 0 }, offline = true;
  for (const f of [file, path.join(__dirname, 'store-data', `${cat}.json`)]) try { const c = JSON.parse(await fs.readFile(f, 'utf8')); if (c.items?.length) { kept = c; break; } } catch { /* try the next */ }
  // the website sometimes needs longer to make a list, or is just starting again: with nothing saved to show, ask once more
  for (const last of [Boolean(kept.items.length), true]) {
    try {
      const r = await get(`${SITE}/api/resource-os/${cat}`, { signal: AbortSignal.timeout(last && !kept.items.length ? 60000 : 20000) });
      offline = false; // the website answered, even if this list is not ready
      if (!r.ok) throw new Error(String(r.status));
      const list = tidy(await r.json());
      if (!list.items.length) throw new Error('empty');
      const copy = { ...list, saved: Date.now() };
      await write(file, copy);
      return { ...copy, fresh: true, offline };
    } catch (e) { if (e.name === 'TimeoutError') offline = false; if (last) break; await new Promise((r) => setTimeout(r, pause)); }
  }
  return { ...kept, fresh: false, offline };
}
module.exports = { load, tidy, https, CATEGORIES, SITE };
