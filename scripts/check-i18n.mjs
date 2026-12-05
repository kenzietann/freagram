#!/usr/bin/env node
// Checks that every language of the web app has a translation for every
// English text the interface shows.
//
//   node scripts/check-i18n.mjs          fails when a language misses a text
//   node scripts/check-i18n.mjs --list   prints every English text, as JSON
//   node scripts/check-i18n.mjs --missing ja   prints what one language lacks
//
// The texts are found in the source: arguments of t() and msg(), and the
// label tables of the shared libraries that the interface translates.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const app = join(root, 'frontend/web/src/app');
const localesDir = join(app, 'core/i18n/locales');

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts'))
      out.push(path);
  }
  return out;
}

const unescape = (text) =>
  text
    .replace(/\\\\/g, '\u0000')
    .replace(/&quot;/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\u0000/g, '\\');

const STRING = String.raw`'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|&quot;(.*?)&quot;`;

/** The string literals that are the whole argument, or a branch of a ?: in it. */
function literalsIn(arg) {
  const found = [];
  const head = new RegExp(String.raw`^\s*(?:${STRING})\s*(?:,|\)|$)`).exec(arg);
  if (head) found.push(head[1] ?? head[2] ?? head[3]);
  const ternary = new RegExp(
    String.raw`\?\s*(?:${STRING})\s*:\s*(?:${STRING})`,
    'g',
  );
  for (const m of arg.matchAll(ternary)) {
    found.push(m[1] ?? m[2] ?? m[3], m[4] ?? m[5] ?? m[6]);
  }
  return found;
}

const keys = new Map();
const add = (text, where) => {
  const key = unescape(text);
  if (!/[A-Za-z]/.test(key)) return;
  if (!keys.has(key)) keys.set(key, where);
};

for (const path of files(app)) {
  if (path.startsWith(localesDir)) continue;
  const source = readFileSync(path, 'utf8');
  const where = relative(root, path);
  for (const m of source.matchAll(/\b(?:t|msg|parts)\(/g)) {
    // The argument, up to the call's closing parenthesis (good enough here).
    let depth = 1;
    let i = m.index + m[0].length;
    let quote = null;
    for (; i < source.length && depth > 0; i++) {
      const c = source[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
      } else if (c === "'" || c === '"') quote = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
    }
    for (const text of literalsIn(source.slice(m.index + m[0].length, i - 1))) {
      if (text !== undefined) add(text, where);
    }
  }
}

// Label tables in the libraries, shown through t().
const tables = [
  ['libs/shared/src/lib/sharing.ts', /SHARE_ROLE_LABELS[^{]*\{([^}]*)\}/],
  [
    'libs/shared/src/lib/diagram-type.ts',
    /DIAGRAM_KIND_LABELS[^{]*\{([^}]*)\}/,
  ],
  [
    'libs/shared/src/lib/flowchart-direction.ts',
    /FLOW_DIRECTION_LABELS[^{]*\{([^}]*)\}/,
  ],
  ['libs/shared/src/lib/api-keys.ts', /API_SCOPE_LABELS[^{]*\{([^}]*)\}/],
  ['libs/shared/src/lib/api-keys.ts', /API_SCOPE_HINTS[^{]*\{([^}]*)\}/],
  [
    'libs/diagram-edit/src/lib/er/adapter.ts',
    /RELATIONSHIP_GROUPS[^{]*\{([^}]*)\}/,
  ],
];
for (const [file, pattern] of tables) {
  const source = readFileSync(join(root, file), 'utf8');
  const body = pattern.exec(source)?.[1];
  if (!body) throw new Error(`No label table ${pattern} in ${file}`);
  for (const m of body.matchAll(/:\s*\n?\s*'((?:[^'\\]|\\.)*)'/g))
    add(m[1], file);
}
for (const [file, field] of [
  ['libs/diagram-edit/src/lib/flowchart/adapter.ts', 'label'],
  ['libs/diagram-edit/src/lib/sequence/adapter.ts', 'label'],
  ['libs/diagram-edit/src/lib/er/adapter.ts', 'label'],
  // The names of the diagram themes, and what each MCP tool does.
  ['libs/shared/src/lib/mermaid-config.ts', 'label'],
  ['libs/shared/src/lib/mcp.ts', 'summary'],
]) {
  const source = readFileSync(join(root, file), 'utf8');
  const pattern = new RegExp(
    String.raw`\b${field}:\s*\n?\s*(?:${STRING})`,
    'g',
  );
  for (const m of source.matchAll(pattern)) add(m[1] ?? m[2] ?? m[3], file);
}

