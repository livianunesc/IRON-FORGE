import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const options = { cwd: root, stdio: 'inherit' };
const npm = process.env.npm_execpath;

if (!npm) {
  console.error('Inicie o projeto com npm start.');
  process.exit(1);
}

const pythonCandidates = process.platform === 'win32'
  ? [['py', '-3'], ['python'], ['python3']]
  : [['python3'], ['python']];
const python = pythonCandidates.find(([command, ...args]) =>
  spawnSync(command, [...args, '-c',
    'import sqlite3, sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)',
  ], { stdio: 'ignore' }).status === 0);

if (!python) {
  console.error('Instale o Python 3.11 ou mais recente com SQLite e rode npm start novamente.');
  process.exit(1);
}

function runNpm(...args) {
  const { error, status } = spawnSync(process.execPath, [npm, ...args], options);
  if (error) console.error(error.message);
  if (status !== 0) process.exit(status ?? 1);
}

const stamp = resolve(root, 'node_modules', '.iron-forge-lock');
const signature = createHash('sha256')
  .update(readFileSync(resolve(root, 'package-lock.json')))
  .update(process.version)
  .update(process.platform)
  .update(process.arch)
  .digest('hex');

if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== signature
    || !existsSync(resolve(root, 'node_modules', 'vite', 'package.json'))
    || !existsSync(resolve(root, 'node_modules', 'three', 'package.json'))) {
  console.log('Preparando as dependências do Iron Forge…');
  const cache = resolve(root, '.npm-cache');
  runNpm('ci', '--include=dev', '--cache', cache, '--no-audit', '--no-fund');
  writeFileSync(stamp, signature);
}

runNpm('run', 'build');

const [command, ...args] = python;
const server = spawn(command, [...args, 'server.py', ...process.argv.slice(2)], options);
server.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal === 'SIGINT' || signal === 'SIGTERM' ? 0 : 1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
