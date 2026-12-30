// The browsers on this PC: their add-ons, the websites that may send pop-up messages, and what they store. Reading changes nothing.
// Changes are made only while the browser is closed, and only to things found here before.
const fs = require('node:fs/promises'), path = require('node:path');
const checks = require('./checks'), write = require('./save');
const L = process.env.LOCALAPPDATA || '', R = process.env.APPDATA || '';
const LIST = [
  { id: 'chrome', name: 'Google Chrome', root: path.join(L, 'Google\\Chrome\\User Data'), exe: 'chrome.exe' },
  { id: 'edge', name: 'Microsoft Edge', root: path.join(L, 'Microsoft\\Edge\\User Data'), exe: 'msedge.exe' },
  { id: 'brave', name: 'Brave', root: path.join(L, 'BraveSoftware\\Brave-Browser\\User Data'), exe: 'brave.exe' },
  { id: 'vivaldi', name: 'Vivaldi', root: path.join(L, 'Vivaldi\\User Data'), exe: 'vivaldi.exe' },
  { id: 'firefox', name: 'Firefox', root: path.join(R, 'Mozilla\\Firefox\\Profiles'), cache: path.join(L, 'Mozilla\\Firefox\\Profiles'), exe: 'firefox.exe', fox: true },
];
const json = async (f) => { try { return JSON.parse((await fs.readFile(f, 'utf8')).replace(/^\uFEFF/, '')); } catch { return null; } };
const dirs = async (d) => { try { return (await fs.readdir(d, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name); } catch { return []; } };
const there = (p) => fs.lstat(p).then(() => true, () => false);
const plain = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
const WIDE = /^(<all_urls>|(\*|https?|wss?):\/\/\*\/.*)$/;
const wide = (m) => [...(m.permissions || []), ...(m.host_permissions || []), ...(m.content_scripts || []).flatMap((c) => c.matches || [])].some((x) => typeof x === 'string' && WIDE.test(x));

// The real name of an add-on, from its own language files
async function label(dir, m) {
  const k = /^__MSG_(.+)__$/i.exec(m.name || ''); if (!k) return plain(m.name);
  for (const l of [m.default_locale, 'en', 'en_US']) { if (!l || !/^[\w-]+$/.test(l)) continue; const t = await json(path.join(dir, '_locales', l, 'messages.json')); const hit = t && Object.keys(t).find((x) => x.toLowerCase() === k[1].toLowerCase()); if (hit) return plain(t[hit].message); }
  return '';
}
async function chromeAddons(profile, forced) {
  const [a, b] = await Promise.all([json(path.join(profile, 'Preferences')), json(path.join(profile, 'Secure Preferences'))]), set = { ...a?.extensions?.settings, ...b?.extensions?.settings }, root = path.join(profile, 'Extensions'), out = [];
  for (const id of await dirs(root)) {
    if (!/^[a-p]{32}$/.test(id)) continue; const vs = (await dirs(path.join(root, id))).sort((x, y) => x.localeCompare(y, 'en', { numeric: true })); if (!vs.length) continue;
    const dir = path.join(root, id, vs.at(-1)), m = await json(path.join(dir, 'manifest.json')); if (!m || m.theme) continue; const s = set[id] || {}; if ([5, 10].includes(s.location)) continue; // 5 and 10 are parts of the browser
    const why = s.disable_reasons, off = s.state === 0 || (Array.isArray(why) ? why.length > 0 : Number(why) > 0), by = forced.filter((f) => f.addon === id);
    out.push({ id, name: (await label(dir, m)) || id, version: plain(m.version, 30), off, wide: wide(m), by: by.some((f) => f.group === 'policy') ? 'rule' : by.length || s.location === 3 ? 'program' : '', store: s.from_webstore !== false, marks: by.map((f) => ({ id: f.id, all: f.all })), files: [path.join(root, id)] });
  }
  return out;
}
async function foxAddons(profile) {
  const x = await json(path.join(profile, 'extensions.json')), out = [];
  for (const a of x?.addons || []) {
    if (a.type !== 'extension' || a.location !== 'app-profile' || typeof a.path !== 'string') continue; const f = path.normalize(a.path); if (path.dirname(f).toLowerCase() !== path.join(profile, 'extensions').toLowerCase() || !(await there(f))) continue;
    const o = [...(a.userPermissions?.origins || [])]; out.push({ id: a.id, name: plain(a.defaultLocale?.name) || a.id, version: plain(a.version, 30), off: !a.active, wide: o.some((y) => WIDE.test(y)), by: a.foreignInstall ? 'program' : '', store: true, marks: [], files: [f] });
  }
  return out;
}
// Websites that may show messages on the desktop even when they are not open. A common way for adverts to get in.
const askers = (p) => Object.entries(p?.profile?.content_settings?.exceptions?.notifications || {}).filter(([, v]) => v?.setting === 1).map(([k]) => k);
const site = (k) => { const m = /^https?:\/\/(\[[^\]]+\]|[^:/,]+)/.exec(k); return m ? m[1] : null; };

