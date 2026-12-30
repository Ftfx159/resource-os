// Internet speed, measured with Cloudflare's public test servers. It runs only when the person starts it, and with a limit on data.
const HOST = 'https://speed.cloudflare.com', MAX_DOWN = 200e6, MAX_UP = 60e6;
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
// Speed from the moment the connection is warm. marks = [milliseconds, bytes so far]
function rate(marks, warm = 1000) { if (marks.length < 2) return null; const end = marks.at(-1), from = marks.find(([t]) => t >= warm && t < end[0] * 0.6) || marks[0], ms = end[0] - from[0]; return ms > 0 ? (end[1] - from[1]) * 8 / ms / 1000 : null; }
async function run({ report = () => {}, stopped = () => false, get = fetch, now = () => performance.now(), time = 8000 } = {}) {
  let used = 0, loading = true; const ask = async (u, o) => { const r = await get(HOST + u, { cache: 'no-store', ...o, signal: o?.signal || AbortSignal.timeout(15000) }); if (r.status === 429) throw Object.assign(new Error('busy'), { busy: true }); if (!r.ok) throw new Error('no answer'); return r; };
  try {
    const pings = []; for (let i = 0; i < 9 && !stopped(); i++) { const t = now(); await (await ask('/__down?bytes=0')).arrayBuffer(); if (i) pings.push(now() - t); report({ phase: 'ping', part: i / 90, value: median(pings) }); }
    const work = async (phase, from, to, one) => {
      const c = new AbortController(), t0 = now(), marks = [[0, 0]]; let sum = 0, over = false; const quit = () => over || stopped() || now() - t0 > time, end = setTimeout(() => { over = true; c.abort(); }, time + 200);
      const add = (n) => { sum += n; used += n; marks.push([now() - t0, sum]); report({ phase, part: from + (to - from) * Math.min(1, (now() - t0) / time), value: rate(marks) }); };
      try { const r = await Promise.allSettled(Array.from({ length: 4 }, () => one({ add, quit, signal: c.signal, sum: () => sum }))), bad = r.find((x) => x.status === 'rejected' && x.reason?.name !== 'AbortError'); if (bad && sum < 1e5) throw bad.reason; } finally { clearTimeout(end); c.abort(); }
      return rate(marks);
    };
    // While the line is full, how long does a tiny question take? That is what a call or a game feels during a download.
    const full = []; const side = (async () => { while (loading) { const t = now(); try { await (await ask('/__down?bytes=0')).arrayBuffer(); if (loading) full.push(now() - t); } catch { /* the test itself says when something is wrong */ } await new Promise((r) => setTimeout(r, 300)); } })();
    const down = await work('down', 0.1, 0.6, async (w) => { while (!w.quit() && w.sum() < MAX_DOWN) { const r = await ask('/__down?bytes=25000000', { signal: w.signal }); for await (const b of r.body) { w.add(b.length); if (w.quit() || w.sum() >= MAX_DOWN) return; } } });
    loading = false; side.catch(() => {});
    const up = stopped() ? null : await work('up', 0.6, 1, async (w) => { let n = 128e3; while (!w.quit() && w.sum() < MAX_UP) { const t = now(); await ask('/__up', { method: 'POST', body: new Uint8Array(n), signal: w.signal }); w.add(n); if (now() - t < 400 && n < 4e6) n *= 2; } });
    if (stopped()) return { stopped: true };
    return { ping: median(pings), full: full.length > 3 ? median(full.slice(1)) : null, jitter: pings.length > 1 ? pings.slice(1).reduce((a, p, i) => a + Math.abs(p - pings[i]), 0) / (pings.length - 1) : null, down, up, used };
  } catch (e) { loading = false; throw new Error(e.busy ? 'The test server asks for a short break. Try again in a few minutes.' : 'The test server could not be reached. Check your internet connection and try again.'); }
}
const good = (d) => (d >= 100 ? 'Fast enough for a busy home: 4K video, games and large downloads at the same time.' : d >= 25 ? 'Good for 4K video, video calls and working from home.' : d >= 8 ? 'Good for HD video and video calls. Large downloads take a while.' : d >= 3 ? 'Fine for browsing and one video. Not much more at the same time.' : 'Slow. Pages open, but video will often wait.');
const PHY = { 4: 'Wi-Fi (802.11a)', 5: 'Wi-Fi (802.11b)', 6: 'Wi-Fi (802.11g)', 7: 'Wi-Fi 4 (802.11n)', 8: 'Wi-Fi 5 (802.11ac)', 10: 'Wi-Fi 6 (802.11ax)', 11: 'Wi-Fi 7 (802.11be)' }, SAFE = { 1: 'None: anyone can join', 2: 'WEP: very old and unsafe', 3: 'WPA: old', 4: 'WPA: old', 6: 'WPA2 (company)', 7: 'WPA2', 8: 'WPA3 (company)', 9: 'WPA3', 10: 'Encrypted, without a password', 11: 'WPA3 (company)' };
function wifi(lines) {
  return lines.map((l) => { const [adapter, state, name, signal, rx, tx, phy, auth, channel, dbm, err] = l.split('|'), ch = Number(channel), p = Number(phy);
    return { adapter, on: state === '1', blocked: state === '1' && err === '5', name, signal: Number(signal), dbm: Number(dbm) < 0 ? Number(dbm) : null, down: Number(rx) / 1000, up: Number(tx) / 1000, kind: PHY[p] || 'Wi-Fi', safe: SAFE[auth] || 'Not known', weak: ['1', '2', '3', '4'].includes(auth), channel: ch || null, band: !ch ? '' : p < 10 ? (ch <= 14 ? '2.4 GHz' : '5 GHz') : ch <= 14 ? '2.4 or 6 GHz' : ch <= 177 ? '5 or 6 GHz' : '6 GHz' }; });
}
module.exports = { run, rate, median, wifi, good };
