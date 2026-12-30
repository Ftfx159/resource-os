// Everything Windows and the hardware say about this PC, in plain words. Nothing is guessed: what is not reported is left out.
// Serial numbers are never read, so a saved report is safe to share.
const GB = 1024 ** 3;
const gb = (b) => { const g = b / GB; return `${g >= 10 || Number.isInteger(g) ? Math.round(g) : g.toFixed(1)} GB`; };
const disk = (b) => (b >= 1e12 ? `${(b / 1e12).toFixed(1).replace('.0', '')} TB` : `${Math.round(b / 1e9)} GB`); // the way drives are sold
const kb = (b) => (b >= 1048576 ? `${+(b / 1048576).toFixed(2)} MB` : `${b / 1024} KB`);
const clean = (s) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return /^(to be filled by o\.?e\.?m\.?|default string|system (product name|manufacturer|version)|not (specified|available|applicable)|none|unknown|n\/a|0+|x\.x|undefined)$/i.test(t) ? '' : t; };
const ARCH = { 0: '32-bit (x86)', 5: 'ARM', 9: '64-bit (x64)', 12: '64-bit (ARM64)' };
const RAM = { 20: 'DDR', 21: 'DDR2', 24: 'DDR3', 26: 'DDR4', 34: 'DDR5', 27: 'LPDDR', 28: 'LPDDR2', 29: 'LPDDR3', 30: 'LPDDR4', 35: 'LPDDR5' };
const BUS = { 3: 'ATA', 7: 'USB', 8: 'RAID', 10: 'SAS', 11: 'SATA', 12: 'SD card', 13: 'eMMC', 14: 'Virtual', 15: 'Virtual', 16: 'Storage Spaces', 17: 'NVMe', 19: 'UFS' };
const mbits = (b) => (b > 0 && b < 1e12 ? (b >= 1e9 ? `${+(b / 1e9).toFixed(1)} Gbps` : `${Math.round(b / 1e6)} Mbps`) : '');
const row = (label, value) => [label, value == null ? '' : String(value).trim()];
const section = (id, title, rows) => ({ id, title, rows: rows.filter((r) => r && r[1]) });

// Windows' own code finds every core and cache. The same cache is counted once for each place it exists.
function parts(list) {
  const core = [], cache = new Map(); let sockets = 0;
  for (const p of list || []) {
    const [k, ...v] = p.split('|');
    if (k === 'package') sockets++;
    if (k === 'core') core.push({ threads: Number(v[0]), kind: Number(v[1]) });
    if (k === 'cache') { const key = v.join('|'), c = cache.get(key) || { level: Number(v[0]), type: Number(v[1]), bytes: Number(v[2]), ways: Number(v[3]), line: Number(v[4]), n: 0 }; c.n++; cache.set(key, c); }
  }
  const kinds = [...new Set(core.map((c) => c.kind))].sort((a, b) => b - a);
  return { sockets, cores: core.length, mix: kinds.length > 1 ? kinds.map((k) => core.filter((c) => c.kind === k).length) : null, cache: [...cache.values()].sort((a, b) => a.level - b.level || a.type - b.type || b.bytes - a.bytes) };
}
const cacheRow = (c) => row(`L${c.level} cache${c.level === 1 ? (c.type === 1 ? ' (instructions)' : c.type === 2 ? ' (data)' : '') : ''}`, `${c.n > 1 ? `${c.n} × ` : ''}${kb(c.bytes)}${c.ways && c.ways < 255 ? `, ${c.ways}-way` : ''}${c.line ? `, ${c.line}-byte line` : ''}`);
function drive(d) {
  const [bus, spins, heat, worn, hours, cycles, written, errors, warning] = String(d.more || '').split('|'), nvme = bus === '17' || /nvme/i.test(d.name);
  const kind = spins === '1' ? 'Hard disk (HDD)' : nvme ? 'NVMe solid state drive (SSD)' : spins === '0' ? 'Solid state drive (SSD)' : '';
  return { kind, link: bus === '8' ? 'Through a RAID or storage controller' : BUS[bus] || clean(d.bus), heat: heat ? Number(heat) : null, worn: worn ? Number(worn) : null, hours: hours ? Number(hours) : null, cycles: cycles ? Number(cycles) : null, written: written ? Number(written) * 512000 : null, errors: errors ? Number(errors) : null, warning: warning && warning !== '0' };
}
const nvidia = (v) => { const d = String(v).replace(/\D/g, ''); return d.length >= 5 ? `${Number(d.slice(-5, -2))}.${d.slice(-2)}` : ''; };

