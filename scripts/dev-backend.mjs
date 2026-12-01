#!/usr/bin/env node
// Runs a backend app (api or renderer) for development:
//
//   node scripts/dev-backend.mjs api
//
// webpack rebuilds the bundle whenever a source file changes, and Node's own
// watch mode restarts the app whenever the bundle is rewritten. Each tool does
// the one thing it is good at; a burst of file changes (a formatter run, a
// branch switch) simply ends in one restart with the final code.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECTS = ['api', 'renderer'];
const project = process.argv[2];
if (!PROJECTS.includes(project)) {
  console.error(`Usage: node scripts/dev-backend.mjs <${PROJECTS.join('|')}>`);
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const target = `${project}:build:development`;
const bundle = path.join('dist', 'backend', project, 'main.js');
const options = { cwd: root, stdio: 'inherit' };

// There has to be a bundle before there is anything to run.
const first = spawnSync(npx, ['nx', 'run', target], options);
if (first.status !== 0) process.exit(first.status ?? 1);

const build = spawn(npx, ['nx', 'run', target, '--watch'], options);
const app = spawn(
  process.execPath,
  [
    '--watch',
    '--watch-preserve-output',
    '--enable-source-maps',
    '--env-file-if-exists=.env',
    bundle,
  ],
  options,
);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  build.kill('SIGTERM');
  app.kill('SIGTERM');
  process.exitCode = code;
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
// If either half goes away, a half-working dev server would only confuse.
build.on('exit', (code) => stop(code ?? 0));
app.on('exit', (code) => stop(code ?? 0));
