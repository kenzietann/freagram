#!/usr/bin/env node
// Bundles the script the renderer runs inside its headless browser pages:
//
//   libs/diagram-render/src/page/render-page.ts
//     -> backend/renderer/src/assets/generated/render-page.{js,css}
//
// One self-contained script (Mermaid, DOMPurify, Freagram's own drawing code)
// and one style sheet with the diagram font inlined. The pages are offline by
// design, so nothing may be left to load at run time.
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(root, 'backend/renderer/src/assets/generated');
await mkdir(outdir, { recursive: true });

const result = await build({
  absWorkingDir: root,
  entryPoints: {
    'render-page': 'libs/diagram-render/src/page/render-page.ts',
  },
  outdir,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome120'],
  tsconfig: 'libs/diagram-render/tsconfig.lib.json',
  loader: { '.woff2': 'dataurl', '.woff': 'empty' },
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
  metafile: true,
});

for (const file of Object.keys(result.metafile.outputs)) {
  const { size } = await stat(path.join(root, file));
  console.error(`  ${file}  ${(size / 1024 / 1024).toFixed(2)} MB`);
}
