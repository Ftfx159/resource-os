'use strict';
const $ = (s) => document.querySelector(s);
// Everything from outside goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'style') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((k) => k != null && k !== false)); return e;
}
const ICON = {
  camera: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', online: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', move: 'M3 5h11v8H3zM6 17h5M17 9h4v11h-8v-3M8.500 13v4', fit: 'M12 3l7 3v6c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM9 12l2 2 4-4', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM16 16l5 5',
  home: 'M3 11l9-8 9 8M5 10v10h14V10', store: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3', clean: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  start: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0', apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', windows: 'M4 5h16v14H4zM4 9h16M9 13l6 3M15 13l-6 3', checkup: 'M3 12h4l3-7 4 14 3-7h4', changes: 'M4 8h13l-4-4M20 16H7l4 4', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 14l2 2 4-4', privacy: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z', updates: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5', files: 'M8 3h12v13H8zM4 8v13h12', space: 'M12 3a9 9 0 1 0 9 9h-9zM16 3.6A9 9 0 0 1 20.4 8H16z', time: 'M4 12a8 8 0 1 1 2.5 5.8M4 12V7M4 12h5M12 8v4l3 2', tick: 'M5 12.5l4.5 4.5L19 7.5', about: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v5M12 8v.01', memory: 'M4 7h16v10H4zM8 17v3M12 17v3M16 17v3M8 11h8', chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
};
function icon(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[n]); s.append(p); return s; }
// The ring of the logo, used as the bar: its four pieces fill one after the other. Without a number it turns while waiting.
const SVG = 'http://www.w3.org/2000/svg';
function ring(big, small) {
  const s = document.createElementNS(SVG, 'svg'), arc = (i, c) => { const p = document.createElementNS(SVG, 'path'), at = (d) => [60 + 50 * Math.sin(d * Math.PI / 180), 60 - 50 * Math.cos(d * Math.PI / 180)].map((n) => n.toFixed(2)).join(' '); p.setAttribute('d', `M${at(i * 90 + 9)}A50 50 0 0 1 ${at(i * 90 + 81)}`); p.setAttribute('pathLength', '100'); p.setAttribute('class', c); s.append(p); return p; };
  s.setAttribute('viewBox', '0 0 120 120'); s.setAttribute('aria-hidden', 'true');
  [0, 1, 2, 3].forEach((i) => arc(i, 'track')); const part = [0, 1, 2, 3].map((i) => arc(i, 'fill c' + i));
  const b = h('b', {}, big ?? ''), t = h('small', {}, small ?? ''), e = h('div', { class: 'ring' }, s, h('div', { class: 'in' }, b, t));
  e.set = (n) => { e.classList.toggle('wait', n == null); part.forEach((p, i) => { const f = n == null ? 0.55 : Math.min(1, Math.max(0, n * 4 - i)); p.style.strokeDashoffset = String(100 - f * 100); p.style.opacity = f ? '1' : '0'; }); };
  e.say = (x, y) => { b.replaceChildren(x); if (y != null) t.textContent = y; }; return e;
}
// A long job on the page: what is happening now, how far it really is, and Stop when stopping is safe
function job(title, onStop) {
  const r = ring(), t = h('h2', {}, title), p = h('p', {}, ''), n = h('p', { class: 'nums' }, ''), bar = h('div', { class: 'meter', role: 'progressbar', 'aria-label': title, 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: 'width:0' }));
  const acts = h('div', { class: 'acts' }, onStop && h('button', { class: 'btn alt', onclick: (e) => { e.target.disabled = true; e.target.textContent = 'Stopping'; onStop(); } }, 'Stop')), e = h('section', { class: 'job' }, r, h('div', { class: 'body' }, t, p, bar, n, acts)); r.set(null);
  e.at = (part, text, nums) => { r.set(part); r.say(part == null ? '' : `${Math.floor(part * 100)}%`); bar.hidden = part == null; bar.firstChild.style.width = `${(part || 0) * 100}%`; if (part != null) bar.setAttribute('aria-valuenow', String(Math.floor(part * 100))); if (text != null) p.textContent = text; if (nums != null) n.textContent = nums; };
  e.done = (head, text, ...buttons) => { e.classList.add('done'); r.set(1); r.say(icon('tick'), ''); bar.hidden = true; t.textContent = head; p.textContent = text; n.textContent = ''; acts.replaceChildren(...buttons.filter(Boolean)); e.setAttribute('role', 'status'); };
  return e;
}
const loader = (text) => h('div', { class: 'loader', role: 'status' }, (() => { const r = ring(); r.set(null); return r; })(), h('p', {}, text));
const size = (b) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return `${b >= 100 || i < 2 ? Math.round(b) : b.toFixed(1)} ${u[i]}`; };
const sized = (r) => (r.complete ? '' : 'More than ') + size(r.bytes);
const count = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
// Shows a message, or a question when `yes` is given. Closing it any other way counts as no.
function say(title, text, yes) {
  const d = $('#dlg'), [ok, no] = d.querySelectorAll('button');
  d.querySelector('h2').textContent = title; d.querySelector('p').textContent = text; ok.textContent = yes || 'OK'; no.hidden = !yes; d.returnValue = 'no';
  ok.onclick = () => d.close('yes'); no.onclick = () => d.close('no'); d.showModal(); (yes ? no : ok).focus();
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue === 'yes'), { once: true }));
}
// Runs one change: the button waits, old check results are forgotten, and a problem is shown in words
async function act(btn, busy, run, forget) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = busy;
  const r = await run().catch(() => ({ error: 'It did not work. Please try again.' }));
  for (const k in once) if (forget.some((f) => k.startsWith(f))) delete once[k];
  btn.disabled = false; btn.textContent = was;
  if (r.error) { await say('This was not finished', r.error); return null; }
  return r.done;
}
const head = (title, text, extra) => h('div', { class: 'head' }, h('div', {}, h('h1', {}, title), h('p', {}, text)), extra);
const empty = (title, text) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text));
const meter = (part, warn) => h('div', { class: 'meter' + (warn ? ' warn' : '') }, h('i', { style: `width:${Math.min(100, Math.max(1, part * 100))}%` }));
// Windows and other programs need these, so there is no Uninstall button for them
const KEEP = /^Microsoft Edge( WebView2 Runtime| Update)?$/;
const once = {}; // a check runs once per visit to the app, not on every click
const get = (k, ...a) => (once[k + a] ??= window.ros[k](...a).catch((e) => { delete once[k + a]; throw e; }));

