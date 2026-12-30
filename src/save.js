// Saves a file whole or not at all. Two saves of the same file wait for each other.
const fs = require('node:fs/promises'), path = require('node:path');
const busy = new Map();
module.exports = (file, data) => {
  const job = (busy.get(file) || Promise.resolve()).catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file + '.new', JSON.stringify(data)); await fs.rename(file + '.new', file);
  });
  busy.set(file, job);
  return job;
};