function shape(raw, { ready, screens = [], graphics = [] } = {}) {
  const { cpu, ram, board, gpus, disks, volumes, nets, sound, windows } = raw, p = parts(cpu.parts), fam = /Family (\d+) Model (\d+) Stepping (\d+)/i.exec(cpu.id), hex = (n) => Number(n).toString(16).toUpperCase(), laptop = board.kind === 2 || [8, 9, 10, 11, 14, 30, 31, 32].includes(board.chassis);
  const sticks = ram.sticks.filter((s) => s.bytes > 0), total = sticks.reduce((a, s) => a + s.bytes, 0), pcName = [clean(board.pc), clean(board.pcModel)].filter(Boolean).join(' '), virtual = /virtual|vmware|qemu|kvm|xen/i.test(pcName);
  const days = Math.floor((Date.now() - windows.started) / 86400000);
  return [
    section('summary', 'This PC', [row('PC', pcName), row('Type', virtual ? 'Virtual machine' : laptop ? 'Laptop' : [1, 3].includes(board.kind) ? 'Desktop' : [4, 5, 7].includes(board.kind) ? 'Server' : ''), row('Windows', [windows.name.replace(/^Microsoft /, ''), windows.version].filter(Boolean).join(', version ')), row('Build', windows.build), row('Installed on', windows.installed), row('Running since', `${new Date(windows.started).toLocaleString()}${days > 0 ? ` (${days} day${days === 1 ? '' : 's'})` : ''}`), row('Processor', clean(cpu.name)), row('Memory', gb(total || ram.seen)), row('Graphics', gpus.map((g) => g.name).join(' + ')), row('Drives', disks.filter((d) => d.bytes).map((d) => disk(d.bytes)).join(' + '))]),
    section('cpu', 'Processor', [row('Name', clean(cpu.name)), row('Maker', { GenuineIntel: 'Intel', AuthenticAMD: 'AMD' }[cpu.maker] || clean(cpu.maker)), row('Cores and threads', `${cpu.cores} cores, ${cpu.threads} threads`), p.mix && row('Kinds of core', p.mix.map((n, i) => `${n} ${i === 0 ? 'fast' : i === p.mix.length - 1 ? 'efficient' : 'middle'}`).join(' + ')), cpu.count > 1 && row('Processors', cpu.count), row('Base speed', cpu.mhz ? `${(cpu.mhz / 1000).toFixed(2)} GHz` : ''), row('Bus speed', cpu.bus ? `${cpu.bus} MHz` : ''), row('Kind', ARCH[cpu.arch]), row('Socket', clean(cpu.socket)), fam && row('Family, model, stepping', `${hex(fam[1])}, ${hex(fam[2])}, ${hex(fam[3])} (hex)`), row('Microcode', cpu.microcode && cpu.microcode < 0xffffffff ? `0x${hex(cpu.microcode)}` : ''), ...p.cache.map(cacheRow), row('Instructions', cpu.features.filter((f) => !['NX', 'SLAT'].includes(f)).join(', ')), row('Virtualization', cpu.hyper ? 'On, and in use by Windows' : cpu.virtual ? 'On' : 'Off or not reported')]),
    section('ram', 'Memory', [row('Installed', gb(total || ram.seen)), row('Windows can use', gb(ram.seen)), row('Slots', ram.slots && sticks.length && sticks.length <= ram.slots ? `${sticks.length} of ${ram.slots} used` : ''), row('Most this board says it takes', ram.most >= total && ram.most < 1e14 && total ? gb(ram.most) : ''), ...sticks.map((s) => row(clean(s.slot) || clean(s.bank) || 'Module', [gb(s.bytes), RAM[s.type], { 8: 'desktop size (DIMM)', 12: 'laptop size (SO-DIMM)' }[s.form], s.now ? `running at ${s.now} MT/s${s.speed > s.now ? ` (made for ${s.speed})` : ''}` : s.speed ? `${s.speed} MT/s` : '', s.volts ? `${s.volts / 1000} V` : '', s.total > s.width && s.width ? 'ECC' : '', [clean(s.maker), clean(s.part)].filter(Boolean).join(' ')].filter(Boolean).join(', ')))]),
    section('board', 'Motherboard and BIOS', [row('Board', [clean(board.maker), clean(board.model)].filter(Boolean).join(' ')), row('Board version', clean(board.version)), row('BIOS version', clean(board.bios)), row('BIOS maker', clean(board.biosMaker)), row('BIOS date', board.biosDate), row('SMBIOS', board.smbios === '.' ? '' : board.smbios), ready && row('Start mode', ready.uefi ? 'UEFI' : 'Older BIOS mode'), ready && row('Secure Boot', ready.secure ? 'On' : ready.uefi ? 'Off' : 'Not available'), ready && row('Security chip (TPM)', ready.tpm === 2 ? '2.0' : ready.tpm ? '1.2' : 'Not found')]),
    ...gpus.map((g, i) => { const n = graphics.find((x) => x.name === g.name), ok = (v) => v && /^[\d.]+$/.test(v); return section(`gpu${i}`, gpus.length > 1 ? `Graphics ${i + 1}` : 'Graphics', [row('Name', g.name), row('Maker', clean(g.maker)), row('Own memory', g.bytes ? gb(g.bytes) : ''), row('Hardware number', g.id.startsWith('VEN') ? g.id.replace('VEN_', '').replace('&DEV_', ':') : ''), row('Driver', `${g.driver}${/nvidia/i.test(g.name) && nvidia(g.driver) ? ` (${nvidia(g.driver)})` : ''}${g.date ? `, ${g.date}` : ''}`), row('Showing', g.wide ? `${g.wide} × ${g.high}${g.hz ? ` at ${g.hz} Hz` : ''}` : ''), n && ok(n.heat) && row('Temperature now', `${Math.round(n.heat)} °C`), n && ok(n.core) && row('Speed now', `${Math.round(n.core)} MHz, memory ${Math.round(n.mem)} MHz`), n && ok(n.watts) && row('Power now', `${Math.round(n.watts)} W`)]); }),
    ...disks.map((d, i) => { const x = drive(d); return section(`disk${i}`, disks.length > 1 ? `Drive ${i + 1}` : 'Drive', [row('Name', clean(d.name)), row('Size', d.bytes ? disk(d.bytes) : ''), row('Kind', x.kind), row('Connected by', x.link), row('Firmware', clean(d.firmware)), row('State', x.warning ? 'The drive reports a warning. Copy your files somewhere safe.' : d.state === 'OK' ? 'No fault reported' : d.state), row('Temperature now', x.heat == null ? '' : `${x.heat} °C`), row('Life used', x.worn == null ? '' : `${x.worn}%`), row('Switched on for', x.hours == null ? '' : `${x.hours.toLocaleString()} hours`), row('Times started', x.cycles == null ? '' : x.cycles.toLocaleString()), row('Written so far', x.written == null ? '' : disk(x.written)), row('Read errors', x.errors == null ? '' : x.errors.toLocaleString())]); }),
    section('volumes', 'Partitions', volumes.map((v) => row(`Drive ${v.id.slice(0, 1)}${v.name ? ` (${v.name})` : ''}`, `${v.fs}, ${gb(v.free)} free of ${gb(v.bytes)}`))),
    section('screens', 'Screens', screens.map((s, i) => row(s.name || `Screen ${i + 1}`, `${s.wide} × ${s.high}${s.hz ? ` at ${Math.round(s.hz)} Hz` : ''}, size of text ${Math.round(s.scale * 100)}%${s.main ? ', main screen' : ''}`))),
    section('nets', 'Network and sound', [...nets.map((n) => row(n.name, n.on ? `Connected${mbits(n.bits) ? `, ${mbits(n.bits)}` : ''}` : 'Not connected')), row('Sound', [...new Set(sound)].join(', '))]),
  ].filter((s) => s.rows.length);
}
const text = (sections, when = new Date()) => [`PC details, made by Resource OS on ${when.toLocaleString()}`, 'No serial numbers are included.', ...sections.flatMap((s) => ['', s.title.toUpperCase(), ...s.rows.map(([a, b]) => `${a}: ${b}`)])].join('\r\n') + '\r\n';
module.exports = { shape, text, parts, drive, nvidia, clean };