const PAGES = {
  home: ['Home', async (m) => {
    m.append(head('Your PC', 'A quick look at this PC. Checking changes nothing.'));
    const p = await get('pc'), used = p.diskTotal - p.diskFree, days = Math.floor(p.uptime / 86400), hrs = Math.floor(p.uptime / 3600) % 24, full = used / p.diskTotal;
    const r = ring(`${Math.round(full * 100)}%`, `of ${p.drive} used`), title = h('h2', {}, `${size(p.diskFree)} free on ${p.drive}`), text = h('p', { role: 'status' }, 'Looking for files that are safe to remove'), clean = h('button', { class: 'btn', onclick: () => show('clean') }, 'Review and clean');
    r.set(0); setTimeout(() => r.set(full), 60);
    const stat = (ic, label, big, bar, small) => h('section', { class: 'stat' }, h('span', {}, icon(ic), label), h('b', {}, big), bar, h('small', {}, small)), on = h('b', {}, 'Checking'), onNote = h('small', {}, ' ');
    m.append(h('section', { class: 'hero' }, r, h('div', { class: 'body' }, title, text, h('div', { class: 'acts' }, clean, h('button', { class: 'btn alt', onclick: () => show('checkup') }, 'Check this PC')))),
      h('div', { class: 'stats' }, stat('memory', 'Memory in use', `${Math.round(p.memUsed / p.memTotal * 100)}%`, meter(p.memUsed / p.memTotal), `${size(p.memUsed)} of ${size(p.memTotal)}`),
        h('section', { class: 'stat' }, h('span', {}, icon('start'), 'Start with Windows'), on, onNote), stat('time', 'Running for', days ? count(days, 'day') : hrs ? count(hrs, 'hour') : 'Under 1 hour', null, days ? `and ${count(hrs, 'hour')}` : 'since the last restart')));
    const go = (id, ic, t, d) => h('button', { class: 'tile', onclick: () => show(id) }, icon(ic), h('span', {}, h('b', {}, t), h('small', {}, d)));
    m.append(h('div', { class: 'sec' }, h('h2', {}, 'What would you like to do?')), h('div', { class: 'tiles' },
      go('checkup', 'checkup', 'Why is this PC slow?', 'A plain answer, with what to do.'), go('updates', 'updates', 'Update your programs', 'Newer, safer versions in one place.'), go('file', 'file', 'Check a download', 'See who made it before you open it.'),
      go('files', 'files', 'Find large files', 'And exact copies you can let go.'), go('startup', 'start', 'Start faster', 'Choose what opens by itself.'), go('store', 'store', 'Find free software', '12 categories, official sources.'),
      go('access', 'camera', 'Who used the camera?', 'And the microphone and location.'), go('network', 'online', 'Who is on the internet?', 'Programs connected right now.'), go('move', 'move', 'Move to a new PC', 'Take your list of programs along.')));
    m.append(h('div', { class: 'sec' }, h('h2', {}, 'About this PC')), h('div', { class: 'list' },
      ...[['windows', 'Windows', `${p.windows} (${p.build})`], ['chip', 'Processor', `${p.cpu}, ${p.cores} threads`]].map(([ic, a, b]) => h('div', { class: 'row' }, icon(ic), h('div', { class: 't' }, h('h3', {}, a)), h('span', {}, b)))));
    const free = async () => { const safe = (await get('junk')).filter((g) => g.safe), all = await Promise.all(safe.map((g) => get('junkSize', g.id).catch(() => null))), b = all.reduce((a, x) => a + (x?.bytes || 0), 0); text.textContent = b > 1e6 ? `${all.some((x) => x && !x.complete) ? 'More than ' : ''}${size(b)} of old temporary files and error reports can be removed safely.` : 'There is almost nothing to clean up. Well kept.'; };
    const [s] = await Promise.all([get('startup'), free()]), n = s.filter((x) => x.enabled).length;
    on.textContent = count(n, 'program'); onNote.textContent = `${s.length - n} switched off`;
  }],
  store: ['Store', async (m) => {
    const box = h('input', { class: 'search', type: 'search', placeholder: 'Search every category', 'aria-label': 'Search every category' });
    const cats = await get('categories'), pick = h('select', { 'aria-label': 'Group' }), found = h('p', { class: 'found', role: 'status' });
    const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Categories' }, cats.map((c) => h('button', { 'data-cat': c.id, onclick: () => { box.value = ''; open(c.id); } }, c.name)));
    const grid = h('div', { class: 'grid' }), more = h('button', { class: 'btn alt more', hidden: true }, 'Show more'), retry = h('button', { class: 'btn alt', hidden: true, onclick: () => open(storeCat) }, 'Try again');
    m.append(head('Store', 'Everything in Resource OS, from official sources. It also works without internet, except Giveaways.', box), tabs, h('div', { class: 'bar2' }, found, pick), retry, grid, more);
    let shown = 24, list = [], ask = 0, offline = false;
    const live = (i) => !i.ends || Date.parse(i.ends) > Date.now();
    const card = (i) => {
      const pic = h('span', { class: 'pic', 'aria-hidden': 'true' }, i.name[0].toUpperCase());
      if (i.logo) { const v = icon('home'); v.setAttribute('class', 'mark'); v.firstChild.setAttribute('d', i.logo); pic.replaceChildren(v); }
      if (i.image) { const g = new Image(); g.alt = ''; g.onload = () => pic.replaceChildren(g); g.src = i.image; }
      return h('article', { class: 'app' }, h('div', { class: 'top' }, pic, h('div', {}, h('h3', { title: i.name }, i.name), h('p', {}, [i.ad && 'Sponsored', i.cat, i.by, i.version].filter(Boolean).join(' · ')))), h('p', { class: 'd' }, i.text), i.note && h('p', { class: 'note' }, i.note),
        h('button', { class: 'btn alt', 'aria-label': `${i.label}: ${i.name}`, onclick: () => window.ros.open(i.link) }, i.label));
    };
    const draw = () => {
      const hit = list.filter((i) => box.value.trim() || !pick.value || i.section === pick.value);
      grid.replaceChildren(...hit.slice(0, shown).map(card)); more.hidden = hit.length <= shown; retry.hidden = Boolean(list.length || box.value.trim());
      found.textContent = hit.length ? count(hit.length, box.value.trim() ? 'match' : 'item').replace('matchs', 'matches') : box.value.trim() ? 'Nothing matches that search.' : offline ? 'This list is not saved yet. Connect to the internet, then try again.' : 'The website did not send this list in time.';
    };
    // a list that did not come fresh from the website is asked for again next time
    const fetchCat = async (id) => { const r = await get('store', id); if (!r.fresh) delete once['store' + id]; return r; };
    const net = (r) => { $('#net').textContent = r.fresh ? 'Store list is up to date' : r.saved ? `${r.offline ? 'Offline' : 'Saved list'} from ${new Date(r.saved).toLocaleDateString()}` : r.offline ? 'Offline' : ''; };
    async function open(id) {
      const mine = ++ask; storeCat = id; shown = 24; found.textContent = 'Loading'; grid.replaceChildren(...Array.from({ length: 9 }, () => h('div', { class: 'skel', 'aria-hidden': 'true' }))); more.hidden = true; pick.hidden = true; retry.hidden = true;
      tabs.childNodes.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.cat === id)));
      const r = await fetchCat(id); if (mine !== ask) return;
      net(r); offline = r.offline; list = r.items.filter(live); if (id === 'software') list = [...list].sort((a, b) => b.windows - a.windows);
      pick.replaceChildren(h('option', { value: '' }, 'All groups'), ...r.sections.map((s) => h('option', { value: s.id }, s.title))); pick.hidden = r.sections.length < 2; draw();
    }
    async function search() {
      const q = box.value.trim().toLowerCase(); if (!q) return open(storeCat);
      const mine = ++ask; shown = 24; pick.hidden = true; retry.hidden = true; found.textContent = 'Searching'; tabs.childNodes.forEach((t) => t.setAttribute('aria-pressed', 'false'));
      const all = await Promise.all(cats.map((c) => fetchCat(c.id).then((r) => r.items.filter(live).map((i) => ({ ...i, cat: c.name }))))); if (mine !== ask) return;
      const rank = (i) => { const n = i.name.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3; };
      list = all.flat().filter((i) => `${i.name} ${i.by} ${i.text}`.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || b.windows - a.windows); draw();
    }
    let t; box.oninput = () => { clearTimeout(t); t = setTimeout(search, 250); };
    pick.onchange = () => { shown = 24; draw(); }; more.onclick = () => { shown += 24; draw(); };
    await open(storeCat);
  }],
  checkup: ['PC check-up', async (m) => {
    const save = h('button', { class: 'btn', disabled: true, onclick: async () => { const p = await window.ros.saveReport(); if (p) say('Report saved', p); } }, 'Save report'), wait = loader('Checking your PC');
    m.append(head('PC check-up', 'Why your PC may be slow, and whether it is healthy. Checking changes nothing.', save), wait);
    const r = await window.ros.checkup(), word = { look: 'Look at this', good: 'Good', unknown: 'Not known' }, n = r.findings.filter((f) => f.state === 'look').length;
    wait.remove(); save.disabled = false;
    m.append(h('div', { class: 'sec' }, h('h2', {}, n ? `${count(n, 'thing')} to look at` : 'No problems found')), h('div', { class: 'list' }, r.findings.map((f) => h('div', { class: 'row wrap' }, h('span', { class: 'state ' + f.state }, word[f.state]), h('div', { class: 't' }, h('h3', {}, f.title), h('p', {}, f.text)), f.go && h('button', { class: 'btn alt', 'aria-label': `Open ${PAGES[f.go][0]}`, onclick: () => show(f.go) }, 'Open')))));
    const top = (title, list, val, part) => list.length && [h('div', { class: 'sec' }, h('h2', {}, title)), h('div', { class: 'list' }, list.map((p) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, p.name)), meter(part(p)), h('div', { class: 'n', style: 'width:90px' }, val(p)))))];
    m.append(...[top('Using the most memory now', r.busy.memory, (p) => size(p.bytes), (p) => p.bytes / r.pc.memTotal), top('Using the processor now', r.busy.cpu, (p) => `${Math.round(p.cpu)}%`, (p) => p.cpu / 100)].filter(Boolean).flat());
  }],
  changes: ['What changed', async (m) => {
    const btn = h('button', { class: 'btn alt', disabled: true, onclick: async () => { btn.disabled = true; await window.ros.changesReset(); again('changes'); } }, 'Start fresh from now'), wait = loader('Comparing with last time');
    m.append(head('What changed', 'New programs and background tasks since last time. Unwanted software often adds itself here.', btn), wait);
    const r = await window.ros.changes(), when = new Date(r.since).toLocaleString(), KIND = { startup: 'Starts with Windows', app: 'Installed app', service: 'Background service', task: 'Scheduled task' };
    wait.remove(); btn.disabled = false;
    if (r.first) return void m.append(empty('Watching from now', `${r.count} programs and background tasks noted on this PC. Come back after installing something, and you will see exactly what it added.`));
    const exe = (d) => (/^"([^"]+\.\w{3,4})"/.exec(d || '') || /^([a-z]:\\.+?\.(?:exe|bat|cmd|vbs|js|ps1|lnk))(?=\s|$)/i.exec(d || '') || [])[1];
    const part = (title, list, text) => list.length && [h('div', { class: 'sec' }, h('h2', {}, `${title} (${list.length})`)), h('div', { class: 'list' }, list.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.detail }, text(x))), title !== 'Removed' && x.kind !== 'app' && exe(x.detail) && h('button', { class: 'btn alt', 'aria-label': `Check the file of ${x.name}`, onclick: () => { fileToCheck = exe(x.detail); show('file'); } }, 'Check file'))))];
    const what = (x) => [KIND[x.kind], x.detail].filter(Boolean).join(' · '), parts = [part('Added', r.added, what), part('Changed', r.changed, what), part('Updated', r.updated, (x) => `${x.was} to ${x.detail}`), part('Removed', r.gone, what)].filter(Boolean).flat();
    m.append(h('p', { class: 'found', style: 'margin-bottom:20px' }, `Compared with ${when}. An entry here is not bad by itself; look for names you do not know.`), ...(parts.length ? parts : [empty('Nothing changed', `${count(r.count, 'entry').replace('entrys', 'entries')} checked. No program or background task was added, changed or removed.`)]));
  }],
  file: ['Check a file', async (m) => {
    const out = h('div', { role: 'status' }), drop = h('div', { class: 'drop' }, h('h2', {}, 'Drop a file here'), h('p', {}, 'Or choose one. It is only read on this PC, never opened or uploaded.'), h('button', { class: 'btn', onclick: async () => { const p = await window.ros.pickFile(); if (p) run(p); } }, 'Choose a file'));
    m.append(head('Check a file', 'See who really made a download before you open it. This is not a virus scan.'), drop, out);
    const run = async (p) => {
      out.replaceChildren(loader('Checking the file')); const { done: r, error } = await window.ros.checkFile(p);
      if (error) return void out.replaceChildren(empty('This file was not checked', error));
      const cmp = h('input', { class: 'search', placeholder: 'Paste the official SHA-256', 'aria-label': 'Official SHA-256 to compare' }), ans = h('span', { class: 'off', role: 'status' });
      cmp.oninput = () => { const v = cmp.value.trim().toLowerCase(), ok = v === r.hash; ans.className = !v ? 'off' : ok ? 'on' : 'warnt'; ans.textContent = !v ? '' : ok ? 'Same: this is the official file' : /^[0-9a-f]{64}$/.test(v) ? 'Different: do not open it' : 'Not a full SHA-256 code'; };
      const line = (a, b) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, a)), h('span', { class: 'val', title: b }, b));
      out.replaceChildren(h('div', { class: 'verdict ' + r.state }, h('h2', {}, r.title), h('p', {}, r.text)), h('div', { class: 'list' }, line('File', r.name), line('Folder', r.folder), line('Size', size(r.bytes)), line('Downloaded from', r.from || (r.web ? 'The internet (site not noted)' : 'Not noted by Windows')), line('SHA-256', r.hash), h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, 'Compare')), ans, cmp)));
    };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) run(window.ros.pathOf(f)); };
    if (fileToCheck) { const p = fileToCheck; fileToCheck = null; await run(p); }
  }],
  access: ['Camera and mic', async (m) => {
    m.append(head('Camera, microphone and location', 'Which apps used them, and when. Windows keeps only the last time for each app.', h('button', { class: 'btn alt', onclick: () => show('access') }, 'Look again')));
    const all = await window.ros.access(), SET = { Camera: 'privacy-webcam', Microphone: 'privacy-microphone', Location: 'privacy-location' };
    for (const w of ['Camera', 'Microphone', 'Location']) {
      const list = all.filter((x) => x.what === w), live = list.filter((x) => x.live).length;
      m.append(h('div', { class: 'sec' }, h('h2', {}, live ? `${w}: in use now` : w), h('button', { class: 'btn alt', 'aria-label': `${w}: choose which apps may use it, in Windows Settings`, onclick: () => window.ros.settings(SET[w]) }, 'Choose who may')),
        list.length ? h('div', { class: 'list' }, list.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.path }, x.path || 'App from the Microsoft Store or Windows')), h('div', { class: 'n' }, h('span', { class: x.live ? 'warnt' : '' }, x.live ? 'In use now' : new Date(x.when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })), h('small', {}, x.live ? `since ${new Date(x.when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : x.minutes ? `for ${count(x.minutes, 'minute')}` : 'for less than a minute')), x.path && h('button', { class: 'btn alt', 'aria-label': `Check the file of ${x.name}`, onclick: () => { fileToCheck = x.path; show('file'); } }, 'Check file')))) : h('p', { class: 'found' }, 'Windows has no note of any app using it.'));
    }
  }],
  network: ['Internet use', async (m) => {
    const wait = loader('Looking at open connections'); m.append(head('Internet use', 'Programs with an open connection right now. Being here is normal; look for names you do not know.', h('button', { class: 'btn alt', onclick: () => show('network') }, 'Look again')), wait);
    const list = await window.ros.network(); wait.remove(); const odd = list.filter((x) => x.state === 'look' || x.state === 'bad').length;
    const say2 = (x) => ({ good: `Signed by ${x.by}`, look: 'Maker not confirmed', bad: 'Changed after it was signed', unknown: 'Protected, maker not shown' })[x.state];
    m.append(h('div', { class: 'sec' }, h('h2', {}, list.length ? `${count(list.length, 'program')} connected${odd ? `, ${odd} without a confirmed maker` : ''}` : 'Nothing is connected')), list.length ? h('div', { class: 'list' }, list.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: `${x.path}\n${x.to.join(', ')}` }, x.path || 'Windows does not show where this program is')), h('div', { class: 'n' }, h('span', { class: { good: 'on', look: 'warnt', bad: 'warnt' }[x.state] || 'off' }, say2(x)), h('small', { title: x.to.join(', ') }, count(x.count, 'connection'))), x.path && h('button', { class: 'btn alt', 'aria-label': `Check the file of ${x.name}`, onclick: () => { fileToCheck = x.path; show('file'); } }, 'Check file')))) : empty('No open connections', 'No program is talking to another computer at this moment.'),
      h('p', { class: 'net', style: 'padding:14px 0' }, 'Many good free programs are not signed, so “not confirmed” is not a sign of harm by itself.'));
  }],
  win11: ['Windows 11 check', async (m) => {
    const wait = loader('Checking this PC'); m.append(head('Windows 11 check', 'Microsoft’s minimum for Windows 11, compared with this PC. Checking changes nothing.'), wait);
    const r = await window.ros.win11(), word = { look: 'Not enough', good: 'Fits', unknown: 'Look it up' }; wait.remove();
    m.append(h('div', { class: 'verdict ' + (r.now || !r.no ? 'good' : 'care') }, h('h2', {}, r.title), h('p', {}, r.now ? 'The list below shows how it compares with the minimum.' : r.no ? 'Microsoft does not support Windows 11 on this PC as it is now. Windows 10 stopped getting free security updates in October 2025.' : 'Look up your processor model too. If it is on the list, Windows Update can offer Windows 11 for free.')),
      h('div', { class: 'list' }, r.list.map((f) => h('div', { class: 'row wrap' }, h('span', { class: 'state ' + f.state }, word[f.state]), h('div', { class: 't' }, h('h3', {}, f.title), h('p', {}, f.text)), f.link && h('button', { class: 'btn alt', 'aria-label': 'Open Microsoft’s list of processors', onclick: () => window.ros.link(f.link) }, 'Open the list')))));
  }],
  move: ['Move to a new PC', async (m) => {
    const box = h('div', {}), openBtn = h('button', { class: 'btn', onclick: () => openList() }, 'Open a list');
    m.append(head('Move to a new PC', 'Save the names of your programs here, then install them again on the other PC. Files, settings and passwords are not included.', openBtn), box);
    const chooser = (list, verb, text, run) => {
      const pick = new Map(), btn = h('button', { class: 'btn', onclick: () => run(chosen()) }, ''), chosen = () => [...pick].filter(([, c]) => c.checked).map(([id]) => id), total = () => { const n = chosen().length; btn.disabled = !n; btn.textContent = n ? `${verb} ${count(n, 'program')}` : 'Nothing chosen'; };
      const rows = list.map((x) => { const c = h('input', { type: 'checkbox', checked: !x.here, disabled: x.here, onchange: total }); if (!x.here) pick.set(x.id, c); return h('label', { class: 'row' }, c, h('div', { class: 't' }, h('h3', {}, x.name), h('p', {}, x.id)), x.here && h('span', { class: 'on' }, 'Already here')); }); total();
      return [h('div', { class: 'bar2' }, h('p', { class: 'found' }, text), btn), h('div', { class: 'list' }, rows)];
    };
    const mine = async () => {
      box.replaceChildren(loader('Looking at your programs. This can take a minute.')); const r = await get('programs');
      if (r.missing || r.failed) { delete once.programs; return void box.replaceChildren(empty(r.missing ? 'Windows’ updater is not on this PC' : 'The list did not load', r.missing ? 'Install “App Installer” from the Microsoft Store, then open this page again.' : 'Check your internet connection and open this page again.')); }
      if (!r.items.length) return void box.replaceChildren(empty('No programs to take along', 'None of the programs on this PC can be installed again by Windows’ own updater, winget.'));
      box.replaceChildren(...chooser(r.items, 'Save', `${count(r.items.length, 'program')} on this PC can be installed again by Windows’ own updater, winget. Others need their own website.`, async (ids) => { const s = await window.ros.saveKit(ids); if (s) say('List saved', `${count(s.count, 'program')} in ${s.file}. Copy this file to the new PC, open Resource OS there and select Open a list.`); }));
    };
    const openList = async () => {
      const r = await window.ros.openKit(); if (!r) return; if (r.error) return void say('This list was not opened', r.error); if (r.missing) return void say('Windows’ updater is not on this PC', 'Install “App Installer” from the Microsoft Store, then try again.');
      const left = r.items.filter((x) => !x.here).length;
      box.replaceChildren(...chooser(r.items, 'Install', `${count(r.items.length, 'program')} in this list, ${left} not on this PC yet.`, async (ids) => {
        if (!(await say(`Install ${count(ids.length, 'program')}?`, 'Each one comes from its maker through winget, Windows’ own updater. By installing you accept their licence terms. Windows may ask for permission.', 'Install'))) return;
        const j = job('Installing your programs', () => window.ros.stop()), off = window.ros.on('progress', (d) => { if (d.steps) j.at(d.part, d.name, `Program ${d.step} of ${d.steps}`); }); openBtn.hidden = true; box.replaceChildren(j); j.at(0, 'Getting ready', '');
        const d = await act(openBtn, 'Installing', () => window.ros.install(ids), ['programs', 'apps', 'updates', 'pc', 'timeline']); off(); if (!d) return void again('move');
        j.done(`${count(d.done.length, 'program')} installed`, `${d.stopped ? 'You stopped it early. ' : ''}${d.failed.length ? `Not installed: ${d.failed.join(', ')}. Try these from their own websites.` : 'Everything you chose is ready to use.'}`, h('button', { class: 'btn', onclick: () => show('home') }, 'Back to Home'));
      }));
    };
    await mine();
  }],
  clean: ['Clean up', async (m) => {
    const btn = h('button', { class: 'btn', disabled: true, onclick: () => cleanNow() }, 'Checking');
    m.append(head('Clean up', 'Nothing is removed until you choose it. Personal files are never included.', btn));
    const list = await get('junk'), have = {}, pick = {};
    const box = h('div', {});
    const cleanNow = async () => {
      const chosen = list.filter((g) => pick[g.id].checked);
      if (!(await say('Clean these files?', `${chosen.map((g) => g.name).join(', ')}. This cannot be undone.`, 'Clean'))) return;
      const j = job('Cleaning your PC', () => window.ros.stop()), off = window.ros.on('progress', (d) => { if (d.steps) j.at(d.part, `${d.name} (${d.step} of ${d.steps})`, `${size(d.bytes)} removed, ${count(d.files, 'file')}`); });
      btn.hidden = true; box.replaceChildren(j); j.at(0, 'Getting ready', '');
      const r = await act(btn, 'Cleaning', () => window.ros.clean(chosen.map((g) => g.id)), ['junk', 'pc', 'timeline']); off();
      if (!r) return void again('clean');
      j.done(r.files ? `${size(r.bytes)} removed` : 'Nothing was removed', `${r.stopped ? 'You stopped it early. ' : ''}${count(r.files, 'file')} removed. ${r.left ? count(r.left, 'item') + ' left in place because they are in use, protected or links. ' : ''}Free space went from ${size(r.before)} to ${size(r.after)}.`,
        h('button', { class: 'btn', onclick: () => show('home') }, 'Back to Home'), h('button', { class: 'btn alt', onclick: () => show('clean') }, 'Look again'));
    };
    const total = () => { const b = list.reduce((a, g) => a + (pick[g.id].checked ? have[g.id]?.bytes || 0 : 0), 0); btn.disabled = !b; btn.textContent = b ? `Clean ${size(b)}` : 'Nothing chosen'; };
    m.append(box); box.append(h('div', { class: 'list' }, list.map((g) => {
      const n = h('div', { class: 'n' }, 'Checking'); pick[g.id] = h('input', { type: 'checkbox', checked: g.safe, onchange: total });
      get('junkSize', g.id).then((r) => { have[g.id] = r; n.replaceChildren(sized(r), h('small', {}, count(r.files, 'file'))); if (!r.files) { pick[g.id].checked = false; pick[g.id].disabled = true; } total(); }, () => { n.textContent = 'Could not check'; pick[g.id].checked = false; pick[g.id].disabled = true; total(); });
      return h('label', { class: 'row' }, pick[g.id], h('div', { class: 't' }, h('h3', {}, g.name), h('p', { title: g.why }, g.why)), n);
    })));
  }],
  startup: ['Startup', async (m) => {
    m.append(head('Startup', 'These programs open by themselves when you sign in. Switching one off does not remove it.'));
    const s = [...await get('startup')].sort((a, b) => b.enabled - a.enabled || a.name.localeCompare(b.name));
    m.append(s.length ? h('div', { class: 'list' }, s.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.command }, x.command)), h('span', { class: x.enabled ? 'on' : 'off' }, x.enabled ? 'On' : 'Off'), h('button', { class: 'btn alt', 'aria-label': x.who === 'you' ? `Switch ${x.enabled ? 'off' : 'on'} ${x.name}` : `Open Windows Settings to change ${x.name}`, onclick: async (e) => { if (x.who !== 'you') return void window.ros.settings('startupapps'); if (await act(e.target, 'Changing', () => window.ros.setStartup(x.id, !x.enabled), ['startup', 'timeline'])) again('startup'); } }, x.who !== 'you' ? 'Open Settings' : x.enabled ? 'Switch off' : 'Switch on')))) : empty('Nothing starts by itself', 'No program opens on its own when you sign in.'));
  }],
  apps: ['Installed apps', async (m) => {
    const box = h('input', { class: 'search', type: 'search', placeholder: 'Search installed apps', 'aria-label': 'Search installed apps' }), list = h('div', { class: 'list' });
    m.append(head('Installed apps', 'Largest first. Sizes come from each program and are missing for some.', box));
    const all = [...await get('apps')].sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
    const draw = () => { const q = box.value.trim().toLowerCase(), hit = all.filter((a) => `${a.name} ${a.by}`.toLowerCase().includes(q)); list.replaceChildren(...(hit.length ? hit.map((a) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, a.name), h('p', {}, [a.by, a.version].filter(Boolean).join(' · ') || 'Maker not given')), h('div', { class: 'n' }, a.bytes ? size(a.bytes) : ''), KEEP.test(a.name) ? h('span', { class: 'off' }, 'Part of Windows') : h('button', { class: 'btn alt', 'aria-label': `Uninstall ${a.name}`, onclick: async (e) => { if (!(await say(`Uninstall ${a.name}?`, 'The app’s own uninstaller will open. This cannot be undone here, but you can install the app again.', 'Uninstall'))) return; const r = await act(e.target, 'Uninstalling', () => window.ros.uninstall(a.id), ['apps', 'pc', 'timeline']); if (r) { if (!r.gone) await say('Still installed', `${a.name} is still on this PC. Its uninstaller may still be open, or it was cancelled.`); again('apps'); } } }, 'Uninstall'))) : [h('div', { class: 'row' }, 'No app matches that search.')])); };
    box.oninput = draw; draw(); m.append(list);
  }],
  windows: ['Windows apps', async (m) => {
    m.append(head('Windows apps', 'Extra apps that came with Windows and are safe to remove. Each one can be put back.'));
    const list = await get('builtin');
    const remove = (a) => async (e) => {
      if (!(await say(`Remove ${a.name}?`, 'It is removed only for you, not for other people on this PC. Its settings and anything saved only inside the app are deleted. You can get the app back from the Undo timeline, but not that data.', 'Remove'))) return;
      if (await act(e.target, 'Removing', () => window.ros.removeBuiltin(a.id), ['builtin', 'pc', 'timeline'])) again('windows');
    };
    m.append(list.length ? h('div', { class: 'list' }, list.map((a) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, a.name), h('p', { title: a.what }, a.what)), h('button', { class: 'btn alt', 'aria-label': `Remove ${a.name}`, onclick: remove(a) }, 'Remove'))))
      : empty('Nothing to remove', 'None of the extra Windows apps are installed for you.'));
    m.append(h('p', { class: 'net', style: 'padding:14px 0' }, 'Apps that Windows needs, such as security, the Store and Photos, are never shown here.'));
  }],
  files: ['Large files', async (m) => {
    const chosen = new Map(), out = h('div', { role: 'status' }), btn = h('button', { class: 'btn', disabled: true, onclick: () => go() }, 'Nothing chosen');
    m.append(head('Large and duplicate files', 'In your Desktop, Documents, Downloads, Music, Pictures and Videos. What you choose goes to the Recycle Bin.', btn), out);
    const total = () => { const b = [...chosen.values()].reduce((a, n) => a + n, 0); btn.disabled = !chosen.size; btn.textContent = chosen.size ? `Move ${size(b)} to the bin` : 'Nothing chosen'; };
    const load = async (fresh) => {
      chosen.clear(); total(); const j = job('Looking through your files'), off = window.ros.on('progress', (d) => { if (!d.steps) j.at(d.part, d.part == null ? 'Finding files of 1 MB or more. This can take a minute and a half.' : 'Comparing files of the same size', `${count(d.files, 'file')} found`); });
      out.replaceChildren(j); j.at(null, 'Finding files of 1 MB or more. This can take a minute and a half.');
      const r = await window.ros.findFiles(fresh).finally(off), boxes = [];
      const file = (f, group) => {
        const c = h('input', { type: 'checkbox', 'aria-label': `Choose ${f.name}`, onchange: () => {
          if (c.checked && group && group.every((g) => g.path === f.path || chosen.has(g.path))) { c.checked = false; return void say('Keep one copy', 'Every copy of this file would be gone, so the last one cannot be chosen.'); }
          boxes.filter((b) => b.path === f.path).forEach((b) => { b.c.checked = c.checked; }); if (c.checked) chosen.set(f.path, f.bytes); else chosen.delete(f.path); total();
        } }); boxes.push({ path: f.path, c });
        return h('div', { class: 'row' }, c, h('div', { class: 't' }, h('h3', { title: f.name }, f.name), h('p', { title: f.folder }, `${f.folder} · ${new Date(f.time).toLocaleDateString()}`)), h('div', { class: 'n' }, size(f.bytes)), h('button', { class: 'btn alt', 'aria-label': `Show ${f.name} in its folder`, onclick: () => window.ros.showFile(f.path) }, 'Show'));
      };
      const waste = r.groups.reduce((a, g) => a + g[0].bytes * (g.length - 1), 0);
      const extra = h('button', { class: 'btn alt', onclick: () => { r.groups.forEach((g) => g.slice(1).forEach((f) => { chosen.set(f.path, f.bytes); boxes.filter((b) => b.path === f.path).forEach((b) => { b.c.checked = true; }); })); total(); } }, 'Choose the newer copies');
      out.replaceChildren(h('div', { class: 'bar2' }, h('p', { class: 'found' }, `${count(r.count, 'file')} of 1 MB or more checked.${r.complete ? '' : ' There were too many to finish in time, so this list is not complete.'}`), h('button', { class: 'btn alt', onclick: () => load(true) }, 'Search again')),
        h('div', { class: 'sec' }, h('h2', {}, r.groups.length ? `Exact copies: ${size(waste)} could be freed` : 'No exact copies'), r.groups.length > 0 && extra),
        r.groups.length ? h('div', { class: 'list dup' }, r.groups.map((g) => h('div', { class: 'grp' }, g.map((f) => file(f, g))))) : h('p', { class: 'found' }, 'No file of 1 MB or more is stored twice.'),
        h('div', { class: 'sec', style: 'margin-top:32px' }, h('h2', {}, 'Files over 100 MB')), r.big.length ? h('div', { class: 'list' }, r.big.map((f) => file(f, r.groups.find((g) => g.some((x) => x.path === f.path))))) : h('p', { class: 'found' }, 'There are none.'));
    };
    const go = async () => {
      if (!(await say(`Move ${count(chosen.size, 'file')} to the Recycle Bin?`, 'You can put them back from the Recycle Bin until you empty it. The space is free once the bin is empty.', 'Move'))) return;
      const many = chosen.size, off = window.ros.on('progress', (d) => { if (btn.disabled) btn.textContent = `Moving ${d.files} of ${many}`; }), r = await act(btn, 'Moving', () => window.ros.trash([...chosen.keys()]), ['junk', 'pc', 'timeline', 'space']); off();
      if (r) { await say(`${count(r.files, 'file')} moved`, `${size(r.bytes)} is now in the Recycle Bin.${r.left ? ` ${count(r.left, 'file')} stayed because it changed or is in use.` : ''}`); if (here === 'files') load(false); } else total();
    };
    await load(false);
  }],
  updates: ['Update apps', async (m) => {
    const out = h('div', { role: 'status' }, loader('Looking for newer versions. This can take a minute.'));
    m.append(head('Update apps', 'Newer versions of your programs, from each maker through Windows’ own updater, winget.'), out);
    const r = await get('updates');
    if (r.missing || r.failed) { delete once.updates; return void out.replaceChildren(empty(r.missing ? 'Windows’ updater is not on this PC' : 'The list did not load', r.missing ? 'Install “App Installer” from the Microsoft Store, then open this page again.' : 'Check your internet connection and open this page again.')); }
    const run = (a) => async (e) => {
      if (!(await say(`Update ${a.name}?`, `From ${a.version} to ${a.next}. Close the program first. By updating you accept its maker’s licence terms. Windows may ask for permission.`, 'Update'))) return;
      if (await act(e.target, 'Updating', () => window.ros.update(a.id), ['updates', 'apps', 'timeline'])) again('updates');
    };
    out.replaceChildren(r.items.length ? h('div', { class: 'list' }, r.items.map((a) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, a.name), h('p', {}, `${a.version} to ${a.next}`)), h('button', { class: 'btn alt', 'aria-label': `Update ${a.name}`, onclick: run(a) }, 'Update')))) : empty('Everything is up to date', 'No newer version was found for the programs Windows can update.'));
  }],
  privacy: ['Ads and privacy', async (m) => {
    const all = h('button', { class: 'btn', disabled: true }, 'Switch all off'); m.append(head('Ads and privacy', 'Windows’ own suggestions, ads and tracking. Every switch can be put back.', all));
    const list = await get('privacy'), on = list.filter((s) => s.on);
    const set = async (btn, ids, off) => { const r = await act(btn, 'Changing', () => window.ros.setPrivacy(ids, off), ['privacy', 'timeline']); if (!r) return; if (r.failed.length) await say('Some stayed the same', `Windows did not allow: ${r.failed.join(', ')}.`); again('privacy'); };
    all.disabled = !on.length; all.onclick = async () => { if (await say(`Switch ${count(on.length, 'setting')} off?`, 'You can put them all back from the Undo timeline. Some change after you sign in again.', 'Switch off')) set(all, on.map((s) => s.id), true); };
    m.append(h('div', { class: 'list' }, list.map((s) => h('div', { class: 'row wrap' }, h('div', { class: 't' }, h('h3', {}, s.name), h('p', {}, s.text)), h('span', { class: s.on ? 'warnt' : 'on' }, s.on ? 'On' : 'Off'), h('button', { class: 'btn alt', 'aria-label': `Switch ${s.on ? 'off' : 'on'}: ${s.name}`, onclick: (e) => set(e.target, [s.id], s.on) }, s.on ? 'Switch off' : 'Switch on')))),
      h('p', { class: 'net', style: 'padding:14px 0' }, 'Security, updates and Windows Defender are never touched here.'));
  }],
  space: ['Disk space', async (m) => {
    m.append(head('Disk space', 'The largest folders in your user folder. Only sizes are read, never what is inside a file.'));
    const names = await get('space'), done = [], list = h('div', { class: 'list' }), note = h('p', { class: 'net', role: 'status', style: 'padding:14px 0' }, 'Checking your folders'); m.append(list, note);
    const draw = () => { done.sort((a, b) => b.bytes - a.bytes); const top = done[0]?.bytes || 1; list.replaceChildren(...done.slice(0, 15).map((f) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, f.name), h('p', {}, count(f.files, 'file'))), meter(f.bytes / top), h('div', { class: 'n', style: 'width:140px' }, sized(f))))); };
    await Promise.all(names.map((n) => get('spaceSize', n).then((r) => { if (r.files) { done.push({ name: n, ...r }); draw(); } }, () => {})));
    note.textContent = done.some((f) => !f.complete) ? '“More than” means the folder is very large, so counting stopped after 20 seconds.' : '';
  }],
  time: ['Undo timeline', async (m) => {
    m.append(head('Undo timeline', 'Every change this app makes is listed here. Changes that can be put back have an Undo button.'));
    const list = await get('timeline');
    const detail = (e) => [new Date(e.when).toLocaleString(), e.kind === 'clean' && `${size(e.bytes)} removed, free space ${size(e.before)} to ${size(e.after)}`, e.kind === 'trash' && `${size(e.bytes)}, can be put back from the Recycle Bin`, !e.undo && e.kind !== 'trash' && 'Cannot be undone here'].filter(Boolean).join(' · ');
    if (list.length) return void m.append(h('div', { class: 'list' }, list.map((e) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, e.title), h('p', {}, detail(e))),
      e.undone ? h('span', { class: 'off' }, 'Undone') : e.undo && h('button', { class: 'btn alt', 'aria-label': `Undo: ${e.title}`, onclick: async (ev) => { const r = await act(ev.target, 'Undoing', () => window.ros.undo(e.id), ['startup', 'builtin', 'privacy', 'timeline']); if (r?.store) await say('Install it from the Microsoft Store', `Windows kept no copy of ${r.name}, so its free Store page was opened. After you install it there, press Undo again to mark this as done.`); if (r) again('time'); } }, 'Undo')))));
    m.append(empty('No changes yet', 'When you switch something off or remove it, you will see what changed, when, and whether it can be undone.'));
  }],
  about: ['About and updates', async (m) => {
    const a = await window.ros.about(), box = h('div', {}), link = (t, d, k, b) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, t), h('p', {}, d)), h('button', { class: 'btn alt', 'aria-label': `${b}: ${t}`, onclick: () => window.ros.link(k) }, b));
    m.append(head('About and updates', `Resource OS ${a.version} for Windows 10 and 11. Free, and no account is needed. Sponsored entries in the Store are always labelled.`), box);
    const card = (title, text, ...b) => h('section', { class: 'hero small' }, h('img', { src: 'icon.svg', alt: '', width: 72, height: 72 }), h('div', { class: 'body' }, h('h2', {}, title), h('p', { role: 'status' }, text), h('div', { class: 'acts' }, b)));
    const look = h('button', { class: 'btn alt', onclick: async () => { look.disabled = true; look.textContent = 'Looking'; const n = await window.ros.newVersion(); draw(n.version, n); } }, 'Look for updates');
    const draw = (v, n) => { look.disabled = false; look.textContent = 'Look for updates'; box.replaceChildren(v ? card(`Version ${v} is ready`, 'It is downloaded from our official GitHub page and checked before it opens. Your settings and history stay.', h('button', { class: 'btn', onclick: () => update(v) }, 'Update now'), h('button', { class: 'btn alt', onclick: () => window.ros.link('page') }, 'See the website')) : card(`Resource OS ${a.version}`, n?.failed ? 'The website could not be reached. Check your internet connection and try again.' : n ? 'This is the newest version.' : 'The app looks for a newer version by itself and tells you with a Windows notification.', look)); };
    const update = async (v) => {
      const j = job(`Downloading version ${v}`), off = window.ros.on('progress', (d) => { if (!d.steps) j.at(d.part || null, 'From the official GitHub page', d.total ? `${size(d.bytes)} of ${size(d.total)}` : size(d.bytes)); }); box.replaceChildren(j); j.at(null, 'Starting the download');
      const r = await window.ros.getNew().catch(() => ({ error: 'It did not work. Please try again.' })); off();
      if (r.error) { await say('The update was not installed', r.error); return draw(v); }
      j.done('The installer is open', 'The file was checked and is the official one. Follow its steps; this window closes by itself.');
    };
    draw(a.news);
    m.append(h('div', { class: 'sec', style: 'margin-top:32px' }, h('h2', {}, 'Good to know')), h('div', { class: 'list' },
      h('div', { class: 'row wrap' }, h('div', { class: 't' }, h('h3', {}, 'Your privacy'), h('p', {}, 'No files, names or details of your PC are sent, and nothing is tracked. The app gets its lists from our website, Store pictures from the sites that own them, and updates from GitHub and Windows’ own updater.'))),
      link('Source code', 'See exactly how the app works, on GitHub.', 'code', 'Open'), link('Report a problem', 'Tell us what went wrong or what you would like.', 'problem', 'Open'), link('Website', 'ftfxtechsolutions.com/resource-os', 'page', 'Open')));
  }],
};
const NAV = [['', ['home', 'store']], ['Check', ['checkup', 'changes', 'file', 'access', 'network']], ['Tidy up', ['clean', 'files', 'updates', 'startup', 'privacy', 'apps', 'windows', 'space']], ['More', ['move', 'win11', 'time', 'about']]];
const NAVICON = { access: 'camera', network: 'online', move: 'move', win11: 'fit', checkup: 'checkup', changes: 'changes', file: 'file', home: 'home', store: 'store', clean: 'clean', startup: 'start', apps: 'apps', windows: 'windows', space: 'space', time: 'time', files: 'files', updates: 'updates', privacy: 'privacy', about: 'about' };
let turn = 0, here = '', storeCat = 'software', fileToCheck = null;
// After a change: show the page afresh, but only if the person is still on it
const again = (id) => { if (here === id) show(id); };
async function show(id) {
  here = id; const mine = ++turn, m = $('#main'), page = h('div', { 'data-page': id });
  document.querySelectorAll('#nav button').forEach((b) => (b.dataset.id === id ? (b.setAttribute('aria-current', 'page'), b.scrollIntoView({ block: 'nearest' })) : b.removeAttribute('aria-current')));
  m.replaceChildren(page); m.scrollTop = 0;
  try { await PAGES[id][1](page); page.dataset.ready = '1'; } catch { if (mine === turn) page.append(empty('This check did not work', 'Open the page again to retry. Nothing on this PC was changed.')); page.dataset.ready = 'error'; }
}
$('#nav').append(...NAV.flatMap(([title, ids]) => [title && h('p', { class: 'navt' }, title), ...ids.map((id) => h('button', { 'data-id': id, onclick: () => show(id) }, icon(NAVICON[id]), PAGES[id][0]))]).filter(Boolean));
show('home');
// Find a tool: Ctrl+K from anywhere, then type what you want in your own words
const WORDS = { home: 'start overview', store: 'download free software apps games', checkup: 'slow health test antivirus battery report', changes: 'new programs malware added removed', file: 'virus signature sha256 download genuine safe', access: 'camera microphone webcam location privacy spy', network: 'internet connections online wifi data', clean: 'temporary junk cache recycle bin free space', files: 'duplicates big large copies', updates: 'upgrade newer version winget', startup: 'boot faster autostart sign in', privacy: 'ads tracking telemetry suggestions', apps: 'uninstall remove program', windows: 'bloatware built-in remove', space: 'disk folder size full', move: 'backup transfer reinstall list new computer', win11: 'windows 11 upgrade tpm secure boot', time: 'undo history restore put back', about: 'version help update website github' };
const J = $('#jump'), JQ = $('#jump-q'), JL = $('#jump-l'); let at = 0, hits = [];
function jumpDraw() {
  const q = JQ.value.trim().toLowerCase().split(/\s+/).filter(Boolean), score = (id) => { const n = PAGES[id][0].toLowerCase(), t = n + ' ' + WORDS[id]; return q.every((w) => t.includes(w)) ? (n.startsWith(q[0] || '') ? 0 : n.includes(q[0] || '') ? 1 : 2) : 9; };
  hits = NAV.flatMap(([, ids]) => ids).filter((id) => score(id) < 9).sort((a, b) => score(a) - score(b)); at = Math.min(at, Math.max(0, hits.length - 1));
  JL.replaceChildren(...(hits.length ? hits.map((id, i) => h('div', { id: 'jump-' + id, role: 'option', 'aria-selected': String(i === at), class: 'opt', onclick: () => jumpTo(id) }, icon(NAVICON[id]), PAGES[id][0])) : [h('p', { class: 'found', role: 'status' }, 'No tool matches that. Try another word.')]));
  if (hits.length) { JQ.setAttribute('aria-activedescendant', 'jump-' + hits[at]); JL.children[at].scrollIntoView({ block: 'nearest' }); } else JQ.removeAttribute('aria-activedescendant');
}
const jumpTo = (id) => { J.close(); if (id) show(id); }, jump = () => { if (document.querySelector('dialog[open]')) return; JQ.value = ''; at = 0; J.showModal(); jumpDraw(); JQ.focus(); };
JQ.oninput = () => { at = 0; jumpDraw(); };
JQ.onkeydown = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && hits.length) { e.preventDefault(); at = (at + d + hits.length) % hits.length; jumpDraw(); } else if (e.key === 'Enter') { e.preventDefault(); if (hits.length) jumpTo(hits[at]); } };
J.onclick = (e) => { if (e.target === J) J.close(); };
$('#find').prepend(icon('search')); $('#find').onclick = jump;
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); jump(); } });
// A newer version: a button stays in the menu, and Windows shows a notification once
const fresh = (v) => { document.querySelector('.side .new')?.remove(); if (v) $('#net').before(h('button', { class: 'new', onclick: () => show('about') }, icon('updates'), `Update to ${v}`)); };
window.ros.on('newVersion', fresh); window.ros.on('goto', (id) => { if (id === 'about') show(id); });
window.ros.about().then((a) => fresh(a.news), () => {});
