// The ad and privacy switches. The list is in privacy.json, which the PowerShell scripts read too: [place, name, value for off, value for on].
const LIST = require('./privacy.json');
const isOff = (s, values) => s.set.every(([, , off], i) => values[i] === off); // a missing value means Windows does it
const list = async (read) => { const now = Object.fromEntries((await read('privacy')).map((x) => [x.id, x.values])); return LIST.map((s) => ({ id: s.id, name: s.name, text: s.text, group: s.group, level: s.level, values: now[s.id], on: !isOff(s, now[s.id]) })); };
module.exports = { LIST, isOff, list };
