import {
  type TextEdit,
  applyEdits,
  indentAt,
  insertLinesAfter,
  lineEnd,
  lineStart,
  newlineOf,
  removal,
} from '../text';
import {
  ATTRIBUTE_WORD,
  BARE_NAME,
  type Cardinality,
  type ErAttribute,
  type ErEntity,
  type ErLine,
  type ErModel,
  type ErName,
  type RelationshipStatement,
  LEFT_ENDS,
  LINES,
  RIGHT_ENDS,
  parseEr,
  readKeys,
} from './parse';

/**
 * Changes to an ER diagram, each written back into its source as the
 * smallest edit that does the job (see `flowchart/edit.ts`).
 */
export type Outcome = { code: string } | { reason: string };

export const NEW_ENTITY_TEXT = 'New entity';
export const NEW_RELATIONSHIP_TEXT = 'relates to';
/** A new attribute: a type and a name, to be typed over. */
export const NEW_ATTRIBUTE_TEXT = 'string name';

const KEYWORDS =
  /^(direction|style|classDef|class|accTitle|accDescr|title|erDiagram)$/i;

function finish(model: ErModel, edits: TextEdit[]): Outcome {
  const code = applyEdits(model.code, edits);
  if (!parseEr(code)?.understood) {
    return { reason: 'That change could not be written into the code.' };
  }
  return { code };
}

/** A text on one line. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * A text as it can be written between quotes: Mermaid takes no `"` there,
 * and no `%` or `\` in an alias, so those are written as entity codes
 * (which it draws as the characters) — as is a `#` that would read as one.
 */
