// Arranca API (3001) y Vite (5173) a la vez, sin dependencias extra.
import { spawn } from 'node:child_process';

const run = (cmd, args, name) => {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  p.on('exit', (c) => { console.log(`[${name}] terminó (${c})`); process.exit(c ?? 0); });
  return p;
};
const api = run('node', ['--watch', 'server/index.js'], 'api');
const web = run('npx', ['vite', '--config', 'client/vite.config.js'], 'web');
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { api.kill(); web.kill(); process.exit(0); });
