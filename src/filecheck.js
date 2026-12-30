// Check a file: who signed it, where it came from and whether it is what its name says. The file is only read, never opened or sent.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const checks = require('./checks');

const RUNS = /\.(exe|msi|msix|msixbundle|appx|appxbundle|scr|com|bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|lnk|dll|sys|cpl|jar|reg)$/i;
const SIGNED = /\.(exe|msi|msix|msixbundle|appx|appxbundle|scr|com|ps1|vbs|js|dll|sys|cpl|cat|ocx)$/i;
const PROGRAM = /\.(exe|scr|com|dll|sys|cpl|ocx|efi|mui|ax|drv|node|pyd|winmd)$/i;
const DOUBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|mp3|mp4|txt|zip|csv)\s*\.(exe|scr|com|bat|cmd|js|jse|vbs|vbe|wsf|lnk|msi|ps1|hta|jar)$/i;

const sha256 = (file) => new Promise((ok, no) => { const h = createHash('sha256'); fs.createReadStream(file).on('data', (d) => h.update(d)).on('error', no).on('end', () => ok(h.digest('hex'))); });
async function isProgram(file) { const f = await fs.promises.open(file); try { const b = Buffer.alloc(2); await f.read(b, 0, 2, 0); return b.toString('latin1') === 'MZ'; } finally { await f.close(); } }

// state: 'bad' (do not open), 'care' (be sure first), 'good' or 'info'
function judge({ name, program, sign, signer }) {
  if (DOUBLE.test(name)) return { state: 'bad', title: 'Do not open this file', text: 'Its name pretends to be a document or picture, but it is a program. This is a common trick.' };
  if (program && !PROGRAM.test(name)) return { state: 'bad', title: 'Do not open this file', text: 'Inside, this is a program, but its name says it is something else.' };
  if (sign === 'HashMismatch') return { state: 'bad', title: 'Do not open this file', text: `It was changed after ${signer || 'its maker'} signed it, or the download is damaged. Get it again from the official website.` };
  if (sign === 'Valid') return { state: 'good', title: `Signed by ${signer}`, text: 'It has not been changed since it was signed. Open it only if this is the maker you expect.' };
  if (!RUNS.test(name) && !program) return { state: 'info', title: 'Not a program', text: 'This kind of file does not run by itself. Files like this are not signed, so the maker cannot be shown.' };
  if (signer) return { state: 'care', title: 'The signature is not trusted', text: `It says it is from ${signer}, but Windows cannot confirm that. Open it only if you are sure where it came from.` };
  return { state: 'care', title: 'The maker is unknown', text: 'It is not signed, so nobody can confirm who made it. Many good free programs are not signed either. Compare its SHA-256 code with the one on the official website.' };
}

async function check(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || /^[\\/]{2}/.test(file)) throw new Error('Choose a file on this PC.');
  const s = await fs.promises.stat(file).catch(() => null);
  if (!s?.isFile()) throw new Error('That file was not found.');
  const name = path.basename(file);
  const [hash, program, [w]] = await Promise.all([sha256(file), isProgram(file), checks.readPc('file', '-Path64', Buffer.from(file, 'utf8').toString('base64'))]).catch(() => { throw new Error('This file could not be read. It may be in use or protected.'); });
  const sign = program || SIGNED.test(name) ? w.sign : '';
  let from = ''; try { from = new URL(w.from).hostname; } catch { /* Windows did not note it */ }
  return { name, folder: path.dirname(file), bytes: s.size, hash, from, web: w.web, ...judge({ name, program, sign, signer: w.signer }) };
}
module.exports = { check, judge };
