// Before the installer is made: the fingerprints of the files that lie beside the sealed app file. The app checks them before every use.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const src = path.join(__dirname, '..', 'src'), list = require('../package.json').build.asarUnpack.flatMap((g) => (g.includes('*') ? fs.readdirSync(src).filter((f) => f.endsWith(path.extname(g))) : [path.basename(g)]));
fs.writeFileSync(path.join(src, 'hashes.json'), JSON.stringify(Object.fromEntries(list.map((f) => [f, createHash('sha256').update(fs.readFileSync(path.join(src, f))).digest('hex')])), null, 2));
console.log('Fingerprints:', list.join(', '));
