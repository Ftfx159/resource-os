// The diagnosis. Facts Windows gives go in, plain answers come out: what is wrong, how we know, and what fixes it.
// Every rule needs evidence. When Windows does not say, the answer is "not known", never a guess. Looking changes nothing.
const fs = require('node:fs/promises'), dns = require('node:dns');
const checks = require('./checks'), { exe } = require('./measure');
const GB = 1024 ** 3, DAY = 86400000, HOUR = 3600000;
// A sentence with its numbers apart, so that it can be shown in every language
const S = (t, ...a) => ({ t, a });
const plain = (x) => (typeof x === 'string' ? x : x.t.replace(/\{(\d)\}/g, (_m, i) => plain(String(x.a[i]))));
const gb = (b) => `${(b / GB).toFixed(b / GB >= 100 ? 0 : 1)} GB`, pct = (n) => `${Math.round(n * 100)}%`;
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const SAVER = 'a1841308-3541-4fab-bc81-f71556f20b4a'; // Windows' own power saver plan, the same on every PC
// What a stop code points to. Codes that can mean anything are not in the list.
const STOP = { memory: [0x1a, 0x4e, 0x12b, 0x124], driver: [0x9f, 0xd1, 0xc4, 0x133, 0x10d, 0xea, 0x116, 0x117, 0x119, 0x141, 0xce, 0x10e], drive: [0x7a, 0x77, 0x24, 0x7b, 0xf4, 0x154] };
const isStop = (kind, l) => (l || []).filter((x) => STOP[kind].includes(x.code)).length;

