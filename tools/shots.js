// npx electron tools/shots.js <folder> [width] [pages] : opens the real app, visits every page, checks it and takes pictures
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = path.resolve(process.argv[2]); fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), kill = setTimeout(() => { console.log('TIMED OUT'); app.exit(2); }, 170000);
app.setPath('userData', fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ros-shots-'))); const only = Number(process.argv[3]) || 0, pages = process.argv[4]?.split(',');
require('../src/main.js'); if (process.env.ROS_LOOK) nativeTheme.themeSource = process.env.ROS_LOOK; // light or dark
if (process.env.ROS_LANG) fs.writeFileSync(path.join(app.getPath('userData'), 'prefs.json'), JSON.stringify({ lang: process.env.ROS_LANG }));
app.whenReady().then(async () => {
  let w; while (!(w = BrowserWindow.getAllWindows()[0])) await wait(50);
  let bad = 0; w.webContents.on('console-message', (e) => { if (e.level === 'error' && !/ERR_|Failed to load resource/.test(e.message)) { bad++; console.log('CONSOLE', e.message); } });
  await wait(1500); const js = (c) => w.webContents.executeJavaScript(c);
  for (const [width, height] of [[1240, 800], [900, 600]].filter(([x]) => !only || x === only)) for (const id of ['home', 'debloat', 'live', 'store', 'checkup', 'changes', 'file', 'access', 'network', 'win11', 'move', 'clean', 'files', 'updates', 'privacy', 'startup', 'apps', 'windows', 'space', 'time', 'about', 'memory', 'details', 'speed', 'battery', 'drivers', 'score', 'watch', 'game', 'prompt', 'restore', 'registry', 'deep', 'defrag', 'browsers', 'disks', 'admin'].filter((x) => !pages || pages.includes(x))) {
    w.setSize(width, height); await js(`show('${id}');0`); if (id === 'prompt') { await wait(500); await js(`(()=>{const a=document.querySelector('#wish');a.value='write a email to my boss bcz im sick and cant come tomorow';a.oninput()})();0`); }
    for (let i = 0; i < 400 && !(await js(`document.querySelector('[data-page="${id}"]')?.dataset.ready && !/Checking/.test(document.querySelector('.n')?.textContent||'') && ![...document.querySelectorAll('.n,.btn')].some(e=>e.textContent==='Checking') && ![...document.querySelectorAll('[data-diag]')].some(e=>e.dataset.state!=='done')`)); i++) await wait(300);
    await wait(id === 'live' ? 9000 : id === 'store' ? 1500 : 900);
    const r = await js(`(()=>{const m=document.querySelector('#main');return{ready:document.querySelector('[data-page]').dataset.ready,spill:m.scrollWidth>m.clientWidth+1,bars:['#main','.side'].some(q=>{const e=document.querySelector(q);return e.offsetWidth-e.clientWidth>2}),by:/Powered by FTFx/.test(document.querySelector('.by').innerText),cut:[...document.querySelectorAll('.tile b,.hero h2,.btn,.side button')].filter(e=>e.scrollWidth>e.clientWidth+1).length,small:[...document.querySelectorAll('button')].filter(b=>b.offsetHeight&&b.offsetHeight<44&&!b.closest('dialog')).length,rows:document.querySelectorAll('.row,.app').length}})()`);
    if (r.ready !== '1' || r.spill || r.cut || r.small || r.bars || !r.by) bad++; console.log(width, id, JSON.stringify(r));
    const seen = await js(`document.querySelector('#nav [aria-current]')?.dataset.id+' '+document.visibilityState+' '+document.querySelector('h1').textContent`); if (process.env.ROS_SAY) console.log('   on screen:', seen); w.webContents.invalidate(); await wait(250); await w.webContents.capturePage(); await wait(150); // a covered window gives its last picture first
    fs.writeFileSync(path.join(out, `${id}-${width}.png`), (await w.webContents.capturePage()).toPNG());
  }
  await js(`show('clean').then(()=>document.querySelector('.head .btn').click());0`); await wait(800);
  if (!(await js(`document.querySelector('#dlg').open`))) { console.log('preview note did not open'); bad++; }
  fs.writeFileSync(path.join(out, 'note.png'), (await w.webContents.capturePage()).toPNG());
  clearTimeout(kill); console.log(bad ? bad + ' PROBLEMS' : 'ALL OK'); app.exit(bad ? 1 : 0);
});
