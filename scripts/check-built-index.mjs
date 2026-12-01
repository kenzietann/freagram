// The page is served with `script-src 'self'`: no inline script and no inline
// event handler will ever run. A build that relies on one is broken in
// production while looking fine in development — as happened when critical
// CSS inlining left the stylesheet waiting for an inline script to switch it
// on. This fails the build if the built index.html needs anything the
// Content Security Policy forbids.
import { existsSync, readFileSync } from 'node:fs';

const file = 'dist/frontend/web/browser/index.html';
if (!existsSync(file)) {
  console.error(
    `${file} not found: build the web app first (npx nx build web).`,
  );
  process.exit(1);
}
const html = readFileSync(file, 'utf8');
const problems = [];

for (const [tag, attributes, body] of html.matchAll(
  /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
)) {
  if (!/\bsrc\s*=/.test(attributes) && body.trim() !== '') {
    problems.push(`an inline script: ${tag.slice(0, 90)}…`);
  }
}
for (const [handler] of html.matchAll(/\son[a-z]+\s*=\s*["'][^"']*["']/gi)) {
  problems.push(`an inline event handler:${handler.slice(0, 80)}`);
}
for (const [link] of html.matchAll(/<link\b[^>]*>/gi)) {
  if (/rel=["']?stylesheet/i.test(link) && /media=["']?print/i.test(link)) {
    problems.push(
      `a stylesheet that waits for a script to switch it on: ${link}`,
    );
  }
}
if (/javascript:/i.test(html)) problems.push('a javascript: URL');

if (problems.length > 0) {
  console.error(`${file} needs what the Content Security Policy forbids:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.warn(
  'Built index.html: nothing in it that the Content Security Policy would block.',
);
