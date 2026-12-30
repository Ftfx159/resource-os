// While a game runs, Windows may use its own “High performance” power plan. The plan from before comes back afterwards.
const { execFile } = require('node:child_process'), path = require('node:path');
const EXE = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\powercfg.exe'), HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i;
const ask = (...a) => new Promise((r, no) => execFile(EXE, a, { windowsHide: true, timeout: 10000, encoding: 'utf8' }, (e, out) => (e ? no(e) : r(out))));
const now = async () => ID.exec(await ask('/getactivescheme'))?.[0].toLowerCase() || null;
module.exports = (battery = () => false) => ({
  now,
  // Not on battery, and only when this PC has the plan. Many laptops do not, and then nothing changes.
  async fast() { if (battery()) return null; const was = await now(); if (!was || was === HIGH) return null; await ask('/setactive', HIGH); return (await now()) === HIGH ? was : null; },
  async back(id) { if (ID.test(id) && (await now()) === HIGH) await ask('/setactive', ID.exec(id)[0]); }, // someone chose another plan meanwhile: that one stays
});
