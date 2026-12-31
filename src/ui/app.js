'use strict';
const $ = (s) => document.querySelector(s);
// Everything from outside goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'aria-label' || k === 'placeholder') e.setAttribute(k, T(v)); else if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'style') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((k) => k != null && k !== false).map((k) => (typeof k === 'string' || k.t ? T(k) : k))); return e;
}
const ICON = {
  folder: 'M3 6h6l2 2h10v11H3z', prompt: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3M18.500 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM5 4l.6 1.400 1.400.6-1.400.6L5 8l-.6-1.400L3 6l1.400-.6z', battery: 'M3 8h15v8H3zM18 11h3v2h-3M6 11v2M9 11v2M12 11v2', driver: 'M12 3v6M8 9h8v5a4 4 0 0 1-8 0zM12 18v3M9 5V3M15 5V3', score: 'M5 20V10M12 20V4M19 20v-7M3 20h18', watch: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6', game: 'M7 8h10a5 5 0 0 1 4.500 7c-1 2.500-3 2.500-4.500 1l-1-1H8l-1 1c-1.500 1.500-3.500 1.500-4.500-1A5 5 0 0 1 7 8zM8 10.500v3M6.500 12h3M15.500 11v.01M17.500 13v.01', wifi: 'M3 9a13 13 0 0 1 18 0M6 12.500a8.500 8.500 0 0 1 12 0M9 16a4 4 0 0 1 6 0M12 19v.01', pcinfo: 'M4 5h16v11H4zM9 20h6M12 16v4M8 9h8M8 12h5',
  debloat: 'M4 20l9-9M13 11l3 3M11 13l3 3M14 4l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1zM20 11l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z', live: 'M3 17l4-6 4 4 4-9 3 6h3M3 21h18',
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
  e.at = (part, text, nums) => { r.set(part); r.say(part == null ? '' : `${Math.floor(part * 100)}%`); bar.hidden = part == null; bar.firstChild.style.width = `${(part || 0) * 100}%`; if (part != null) bar.setAttribute('aria-valuenow', String(Math.floor(part * 100))); if (text != null) p.textContent = T(text); if (nums != null) n.textContent = T(nums); };
  e.done = (head, text, ...buttons) => { e.classList.add('done'); r.set(1); r.say(icon('tick'), ''); bar.hidden = true; t.textContent = T(head); p.textContent = T(text); n.textContent = ''; acts.replaceChildren(...buttons.filter(Boolean)); e.setAttribute('role', 'status'); };
  return e;
}
const loader = (text) => h('div', { class: 'loader', role: 'status' }, (() => { const r = ring(); r.set(null); return r; })(), h('p', {}, text));
const size = (b) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return `${b >= 100 || i < 2 ? Math.round(b) : b.toFixed(1)} ${u[i]}`; };
const sized = (r) => (r.complete ? '' : 'More than ') + size(r.bytes);
const count = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
// Shows a message, or a question when `yes` is given. Closing it any other way counts as no.
function say(title, text, yes) {
  const d = $('#dlg'), [ok, no] = d.querySelectorAll('button');
  d.querySelector('h2').textContent = T(title); d.querySelector('p').textContent = T(text); ok.textContent = T(yes || 'OK'); no.textContent = T('Cancel'); no.hidden = !yes; d.returnValue = 'no';
  ok.onclick = () => d.close('yes'); no.onclick = () => d.close('no'); d.showModal(); (yes ? no : ok).focus();
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue === 'yes'), { once: true }));
}
// Runs one change: the button waits, old check results are forgotten, and a problem is shown in words
async function act(btn, busy, run, forget) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = T(busy);
  const r = await run().catch(() => ({ error: 'It did not work. Please try again.' }));
  for (const k in once) if (forget.some((f) => k.startsWith(f))) delete once[k];
  btn.disabled = false; btn.textContent = was;
  if (r.error) { await say('This was not finished', r.error); return null; }
  return r.done;
}
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// A number that counts up to its real value
function roll(el, to, say2 = String) { if (calm()) { el.textContent = say2(to); return; } const t0 = performance.now(), f = (t) => { const p = Math.min(1, (t - t0) / 700); el.textContent = say2(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1 && el.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); }
// A short, quiet sparkle around the ring when a big job is finished
function burst(el) { if (calm()) return; for (let i = 0; i < 14; i++) { const d = h('i', { class: 'spark s' + (i % 4), 'aria-hidden': 'true' }), a = i / 14 * 2 * Math.PI, r = 92 + (i % 3) * 14; el.append(d); d.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(1)`, opacity: 0 }], { duration: 900 + (i % 4) * 90, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => d.remove(); } }
const fromStore = (r) => say('Install it from the Microsoft Store', `Windows kept no copy of ${r.name}, so its free Store page was opened. After you install it there, press Undo again${r.left > 1 ? ` for the next one (${r.left - 1} more)` : ' to mark this as done'}.`);
const head = (title, text, extra) => h('div', { class: 'head' }, h('div', {}, h('h1', {}, title), h('p', {}, text)), extra);
const empty = (title, text) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text));
const meter = (part, warn) => h('div', { class: 'meter' + (warn ? ' warn' : '') }, h('i', { style: `width:${Math.min(100, Math.max(1, part * 100))}%` }));
// Windows and other programs need these, so there is no Uninstall button for them
// One answer of the diagnosis: what, how we know, and the button that fixes it
const AREA = [['speed', 'Speed'], ['memory', 'Memory'], ['battery', 'Battery'], ['drives', 'Drives'], ['drivers', 'Drivers'], ['internet', 'Internet and Wi-Fi'], ['crashes', 'Crashes'], ['safety', 'Safety']];
const FIXES = { dns: 'Clear saved addresses', chkdsk: 'Check the drive', repair: 'Repair Windows files', memtest: 'Test the memory', restartdevice: 'Restart the device', enabledevice: 'Switch on' };
const LONG = { chkdsk: 'This takes a few minutes. You can go on working.', repair: 'This takes 5 to 30 minutes. You can go on working.', restartdevice: 'The device stops for a moment. If it is the network, the internet is gone for a few seconds.', memtest: 'Windows restarts to test the memory. Save your work first. Windows asks before it starts.' };
async function fixIt(id, kind, btn, after) {
  if (LONG[kind] && !(await say(FIXES[kind], LONG[kind], 'Go on'))) return; const d = await act(btn, 'Working', () => window.ros.fix(id), ['driver', 'timeline']);
  if (!d || d.opened) return; await say(d.restart ? 'Restart the PC to finish' : 'Done', d.text); after?.();
}
function finding(f, after) {
  const word = f.state === 'look' ? (f.level > 1 ? 'Act now' : 'Look at this') : { tip: 'Could be better', good: 'Good', unknown: 'Not known' }[f.state], b = [];
  if (f.fix) b.push(h('button', { class: 'btn' + (f.state === 'look' ? '' : ' alt'), 'data-fix': f.fix, onclick: (e) => fixIt(f.id, f.fix, e.currentTarget, after) }, FIXES[f.fix] || (f.fix === 'scanner' ? 'Get Microsoft’s scanner' : 'Open Windows Settings')));
  if (f.go && f.go !== here) b.push(h('button', { class: 'btn alt', 'aria-label': T('Open') + ': ' + T(PAGES[f.go][0]), onclick: () => show(f.go) }, 'Open'));
  return h('div', { class: 'row wrap', 'data-area': f.area }, h('span', { class: 'state ' + (f.level > 1 ? 'now' : f.state) }, word), h('div', { class: 't' }, h('h3', {}, f.title), h('p', {}, f.text)), b.length > 0 && h('div', { class: 'acts' }, b));
}
// The same diagnosis for one part of the PC, at the top of its page
function diag(m, area, spare) {
  const box = h('div', { class: 'list' }, h('div', { class: 'row wait' }, (() => { const r = ring(); r.set(null); return r; })(), 'Looking for problems')), all = h('section', { class: 'diag', 'data-diag': area, role: 'status' }, h('div', { class: 'sec' }, h('h2', {}, 'Diagnosis'), h('button', { class: 'btn alt', onclick: () => go() }, 'Look again')), box); let n = 0;
  const go = async () => { const mine = ++n; all.dataset.state = 'busy'; const r = await window.ros.diagnose(area).catch(() => null); if (mine !== n || !m.isConnected) return; const l = r?.findings.filter((f) => !spare?.(f)) || []; box.replaceChildren(...(l.length ? l.map((f) => finding(f, go)) : [h('div', { class: 'row' }, r && !r.failed.length ? 'Nothing to report here.' : 'Windows did not answer. Try again in a moment.')])); all.dataset.state = 'done'; };
  go(); return all;
}
// One choice that stays on, with its switch
function prefLine(p, id, t, d, after) { const b = h('input', { type: 'checkbox', role: 'switch', class: 'sw', checked: p[id], onchange: async () => { b.disabled = true; const r = await window.ros.setPref(id, b.checked).catch(() => ({ error: 'It did not work. Please try again.' })); b.disabled = false; if (r.error) { b.checked = !b.checked; return void say('This was not finished', r.error); } b.checked = r[id]; after?.(); } }); b.dataset.pref = id; return h('label', { class: 'row wrap' }, h('div', { class: 't' }, h('h3', {}, t), h('p', {}, d)), b); }
const KEEP = /^Microsoft Edge( WebView2 Runtime| Update)?$/;
const once = {}; // a check runs once per visit to the app, not on every click
const get = (k, ...a) => (once[k + a] ??= window.ros[k](...a).catch((e) => { delete once[k + a]; throw e; }));

const KINDS2 = { Videos: /\.(mp4|mkv|mov|avi|wmv|webm|m4v|mpg|ts)$/i, Installers: /\.(exe|msi|msix|iso|img|appx|msixbundle|apk)$/i, Archives: /\.(zip|rar|7z|tar|gz|bz2|xz|cab)$/i, Pictures: /\.(jpe?g|png|heic|raw|cr2|nef|arw|dng|tiff?|psd|gif|webp)$/i, Music: /\.(mp3|wav|flac|aac|m4a|ogg|wma)$/i, Documents: /\.(pdf|docx?|xlsx?|pptx?|txt|csv|odt|epub|pst|ost)$/i }, kindOf = (n) => Object.keys(KINDS2).find((k) => KINDS2[k].test(n)) || 'Other';
const PAGES = {
  home: ['Home', async (m) => {
    m.append(head('Your PC', 'A quick look at this PC. Checking changes nothing.'));
    const p = await get('pc'), used = p.diskTotal - p.diskFree, days = Math.floor(p.uptime / 86400), hrs = Math.floor(p.uptime / 3600) % 24, full = used / p.diskTotal;
    const r = ring(`${Math.round(full * 100)}%`, `of ${p.drive} used`), title = h('h2', {}, `${size(p.diskFree)} free on ${p.drive}`), text = h('p', { role: 'status' }, 'Looking for files that are safe to remove'), clean = h('button', { class: 'btn', onclick: () => show('clean') }, 'Review and clean');
    r.set(0); setTimeout(() => { r.set(full); roll(r.querySelector('b'), Math.round(full * 100), (n) => `${n}%`); }, 60);
    const quiet = h('button', { class: 'band', onclick: () => show('debloat') }, icon('debloat'), h('span', {}, h('b', {}, 'Debloat Windows'), h('small', { role: 'status' }, 'Looking for ads, tracking and apps you never asked for')), h('span', { class: 'go', 'aria-hidden': 'true' }, 'Open'));
    window.ros.debloat().then((d) => { const n = d.switches.filter((x) => x.on).length + d.apps.length, back = d.back.switches.length + d.back.apps.length; quiet.classList.toggle('care', back > 0); quiet.querySelector('small').textContent = back ? `${count(back, 'thing')} you cleared came back. Have a look.` : n ? `${count(n, 'extra')} found: ads, tracking and apps you may not need.` : 'All clear. No extras are left on this PC.'; }, () => { quiet.querySelector('small').textContent = 'Ads, tracking and extra apps, cleared in one go.'; });
    const stat = (ic, label, big, bar, small) => h('section', { class: 'stat' }, h('span', {}, icon(ic), label), h('b', {}, big), bar, h('small', {}, small)), on = h('b', {}, 'Checking'), onNote = h('small', {}, ' ');
    m.append(h('section', { class: 'hero' }, r, h('div', { class: 'body' }, title, text, h('div', { class: 'acts' }, clean, h('button', { class: 'btn alt', onclick: () => show('checkup') }, 'Check this PC')))),
      quiet, h('div', { class: 'stats' }, stat('memory', 'Memory in use', `${Math.round(p.memUsed / p.memTotal * 100)}%`, meter(p.memUsed / p.memTotal), `${size(p.memUsed)} of ${size(p.memTotal)}`),
        h('section', { class: 'stat' }, h('span', {}, icon('start'), 'Start with Windows'), on, onNote), stat('time', 'Running for', days ? count(days, 'day') : hrs ? count(hrs, 'hour') : 'Under 1 hour', null, days ? `and ${count(hrs, 'hour')}` : 'since the last restart')));
    const go = (id, ic, t, d) => h('button', { class: 'tile', onclick: () => show(id) }, icon(ic), h('span', {}, h('b', {}, t), h('small', {}, d)));
    m.append(h('div', { class: 'sec' }, h('h2', {}, 'What would you like to do?')), h('div', { class: 'tiles' },
      go('checkup', 'checkup', 'Why is this PC slow?', 'A plain answer, with what to do.'), go('updates', 'updates', 'Update your programs', 'Newer, safer versions in one place.'), go('file', 'file', 'Check a download', 'See who made it before you open it.'),
      go('memory', 'memory', 'Free up memory', 'And see what is using it.'), go('files', 'files', 'Find large files', 'And exact copies you can let go.'), go('details', 'pcinfo', 'What is in this PC?', 'Every part, in detail.'),
      go('prompt', 'prompt', 'Write a better prompt', 'For any AI, even offline.'), go('speed', 'wifi', 'How fast is my internet?', 'And how good is the Wi-Fi.'), go('game', 'game', 'Quiet while you play', 'Pause other programs for a while.')));
    m.append(h('div', { class: 'sec' }, h('h2', {}, 'About this PC')), h('div', { class: 'list' },
      ...[['windows', 'Windows', `${p.windows} (${p.build})`], ['chip', 'Processor', `${p.cpu}, ${p.cores} threads`]].map(([ic, a, b]) => h('div', { class: 'row' }, icon(ic), h('div', { class: 't' }, h('h3', {}, a)), h('span', {}, b)))));
    const free = async () => { const safe = (await get('junk')).filter((g) => g.safe), all = await Promise.all(safe.map((g) => get('junkSize', g.id).catch(() => null))), b = all.reduce((a, x) => a + (x?.bytes || 0), 0); text.textContent = b > 1e6 ? `${all.some((x) => x && !x.complete) ? 'More than ' : ''}${size(b)} of old temporary files and error reports can be removed safely.` : 'There is almost nothing to clean up. Well kept.'; };
    // Each part answers for itself, so one that Windows does not answer leaves the rest of the page as it is
    await Promise.all([free().catch(() => { text.textContent = T('Windows did not answer. Try again in a moment.'); }), get('startup').then((s) => { const n = s.filter((x) => x.enabled).length; on.textContent = count(n, 'program'); onNote.textContent = `${s.length - n} switched off`; }, () => { on.textContent = T('Not known'); })]);
  }],
  debloat: ['Debloat Windows', async (m) => {
    const box = h('div', {}), btn = h('button', { class: 'btn', disabled: true, onclick: () => go() }, 'Looking');
    m.append(head('Debloat Windows', 'Switch off ads and tracking and remove apps you never asked for, in one go. One Undo puts them back.', btn), box); box.append(loader('Looking at this Windows'));
    const d = await window.ros.debloat(), on = d.switches.filter((s) => s.on), offs = d.switches.length - on.length, pick = new Map(), todo = on.length + d.apps.length;
    const LV = [[1, 'Light', 'Ads, tips and tracking off. No app is removed.'], [2, 'Recommended', 'Light, plus advert apps and a few safer settings.'], [3, 'Everything', 'All of it. Look through the list first.']];
    const chosen = (l) => l.filter((x) => pick.get(x.id)?.checked), total = () => { const a = chosen(on).length, b = chosen(d.apps).length; btn.disabled = !(a + b); btn.textContent = a + b ? `Debloat ${count(a + b, 'item')}` : 'Nothing chosen'; };
    const r = ring('0%', 'quiet'), share = offs / d.switches.length;
    const cards = h('div', { class: 'levels', role: 'radiogroup', 'aria-label': 'How much to clear' }, LV.map(([n, t, x]) => { const c = h('input', { type: 'radio', name: 'level', value: String(n), onchange: () => level(n) }), k = h('small', { class: 'cnt' }, count([...on, ...d.apps].filter((i) => i.level <= n).length, 'item')); return h('label', { class: 'level' }, c, h('b', {}, t), h('span', {}, x), k); }));
    const level = (n) => { for (const x of [...on, ...d.apps]) pick.get(x.id).checked = x.level <= n; total(); };
    const line = (x, text) => { const c = h('input', { type: 'checkbox', onchange: () => { cards.querySelectorAll('input').forEach((i) => { i.checked = false; }); total(); } }); pick.set(x.id, c); return h('label', { class: 'row wrap' }, c, h('div', { class: 't' }, h('h3', {}, x.name), h('p', {}, text))); };
    const part = (title, list, f) => list.length && [h('div', { class: 'sec' }, h('h2', {}, `${title} (${list.length})`)), h('div', { class: 'list' }, list.map(f))], group = (g) => on.filter((s) => s.group === g);
    const lists = [part('Ads and suggestions', group('ads'), (s) => line(s, s.text)), part('Tracking', group('track'), (s) => line(s, s.text)), part('Comfort and speed', group('calm'), (s) => line(s, s.text)), part('Extra apps', d.apps, (a) => line(a, a.what))].filter(Boolean).flat();
    const again2 = [...d.back.switches, ...d.back.apps];
    const banner = again2.length && h('section', { class: 'verdict care' }, h('h2', {}, `${count(again2.length, 'thing')} came back`), h('p', {}, `${again2.map((x) => x.name).join(', ')}. You switched ${again2.length === 1 ? 'this' : 'these'} off or removed ${again2.length === 1 ? 'it' : 'them'} before. A Windows update often puts things back.`),
      h('div', { class: 'acts', style: 'margin-top:16px' }, h('button', { class: 'btn', onclick: () => { for (const [id, c] of pick) c.checked = again2.some((x) => x.id === id); cards.querySelectorAll('input').forEach((i) => { i.checked = false; }); total(); go(); } }, 'Clear them again'), h('button', { class: 'btn alt', onclick: async (e) => { if (await act(e.target, 'Saving', () => window.ros.keep(again2.map((x) => x.id)), ['timeline'])) again('debloat'); } }, 'Keep them')));
    box.replaceChildren(...[banner, h('section', { class: 'hero' }, r, h('div', { class: 'body' }, h('h2', {}, todo ? `${count(todo, 'extra')} found on this PC` : 'Nothing left to clear'), h('p', {}, `${offs} of ${d.switches.length} settings are already off. ${d.apps.length ? `${count(d.apps.length, 'extra app')} can be removed.` : 'No extra apps are installed for you.'}`), todo > 0 && cards)), ...lists,
      h('p', { class: 'net', style: 'padding:14px 0' }, 'Security, updates, the Microsoft Store and parts Windows needs are never touched. Undo puts settings and apps back, but not what was saved only inside a removed app.')].filter(Boolean));
    r.set(0); setTimeout(() => { r.set(share); roll(r.querySelector('b'), Math.round(share * 100), (n) => `${n}%`); }, 60);
    if (todo) { const c = cards.querySelectorAll('input')[1]; c.checked = true; level(2); } else { btn.textContent = 'All clear'; }
    const go = async () => {
      const a = chosen(on), b = chosen(d.apps); if (!(a.length + b.length)) return;
      const text = [a.length && `${count(a.length, 'setting')} will be switched off.`, b.length && `These apps are removed for you: ${b.map((x) => x.name).join(', ')}. What is saved only inside them is deleted and does not come back with Undo.`].filter(Boolean).join(' ');
      if (!(await say('Clear these extras?', text, 'Debloat'))) return;
      const j = job('Clearing the extras', () => window.ros.stop()), off = window.ros.on('progress', (p) => { if (p.steps) j.at(p.part, p.name, `Step ${p.step} of ${p.steps}`); }); btn.hidden = true; box.replaceChildren(j); j.at(0, 'Getting ready', '');
      const x = await act(btn, 'Working', () => window.ros.runDebloat({ switches: a.map((s) => s.id), apps: b.map((s) => s.id) }), ['builtin', 'privacy', 'pc', 'timeline']); off(); if (!x) return void again('debloat');
      const n = x.switches.length + x.apps.length, undo = x.id && h('button', { class: 'btn alt', onclick: async () => { const u = await act(undo, 'Undoing', () => window.ros.undo(x.id), ['builtin', 'privacy', 'pc', 'timeline']); if (!u) return; if (u.store) await fromStore(u); show(u.store ? 'time' : 'debloat'); } }, 'Undo everything');
      j.done(n ? `${count(n, 'extra')} cleared` : 'Nothing was changed', `${x.stopped ? 'You stopped it early. ' : ''}${[x.switches.length && `${count(x.switches.length, 'setting')} off`, x.apps.length && `${count(x.apps.length, 'app')} removed`].filter(Boolean).join(', ')}${n ? '. ' : ''}${x.failed.length ? `Windows did not allow: ${x.failed.join(', ')}. ` : ''}${n ? 'Some changes show after you sign in again.' : ''}`, h('button', { class: 'btn', onclick: () => show('home') }, 'Back to Home'), undo); if (n) burst(j.querySelector('.ring'));
    };
  }],
  live: ['Live view', async (m) => {
    const rate = (b) => `${size(b)}/s`; let run = true, last = null; const MAX = 60, stopBtn = h('button', { class: 'btn alt', onclick: () => { run = !run; stopBtn.textContent = run ? 'Pause' : 'Go on'; last = null; } }, 'Pause');
    m.append(head('Live view', 'What this PC is doing right now. The graphs show the last minute.', stopBtn));
    const chart = (cls, ic, label, least) => { // `least` = the graph grows with its own highest value, and this is the smallest scale
      const s = document.createElementNS(SVG, 'svg'), g = document.createElementNS(SVG, 'g'), area = document.createElementNS(SVG, 'path'), line = document.createElementNS(SVG, 'path'), v = [], big = h('b', {}, 'Starting'), small = h('small', {}, ' ');
      s.setAttribute('viewBox', '0 0 580 120'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true'); for (const y of [30, 60, 90]) { const l = document.createElementNS(SVG, 'path'); l.setAttribute('d', `M0 ${y}H600`); l.setAttribute('class', 'gridl'); s.append(l); } area.setAttribute('class', 'area'); line.setAttribute('class', 'line'); g.append(area, line); s.append(g);
      return { el: h('section', { class: 'chart ' + cls }, h('div', { class: 'top' }, h('span', {}, icon(ic), label), h('div', {}, big, small)), s), add(part, text, note) {
        v.push(part); if (v.length > MAX + 1) v.shift(); const full = least ? Math.max(least, ...v) * 1.1 : 1; big.textContent = text; small.textContent = T(note); const x0 = 590 - (v.length - 1) * 10, p = v.map((n, i) => `${x0 + i * 10} ${(116 - n / full * 110).toFixed(1)}`).join('L');
        line.setAttribute('d', `M${p}`); area.setAttribute('d', `M${x0} 120L${p}L590 120Z`); if (!calm()) g.animate([{ transform: 'translateX(10px)' }, { transform: 'none' }], { duration: 1000, easing: 'linear' });
      } };
    };
    const cpu = chart('blue', 'chip', 'Processor'), mem = chart('green', 'memory', 'Memory'), disk = chart('amber', 'space', 'Drive', 1e6), net = chart('red', 'online', 'Internet', 125000), cores = h('div', { class: 'cores', 'aria-hidden': 'true' }), top = h('div', { class: 'list' }, h('div', { class: 'row' }, 'Looking at the programs')), note = h('p', { class: 'found' }, '');
    m.append(h('div', { class: 'charts' }, cpu.el, mem.el, disk.el, net.el), h('div', { class: 'sec', style: 'margin-top:28px' }, h('h2', {}, 'Each processor thread'), note), cores, h('div', { class: 'sec', style: 'margin-top:28px' }, h('h2', {}, 'Busiest programs')), top);
    const tick = async () => {
      const n = await window.ros.live(); if (!run) return; const was = last; last = n; if (!was) return;
      const use = n.cores.map(([i, t], k) => { const a = t - was.cores[k][1]; return a > 0 ? Math.min(1, Math.max(0, 1 - (i - was.cores[k][0]) / a)) : 0; }), all = use.reduce((a, b) => a + b, 0) / use.length;
      cpu.add(all, `${Math.round(all * 100)}%`, all > .85 ? 'very busy' : all > .4 ? 'working' : 'calm'); mem.add(n.memUsed / n.memTotal, `${Math.round(n.memUsed / n.memTotal * 100)}%`, `${size(n.memUsed)} of ${size(n.memTotal)}`);
      if (cores.children.length !== use.length) cores.replaceChildren(...use.map(() => h('div', { class: 'core' }, h('i', {})))); use.forEach((u, k) => { cores.children[k].firstChild.style.transform = `scaleY(${Math.max(.03, u)})`; }); note.textContent = `${use.filter((u) => u > .5).length} of ${use.length} busy`;
    };
    // The drive, the internet and the programs come from one small helper that ends when this page is left. The rows stay and only their numbers change.
    const lines2 = new Map(); let told = '';
    const flow = async () => {
      const f = await window.ros.flow(); if (!run || !f) return;
      if (f.read != null) { disk.add(f.read + f.write, rate(f.read + f.write), { t: '{0} read, {1} written', a: [rate(f.read), rate(f.write)] }); net.add(f.down + f.up, rate(f.down), { t: 'down, {0} up', a: [rate(f.up)] }); }
      const now = JSON.stringify(f.top || []); if (!f.top || now === told) return; told = now; if (!lines2.size) top.replaceChildren();
      const names = new Set(f.top.map((p) => p.name)); for (const [n, r] of lines2) if (!names.has(n)) { r.el.remove(); lines2.delete(n); }
      for (const p of f.top) { let r = lines2.get(p.name); if (!r) { const a = h('span', {}, ''), b = h('small', {}, ''), bar = h('i', { style: 'width:100%' }); r = { a, b, bar, el: h('div', { class: 'row', 'data-program': p.name }, h('div', { class: 't' }, h('h3', {}, p.name)), h('div', { class: 'meter' }, bar), h('div', { class: 'n', style: 'width:96px' }, a, b)) }; lines2.set(p.name, r); } r.a.textContent = `${p.cpu >= 10 ? Math.round(p.cpu) : p.cpu.toFixed(1)}%`; r.b.textContent = size(p.bytes); r.bar.style.transform = `scaleX(${Math.max(.01, Math.min(1, p.cpu / 100))})`; }
      [...lines2.values()].forEach((r, i) => { const want = lines2.get(f.top[i]?.name); if (want && top.children[i] !== want.el) top.insertBefore(want.el, top.children[i] || null); if (!r.el.isConnected) top.append(r.el); });
    };
    await tick(); setTimeout(() => tick().catch(() => {}), 400); const a = setInterval(() => { if (!m.isConnected) return clearInterval(a); if (!document.hidden) tick().catch(() => {}); }, 1000), b = setInterval(() => { if (!m.isConnected) return clearInterval(b); if (!document.hidden) flow().catch(() => {}); }, 1000);
    flow().catch(() => {});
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
  checkup: ['Find problems', async (m) => {
    const save = h('button', { class: 'btn', disabled: true, onclick: async () => { const p = await window.ros.saveReport(); if (p) say('Report saved', p); } }, 'Save report');
    const j = job('Checking every part of this PC'), off = window.ros.on('progress', (d) => { if (d.look === 'all') j.at(d.part, 'Reading what Windows wrote down', ''); });
    m.append(head('Find problems', 'Every part of this PC, checked against what Windows and the hardware report. You see what is wrong, how we know, and what fixes it.', h('div', { class: 'acts' }, h('button', { class: 'btn alt', onclick: () => again('checkup') }, 'Look again'), save)), j); j.at(0, 'Reading what Windows wrote down', '');
    let r; try { r = await window.ros.checkup(); } finally { off(); j.remove(); } const n = r.findings.filter((f) => f.state === 'look').length, tips = r.findings.filter((f) => f.state === 'tip').length, good = r.findings.filter((f) => f.state === 'good').length; save.disabled = false;
    const g = ring(String(n), ''); g.set(good / r.findings.length || 0); g.say(n ? String(n) : icon('tick'), '');
    m.append(h('section', { class: 'hero small' }, g, h('div', { class: 'body' }, h('h2', { role: 'status' }, n === 1 ? '1 problem found' : n ? { t: '{0} problems found', a: [n] } : 'No problems found'), h('p', {}, { t: 'Fine: {0}. Could be better: {1}.', a: [good, tips] }), r.failed.length > 0 && h('p', {}, 'Windows did not answer every question, so some checks are missing.'))));
    const group = (title, l) => l.length > 0 && m.append(h('div', { class: 'sec', style: 'margin-top:28px' }, h('h2', {}, title)), h('div', { class: 'list found-list' }, l.map((f) => finding(f, () => again('checkup')))));
    group('What to fix', r.findings.filter((f) => f.state === 'look')); for (const [id, title] of AREA) group(title, r.findings.filter((f) => f.area === id && f.state !== 'look'));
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
    const part = (title, list, text) => list.length && [h('div', { class: 'sec' }, h('h2', {}, `${title} (${list.length})`)), h('div', { class: 'list' }, list.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.detail }, text(x))), title !== 'Removed' && x.kind === 'startup' && h('button', { class: 'btn alt', 'aria-label': `Startup: ${x.name}`, onclick: () => show('startup') }, 'Startup'), title !== 'Removed' && x.kind !== 'app' && exe(x.detail) && h('button', { class: 'btn alt', 'aria-label': `Check the file of ${x.name}`, onclick: () => { fileToCheck = exe(x.detail); show('file'); } }, 'Check file'))))];
    const what = (x) => [KIND[x.kind], x.detail].filter(Boolean).join(' · '), parts = [part('Added', r.added, what), part('Changed', r.changed, what), part('Updated', r.updated, (x) => `${x.was} to ${x.detail}`), part('Removed', r.gone, what)].filter(Boolean).flat();
    m.append(h('p', { class: 'found', style: 'margin-bottom:20px' }, `Compared with ${when}. An entry here is not bad by itself; look for names you do not know.`), ...(parts.length ? parts : [empty('Nothing changed', `${count(r.count, 'entry').replace('entrys', 'entries')} checked. No program or background task was added, changed or removed.`)]));
  }],
  file: ['Check a file', async (m) => {
    const out = h('div', { role: 'status' }), drop = h('div', { class: 'drop' }, h('h2', {}, 'Drop a file here'), h('p', {}, 'Or choose one. It is only read on this PC, never opened or uploaded.'), h('button', { class: 'btn', onclick: async () => { const p = await window.ros.pickFile(); if (p) run(p); } }, 'Choose a file'));
    m.append(head('Check a file', 'See who really made a download before you open it, and let Microsoft Defender scan it.'), drop, out);
    let nth = 0; const run = async (p) => {
      const mine = ++nth; out.replaceChildren(loader('Checking the file')); const { done: r, error } = await window.ros.checkFile(p).catch(() => ({ error: 'It did not work. Please try again.' })); if (mine !== nth) return; // another file was chosen meanwhile
      if (error) return void out.replaceChildren(empty('This file was not checked', error));
      const cmp = h('input', { class: 'search', placeholder: 'Paste the official SHA-256', 'aria-label': 'Official SHA-256 to compare' }), ans = h('span', { class: 'off', role: 'status' });
      cmp.oninput = () => { const v = cmp.value.trim().toLowerCase(), ok = v === r.hash; ans.className = !v ? 'off' : ok ? 'on' : 'warnt'; ans.textContent = !v ? '' : ok ? 'Same: this is the official file' : /^[0-9a-f]{64}$/.test(v) ? 'Different: do not open it' : 'Not a full SHA-256 code'; };
      const line = (a, b) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, a)), h('span', { class: 'val', title: b }, b));
      const seen = h('p', { role: 'status' }, 'The antivirus in Windows looks inside this one file. Nothing is removed.'), scan = h('button', { class: 'btn', onclick: async () => {
        scan.disabled = true; scan.textContent = T('Scanning'); const s = await window.ros.scan().catch(() => ({ error: 'It did not work. Please try again.' })), d = s.done; scan.disabled = false; scan.textContent = T('Scan again'); box2.className = 'verdict ' + ({ good: 'good', bad: 'bad' }[d?.state] || 'care');
        seen.textContent = s.error ? T(s.error) : T(d.state === 'good' ? 'Microsoft Defender found nothing bad in this file.' : d.state === 'bad' ? (d.name ? { t: 'Microsoft Defender found {0}. Do not open this file.', a: [d.name] } : 'Microsoft Defender found something bad. Do not open this file.') : 'Microsoft Defender did not scan it. It is probably switched off, or another antivirus is in charge.');
      } }, 'Scan now'), box2 = h('div', { class: 'verdict scan' }, h('div', {}, h('h2', {}, 'Scan with Microsoft Defender'), seen), scan);
      out.replaceChildren(h('div', { class: 'verdict ' + r.state }, h('h2', {}, r.title), h('p', {}, r.text)), box2, h('div', { class: 'list' }, line('File', r.name), line('Folder', r.folder), line('Size', size(r.bytes)), line('Downloaded from', r.from || (r.web ? 'The internet (site not noted)' : 'Not noted by Windows')), line('SHA-256', r.hash), h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, 'Compare')), ans, cmp)));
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
        list.length ? h('div', { class: 'list' }, list.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.path }, x.path || 'App from the Microsoft Store or Windows')), h('div', { class: 'n' }, h('span', { class: x.live ? 'warnt' : '' }, x.live ? 'In use now' : new Date(x.when).toLocaleString(tongue(), { dateStyle: 'medium', timeStyle: 'short' })), h('small', {}, x.live ? `since ${new Date(x.when).toLocaleString(tongue(), { dateStyle: 'medium', timeStyle: 'short' })}` : x.minutes ? `for ${count(x.minutes, 'minute')}` : 'for less than a minute')), x.path && h('button', { class: 'btn alt', 'aria-label': `Check the file of ${x.name}`, onclick: () => { fileToCheck = x.path; show('file'); } }, 'Check file')))) : h('p', { class: 'found' }, 'Windows has no note of any app using it.'));
    }
  }],
  network: ['Internet use', async (m) => {
    const wait = loader('Looking at open connections'); m.append(head('Internet use', 'Programs with an open connection right now. Being here is normal; look for names you do not know.', h('button', { class: 'btn alt', onclick: () => show('network') }, 'Look again')), wait);
    const { list, wall, shut } = await window.ros.network(); wait.remove(); const odd = list.filter((x) => x.state === 'look' || x.state === 'bad').length;
    const say2 = (x) => ({ good: `Signed by ${x.by}`, look: 'Maker not confirmed', bad: 'Changed after it was signed', unknown: 'Protected, maker not shown' })[x.state];
    const turn2 = (x, on) => async (e) => { const b = e.currentTarget; if (on && !(await say({ t: 'Block the internet for {0}?', a: [x.name] }, 'Windows Firewall stops this program from sending and receiving. The program itself stays. You can allow it again here or in the Undo timeline. Windows asks for permission.', 'Block'))) return; if (await act(b, on ? 'Blocking' : 'Allowing', () => window.ros.block(x.path, on), ['timeline'])) again('network'); };
    if (shut.length) m.append(h('div', { class: 'sec' }, h('h2', {}, 'Blocked by you')), h('div', { class: 'list', style: 'margin-bottom:28px' }, shut.map((x) => h('div', { class: 'row', 'data-shut': x.path }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.path }, x.path)), h('span', { class: wall ? 'warnt' : 'off' }, wall ? 'No internet' : 'Firewall is off'), h('button', { class: 'btn alt', 'aria-label': `${T('Allow')}: ${x.name}`, onclick: turn2(x, false) }, 'Allow')))));
    m.append(h('div', { class: 'sec' }, h('h2', {}, list.length ? `${count(list.length, 'program')} connected${odd ? `, ${odd} without a confirmed maker` : ''}` : 'Nothing is connected')), list.length ? h('div', { class: 'list' }, list.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: `${x.path}\n${x.to.join(', ')}` }, x.path || 'Windows does not show where this program is')), h('div', { class: 'n' }, h('span', { class: { good: 'on', look: 'warnt', bad: 'warnt' }[x.state] || 'off' }, say2(x)), h('small', { title: x.to.join(', ') }, count(x.count, 'connection'))), wall && x.can && !x.shut && h('button', { class: 'btn alt', 'aria-label': `${T('Block')}: ${x.name}`, onclick: turn2(x, true) }, 'Block'), x.path && h('button', { class: 'btn alt', 'aria-label': `Check the file of ${x.name}`, onclick: () => { fileToCheck = x.path; show('file'); } }, 'Check file')))) : empty('No open connections', 'No program is talking to another computer at this moment.'),
      h('p', { class: 'net', style: 'padding:14px 0' }, 'Many good free programs are not signed, so “not confirmed” is not a sign of harm by itself. Parts of Windows cannot be blocked here, because updates and security need them.'));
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
    const chooser = (list, verb, text, run, share) => {
      const pick = new Map(), btn = h('button', { class: 'btn', onclick: () => run(chosen()) }, ''), chosen = () => [...pick].filter(([, c]) => c.checked).map(([id]) => id), total = () => { const n = chosen().length; btn.disabled = !n; btn.textContent = n ? `${verb} ${count(n, 'program')}` : 'Nothing chosen'; };
      const rows = list.map((x) => { const c = h('input', { type: 'checkbox', checked: !x.here, disabled: x.here, onchange: total }); if (!x.here) pick.set(x.id, c); return h('label', { class: 'row' }, c, h('div', { class: 't' }, h('h3', {}, x.name), h('p', {}, x.id)), x.here && h('span', { class: 'on' }, 'Already here')); }); total();
      return [h('div', { class: 'bar2' }, h('p', { class: 'found' }, text), h('div', { class: 'acts' }, btn, share && share(chosen))), h('div', { class: 'list' }, rows)];
    };
    const mine = async () => {
      box.replaceChildren(loader('Looking at your programs. This can take a minute.')); const r = await get('programs');
      if (r.missing || r.failed) { delete once.programs; return void box.replaceChildren(empty(r.missing ? 'Windows’ updater is not on this PC' : 'The list did not load', r.missing ? 'Install “App Installer” from the Microsoft Store, then open this page again.' : 'Check your internet connection and open this page again.')); }
      if (!r.items.length) return void box.replaceChildren(empty('No programs to take along', 'None of the programs on this PC can be installed again by Windows’ own updater, winget.'));
      box.replaceChildren(...chooser(r.items, 'Save', `${count(r.items.length, 'program')} on this PC can be installed again by Windows’ own updater, winget. Others need their own website.`, async (ids) => { const s = await window.ros.saveKit(ids); if (s) say('List saved', `${count(s.count, 'program')} in ${s.file}. Copy this file to the new PC, open Resource OS there and select Open a list.`); }, (chosen) => [h('button', { class: 'btn alt', title: 'A web page with these programs, to share', onclick: async () => { const p = await window.ros.saveSetup(chosen()); if (p) say('Page saved', `${p}. Anyone can open it and install the same programs.`); } }, 'Save as web page'), h('button', { class: 'btn alt', title: 'The same list as text, to paste anywhere', onclick: async (e) => { const b = e.target; b.disabled = true; const n = await window.ros.copySetup(chosen()); b.disabled = false; if (n) say('Copied', `${count(n, 'program')} copied as text. Paste it anywhere.`); } }, 'Copy as text')]));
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
    const deep = h('button', { class: 'btn alt', 'aria-label': 'Remove old Windows update files', onclick: async () => {
      if (!(await say('Remove old Windows update files?', 'Windows’ own tool removes parts that newer updates replaced. It usually takes 1 to 15 minutes, on some PCs much longer. Updates that are already installed can no longer be uninstalled. Windows asks for permission.', 'Remove'))) return;
      const j = job('Windows is removing its old update files'); btn.hidden = true; box.replaceChildren(j); j.at(null, 'This usually takes 1 to 15 minutes, on some PCs much longer. You can go on working.', '');
      const r = await act(deep, 'Working', () => window.ros.component(), ['pc', 'timeline']); if (!r) return void again('clean'); const won = r.after - r.before;
      j.done(won > 5e7 ? { t: '{0} removed', a: [size(won)] } : 'There was almost nothing to remove', `${T({ t: 'Free space went from {0} to {1}.', a: [size(r.before), size(r.after)] })}${r.restart ? ' ' + T('Restart the PC to finish it.') : ''}`, h('button', { class: 'btn alt', onclick: () => show('clean') }, 'Look again')); if (won > 5e7) burst(j.querySelector('.ring'));
    } }, 'Remove');
    box.append(h('div', { class: 'sec' }, h('h2', {}, 'More')), h('div', { class: 'list' }, h('div', { class: 'row wrap' }, h('div', { class: 't' }, h('h3', {}, 'Old Windows update files'), h('p', {}, 'Windows keeps replaced parts of itself for a while. Its own tool can remove them now.')), deep), prefLine(await window.ros.prefs(), 'tidy', 'Clean up once a week by itself', 'Only temporary files and error reports, the three safe groups. Every cleaning is listed in the Undo timeline. The app then starts quietly with Windows.')));
  }],
  startup: ['Startup', async (m) => {
    m.append(head('Startup', 'These programs open by themselves when you sign in. Switching one off does not remove it.'));
    const s = [...await get('startup')].sort((a, b) => b.enabled - a.enabled || a.name.localeCompare(b.name));
    const sum = h('p', { class: 'found', role: 'status', style: 'margin-bottom:16px' }, 'Measuring what each one costs');
    if (s.length) m.append(sum);
    m.append(s.length ? h('div', { class: 'list' }, s.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', { title: x.command }, x.command)), h('div', { class: 'n cost', 'data-cost': x.id }, ''), h('span', { class: x.enabled ? 'on' : 'off' }, x.enabled ? 'On' : 'Off'), h('button', { class: 'btn alt', 'aria-label': x.who === 'you' ? `Switch ${x.enabled ? 'off' : 'on'} ${x.name}` : `Open Windows Settings to change ${x.name}`, onclick: async (e) => { if (x.who !== 'you') return void window.ros.settings('startupapps'); if (await act(e.target, 'Changing', () => window.ros.setStartup(x.id, !x.enabled), ['startup', 'timeline'])) again('startup'); } }, x.who !== 'you' ? 'Open Settings' : x.enabled ? 'Switch off' : 'Switch on')))) : empty('Nothing starts by itself', 'No program opens on its own when you sign in.'));
    if (!s.length) return; const c = await window.ros.startupCost().catch(() => null); if (!m.isConnected) return; if (!c) { sum.textContent = T('The programs could not be read.'); return; } let all = 0;
    for (const e of m.querySelectorAll('[data-cost]')) { const x = c[e.dataset.cost]; if (!x?.known) continue; if (x.missing) e.replaceChildren(h('span', { class: 'warnt' }, 'File is gone'), h('small', {}, 'Safe to switch off')); else if (x.running) { all += x.bytes; e.replaceChildren(size(x.bytes), h('small', {}, x.cpu == null ? 'Protected' : x.cpu < .1 ? 'almost no processor time' : x.cpu >= 60 ? { t: '{0} min processor time', a: [Math.round(x.cpu / 60)] } : { t: '{0} s processor time', a: [x.cpu < 10 ? x.cpu.toFixed(1) : Math.round(x.cpu)] })); } else e.replaceChildren(h('small', {}, 'Not open now')); }
    sum.textContent = T(all ? { t: 'These programs use {0} of memory right now.', a: [size(all)] } : 'None of these programs is open right now.');
  }],
  apps: ['Installed apps', async (m) => {
    const box = h('input', { class: 'search', type: 'search', placeholder: 'Search installed apps', 'aria-label': 'Search installed apps' }), list = h('div', { class: 'list' });
    m.append(head('Installed apps', 'Largest first. Sizes come from each program and are missing for some.', box));
    const all = [...await get('apps')].sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
    // What the program forgot. The person chooses. Files go to the Recycle Bin, the rest is copied first.
    const PARTS = [['folder', 'Folders'], ['shortcut', 'Shortcuts'], ['service', 'Services'], ['task', 'Scheduled tasks'], ['firewall', 'Firewall rules'], ['registry', 'Registry entries']];
    const leftOver = async (r) => {
      const c = new Map(), go = h('button', { class: 'btn', onclick: async () => {
        const ids = [...c].filter(([, x]) => x.checked).map(([i]) => i), d = await act(go, 'Removing', () => window.ros.removeLeftovers(ids), ['junk', 'pc', 'timeline', 'startup', 'dead']); if (!d) return;
        const back = [d.trashed && 'Files are in the Recycle Bin.', d.undo && 'Services, tasks, rules and registry entries can be put back in the Undo timeline. If you put them back, restart the PC.'].filter(Boolean).map(T);
        await say(d.gone ? { t: '{0} of {1} leftovers removed', a: [d.gone, ids.length] } : 'Nothing was removed', [...back, d.failed.length && T({ t: 'Windows did not allow: {0}.', a: [d.failed.slice(0, 5).join(', ') + (d.failed.length > 5 ? ' …' : '')] }), d.why && T(d.why)].filter(Boolean).join(' ')); again('apps');
      } }, 'Remove what is ticked'), can = () => { go.disabled = ![...c.values()].some((x) => x.checked); };
      const row = (f) => { const x = h('input', { type: 'checkbox', checked: true, onchange: can }); c.set(f.id, x); return h('label', { class: 'row', 'data-part': f.part }, x, h('div', { class: 't' }, h('h3', { title: f.name }, f.name), h('p', { title: f.where || f.path }, f.part === 'folder' ? count(f.files, 'file') : f.part === 'registry' ? f.where : f.path)), f.part === 'folder' && h('div', { class: 'n' }, size(f.bytes))); };
      const n = r.left.length, inside = r.left.some((f) => !['folder', 'shortcut'].includes(f.part));
      box.hidden = true; m.lastChild.replaceWith(h('div', { 'data-left': '1' }, h('section', { class: 'verdict good' }, h('h2', { role: 'status' }, { t: '{0} is uninstalled', a: [r.name] }), h('p', {}, n === 1 ? 'It left 1 thing behind.' : { t: 'It left {0} things behind.', a: [n] }), h('p', {}, 'Folders can hold its settings and saved data. Keep them if you will install it again.'), inside && h('p', {}, 'Everything else is copied before it is removed, so you can undo it. Windows may ask for permission.'), h('div', { class: 'acts', style: 'margin-top:16px' }, go, h('button', { class: 'btn alt', onclick: () => show('apps') }, 'Keep everything'))),
        PARTS.map(([id, title]) => { const l = r.left.filter((f) => f.part === id); return l.length > 0 && [h('div', { class: 'sec' }, h('h2', {}, T(title) + ` (${l.length})`)), h('div', { class: 'list' }, l.map(row))]; }).filter(Boolean).flat()));
      document.querySelector('#main').scrollTop = 0;
    };
    const MONTHS3 = 90 * 86400000; let use = null, sort = 'size'; const when = (a) => use?.used[a.id] || 0, idle = (a) => when(a) && Date.now() - when(a) > MONTHS3, told = h('p', { class: 'found', role: 'status' }, 'Looking when each one was last opened');
    const sorts = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Order', style: 'margin:0' }, [['size', 'Largest'], ['name', 'Name'], ['idle', 'Not opened for 3 months']].map(([id, t]) => h('button', { 'aria-pressed': String(id === sort), 'data-sort': id, disabled: id === 'idle', onclick: () => { sort = id; sorts.childNodes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sort === id))); draw(); } }, t)));
    m.append(h('div', { class: 'bar2' }, told, sorts));
    window.ros.lastUsed().then((u) => { if (!m.isConnected) return; use = u; const n = all.filter(idle).length; told.textContent = T(!u.known ? 'Windows is set not to note which programs you open, so their last use is not known.' : n === 1 ? '1 app was not opened for 3 months.' : n ? { t: '{0} apps were not opened for 3 months.', a: [n] } : 'Every app with a note was opened in the last 3 months.'); sorts.querySelector('[data-sort=idle]').disabled = !n; draw(); }, () => { told.textContent = ''; });
    const draw = () => { const q = box.value.trim().toLowerCase(), hit = all.filter((a) => `${a.name} ${a.by}`.toLowerCase().includes(q) && (sort !== 'idle' || idle(a))); if (sort === 'name') hit.sort((a, b) => a.name.localeCompare(b.name)); if (sort === 'idle') hit.sort((a, b) => when(a) - when(b)); list.replaceChildren(...(hit.length ? hit.map((a) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, a.name), h('p', {}, [a.by, a.version].filter(Boolean).join(' · ') || 'Maker not given')), h('div', { class: 'n' }, a.bytes ? size(a.bytes) : '', when(a) > 0 && h('small', {}, { t: 'opened {0}', a: [new Date(when(a)).toLocaleDateString()] })), KEEP.test(a.name) ? h('span', { class: 'off' }, 'Part of Windows') : h('button', { class: 'btn alt', 'aria-label': `Uninstall ${a.name}`, onclick: async (e) => { if (!(await say(`Uninstall ${a.name}?`, 'The app’s own uninstaller will open. After that, Resource OS looks for what it left behind: folders, shortcuts, services, tasks and registry entries. You choose what goes. The uninstall itself cannot be undone here, but you can install the app again.', 'Uninstall'))) return; const r = await act(e.target, 'Uninstalling', () => window.ros.uninstall(a.id), ['apps', 'pc', 'timeline']); if (r) { if (!r.gone) await say('Still installed', `${a.name} is still on this PC. Its uninstaller may still be open, or it was cancelled.`); else if (!r.left.length) await say({ t: '{0} is uninstalled', a: [r.name] }, r.unsure ? 'Windows did not answer in time, so its leftovers are not known.' : 'It left nothing behind that belongs only to it.'); if (r.left.length && here === 'apps') await leftOver(r); else again('apps'); } } }, 'Uninstall'))) : [h('div', { class: 'row' }, 'No app matches that search.')])); };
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
      chosen.clear(); total(); const j = job('Looking through your files'), off = window.ros.on('progress', (d) => { if (d.finding) j.at(d.part, d.part == null ? 'Finding files of 1 MB or more. This can take a minute and a half.' : 'Comparing files of the same size', `${count(d.files, 'file')} found`); });
      out.replaceChildren(j); j.at(null, 'Finding files of 1 MB or more. This can take a minute and a half.');
      const r = await window.ros.findFiles(fresh).finally(off), boxes = [];
      const file = (f, group) => {
        const c = h('input', { type: 'checkbox', 'aria-label': `Choose ${f.name}`, onchange: () => {
          if (c.checked && group && group.every((g) => g.path === f.path || chosen.has(g.path))) { c.checked = false; return void say('Keep one copy', 'Every copy of this file would be gone, so the last one cannot be chosen.'); }
          boxes.filter((b) => b.path === f.path).forEach((b) => { b.c.checked = c.checked; }); if (c.checked) chosen.set(f.path, f.bytes); else chosen.delete(f.path); total();
        } }); boxes.push({ path: f.path, c });
        return h('div', { class: 'row', 'data-kind': kindOf(f.name), 'data-time': String(f.time) }, c, h('div', { class: 't' }, h('h3', { title: f.name }, f.name), h('p', { title: f.folder }, `${f.folder} · ${new Date(f.time).toLocaleDateString()}`)), h('div', { class: 'n' }, size(f.bytes)), h('button', { class: 'btn alt', 'aria-label': `Show ${f.name} in its folder`, onclick: () => window.ros.showFile(f.path) }, 'Show'));
      };
      const kinds = [...new Set(r.big.map((f) => kindOf(f.name)))], big = h('div', { class: 'list' }, r.big.map((f) => file(f, r.groups.find((g) => g.some((x) => x.path === f.path))))), none = h('p', { class: 'found', hidden: true }, 'No file matches that.'); let kind = '', aged = false;
      const sift = () => { let n = 0; for (const e of big.children) { e.hidden = Boolean((kind && e.dataset.kind !== kind) || (aged && Date.now() - Number(e.dataset.time) < 365 * 86400000)); if (!e.hidden) n++; } none.hidden = n > 0; big.hidden = !n; };
      const chips = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Kind of file' }, [['', 'All'], ...Object.keys(KINDS2).filter((k) => kinds.includes(k)).map((k) => [k, k]), ...(kinds.includes('Other') ? [['Other', 'Other']] : [])].map(([id, t]) => h('button', { 'aria-pressed': String(id === ''), 'data-k': id, onclick: () => { kind = id; chips.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === id))); sift(); } }, t)), h('button', { 'aria-pressed': 'false', onclick: (e) => { aged = !aged; e.currentTarget.setAttribute('aria-pressed', String(aged)); sift(); } }, 'Not changed for a year'));
      const waste = r.groups.reduce((a, g) => a + g[0].bytes * (g.length - 1), 0);
      const extra = h('button', { class: 'btn alt', onclick: () => { r.groups.forEach((g) => g.forEach((f, i) => { if (i) chosen.set(f.path, f.bytes); else chosen.delete(f.path); boxes.filter((b) => b.path === f.path).forEach((b) => { b.c.checked = i > 0; }); })); total(); /* the oldest one stays, also if it was chosen by hand */ } }, 'Choose the newer copies');
      out.replaceChildren(h('div', { class: 'bar2' }, h('p', { class: 'found' }, `${count(r.count, 'file')} of 1 MB or more checked.${r.complete ? '' : ' There were too many to finish in time, so this list is not complete.'}`), h('button', { class: 'btn alt', onclick: () => load(true) }, 'Search again')),
        h('div', { class: 'sec' }, h('h2', {}, r.groups.length ? `Exact copies: ${size(waste)} could be freed` : 'No exact copies'), r.groups.length > 0 && extra),
        r.groups.length ? h('div', { class: 'list dup' }, r.groups.map((g) => h('div', { class: 'grp' }, g.map((f) => file(f, g))))) : h('p', { class: 'found' }, 'No file of 1 MB or more is stored twice.'),
        h('div', { class: 'sec', style: 'margin-top:32px' }, h('h2', {}, 'Files over 100 MB')), ...(r.big.length ? [chips, big, none] : [h('p', { class: 'found' }, 'There are none.')]));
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
    const pick = new Map(), chosen = () => r.items.filter((a) => pick.get(a.id).checked), all = h('button', { class: 'btn', onclick: () => many() }, ''), total = () => { const n = chosen().length; all.disabled = !n; all.textContent = T(n === 1 ? 'Update 1 program' : n ? { t: 'Update {0} programs', a: [n] } : 'Nothing chosen'); };
    const many = async () => {
      const l = chosen(); if (!(await say(l.length === 1 ? 'Update 1 program?' : { t: 'Update {0} programs?', a: [l.length] }, `${l.map((a) => a.name).join(', ')}. ${T('Close these programs first. By updating you accept their makers’ licence terms. Windows may ask for permission.')}`, 'Update'))) return;
      const j = job('Updating your programs', () => window.ros.stop()), off = window.ros.on('progress', (d) => { if (d.steps) j.at(d.part, d.name, { t: 'Program {0} of {1}', a: [d.step, d.steps] }); }); out.replaceChildren(j); j.at(0, 'Getting ready', '');
      const d = await act(all, 'Updating', () => window.ros.updateAll(l.map((a) => a.id)), ['updates', 'apps', 'timeline']); off(); if (!d) return void again('updates');
      j.done(d.done.length === 1 ? '1 program updated' : { t: '{0} programs updated', a: [d.done.length] }, [d.stopped && T('You stopped it early.'), d.failed.length > 0 && T({ t: 'Not updated: {0}. Close them and try again, or update them from their own websites.', a: [d.failed.join(', ')] })].filter(Boolean).join(' ') || T('Everything you chose is up to date.'), h('button', { class: 'btn alt', onclick: () => show('updates') }, 'Look again')); if (d.done.length) burst(j.querySelector('.ring'));
    };
    out.replaceChildren(r.items.length ? h('div', {}, h('div', { class: 'bar2' }, h('p', { class: 'found' }, r.items.length === 1 ? '1 newer version found.' : { t: '{0} newer versions found.', a: [r.items.length] }), all), h('div', { class: 'list' }, r.items.map((a) => h('div', { class: 'row' }, (() => { const c = h('input', { type: 'checkbox', checked: true, 'aria-label': a.name, onchange: total }); pick.set(a.id, c); return c; })(), h('div', { class: 't' }, h('h3', {}, a.name), h('p', {}, `${a.version} → ${a.next}`)), h('button', { class: 'btn alt', 'aria-label': `Update ${a.name}`, onclick: run(a) }, 'Update'))))) : empty('Everything is up to date', 'No newer version was found for the programs Windows can update.')); if (r.items.length) total();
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
    const crumbs = h('nav', { class: 'crumbs', 'aria-label': 'Folder' }), drives = h('div', { class: 'stats drives' }), list = h('div', { class: 'list' }), note = h('p', { class: 'net', role: 'status', style: 'padding:14px 0' }, 'Checking your folders');
    m.append(head('Disk space', 'What fills your drives. Select a folder to look inside. Only sizes are read, never what is in a file.'), drives, crumbs, list, note); const d = await window.ros.drives(); let mine = 0;
    const base = (p) => p.replace(/\\+$/, '').split('\\').pop(), join = (p, n) => p.replace(/\\+$/, '') + '\\' + n;
    drives.append(...d.list.map((x) => h('button', { class: 'stat drive', 'data-drive': x.id, onclick: () => open(x.path) }, h('span', {}, icon('space'), `${x.name || T('Drive')} (${x.id})`), h('b', {}, { t: '{0} free', a: [size(x.free)] }), meter(1 - x.free / x.total, x.free / x.total < .1), h('small', {}, { t: '{0} of {1} used', a: [size(x.total - x.free), size(x.total)] }))));
    const open = async (dir) => {
      const me = ++mine, parts = dir.replace(/\\+$/, '').split('\\'), done = []; crumbs.replaceChildren(...parts.map((p, i) => h('button', { 'aria-current': i === parts.length - 1 ? 'location' : null, onclick: () => open(i ? parts.slice(0, i + 1).join('\\') : p + '\\') }, p === base(d.home) ? T('Your folder') : p)), h('button', { class: 'btn alt show', onclick: () => window.ros.showFolder(dir) }, 'Open in Explorer'));
      list.hidden = false; list.replaceChildren(h('div', { class: 'row' }, 'Checking your folders')); note.textContent = T('Checking your folders'); let r; try { r = await window.ros.dig(dir); } catch { if (me === mine) { list.replaceChildren(h('div', { class: 'row' }, 'Windows does not allow a look into this folder.')); note.textContent = ''; } return; } if (me !== mine) return;
      // Every folder is a line at once and can be opened at once. Its number grows while Windows counts.
      const rows = [], line = (f) => { const bar = h('i', { style: 'width:100%' }), n = h('span', {}, ''), sub = h('p', {}, 'File'), inner = [icon(f.file ? 'file' : 'folder'), h('div', { class: 't' }, h('h3', { title: f.name }, f.name), sub), h('div', { class: 'meter grow' }, bar), h('div', { class: 'n', style: 'width:140px' }, n)]; const x = { ...f, el: f.file ? h('div', { class: 'row' }, inner) : h('button', { class: 'row into', onclick: () => open(join(dir, f.name)) }, inner), bar, n, sub }; rows.push(x); return x; };
      for (const n of r.folders) line({ name: n, bytes: 0, files: 0, done: false, complete: true }); for (const f of r.files) line({ ...f, file: true, done: true }); const by = new Map(rows.filter((x) => !x.file).map((x) => [x.name, x])), MOST = 40;
      const draw = (order) => {
        const top = Math.max(1, ...rows.map((x) => x.bytes)); for (const x of rows) { x.bar.style.transform = `scaleX(${x.bytes / top})`; x.n.textContent = x.done || x.bytes ? x.complete === false ? T({ t: 'More than {0}', a: [size(x.bytes)] }) : size(x.bytes) : ''; x.n.classList.toggle('off', !x.done); if (!x.file) x.sub.textContent = x.done ? count(x.files, 'file') : T('Counting'); }
        if (order) { rows.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name)); rows.forEach((x, i) => { x.el.hidden = i >= MOST; if (list.children[i] !== x.el) list.insertBefore(x.el, list.children[i] || null); }); }
      };
      list.replaceChildren(...(rows.length ? rows.map((x) => x.el) : [h('div', { class: 'row' }, 'This folder is empty.')])); draw(true); const alive = () => me === mine && m.isConnected, end = () => { draw(true); const shut = rows.some((x) => x.shut); note.textContent = [rows.some((x) => x.complete === false) && '“More than” means the folder is very large, so counting stopped after 20 seconds.', shut && 'Some folders belong to Windows or to another person. What is in them is not counted.', by.has('WinSxS') || by.has('Windows') ? 'Windows lists some of its own files twice, so its folder looks larger than it is.' : '', r.more.count > r.files.length && { t: 'The 12 largest of {0} files here are shown.', a: [r.more.count] }].filter(Boolean).map((x) => T(x)).join(' '); };
      if (!by.size) return end(); await window.ros.weigh(dir);
      (async () => {
        for (let turn = 0; alive(); turn++) {
          const w = await window.ros.weighed(dir); if (!alive() || !w) return; for (const [n, x] of Object.entries(w.folders)) if (by.has(n)) Object.assign(by.get(n), x); draw(turn % 4 === 0); if (w.done) { for (const x of by.values()) x.done = true; return end(); }
          if (w.failed) { const wait = [...by.values()].filter((x) => !x.done), one = async () => { while (wait.length && alive()) { const x = wait.shift(), v = await window.ros.digSize(join(dir, x.name)).catch(() => null); Object.assign(x, v || { shut: 1 }, { done: true }); if (alive()) draw(true); } }; await Promise.all([one(), one(), one(), one()]); if (alive()) end(); return; } // the slower way, if Windows does not allow the fast one
          await new Promise((q) => setTimeout(q, 300));
        }
      })().catch(() => {});
    };
    await open(d.home);
  }],
  time: ['Undo timeline', async (m) => {
    m.append(head('Undo timeline', 'Every change this app makes is listed here. Changes that can be put back have an Undo button.'));
    const list = await get('timeline');
    const detail = (e) => [new Date(e.when).toLocaleString(), e.kind === 'clean' && `${size(e.bytes)} removed, free space ${size(e.before)} to ${size(e.after)}`, e.kind === 'trash' && `${size(e.bytes)}, can be put back from the Recycle Bin`, ['debloat', 'leftovers'].includes(e.kind) && e.detail, !e.undo && !['trash', 'keep', 'leftovers'].includes(e.kind) && 'Cannot be undone here'].filter(Boolean).join(' · ');
    const freed = list.filter((e) => e.kind === 'clean').reduce((n, e) => n + (e.bytes || 0), 0), can = list.filter((e) => e.undo && !e.undone).length;
    if (list.length) return void m.append(h('div', { class: 'stats' }, [['time', 'Changes made', String(list.length)], ['clean', 'Space freed by cleaning', size(freed)], ['tick', 'Can be put back', String(can)]].map(([i, a, b]) => h('section', { class: 'stat' }, h('span', {}, icon(i), a), h('b', { style: 'margin-bottom:0' }, b)))), h('div', { class: 'list' }, list.map((e) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, e.title), h('p', { title: detail(e) }, detail(e))),
      e.undone ? h('span', { class: 'off' }, 'Undone') : e.undo && h('button', { class: 'btn alt', 'aria-label': `Undo: ${e.title}`, onclick: async (ev) => { const r = await act(ev.target, 'Undoing', () => window.ros.undo(e.id), ['startup', 'builtin', 'privacy', 'timeline', 'pc', 'apps', 'junk']); if (r?.store) await fromStore(r); if (r) again('time'); } }, 'Undo')))));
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
    const cur = await window.ros.look(), looks = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Look of the app', style: 'margin:0' }, [['system', 'Same as Windows'], ['light', 'Light'], ['dark', 'Dark']].map(([id, t]) => h('button', { 'data-look': id, 'aria-pressed': String(id === cur), onclick: async () => { const now = await window.ros.look(id); looks.childNodes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.look === now))); } }, t)));
    m.append(h('div', { class: 'sec', style: 'margin-top:32px' }, h('h2', {}, 'Look')), h('div', { class: 'list' }, h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, 'Colors'), h('p', {}, 'Light, dark, or whatever Windows uses.')), looks), h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, 'Language'), h('p', {}, 'Menus, buttons and every diagnosis. Some longer texts are still in English.')), h('select', { id: 'lang', 'aria-label': 'Language', onchange: async (e) => { const p = await window.ros.setPref('lang', e.target.value); await setLang(p.lang); again('about'); } }, Object.entries(LANGS).map(([id, t]) => h('option', { value: id, selected: id === spoken }, t))))));
    m.append(h('div', { class: 'sec', style: 'margin-top:32px' }, h('h2', {}, 'Good to know')), h('div', { class: 'list' },
      h('div', { class: 'row wrap' }, h('div', { class: 't' }, h('h3', {}, 'What the app learned about this PC'), h('p', {}, 'To notice slow changes, it keeps a few numbers: free space, memory in use and the largest programs. They stay on this PC.')), h('button', { class: 'btn alt', 'aria-label': 'Forget what was learned', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; await window.ros.forget(); b.textContent = T('Forgotten'); } }, 'Forget it')),
      h('div', { class: 'row wrap' }, h('div', { class: 't' }, h('h3', {}, 'Your privacy'), h('p', {}, 'No files, names or details of your PC are sent, and nothing is tracked. The app gets its lists from our website, Store pictures from the sites that own them, and updates from GitHub and Windows’ own updater.'))),
      link('Source code', 'See exactly how the app works, on GitHub.', 'code', 'Open'), link('Report a problem', 'Tell us what went wrong or what you would like.', 'problem', 'Open'), link('Website', 'ftfxtechsolutions.com/resource-os', 'page', 'Open')));
  }],
};