function quotable(text: string): string {
  return text
    .replace(/#(?=#?\w+;)/g, '#35;')
    .replace(/"/g, '#quot;')
    .replace(/%/g, '#37;')
    .replace(/\\/g, '#92;');
}

/** A name as it has to be written: bare if it can be, else in quotes. */
export function writtenName(id: string): string {
  return BARE_NAME.test(id) && !KEYWORDS.test(id) ? id : `"${id}"`;
}

function writtenLabel(text: string): string {
  return BARE_NAME.test(text) && !KEYWORDS.test(text)
    ? text
    : `"${quotable(text)}"`;
}

function writtenAlias(text: string): string {
  return `["${quotable(text)}"]`;
}

function bodyIndent(model: ErModel): string {
  const first = model.statements[0];
  return first ? indentAt(model.code, first.range.from) : '    ';
}

/** The end of the diagram's last statement (or block): new lines go there. */
function lastLine(model: ErModel): number {
  let end = model.header.to;
  for (const statement of model.statements) {
    end = Math.max(
      end,
      statement.type === 'entity' && statement.block
        ? statement.block.to
        : statement.range.to,
    );
  }
  return end;
}

function entityOf(model: ErModel, id: string): ErEntity | undefined {
  return model.entities.find((entity) => entity.id === id);
}

function freeId(model: ErModel, wanted: string): string {
  const used = new Set(model.entities.map((entity) => entity.id));
  if (!used.has(wanted)) return wanted;
  for (let number = 2; ; number++) {
    if (!used.has(`${wanted}_${number}`)) return `${wanted}_${number}`;
  }
}

/**
 * Whether a name was made from the text it shows, the way `addEntity`
 * makes one (`New entity` → `New_entity`, `New_entity_2`, `ENTITY`): such a
 * name follows the text when it changes.
 */
function nameMadeFrom(id: string, text: string): boolean {
  const base = id.replace(/_\d+$/, '');
  return base === 'ENTITY' || base === text.replace(/ /g, '_');
}

/**
 * Gives an entity another text. Where that text can be its name, the name
 * changes everywhere it is written; otherwise the entity is given an alias
 * (`CUSTOMER["Customer account"]`) and keeps its name.
 */
export function setEntityText(
  model: ErModel,
  id: string,
  text: string,
): Outcome & { id?: string } {
  const entity = entityOf(model, id);
  const wanted = oneLine(text);
  if (!entity) return { reason: 'That entity is no longer in the diagram.' };
  if (!wanted) return { reason: 'An entity needs a name.' };
  if (wanted === entity.text) return { code: model.code, id };

  const canBeName =
    BARE_NAME.test(wanted) &&
    !KEYWORDS.test(wanted) &&
    !entityOf(model, wanted);
  const aliased = entity.aliased;
  if (aliased?.alias && !(canBeName && nameMadeFrom(entity.id, entity.text))) {
    return {
      ...finish(model, [
        { ...aliased.alias.range, insert: writtenAlias(wanted) },
      ]),
      id,
    };
  }
  if (canBeName) {
    const edits: TextEdit[] = [];
    for (const use of entity.uses) {
      // The alias goes: the name says it now. A line that was there only
      // for the alias goes with it, if the entity is named elsewhere.
      if (aliased && use === aliased.name) {
        if (!aliased.block && entity.uses.length > 1) {
          edits.push(removal(model.code, aliased.range));
          continue;
        }
        if (aliased.alias) edits.push({ ...aliased.alias.range, insert: '' });
      }
      edits.push({ ...use.range, insert: wanted });
    }
    for (const statement of model.statements) {
      if (statement.type !== 'plain') continue;
      for (const name of statement.names) {
        if (name.id === id) edits.push({ ...name.range, insert: wanted });
      }
    }
    return { ...finish(model, edits), id: wanted };
  }
  // A statement of its own to put the alias on: its block's, or a line
  // that names it alone.
  const own =
    entity.block ??
    model.statements.find(
      (statement) =>
        statement.type === 'entity' && statement.name.id === entity.id,
    );
  if (own && own.type === 'entity') {
    const at = own.name.range.to;
    return {
      ...finish(model, [{ from: at, to: at, insert: writtenAlias(wanted) }]),
      id,
    };
  }
  return {
    ...finish(model, [
      insertLinesAfter(model.code, lastLine(model), [
        `${bodyIndent(model)}${writtenName(entity.id)}${writtenAlias(wanted)}`,
      ]),
    ]),
    id,
  };
}

export function setRelationshipLabel(
  model: ErModel,
  number: number,
  text: string,
): Outcome {
  const relationship = model.relationships[number];
  if (!relationship) {
    return { reason: 'That relationship is no longer in the diagram.' };
  }
  return finish(model, [
    { ...relationship.labelRange, insert: writtenLabel(oneLine(text)) },
  ]);
}

/** Which of a relationship's three choices: either end, or the line. */
export type RelationshipPart = 'from' | 'to' | 'line';

export function setRelationshipPart(
  model: ErModel,
  number: number,
  part: RelationshipPart,
  value: string,
): Outcome {
  const relationship = model.relationships[number];
  if (!relationship) {
    return { reason: 'That relationship is no longer in the diagram.' };
  }
  let { left, right, line } = relationship;
  if (part === 'line') {
    if (!(value in LINES)) return { reason: 'There is no such line.' };
    line = value as ErLine;
  } else {
    if (!(value in LEFT_ENDS)) return { reason: 'There is no such end.' };
    if (part === 'from') left = value as Cardinality;
    else right = value as Cardinality;
  }
  return finish(model, [
    {
      ...relationship.specRange,
      insert: LEFT_ENDS[left] + LINES[line] + RIGHT_ENDS[right],
    },
  ]);
}

function relationshipLine(
  model: ErModel,
  from: string,
  to: string,
  text: string,
): string {
  return `${bodyIndent(model)}${writtenName(from)} ||--o{ ${writtenName(to)} : ${writtenLabel(oneLine(text) || NEW_RELATIONSHIP_TEXT)}`;
}

/**
 * Adds an entity — connected from `from` by a new relationship, if given.
 * Its name is made from its text where it can be (`New entity` becomes
 * `New_entity`); otherwise it is called `ENTITY` and shows its text.
 */
export function addEntity(
  model: ErModel,
  text = NEW_ENTITY_TEXT,
  from?: string,
): Outcome & { id?: string } {
  const shown = oneLine(text) || NEW_ENTITY_TEXT;
  const made = shown.replace(/ /g, '_');
  const id = freeId(
    model,
    BARE_NAME.test(made) && !KEYWORDS.test(made) ? made : 'ENTITY',
  );
  if (from && !entityOf(model, from)) {
    return { reason: 'That entity is no longer in the diagram.' };
  }
  const indent = bodyIndent(model);
  const lines: string[] = [];
  if (from) {
    lines.push(relationshipLine(model, from, id, NEW_RELATIONSHIP_TEXT));
  }
  if (id !== shown)
    lines.push(`${indent}${writtenName(id)}${writtenAlias(shown)}`);
  else if (!from) lines.push(`${indent}${writtenName(id)}`);
  return {
    ...finish(model, [insertLinesAfter(model.code, lastLine(model), lines)]),
    id,
  };
}

export function addRelationship(
  model: ErModel,
  from: string,
  to: string,
  text = NEW_RELATIONSHIP_TEXT,
): Outcome & { number?: number } {
  if (!entityOf(model, from) || !entityOf(model, to)) {
    return { reason: 'That entity is no longer in the diagram.' };
  }
  return {
    ...finish(model, [
      insertLinesAfter(model.code, lastLine(model), [
        relationshipLine(model, from, to, text),
      ]),
    ]),
    number: model.relationships.length,
  };
}

/**
 * Removes entities — with their attributes and every relationship they are
 * in — and relationships. An entity that is kept, but was only ever named in
 * a relationship that goes, stays in the diagram on a line of its own.
 */
export function remove(
  model: ErModel,
  entities: ReadonlySet<string>,
  relationships: ReadonlySet<number>,
  attributes: readonly ErAttribute[] = [],
): Outcome {
  const code = model.code;
  const newline = newlineOf(code);
  const indent = bodyIndent(model);
  const going = model.relationships.filter(
    (relationship) =>
      relationships.has(relationship.number) ||
      entities.has(relationship.from.id) ||
      entities.has(relationship.to.id),
  );
  const goingSet = new Set<RelationshipStatement>(going);
  const edits: TextEdit[] = [];

  // Entities that would be named nowhere any more.
  const inGoing = (name: ErName) =>
    going.some(
      (relationship) => relationship.from === name || relationship.to === name,
    );
  const kept = new Set<string>();
  for (const relationship of going) {
    const keep: string[] = [];
    for (const end of [relationship.from, relationship.to]) {
      const entity = entityOf(model, end.id);
      if (!entity || entities.has(end.id) || kept.has(end.id)) continue;
      if (entity.uses.every(inGoing)) {
        kept.add(end.id);
        keep.push(writtenName(end.id));
      }
    }
    edits.push(
      keep.length > 0
        ? {
            ...relationship.range,
            insert: keep.join(newline + indent),
          }
        : removal(code, relationship.range),
    );
  }

  for (const statement of model.statements) {
    if (statement.type === 'entity' && entities.has(statement.name.id)) {
      edits.push(
        removal(code, {
          from: statement.range.from,
          to: Math.max(statement.range.to, statement.block?.to ?? 0),
        }),
      );
    }
    if (statement.type === 'plain' && statement.names.length > 0) {
      const left = statement.names.filter((name) => !entities.has(name.id));
      if (left.length === statement.names.length) continue;
      if (left.length === 0) {
        edits.push(removal(code, statement.range));
      } else {
        edits.push({
          from: statement.names[0].range.from,
          to: statement.names.at(-1)?.range.to ?? statement.names[0].range.to,
          insert: left
            .map((name) => code.slice(name.range.from, name.range.to))
            .join(','),
        });
      }
    }
  }
  for (const attribute of attributes) {
    // (An entity that goes takes its attributes along anyway.)
    if (entities.has(attribute.entity)) continue;
    const start = lineStart(code, attribute.range.from);
    const alone =
      /^[ \t]*$/.test(code.slice(start, attribute.range.from)) &&
      /^[ \t\r]*$/.test(
        code.slice(attribute.range.to, lineEnd(code, attribute.range.to)),
      );
    if (alone) {
      edits.push(removal(code, attribute.range));
    } else {
      // Others on its line: take it, and the space that parts it from them.
      let { from, to } = attribute.range;
      const end = lineEnd(code, to);
      if (
        /\S/.test(code.slice(to, end)) &&
        !/^\s*\}/.test(code.slice(to, end))
      ) {
        while (to < end && /[ \t]/.test(code[to])) to++;
      } else {
        while (from > start && /[ \t]/.test(code[from - 1])) from--;
      }
      edits.push({ from, to, insert: '' });
    }
  }
  if (edits.length === 0 && goingSet.size === 0) return { code };
  return finish(model, edits);
}

/**
 * An attribute as typed (`int id PK, FK "the key"`), as it is written in
 * the source; null if it is not one.
 */
export function writtenAttribute(text: string): string | null {
  const match =
    /^\s*(\S+)\s+(\S+)((?:\s*,?\s*(?:PK|FK|UK)\b)*)\s*(?:"(.*)")?\s*$/isu.exec(
      text.replace(/\s+/g, ' '),
    );
  if (!match) return null;
  const [, type, name, writtenKeys, comment] = match;
  const word = (value: string) =>
    ATTRIBUTE_WORD.test(value) &&
    !/^(PK|FK|UK)$/i.test(value) &&
    !value.replace(/\([^()]*\)/g, '').includes(',');
  if (!word(type) || !word(name)) return null;
  const keys = writtenKeys.trim()
    ? readKeys(writtenKeys.trim().replace(/^,\s*/, ''))
    : [];
  if (!keys) return null;
  return [
    type,
    name,
    ...(keys.length ? [keys.map((key) => key.toUpperCase()).join(', ')] : []),
    ...(comment !== undefined ? [`"${quotable(comment.trim())}"`] : []),
  ].join(' ');
}

/** The attribute as the canvas shows it for editing: what was written. */
export function attributeText(attribute: ErAttribute): string {
  return [
    attribute.type,
    attribute.name,
    ...(attribute.keys.length ? [attribute.keys.join(', ')] : []),
    ...(attribute.comment !== null ? [`"${attribute.comment}"`] : []),
  ].join(' ');
}

export function setAttribute(
  model: ErModel,
  id: string,
  index: number,
  text: string,
): Outcome {
  const attribute = entityOf(model, id)?.attributes[index];
  if (!attribute)
    return { reason: 'That attribute is no longer in the diagram.' };
  const written = writtenAttribute(text);
  if (!written)
    return {
      reason:
        'Write an attribute as a type and a name, such as “string email”, then any keys (PK, FK, UK) and a comment in quotes.',
    };
  return finish(model, [{ ...attribute.range, insert: written }]);
}

/** How much deeper attributes sit than their block: as elsewhere in it. */
function attributeStep(model: ErModel): string {
  for (const entity of model.entities) {
    const first = entity.attributes[0];
    const block = entity.blocks[0];
    if (!first || !block) continue;
    const inner = indentAt(model.code, first.range.from);
    const outer = indentAt(model.code, block.range.from);
    if (inner.startsWith(outer) && inner.length > outer.length) {
      return inner.slice(outer.length);
    }
  }
  return '    ';
}

/**
 * Gives an entity one more attribute, at the end of its (last) block — or
 * a block, if it has none yet.
 */
export function addAttribute(
  model: ErModel,
  id: string,
  text = NEW_ATTRIBUTE_TEXT,
): Outcome & { index?: number } {
  const entity = entityOf(model, id);
  if (!entity) return { reason: 'That entity is no longer in the diagram.' };
  const written = writtenAttribute(text);
  if (!written)
    return {
      reason:
        'Write an attribute as a type and a name, such as “string email”, then any keys (PK, FK, UK) and a comment in quotes.',
    };
  const code = model.code;
  const newline = newlineOf(code);
  const index = entity.attributes.length;
  const step = attributeStep(model);
  const block = entity.blocks.at(-1);
  if (block?.block) {
    const close = block.block.to - 1;
    const last = entity.attributes.at(-1);
    const sameLine = !code.slice(block.block.from, close).includes('\n');
    if (sameLine) {
      // `A { string a }` stays on its line; `A {}` opens up.
      const before = code.slice(block.block.from + 1, close);
      const insert = before.trim()
        ? `${before.endsWith(' ') ? '' : ' '}${written} `
        : `${newline}${indentAt(code, block.range.from)}${step}${written}${newline}${indentAt(code, block.range.from)}`;
      return {
        ...finish(model, [{ from: close, to: close, insert }]),
        index,
      };
    }
    const indent = last
      ? indentAt(code, last.range.from)
      : `${indentAt(code, block.range.from)}${step}`;
    const after = last ? last.range.to : block.block.from + 1;
    return {
      ...finish(model, [insertLinesAfter(code, after, [indent + written])]),
      index,
    };
  }
  // No block yet: on the line that declares it, or on lines of its own.
  const own = model.statements.find(
    (statement) => statement.type === 'entity' && statement.name.id === id,
  );
  if (own) {
    const indent = indentAt(code, own.range.from);
    return {
      ...finish(model, [
        {
          from: own.range.to,
          to: own.range.to,
          insert: ` {${newline}${indent}${step}${written}${newline}${indent}}`,
        },
      ]),
      index,
    };
  }
  const indent = bodyIndent(model);
  return {
    ...finish(model, [
      insertLinesAfter(code, lastLine(model), [
        `${indent}${writtenName(id)} {`,
        `${indent}${step}${written}`,
        `${indent}}`,
      ]),
    ]),
    index,
  };
}
