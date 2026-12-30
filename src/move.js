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
// "My setup" to show other people: names only, and a line that installs the program. Nothing about the PC or its owner.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (items) => `My setup: ${items.length} program${items.length === 1 ? '' : 's'}\r\n\r\n${items.map((x) => `${x.name}\r\n  winget install --id ${x.id} --exact`).join('\r\n')}\r\n\r\nMade with Resource OS, https://ftfxtechsolutions.com/resource-os/windows\r\n`;
const page = (items) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>My setup</title><style>:root{color-scheme:light dark}body{font:16px/1.5 "Segoe UI",system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px}li{padding:12px 0;border-top:1px solid #8884}ol{padding:0;list-style:none}code{display:block;font-size:14px;opacity:.75;overflow-wrap:anywhere}p{opacity:.8}</style><h1>My setup</h1><p>${items.length} programs. To install one, open Terminal in Windows and use the line under its name. Each program comes from its own maker.</p><ol>${items.map((x) => `<li><b>${esc(x.name)}</b><code>winget install --id ${esc(x.id)} --exact</code></li>`).join('')}</ol><p>Made with <a href="https://ftfxtechsolutions.com/resource-os/windows">Resource OS</a>.</p></html>`;
module.exports = { pack, unpack, name, text, page };
