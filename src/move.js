// Move to a new PC: a small file with the names of your programs, and a way to install them again. It is in winget's own format,
// so "winget import" can read it too. It holds program names only: no files, settings, passwords or licence keys.
const updates = require('./updates');
const name = (id) => ({ id, name: id.split('.').slice(1).join(' ') || id, by: id.split('.')[0] });
const pack = (ids, when = new Date()) => JSON.stringify({ $schema: 'https://aka.ms/winget-packages.schema.2.0.json', CreationDate: when.toISOString().replace('Z', '-00:00'), Sources: [{ Packages: ids.map((id) => ({ PackageIdentifier: id })), SourceDetails: { Argument: 'https://cdn.winget.microsoft.com/cache', Identifier: 'Microsoft.Winget.Source_8wekyb3d8bbwe', Name: 'winget', Type: 'Microsoft.PreIndexed.Package' } }], WinGetVersion: '1.9.25200' }, null, 2);
// Only names in winget's own catalogue are taken from the file; anything else in it is ignored
function unpack(text) {
  let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch { throw new Error('This is not a program list made by Resource OS or winget.'); }
  const ids = (Array.isArray(j?.Sources) ? j.Sources : []).filter((s) => s?.SourceDetails?.Name === 'winget').flatMap((s) => (Array.isArray(s.Packages) ? s.Packages : [])).map((p) => p?.PackageIdentifier).filter((id) => typeof id === 'string' && updates.ID.test(id) && id.includes('.'));
  if (!ids.length) throw new Error('No programs were found in this file.');
  return [...new Set(ids)].slice(0, 300);
}
module.exports = { pack, unpack, name };
