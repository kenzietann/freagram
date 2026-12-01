// The Content Security Policy is written down three times: the reference
// (frontend/web/csp.txt), the dev/e2e server (project.json) and production
// (nginx). This fails the build if they ever drift apart.
import { readFileSync } from 'node:fs';

const reference = readFileSync('frontend/web/csp.txt', 'utf8').trim();
const project = JSON.parse(readFileSync('frontend/web/project.json', 'utf8'));
const devServer =
  project.targets.serve.options.headers?.['Content-Security-Policy'];
const nginx = readFileSync('frontend/web/nginx/default.conf.template', 'utf8');
const nginxPolicy = /set \$csp "([^"]+)";/.exec(nginx)?.[1];
const nginxUses = (
  nginx.match(/add_header Content-Security-Policy \$csp always;/g) ?? []
).length;

const problems = [];
if (devServer !== reference)
  problems.push('frontend/web/project.json (serve.options.headers)');
if (nginxPolicy !== reference)
  problems.push('frontend/web/nginx/default.conf.template (set $csp)');
if (nginxUses < 3)
  problems.push(
    'nginx: every block with add_header must repeat the CSP header',
  );
for (const forbidden of [
  "'unsafe-eval'",
  "script-src 'self' 'unsafe-inline'",
  ' * ',
  'script-src *',
]) {
  if (reference.includes(forbidden))
    problems.push(`policy must not contain ${forbidden}`);
}

if (problems.length > 0) {
  console.error(
    'Content Security Policy is out of sync with frontend/web/csp.txt:',
  );
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.warn(
  'Content Security Policy: consistent in dev server, e2e and nginx.',
);
