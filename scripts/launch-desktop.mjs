import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distIndex = path.join(root, 'dist', 'index.html');

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
    p.on('error', reject);
  });
}

(async () => {
  if (!fs.existsSync(distIndex)) {
    console.log('[Jewelry Local Studio] Building production bundle...');
    await run('npm', ['run', 'build']);
  }
  const electronBin = path.join(
    root,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'electron.cmd' : 'electron'
  );
  if (fs.existsSync(electronBin)) {
    console.log('[Jewelry Local Studio] Launching desktop window...');
    await run(electronBin, ['.']);
  } else {
    console.log('[Jewelry Local Studio] Electron binary not found, starting local browser server...');
    await run('node', ['server/standaloneServer.mjs']);
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
