// Counts every folder inside a folder with Windows' own fast file lists, without a time limit. It ends when nobody asks any more.
const { spawn } = require('node:child_process');
const checks = require('./checks');
module.exports = (run = (dir) => spawn(checks.POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', checks.script('read-pc.ps1'), '-What', 'weigh', '-Path64', Buffer.from(dir, 'utf8').toString('base64')], { windowsHide: true, env: checks.cleanEnv(), stdio: ['ignore', 'pipe', 'ignore'] }), idle = 5000) => {
  let child = null, now = null, timer = null;
  const stop = () => { clearTimeout(timer); const c = child; child = null; c?.kill(); };
  return {
    stop, on: () => Boolean(child),
    start(dir) {
      stop(); checks.sound?.(); const mine = now = { dir, done: false, failed: false, folders: {} }, me = child = run(dir); let rest = '';
      me.stdout.setEncoding('utf8').on('data', (d) => { const l = (rest += d).split('\n'); rest = l.pop(); for (const x of l) { const [name, bytes, files, shut, done] = x.replace(/\r$/, '').split('\t'); if (name === '' && bytes === 'end') mine.done = true; else if (done !== undefined) mine.folders[name] = { bytes: Number(bytes), files: Number(files), shut: Number(shut), done: done === '1' }; } });
      const over = () => { if (!mine.done) mine.failed = true; if (child === me) { child = null; clearTimeout(timer); } }; me.on('error', over).on('close', over);
      timer = setTimeout(stop, idle); timer.unref?.();
    },
    get(dir) { if (now?.dir !== dir) return null; if (child) { clearTimeout(timer); timer = setTimeout(stop, idle); timer.unref?.(); } return now; },
  };
};
