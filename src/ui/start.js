'use strict';
const NAV = [['', ['home', 'checkup', 'debloat', 'memory', 'prompt', 'store']], ['Your PC', ['details', 'disks', 'admin', 'live', 'score', 'battery', 'drivers', 'speed']], ['Tidy up', ['clean', 'deep', 'browsers', 'registry', 'defrag', 'files', 'updates', 'startup', 'apps', 'windows', 'space']], ['Stay safe', ['restore', 'privacy', 'watch', 'changes', 'file', 'access', 'network']], ['More', ['game', 'move', 'win11', 'time', 'about']]];
const NAVICON = { disks: 'disks', admin: 'admin', restore: 'restore', registry: 'registry', deep: 'deep', defrag: 'defrag', browsers: 'browsers', prompt: 'prompt', memory: 'memory', details: 'pcinfo', score: 'score', battery: 'battery', drivers: 'driver', speed: 'wifi', watch: 'watch', game: 'game', debloat: 'debloat', live: 'live', access: 'camera', network: 'online', move: 'move', win11: 'fit', checkup: 'checkup', changes: 'changes', file: 'file', home: 'home', store: 'store', clean: 'clean', startup: 'start', apps: 'apps', windows: 'windows', space: 'space', time: 'time', files: 'files', updates: 'updates', privacy: 'privacy', about: 'about' };
let turn = 0, here = '', storeCat = 'software', fileToCheck = null;
// After a change: show the page afresh, but only if the person is still on it
const again = (id) => { if (here === id) show(id); };
async function show(id) {
  here = id; const mine = ++turn, m = $('#main'), page = h('div', { 'data-page': id });
  document.querySelectorAll('#nav button').forEach((b) => (b.dataset.id === id ? (b.setAttribute('aria-current', 'page'), b.scrollIntoView({ block: 'nearest' })) : b.removeAttribute('aria-current')));
  slide();
  m.replaceChildren(page); m.scrollTop = 0;
  try { await PAGES[id][1](page); page.dataset.ready = '1'; } catch { page.querySelectorAll('.loader, .job:not(.done), .head button:disabled').forEach((e) => e.remove()); if (mine === turn) page.append(empty('This check did not work', 'Open the page again to retry. Nothing on this PC was changed.')); page.dataset.ready = 'error'; }
}
// The white marker slides from the old menu entry to the new one
const mark = h('i', { class: 'mark', 'aria-hidden': 'true' });
const slide = () => { const b = $('#nav [aria-current]'); mark.hidden = !b; if (b) { mark.style.transform = `translateY(${b.offsetTop}px)`; mark.style.height = `${b.offsetHeight}px`; } };
// Resting on an entry starts its reading, so the page is there sooner
let rest = null; $('#nav').addEventListener('pointerover', (e) => { clearTimeout(rest); const id = e.target.closest('button')?.dataset.id; if (id && id !== here) rest = setTimeout(() => window.ros.ahead(id).catch(() => {}), 140); }); $('#nav').addEventListener('pointerleave', () => clearTimeout(rest));
const menu = () => { drawMenu(); $('#nav').prepend(mark); slide(); };
const drawMenu = () => $('#nav').replaceChildren(...NAV.flatMap(([title, ids]) => [title && h('p', { class: 'navt' }, title), ...ids.map((id) => h('button', { 'data-id': id, onclick: () => show(id) }, icon(NAVICON[id]), PAGES[id][0]))]).filter(Boolean));
// The language button at the top: every language by its own name
const LB = $('#lang-b'), LM = $('#langs'), ENGLISH = { en: 'English', de: 'German', fr: 'French', ja: 'Japanese', ko: 'Korean', hi: 'Hindi', es: 'Spanish', pt: 'Portuguese' }; let ver = '';
const langButton = () => { $('#lang-n').textContent = LANGS[spoken]; LB.setAttribute('aria-label', `${T('Language')}: ${LANGS[spoken]}`); LB.title = T('Language'); LM.setAttribute('aria-label', T('Language')); };
const langShut = (back) => { LM.hidden = true; LB.setAttribute('aria-expanded', 'false'); if (back) LB.focus(); };
const pickLang = async (id) => { const p = await window.ros.setPref('lang', id); await setLang(p.lang); if (here) again(here); };
LB.onclick = () => { if (!LM.hidden) return langShut(); LM.replaceChildren(...Object.entries(LANGS).map(([id, t]) => h('button', { role: 'menuitemradio', 'aria-checked': String(id === spoken), lang: id, 'data-lang': id, onclick: () => { langShut(true); pickLang(id); } }, h('span', {}, t), h('small', { lang: 'en' }, id === 'en' ? '' : ENGLISH[id]), id === spoken ? icon('tick') : h('span', {})))); LM.hidden = false; LB.setAttribute('aria-expanded', 'true'); LM.querySelector('[aria-checked=true]').focus(); };
LM.onkeydown = (e) => { const l = [...LM.children], i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 + l.length, Home: 0, End: l.length - 1 }[e.key]; if (to != null) { e.preventDefault(); l[to % l.length].focus(); } else if (e.key === 'Escape') langShut(true); else if (e.key === 'Tab') langShut(); };
addEventListener('pointerdown', (e) => { if (!LM.hidden && !LM.contains(e.target) && !LB.contains(e.target)) langShut(); }); addEventListener('blur', () => langShut());
// The language first, then the first page
const setLang = async (id) => { await speakIn(id); $('#find').childNodes.forEach((n) => { if (n.nodeType === 3) n.textContent = T('Find a tool'); }); JQ.placeholder = T('What would you like to do?'); menu(); langButton(); $('#ver').textContent = ver ? `${T('Version')} ${ver}` : ''; };
Promise.all([window.ros.prefs().then((p) => p.lang, () => 'en'), window.ros.about().then((a) => { ver = a.version; }, () => {})]).then(([l]) => setLang(l)).then(() => show('home'));
// Light or dark, one click at the top right
const dark = matchMedia('(prefers-color-scheme:dark)'), sayLook = () => { const t = T(dark.matches ? 'Switch to the light look' : 'Switch to the dark look'); $('#theme').setAttribute('aria-label', t); $('#theme').title = t; };
$('#theme').onclick = async () => { const now = await window.ros.look(dark.matches ? 'light' : 'dark'); document.querySelectorAll('[data-look]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.look === now))); }; dark.onchange = sayLook; sayLook();
// Find a tool: Ctrl+K from anywhere, then type what you want in your own words
const WORDS = { disks: 'partition volume resize extend shrink split merge format diskpart letter c drive d drive hdd ssd usb unallocated', admin: 'administrator services tasks scheduler accounts users shares event viewer device manager console tools', restore: 'system restore point backup go back rollback create delete old', registry: 'regedit registry cleaner fix invalid dead entries leftover', deep: 'disk deep cleaner windows update dumps logs hibernation hiberfil windows.old', defrag: 'defragment defragmentation disk hdd ssd trim optimize drive speed', browsers: 'chrome edge firefox brave extension add-on adware popup notification cookies history cache cleanup', prompt: 'ai chatgpt claude gemini prompt generator engineer text write ask', memory: 'ram optimizer free up standby cleaner boost defrag', details: 'cpu-z hardware specs processor motherboard bios graphics ram serial model', score: 'before after startup time weekly report compare', battery: 'laptop health wear cycles', drivers: 'device update missing install nvidia amd intel realtek', speed: 'internet slow problem dns router test wifi signal ping download upload', watch: 'notify alert background tray widget weekly', game: 'gaming boost pause fps', debloat: 'bloatware ads tracking telemetry candy tiktok remove clean windows 10 11 copilot', live: 'graph cpu processor memory ram task manager monitor performance busy', home: 'start overview', store: 'download free software apps games', checkup: 'slow lag health test diagnose fix repair error crash blue screen antivirus battery report check-up', changes: 'new programs malware added removed', file: 'virus signature sha256 download genuine safe', access: 'camera microphone webcam location privacy spy', network: 'internet connections online wifi data', clean: 'temporary junk cache recycle bin free space', files: 'duplicates big large copies', updates: 'upgrade newer version winget', startup: 'boot faster autostart sign in', privacy: 'ads tracking telemetry suggestions', apps: 'uninstall remove program', windows: 'bloatware built-in remove', space: 'disk folder size full', move: 'backup transfer reinstall list new computer', win11: 'windows 11 upgrade tpm secure boot', time: 'undo history restore put back', about: 'version help update website github' };
const J = $('#jump'), JQ = $('#jump-q'), JL = $('#jump-l'); let at = 0, hits = [];
function jumpDraw() {
  const q = JQ.value.trim().toLowerCase().split(/\s+/).filter(Boolean), score = (id) => { const n = T(PAGES[id][0]).toLowerCase(), t = n + ' ' + PAGES[id][0].toLowerCase() + ' ' + WORDS[id]; return q.every((w) => t.includes(w)) ? (n.startsWith(q[0] || '') ? 0 : n.includes(q[0] || '') ? 1 : 2) : 9; };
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
window.ros.on('newVersion', fresh); window.ros.on('goto', (id) => { if (['about', 'watch', 'score', 'game'].includes(id)) show(id); });
window.ros.about().then((a) => fresh(a.news), () => {});
// The widget can also be hidden on the widget itself or beside the clock
window.ros.on('prefs', (p) => document.querySelectorAll('[data-pref]').forEach((b) => { b.checked = p[b.dataset.pref]; }));