// level 2 = act now, 1 = worth attention. state: look (a fault), tip (could be better), unknown, good
const RULES = {
  battery({ battery: b, busy }, add) {
    if (b === undefined) return; if (!b || !b.design || !b.full) return;
    const left = Math.min(1, b.full / b.design), l = b.live;
    if (left < 0.6) add('look', 'The battery is worn', S('It holds {0} of what it did when new. Expect short battery life. A new battery fixes this; no program can.', pct(left)), { level: left < 0.4 ? 2 : 1 });
    else add('good', 'Battery health', S('It holds {0} of what it did when new.', pct(left)));
    if (l?.online && !l.charging && l.out > 1000) add('look', 'The charger is too weak', S('It is plugged in, but the battery still loses {0} W. Use the charger that came with the PC, or a stronger one.', (l.out / 1000).toFixed(1)));
    else if (l?.online && !l.charging && b.now < 50) add('look', 'Plugged in, but not charging', S('The battery stays at {0}. Check the cable and the socket. Some makers also have a charge limit in their own app.', b.now + '%'));
    if (l && !l.online && l.out > 0) {
      const hours = b.full / l.out, top = busy?.cpu?.[0];
      if (hours < 2 && left >= 0.6) add('look', 'The battery empties fast right now', S(top ? 'At {0} W, a full battery lasts about {1} hours. {2} is working the hardest.' : 'At {0} W, a full battery lasts about {1} hours. A darker screen helps most.', (l.out / 1000).toFixed(1), hours.toFixed(1), top?.name));
    }
    const h = (b.history || []).filter((x) => x.full > 0 && x.design > 0), now = h.at(-1);
    if (now) { const from = h.find((x) => Date.parse(now.day) - Date.parse(x.day) <= 60 * DAY); if (from && Date.parse(now.day) - Date.parse(from.day) >= 14 * DAY && (from.full - now.full) / now.design > 0.15) add('look', 'The battery is wearing unusually fast', S('It lost {0} of its size since {1}. If it is under warranty, ask the maker now.', pct((from.full - now.full) / now.design), from.day), { level: 2 }); }
  },
  memory({ pc, busy, memory: m, signs, trend }, add) {
    if (pc) {
      const used = pc.memUsed / pc.memTotal, top = busy?.memory?.[0];
      if (used > 0.85) add('look', 'Memory is nearly full', top ? S('{0} is in use, so programs are slow to switch. {1} uses the most ({2}). Closing it helps most.', pct(used), top.name, gb(top.bytes)) : S('{0} is in use, so programs are slow to switch.', pct(used)), { level: used > 0.93 ? 2 : 1, go: 'memory' });
      else if (trend?.usual && used - trend.usual > 0.2) add('tip', 'More memory in use than usual', S('{0} is in use now. On this PC it is usually about {1}.', pct(used), pct(trend.usual)), { go: 'memory' });
      else add('good', 'Memory in use', S('{0} is in use. There is room for more programs.', pct(used)));
      if (pc.memTotal < 7 * GB) add('tip', 'Little memory for today’s programs', S('This PC has {0}. 8 GB or more makes the biggest difference with many tabs or programs.', gb(pc.memTotal)));
    }
    if (m?.limit > 0 && m.promised / m.limit > 0.9) add('look', 'Windows is running out of memory to promise', S('{0} of the memory and page file is promised to programs. Programs may close by themselves. Close some, or restart.', pct(m.promised / m.limit)), { level: 2 });
    for (const g of trend?.growing || []) add('look', S('{0} keeps taking more memory', g.name), S('It went from {0} to {1} in {2} hours without giving any back. Close it and open it again.', gb(g.from), gb(g.to), g.hours));
    if (!signs) return; const st = (signs.sticks || []).filter((s) => s.bytes > 0), hw = isStop('memory', signs.stops);
    if (hw) add('look', 'Windows stopped because of a memory or hardware fault', S('Times in the last 30 days: {0}. Windows’ own memory test shows whether a memory module is bad.', hw), { level: 2, fix: { kind: 'memtest' } });
    if (st.length === 1 && signs.slots >= 2) add('tip', 'Only one memory module', 'Two matching modules let the processor read both at once. That helps most in games and with built-in graphics.');
    const slow = st.find((s) => s.now && s.speed - s.now > s.speed * 0.15); if (slow) add('tip', 'Memory runs below its speed', S('It is made for {0} MT/s and runs at {1}. The BIOS often has a setting for this, named XMP or EXPO, when the processor supports it.', slow.speed, slow.now));
  },
  speed({ pc, busy, startup, signs, gone }, add) {
    const hog = busy?.cpu?.find((p) => p.cpu >= 40); if (hog) add('look', S('{0} keeps the processor busy', hog.name), S('It uses {0} of the whole processor right now. If you are not using it, close it.', `${Math.round(hog.cpu)}%`), { go: 'live' });
    if (busy?.disk >= 90) add('look', 'The drive is at its limit right now', S('It was busy {0} of the time. Everything waits for it. Look again in a few minutes: updates and virus scans end by themselves.', busy.disk + '%'));
    if (busy && !hog && !(busy.disk >= 90)) add('good', 'Processor and drive', 'Nothing is keeping them busy right now.');
    if (startup) {
      const on = startup.filter((s) => s.enabled).length;
      if (on > 12) add('look', 'Many programs start with Windows', S('{0} programs open by themselves. Switching some off makes signing in faster.', on), { go: 'startup' }); else add('good', 'Programs that start with Windows', S('{0} open by themselves. That is a normal number.', on));
      if (gone?.length) add('tip', 'Startup entries that lead nowhere', S('The program is gone, but Windows still tries to open it: {0}.', gone.slice(0, 3).join(', ')), { go: 'startup' });
    }
    if (pc) { const days = Math.floor(pc.uptime / 86400); if (days >= 14) add('look', 'No restart for a long time', S('Running for {0} days. A restart clears memory and finishes updates.', days)); }
    if (!signs) return;
    if (signs.counts.slow >= 5) add('tip', 'The processor slowed itself down', S('Its firmware did this {0} times in 30 days, because of heat or the power supply. Clean the fans and use the original charger.', signs.counts.slow));
    if (signs.plan?.toLowerCase() === SAVER) add('tip', 'The power saver plan is on', 'It makes the PC slower to save electricity. Choose Balanced for normal work.', { fix: { kind: 'page', to: 'powersleep' } });
    if (String(signs.disk).split('|')[1] === '1') add('tip', 'Windows is on a hard disk', 'Moving Windows to a solid state drive (SSD) is the biggest speed-up an older PC can get.');
  },
  drives({ pc, health, signs, trend }, add) {
    if (pc) { const free = pc.diskFree / pc.diskTotal, low = free < 0.1 || pc.diskFree < 15 * GB; add(low ? 'look' : 'good', low ? 'Almost no free space' : 'Free space', S(low ? '{0} is free on {1}. Windows slows down and updates fail when the drive is nearly full.' : '{0} is free on {1}. That is enough for Windows to work well.', gb(pc.diskFree), pc.drive), low ? { go: 'clean', level: pc.diskFree < 5 * GB ? 2 : 1 } : {}); if (!low && trend?.fullIn) add('tip', 'The drive is filling up', S('At the pace of the last weeks it is full in about {0} days.', trend.fullIn), { go: 'space' }); }
    const bad = (health?.drives || []).filter((d) => d.status && d.status !== 'OK'), c = signs?.counts, warn = signs && !['', '0', undefined].includes(String(signs.disk).split('|')[8]);
    if (bad.length || warn || c?.dying) add('look', 'A drive warns that it is failing', S('{0}: copy your important files to another place now, then replace the drive.', bad[0]?.name || 'Windows’ drive'), { level: 2 });
    if (c?.bad) add('look', 'A drive has damaged places', S('Windows could not read {0} blocks in 30 days. Copy your important files, then let Windows check the drive.', c.bad), { level: 2, fix: { kind: 'chkdsk' } });
    if (c?.files) add('look', 'Windows found damage in the file system', S('It wrote this down {0} times in 30 days. Windows can check it and repair it while you work.', c.files), { level: 2, fix: { kind: 'chkdsk' } });
    if (c?.retry >= 5) add('look', 'A drive answers late or not at all', S('Windows had to ask again {0} times in 30 days. Check the cable. With a USB drive, try another port.', c.retry));
    const n = isStop('drive', signs?.stops); if (n) add('look', 'Windows stopped because a drive did not answer', S('Times in the last 30 days: {0}. Copy your important files, then let Windows check the drive.', n), { level: 2, fix: { kind: 'chkdsk' } });
    if (health && !health.drives?.length) add('unknown', 'Drives', 'Windows did not report on the drives.'); else if (health && signs && !bad.length && !warn && !c.dying && !c.bad && !c.files && c.retry < 5 && !n) add('good', 'Drives', S('{0} checked. Windows wrote down no fault in 30 days.', health.drives.length));
  },
  drivers({ drivers: d, signs }, add, now) {
    if (d) {
      for (const p of d.problems.filter((x) => !x.off)) add('look', p.name, p.text, { go: 'drivers', level: p.missing ? 2 : 1, fix: p.id && p.again ? { kind: 'restartdevice', id: p.id } : null });
      if (!d.problems.some((x) => !x.off)) add('good', 'Devices', S('{0} drivers checked. Windows reports no device with a problem.', d.list.length));
      for (const g of d.list.filter((x) => x.kind === 'Graphics' && /nvidia|amd|advanced micro|intel/i.test(x.by) && x.date)) { const years = (now - Date.parse(g.date)) / (365 * DAY); if (years >= 2) add('tip', S('Old graphics driver: {0}', g.name), S('It is from {0}. The maker’s page may have a newer one, which helps with games and video.', g.date), { go: 'drivers' }); }
    }
    if (!signs) return; const n = isStop('driver', signs.stops);
    if (n) add('look', 'Windows stopped because of a driver', S('Times in the last 30 days: {0}. Updating the drivers fixes this most often.', n), { go: 'drivers', level: 2 });
    if (signs.counts.gpu >= 2) add('look', 'The graphics driver keeps stopping', S('It stopped and came back {0} times in 30 days. Install the newest one from its maker.', signs.counts.gpu), { go: 'drivers' });
  },
  crashes({ signs }, add) {
    if (!signs) return; const other = signs.stops.filter((x) => !Object.values(STOP).flat().includes(x.code)).length;
    if (other) add('look', 'Windows stopped with a blue screen', S('Times in the last 30 days: {0}. Windows can check its own files and repair them.', other), { level: 2, fix: { kind: 'repair' } });
    if (signs.counts.off >= 2) add('look', 'The PC switched off without shutting down', S('Times in the last 30 days: {0}, with no error from Windows. That is a power cut, a loose cable, heat, or holding the power button.', signs.counts.off));
    if (signs.counts.hardware) add('look', 'The hardware reported errors', S('Windows wrote down {0} hardware errors in 30 days. Undo any overclocking, and check that the PC does not get too hot.', signs.counts.hardware), { level: 2 });
    const apps = signs.apps.filter((a) => a.count >= 3 && /\.exe$/i.test(a.name)); for (const a of apps.slice(0, 3)) add('look', S('{0} keeps stopping', a.name), S('It stopped working {0} times in 14 days. Update it, or remove it if you do not need it.', a.count), { go: 'updates' });
    if (!signs.stops.length && signs.counts.off < 2 && !signs.counts.hardware && !apps.length) add('good', 'Crashes', 'No blue screen and no program that keeps stopping.');
  },
  internet({ internet: n, web, wifi, signs }, add) {
    if (!n) return; const on = n.adapters.filter((a) => a.real), main = n.adapters.find((a) => a.gateway), own = main || on[0], w = (wifi || []).find((x) => x.on), again = own?.real && own.id ? { kind: 'restartdevice', id: own.id } : null;
    const loss = (p) => (p?.sent ? 1 - p.back / p.sent : null), far = n.far.filter((p) => p.back), online = web?.ok || far.length > 0;
    if (n.stopped.length) add('look', 'A part of Windows needed for internet is switched off', S('{0} is disabled. Some “tweak” tools do this. Set it back to automatic in Windows Services.', n.stopped.join(', ')), { level: 2 });
    if (!on.length && !main) { add('look', 'Not connected', n.off.length ? S('{0} is switched off in Windows. Switch it on in Settings.', n.off[0]) : 'No cable is plugged in and no Wi-Fi is joined.', { level: 2, fix: { kind: 'page', to: 'network-status' } }); return; }
    if (own?.lost || (!main && !online)) add('look', 'The router did not give this PC an address', 'Restart the router first. If other devices work, restart the network adapter of this PC.', { level: 2, fix: again });
    if (web?.portal) add('look', 'This network wants you to sign in', 'Hotels and cafés do this. Open any page in your browser and sign in there.', { level: 2 });
    else if (online && web && !web.dns) add('look', 'Names of websites are not found', 'The internet works, but the service that finds websites (DNS) does not answer. Clearing the saved answers often helps. If not, restart the router.', { level: 2, fix: { kind: 'dns' } });
    else if (web?.dns && web.dnsMs > 250) add('look', 'Finding websites is slow', S('It takes {0} ms before a page can even start to load. Clear the saved answers, or restart the router.', Math.round(web.dnsMs)), { fix: { kind: 'dns' } });
    if (!online && main) add('look', 'No internet behind the router', 'This PC reaches the router, but the router does not reach the internet. Restart the router. If that does not help, ask your internet provider.', { level: 2 });
    const r = n.router, rl = loss(r), rms = mid(r?.ms || []), fl = far.length ? Math.min(...far.map(loss)) : null, fms = far.length ? Math.min(...far.map((p) => mid(p.ms))) : null;
    // Many routers do not answer at all. Only a router that answers sometimes says something about the connection.
    const near = r?.back > 0 && (rl >= 0.15 || rms > 40);
    if (near) add('look', main.wifi ? 'The Wi-Fi between this PC and the router is poor' : 'The cable to the router has a problem', S('{0} of the test signals were lost and the rest took {1} ms. Next to the router it should be under 10 ms.', pct(rl), rms), { fix: again });
    else if (fl >= 0.15) add('look', 'The internet line loses data', S('{0} of the test signals were lost beyond your router. Calls and games stutter. Restart the router, then ask your provider.', pct(fl)));
    else if (fms > 120) add('look', 'The internet answers slowly', S('Signals take {0} ms. A VPN, mobile internet or satellite can cause this.', fms));
    if (w && !w.blocked) {
      if (w.signal < 45) add('look', 'Weak Wi-Fi signal', S('{0}. Move closer to the router, or put it higher and in the open.', w.signal + '%'));
      if (w.weak) add('look', 'This Wi-Fi is not safe', S('Its protection is “{0}”. Others can read along. Set the router to WPA2 or WPA3.', w.safe), { level: 2 });
      if (w.signal >= 45 && w.band === '2.4 GHz' && w.down < 100) add('tip', 'You are on the slower Wi-Fi band', S('The link runs at {0} Mbps on 2.4 GHz. If your router also has a 5 GHz network, join that one.', Math.round(w.down)));
    }
    if (signs?.wifi >= 8) add('look', 'The Wi-Fi keeps dropping', S('The Wi-Fi driver let go {0} times in 7 days. Update the Wi-Fi driver, or restart the adapter.', signs.wifi), { go: 'drivers', fix: main?.wifi ? again : null });
    if (main && !main.wifi && main.real && main.bits > 0 && main.bits <= 1e8 && /gbe|gigabit|2\.5g/i.test(main.name)) add('look', 'The cable connection runs at a tenth of its speed', 'The adapter can do 1,000 Mbps but runs at 100. That is nearly always a damaged or old cable.');
    if (n.proxy) add('tip', 'Your internet goes through another computer', S('A proxy is set: {0}. Companies do this. If you did not set it, switch it off, because unwanted software does this too.', n.proxy), { fix: { kind: 'page', to: 'network-proxy' } });
    if (online && !near && !(fl >= 0.15) && web?.dns !== false && !web?.portal) add('good', 'Internet', fms != null ? S('Connected. Signals reach the internet and come back in {0} ms.', fms) : 'Connected. Websites answer.');
  },
  safety({ health, signs }, add, now) {
    if (health) {
      if (!health.antivirus) add('unknown', 'Antivirus', 'This version of Windows does not say which antivirus is on.');
      else { const on = health.antivirus.filter((a) => a.on), ok = on.find((a) => !a.old); if (!on.length && health.shut) add('look', 'Something switched Microsoft Defender off', 'A rule in Windows keeps it off, and no other antivirus is on. Harmful software does this, and so do some “tweak” tools. If this is not a company PC, scan it with Microsoft Safety Scanner or reset Windows.', { level: 2, fix: { kind: 'page', to: 'scanner' } }); else if (!on.length) add('look', 'No antivirus is on', 'Windows does not report any antivirus as switched on. Open Windows Security to check.', { level: 2, fix: { kind: 'page', to: 'windowsdefender' } }); else if (!ok) add('look', 'The antivirus is out of date', S('{0} is on, but it needs an update.', on[0].name), { fix: { kind: 'page', to: 'windowsdefender' } }); else add('good', 'Antivirus', S('{0} is on and up to date.', ok.name)); }
      const fw = health.firewall || []; if (!fw.length) add('unknown', 'Firewall', 'Windows did not say whether the firewall is on.'); else if (fw.every(Boolean)) add('good', 'Firewall', 'On for every kind of network.'); else add('look', 'The firewall is off', 'The Windows firewall is off for at least one kind of network. This is fine only if another firewall is in charge.', { fix: { kind: 'page', to: 'windowsdefender' } });
      const age = health.updated ? Math.floor((now - Date.parse(health.updated)) / DAY) : null;
      if (age == null || age < 0) add('unknown', 'Windows updates', 'Windows did not give a date for its last update.'); else if (age > 45) add('look', 'Windows was not updated for a long time', S('The last update was {0} days ago. Updates close security holes.', age), { fix: { kind: 'page', to: 'windowsupdate' } }); else add('good', 'Windows updates', S('The last update was {0} days ago.', age));
    }
    if (signs?.restart) add('tip', 'A restart is waiting', 'Windows has updates that finish only after a restart.');
  },
};
const AREAS = Object.keys(RULES), ORDER = ['look', 'tip', 'unknown', 'good'];
function diagnose(facts, areas = AREAS, now = Date.now()) {
  const out = []; for (const area of areas) RULES[area](facts, (state, title, text, more = {}) => out.push({ id: `${area}:${out.length}`, area, state, title, text, level: more.level || (state === 'look' ? 1 : 0), go: more.go || null, fix: more.fix || null }), now);
  return out.sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.level - a.level);
}