// What the visual editor's library writes for the interface: the names of
// elements (`naming('Node “{text}”', …)`) and why a change could not be made.
for (const file of [
  'libs/diagram-edit/src/lib/flowchart/adapter.ts',
  'libs/diagram-edit/src/lib/sequence/adapter.ts',
  'libs/diagram-edit/src/lib/flowchart/edit.ts',
  'libs/diagram-edit/src/lib/sequence/edit.ts',
  'libs/diagram-edit/src/lib/er/adapter.ts',
  'libs/diagram-edit/src/lib/er/edit.ts',
  'libs/diagram-edit/src/lib/model.ts',
]) {
  const source = readFileSync(join(root, file), 'utf8');
  const pattern = new RegExp(
    String.raw`(?:\b(?:naming|failed)\(|\breason:)\s*\n?\s*(?:${STRING})`,
    'g',
  );
  for (const m of source.matchAll(pattern)) add(m[1] ?? m[2] ?? m[3], file);
}

// The templates: what the gallery shows, the title a new diagram gets, and
// the texts in each starter that are written in the reader's language.
{
  const file = 'libs/shared/src/lib/templates.ts';
  const source = readFileSync(join(root, file), 'utf8');
  for (const m of source.matchAll(
    new RegExp(
      String.raw`\b(?:name|description|title):\s*\n?\s*(?:${STRING})`,
      'g',
    ),
  ))
    add(m[1] ?? m[2] ?? m[3], file);
  for (const m of source.matchAll(
    /\bphrases:\s*\[([^\]]*)\]|PHRASES[^=]*=\s*\[([^\]]*)\]/g,
  )) {
    for (const s of (m[1] ?? m[2]).matchAll(new RegExp(STRING, 'g')))
      add(s[1] ?? s[2] ?? s[3], file);
  }
  const diagram = 'libs/shared/src/lib/diagram.ts';
  const title = /DEFAULT_DIAGRAM_TITLE\s*=\s*'([^']*)'/.exec(
    readFileSync(join(root, diagram), 'utf8'),
  );
  if (!title) throw new Error(`No DEFAULT_DIAGRAM_TITLE in ${diagram}`);
  add(title[1], diagram);
}

const args = process.argv.slice(2);
if (args[0] === '--list') {
  console.log(JSON.stringify([...keys.keys()], null, 2));
  process.exit(0);
}

const locales = readdirSync(localesDir)
  .filter((name) => /^[a-z]{2}\.ts$/.test(name))
  .map((name) => name.slice(0, 2));

function messagesOf(locale) {
  const source = readFileSync(join(localesDir, `${locale}.ts`), 'utf8');
  const found = new Map();
  // `'English text': 'translation',`, or `Word: '…'` where Prettier drops
  // the quotes of a key that is a plain identifier.
  const entry = new RegExp(
    String.raw`^\s*(?:${STRING}|([A-Za-z_$][\w$]*))\s*:\s*\n?\s*(?:${STRING})\s*,?\s*$`,
    'gm',
  );
  for (const m of source.matchAll(entry)) {
    found.set(unescape(m[1] ?? m[2] ?? m[4]), unescape(m[5] ?? m[6] ?? m[7]));
  }
  return found;
}

const placeholders = (text) =>
  [...text.matchAll(/\{(\w+|\*)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(',');

let failed = false;
for (const locale of locales) {
  if (args[0] === '--missing' && args[1] !== locale) continue;
  const messages = messagesOf(locale);
  const missing = [...keys.keys()].filter((key) => !messages.has(key));
  const broken = [...messages].filter(
    ([key, value]) =>
      keys.has(key) && placeholders(key) !== placeholders(value),
  );
  const unused = [...messages.keys()].filter((key) => !keys.has(key));
  if (args[0] === '--missing') {
    console.log(JSON.stringify(missing, null, 2));
    process.exit(0);
  }
  if (missing.length || broken.length) failed = true;
  console.log(
    `${locale}: ${messages.size} texts, ${missing.length} missing, ${broken.length} with wrong {placeholders}, ${unused.length} unused`,
  );
  for (const key of missing.slice(0, 10)) console.log(`  missing: ${key}`);
  for (const [key] of broken) console.log(`  placeholders differ: ${key}`);
}
console.log(`${keys.size} English texts.`);
process.exit(failed ? 1 : 0);
