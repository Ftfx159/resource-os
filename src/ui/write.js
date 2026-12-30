'use strict';
// Write a prompt: the page around prompt.js. Everything happens on this PC while the person types.
const TRY = ['write a email to my landlord, the heating is broken since monday', 'plan a trip to japan for 10 days with my family, budget 4000 dollars', 'logo for my coffee shop, modern, blue and gold', 'my python script crash when the file is empty'];
let draftWish = { text: '', ai: 'any', job: '', size: 'auto', hide: false, answers: {} }; // stays while the app is open
PAGES.prompt = ['Write a prompt', async (m) => {
  const s = draftWish, area = h('textarea', { id: 'wish', rows: 3, maxLength: 8000, spellcheck: false, placeholder: 'For example: write a email to my boss, i am sick and cant come tomorrow', value: s.text }), out = h('div', { class: 'made' }), saved = h('div', {});
  const pressed = (box, key, v) => box.childNodes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === v)));
  const seg = (label, key, list) => { const box = h('div', { class: 'tabs', role: 'group', 'aria-label': label }, list.map(([id, t]) => h('button', { ['data-' + key]: id, 'aria-pressed': String(s[key] === id), onclick: () => { s[key] = id; pressed(box, key, id); draw(); } }, t))); return h('div', { class: 'field' }, h('span', { class: 'lab' }, label), box); };
  const ideas = h('div', { class: 'tabs ideas' }, h('span', { class: 'lab' }, 'Try one:'), TRY.map((t) => h('button', { onclick: () => { area.value = t; typed(); area.focus(); } }, t)));
  m.append(head('Write a prompt', 'Say in your own simple words what you want. You get a clear, complete prompt for ChatGPT, Claude, Gemini or any other AI.'),
    h('div', { class: 'field' }, h('label', { class: 'lab', for: 'wish' }, 'What do you want?'), area), ideas,
    h('div', { class: 'two' }, seg('Which AI is it for?', 'ai', Object.entries(Prompt.NAMES)), seg('How detailed?', 'size', [['auto', 'Automatic'], ['short', 'Short'], ['full', 'Detailed'], ['steps', 'In steps']])), out, saved,
    h('p', { class: 'net', style: 'padding:14px 0' }, 'This works without internet and nothing you type is sent. It is not an AI: it follows the rules prompt writers use. The prompt itself is in English, and the answer comes in your language.'));
  const flash = (b, t) => { const was = b.textContent; b.textContent = T(t); setTimeout(() => { b.textContent = was; }, 1800); };
  const copy = (text) => async (e) => { const b = e.currentTarget; if (await window.ros.copyText(text())) flash(b, 'Copied'); };
  const sheet = (title, text, extra) => { const box = h('textarea', { class: 'sheet', readOnly: true, 'aria-label': title, spellcheck: false }); box.value = text; return h('section', { class: 'paper' }, h('div', { class: 'sec' }, h('h2', {}, title), h('div', { class: 'acts' }, extra, h('button', { class: 'btn', 'data-copy': title, onclick: copy(() => box.value) }, 'Copy'))), box); };
  const fit = () => out.querySelectorAll('.sheet').forEach((t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; });
  // The questions stay in place while someone types in them; only the prompt and the numbers are drawn again
  let asked = '', res = h('div', {}), quiz = h('div', {}), r = null, strength = ring('', ''), first = true;
  const result = () => {
    const kind = h('select', { 'aria-label': 'Kind of task', onchange: (e) => { s.job = e.target.value; s.answers = {}; draw(); } }, Prompt.JOBS.map((j) => h('option', { value: j.id, selected: j.id === r.job }, j.name)));
    const full = r.says / r.of, title = r.gaps.length ? r.gaps.length === 1 ? 'Ready. One place is left for you to fill in' : { t: 'Ready. {0} places are left for you to fill in', a: [r.gaps.length] } : 'Ready to use'; strength.set(full); strength.say(`${r.says}/${r.of}`, T('was in your text'));
    const keep = h('button', { class: 'btn alt', onclick: async () => { await window.ros.keepPrompt({ name: area.value, wish: area.value, text: r.stages ? r.stages.map((x, i) => `${i + 1}. ${x.name}\n\n${x.text}`).join('\n\n---\n\n') : r.prompt }); flash(keep, 'Saved'); list().catch(() => {}); } }, 'Save');
    res.replaceChildren(...[h('section', { class: 'hero small' }, strength, h('div', { class: 'body' }, h('h2', { role: 'status' }, title), h('p', {}, r.weak.length ? T({ t: 'Your text left these open: {0}.', a: [r.weak.map((w) => T(w.text)).join(' · ')] }) : T('Your text already said everything a good prompt needs.')), h('label', { class: 'pickjob' }, h('span', {}, 'Kind of task'), kind))),
      r.private && h('section', { class: 'verdict care' }, h('h2', {}, 'There are private details in your text'), h('p', {}, 'An e-mail address, phone number, card number or password does not belong in an AI.'), h('div', { class: 'acts', style: 'margin-top:16px' }, h('button', { class: 'btn', onclick: () => { s.hide = !s.hide; draw(); } }, s.hide ? 'Show them again' : 'Hide them'))),
      r.long && h('p', { class: 'found', style: 'margin-bottom:12px' }, 'This is a big task. “In steps” often gives a better result.')].filter(Boolean),
      ...(r.stages ? [h('p', { class: 'found', style: 'margin-bottom:12px' }, 'Send these one after the other in the same chat. Answer its questions in between.'), keep, ...r.stages.map((x, i) => sheet(`${i + 1}. ${T(x.name)}`, x.text))] : [sheet('Your prompt', r.prompt, keep)]),
      h('div', { class: 'sec', style: 'margin-top:24px' }, h('h2', {}, 'Why this works')), h('ul', { class: 'why' }, r.why.map((w) => h('li', {}, w))), h('div', { class: 'sec', style: 'margin-top:24px' }, h('h2', {}, 'If the first answer is not right')), h('ul', { class: 'why' }, r.next.map((w) => h('li', {}, w)))); fit();
  };
  const questions = () => {
    const sign = r.job + r.fields.map((f) => f.id + f.found).join(); if (sign === asked && quiz.childNodes.length) return; asked = sign;
    quiz.replaceChildren(h('div', { class: 'sec' }, h('h2', {}, 'Make it even better'), h('span', { class: 'found' }, 'Optional')), h('div', { class: 'quiz' }, r.fields.map((f) => { const i = h(f.big ? 'textarea' : 'input', { id: 'q-' + f.id, value: s.answers[f.id] || '', placeholder: f.found || f.hint, maxLength: 4000, oninput: () => { s.answers[f.id] = i.value; later(false); }, ...(f.big ? { rows: 2 } : { type: 'text', autocomplete: 'off' }) }); return h('div', { class: 'field' + (f.big ? ' big' : '') }, h('label', { class: 'lab', for: 'q-' + f.id }, f.label), i); })));
  };
  const draw = (all = true) => {
    s.text = area.value; r = Prompt.build(area.value, { ai: s.ai, job: s.job || undefined, size: s.size, hide: s.hide, answers: s.answers }); ideas.hidden = Boolean(r); if (!r) { out.replaceChildren(); first = true; asked = ''; return; }
    if (first || !res.isConnected) { out.replaceChildren(res, quiz); first = false; if (!calm()) out.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); } result(); if (all) questions();
  };
  let t; const later = (all) => { clearTimeout(t); t = setTimeout(() => draw(all), 160); }, typed = () => { s.job = ''; later(true); }; area.oninput = typed;
  const list = async () => { const l = await window.ros.prompts(); saved.replaceChildren(...(l.length ? [h('div', { class: 'sec', style: 'margin-top:28px' }, h('h2', {}, 'Saved prompts')), h('div', { class: 'list' }, l.map((x) => h('div', { class: 'row' }, h('div', { class: 't' }, h('h3', {}, x.name), h('p', {}, day(x.when))), h('div', { class: 'acts' }, h('button', { class: 'btn alt', 'aria-label': `${T('Copy')}: ${x.name}`, onclick: copy(() => x.text) }, 'Copy'), h('button', { class: 'btn alt', 'aria-label': `${T('Open')}: ${x.name}`, onclick: () => { area.value = x.wish; s.answers = {}; s.job = ''; draw(); m.parentNode.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); } }, 'Open'), h('button', { class: 'btn alt', 'aria-label': `${T('Delete')}: ${x.name}`, onclick: async () => { if (await say('Delete this prompt?', x.name, 'Delete')) { await window.ros.dropPrompt(x.id); list(); } } }, 'Delete')))))] : [])); };
  if (s.text) draw(); await list(); if (!s.text) area.focus({ preventScroll: true });
}];