// Does the web answer, and does the service that finds websites? The address is Microsoft's own, the one Windows uses for this.
async function web({ get = fetch, resolve = (n) => dns.promises.resolve4(n), now = () => performance.now() } = {}) {
  const limit = (p, ms) => Promise.race([p, new Promise((_r, no) => setTimeout(() => no(new Error('late')), ms).unref?.())]), took = []; let found = 0;
  for (const n of ['www.msftconnecttest.com', 'www.microsoft.com', 'www.cloudflare.com']) { const t = now(); try { await limit(resolve(n), 4000); found++; took.push(now() - t); } catch { /* counted below */ } }
  let ok = false, portal = false; try { const r = await get('http://www.msftconnecttest.com/connecttest.txt', { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(6000) }), x = r.ok ? await r.text() : ''; ok = x.trim() === 'Microsoft Connect Test'; portal = !ok && (r.status === 511 || (r.status >= 300 && r.status < 400) || /<html/i.test(x)); } catch { /* no answer */ }
  if (!ok && !portal) try { ok = (await get('https://www.cloudflare.com/cdn-cgi/trace', { cache: 'no-store', signal: AbortSignal.timeout(6000) })).ok; } catch { /* no answer */ }
  return { ok, portal, dns: found > 0 || ok, dnsMs: mid(took) ?? 0 };
}
// Startup entries whose program is no longer there. A place that cannot be read is not "gone".
async function gone(startup) { const l = await Promise.all((startup || []).filter((s) => s.enabled && !/\.lnk$/i.test(s.command)).map(async (s) => { const f = exe(s.command); if (!/^[a-z]:\\/.test(f)) return null; try { await fs.access(f); return null; } catch (e) { return e.code === 'ENOENT' ? s.name : null; } })); return l.filter(Boolean); }