const CACHE = ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'Service Worker\\CacheStorage', 'Service Worker\\ScriptCache'];
const KEPT = { history: ['History', 'History-journal', 'Visited Links', 'Top Sites', 'Top Sites-journal'], cookies: ['Network\\Cookies', 'Network\\Cookies-journal', 'Cookies', 'Cookies-journal'] };
const FOXKEPT = { cookies: ['cookies.sqlite', 'cookies.sqlite-wal', 'cookies.sqlite-shm'] };
const caches = (b, p) => (b.fox ? [path.join(b.cache, p, 'cache2')] : CACHE.map((c) => path.join(b.root, p, c)));

async function look(list = LIST, forced = null, procs = null) {
  const f = forced ?? (await checks.readPc('forced').catch(() => [])), managed = Boolean(f.find((x) => 'managed' in x)?.managed), open = procs ?? (await checks.readPc('procs').catch(() => [])), out = [];
  for (const b of list) {
    const profiles = (await dirs(b.root)).filter((p) => b.fox || p === 'Default' || /^Profile \d+$/.test(p)); if (!profiles.length) continue;
    const mine = f.filter((x) => x.browser === b.id), run = open.filter((p) => path.win32.basename(p.path || '').toLowerCase() === b.exe), one = { id: b.id, name: b.name, managed, history: !b.fox, open: run.length ? (run.some((p) => p.open?.length) ? 'window' : 'quiet') : '', exe: run[0]?.path || '', profiles: [] };
    for (const p of profiles) {
      const dir = path.join(b.root, p), prefs = b.fox ? null : await json(path.join(dir, 'Preferences')); if (!b.fox && !prefs) continue; if (b.fox && !(await there(path.join(dir, 'prefs.js')))) continue;
      const sizes = await Promise.all(caches(b, p).map((d) => checks.folderSize(d, { deadline: Date.now() + 15000 })));
      one.profiles.push({ id: p, name: plain(b.fox ? p.replace(/^[^.]+\./, '') : prefs.profile?.name || p, 60), cache: sizes.reduce((n, s) => n + s.bytes, 0), addons: b.fox ? await foxAddons(dir) : await chromeAddons(dir, mine), sites: [...new Set(askers(prefs).map(site).filter(Boolean))] });
    }
    if (one.profiles.length) out.push(one);
  }
  return out;
}

const find = (list, bid, pid) => { const b = list.find((x) => x.id === bid), p = LIST.find((x) => x.id === bid); if (!b || !p || !/^[\w. -]+$/.test(String(pid)) || pid.includes('..')) throw new Error('Look again first, then choose.'); return { b, conf: p, dir: path.join(p.root, pid) }; };
// Deletes stored pages, history or cookies of one browser. Passwords and bookmarks are in other files and are never touched.
async function clean(conf, what, cleanFolder) {
  const kinds = ['cache', 'history', 'cookies'].filter((k) => Array.isArray(what) && what.includes(k)), sum = { files: 0, bytes: 0, left: 0 }; if (!kinds.length) throw new Error('Nothing was chosen.');
  for (const p of (await dirs(conf.root)).filter((x) => conf.fox || x === 'Default' || /^Profile \d+$/.test(x))) for (const k of kinds) {
    if (k === 'cache') { for (const d of caches(conf, p)) { const r = await cleanFolder(d); for (const n in sum) sum[n] += r[n]; } continue; }
    for (const n of (conf.fox ? FOXKEPT : KEPT)[k] || []) { const f = path.join(conf.root, p, n); try { const s = await fs.lstat(f); if (!s.isFile()) continue; await fs.unlink(f); sum.files++; sum.bytes += s.size; } catch (e) { if (e.code !== 'ENOENT') sum.left++; } }
  }
  return sum;
}
// Takes the permission for messages away from websites. Answers with what was there, for Undo.
async function quietSites(dir, sites) {
  const f = path.join(dir, 'Preferences'), p = await json(f), all = p?.profile?.content_settings?.exceptions?.notifications, was = {}; if (!all) throw new Error('Look again first, then choose.');
  for (const k of askers(p)) if (sites.includes(site(k))) { was[k] = all[k]; delete all[k]; } if (!Object.keys(was).length) throw new Error('Nothing was chosen.');
  await write(f, p); return was;
}
async function sitesBack(dir, was) { const f = path.join(dir, 'Preferences'), p = await json(f); if (!p?.profile) throw new Error('This change cannot be undone here.'); const e = (((p.profile.content_settings ??= {}).exceptions ??= {}).notifications ??= {}); for (const [k, v] of Object.entries(was)) e[k] ??= v; await write(f, p); }
// Moves something to another place, also when that is on another drive
async function shift(from, to) { await fs.mkdir(path.dirname(to), { recursive: true }); try { await fs.rename(from, to); } catch (e) { if (e.code !== 'EXDEV') throw e; await fs.cp(from, to, { recursive: true, errorOnExist: true, force: false }); await fs.rm(from, { recursive: true }); } }

module.exports = { LIST, look, find, clean, quietSites, sitesBack, shift, wide, site, there };