// Each fact is read once, and shared by every rule that needs it. A reading that fails is left out; the others go on.
const one = (what) => async () => (await checks.readPc(what))[0] ?? null;
const READ = { pc: () => checks.pc(), startup: () => checks.startup(), busy: one('busy'), health: one('health'), signs: one('signs'), battery: one('batteries'), memory: one('memory'), internet: one('internet'), web: () => web(), drivers: async () => require('./drivers').shape((await checks.readPc('drivers'))[0]), wifi: async () => require('./speed').wifi((await checks.readPc('wifi'))[0].wifi) };
const NEEDS = { battery: ['battery', 'busy'], memory: ['pc', 'busy', 'memory', 'signs'], speed: ['pc', 'busy', 'startup', 'signs'], drives: ['pc', 'health', 'signs'], drivers: ['drivers', 'signs'], crashes: ['signs'], internet: ['internet', 'web', 'wifi', 'signs'], safety: ['health', 'signs'] };
async function look(areas = AREAS, { read = READ, learn = null, report = () => {}, gap = 0 } = {}) {
  const want = [...new Set(areas.flatMap((a) => NEEDS[a]))], facts = {}, failed = []; let n = 0;
  const queue = [...want], work = async () => { while (queue.length) { const k = queue.shift(); try { facts[k] = await read[k](); } catch { failed.push(k); } report({ part: ++n / want.length }); if (gap) await new Promise((r) => setTimeout(r, gap)); } };
  await Promise.all([1, 2, 3, 4].map(work)); // four at a time, so that looking does not slow the PC down
  if (facts.startup) facts.gone = await gone(facts.startup);
  if (learn) { if (facts.pc && facts.busy) await learn.add(facts).catch(() => {}); facts.trend = await learn.trend().catch(() => null); }
  return { when: Date.now(), facts, failed, findings: diagnose(facts, areas) };
}
module.exports = { diagnose, look, web, gone, plain, AREAS, NEEDS, RULES, STOP, HOUR };
