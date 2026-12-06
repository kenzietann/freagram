import { locateDiagramHeader } from '@freagram/shared';
import { decodeText } from '../labels';
import type { Range } from '../text';

/**
 * A reader for ER diagram source that remembers where everything is written
 * (see `flowchart/parse.ts` for why the editor needs its own).
 *
 * ER diagrams are written one statement to a line: relationships
 * (`CUSTOMER ||--o{ ORDER : places`), entities with or without a block of
 * attributes, and a few plain statements (`direction LR`). A line this
 * reader cannot place makes the whole source "not understood", and the
 * editor then offers nothing rather than guess.
 */

/** How many of an entity take part in a relationship, at one end. */
export type Cardinality =
  | 'zero-or-one'
  | 'exactly-one'
  | 'zero-or-more'
  | 'one-or-more';

/** Identifying (`--`, a solid line) or not (`..`, a dashed one). */
export type ErLine = 'identifying' | 'non-identifying';

/** How each cardinality is written on the left of the line… */
export const LEFT_ENDS: Record<Cardinality, string> = {
  'zero-or-one': '|o',
  'exactly-one': '||',
  'zero-or-more': '}o',
  'one-or-more': '}|',
};

/** …and on the right. */
export const RIGHT_ENDS: Record<Cardinality, string> = {
  'zero-or-one': 'o|',
  'exactly-one': '||',
  'zero-or-more': 'o{',
  'one-or-more': '|{',
};

export const LINES: Record<ErLine, string> = {
  identifying: '--',
  'non-identifying': '..',
};

const byWriting = <T extends string>(table: Record<T, string>) =>
  new Map(Object.entries(table).map(([name, written]) => [written, name as T]));
const LEFT = byWriting(LEFT_ENDS);
const RIGHT = byWriting(RIGHT_ENDS);
const LINE = byWriting(LINES);

/** A name as it is written: `CUSTOMER`, `"Customer account"`. */
export interface ErName {
  /** The entity it names: what is between the quotes, if it is quoted. */
  id: string;
  range: Range;
  quoted: boolean;
}

interface StatementBase {
  index: number;
  /** The statement, without the space around it. */
  range: Range;
}

/** `CUSTOMER ||--o{ ORDER : places` */
export interface RelationshipStatement extends StatementBase {
  type: 'relationship';
  /** Counts relationships, in order: Mermaid's number for it. */
  number: number;
  from: ErName;
  to: ErName;
  left: Cardinality;
  right: Cardinality;
  line: ErLine;
  /** `||--o{` */
  specRange: Range;
  label: string;
  /** Behind the colon, quotes and all. */
  labelRange: Range;
}

/** `CUSTOMER`, `p[Person]`, `CUSTOMER { … }` */
export interface EntityStatement extends StatementBase {
  type: 'entity';
  name: ErName;
  /** `[Person]`, `["Customer account"]`: shown instead of the name. */
  alias: { range: Range; text: string } | null;
  /**
   * Its block of attributes, from `{` to `}` — over several lines, or on
   * this one.
   */
  block: Range | null;
}

/** `direction LR`, `style A fill:#fff`, `classDef …`, `title …`… */
export interface PlainStatement extends StatementBase {
  type: 'plain';
  keyword: string;
  /** Names of entities it mentions (`style A …`, `class A,B big`). */
  names: ErName[];
}

export type ErStatement =
  | RelationshipStatement
  | EntityStatement
  | PlainStatement;

/** `string email PK "their login"`: one row of an entity's block. */
export interface ErAttribute {
  /** The entity it belongs to. */
  entity: string;
  /** Its place among the entity's attributes, from 0. */
  index: number;
  type: string;
  name: string;
  /** `PK`, `FK`, `UK`, as written. */
  keys: string[];
  /** Its comment, entity codes read as characters. */
  comment: string | null;
  range: Range;
}

export interface ErEntity {
  id: string;
  /** Mermaid's number for it: entities are counted as they are first met. */
  number: number;
  /** What is shown: the alias, or the name. */
  text: string;
  /** The statement that gives it its alias, if any. */
  aliased: EntityStatement | null;
  /** Its (first) block of attributes, if it has one. */
  block: EntityStatement | null;
  /** All its blocks: Mermaid puts their attributes together. */
  blocks: EntityStatement[];
  attributes: ErAttribute[];
  /** Everywhere its name is written. */
  uses: ErName[];
}

export interface ErModel {
  code: string;
  /** `erDiagram` */
  header: Range;
  statements: ErStatement[];
  /** In the order Mermaid counts them. */
  entities: ErEntity[];
  relationships: RelationshipStatement[];
  understood: boolean;
}

/** A name as Mermaid's lexer reads one, unquoted. */
export const BARE_NAME = /^[\p{L}\p{N}_][\p{L}\p{N}_-]*$/u;
const NAME = String.raw`"[^"\n]*"|[\p{L}\p{N}_][\p{L}\p{N}_-]*`;
const RELATIONSHIP = new RegExp(
  String.raw`^(${NAME})[ \t]*(\|o|\|\||\}o|\}\|)(--|\.\.)(o\||\|\||o\{|\|\{)[ \t]*(${NAME})[ \t]*:[ \t]*(.*)$`,
  'u',
);
const ENTITY = new RegExp(
  String.raw`^(${NAME})[ \t]*(\[[ \t]*("[^"\n]*"|[^\]"\n]*?)[ \t]*\])?[ \t]*(\{.*)?$`,
  'u',
);
const PLAIN =
  /^(direction|style|classDef|class|accTitle|accDescr|title)(?![\w-])/i;
/** Words a name cannot be, because they start a statement. */
const KEYWORDS =
  /^(direction|style|classDef|class|accTitle|accDescr|title|erDiagram)$/i;

/**
 * Reads ER diagram source. Null if the source is not an ER diagram at all.
 * Never throws.
 */
export function parseEr(code: string): ErModel | null {
  const { offset } = locateDiagramHeader(code);
  const head = /^erDiagram(?![\w-])/.exec(code.slice(offset));
  if (!head) return null;
  const header = { from: offset, to: offset + head[0].length };

  const statements: ErStatement[] = [];
  const entities = new Map<string, ErEntity>();
  let understood = true;
  let relationships = 0;

  const meet = (name: ErName): ErEntity => {
    let entity = entities.get(name.id);
    if (!entity) {
      entity = {
        id: name.id,
        number: entities.size,
        text: name.id,
        aliased: null,
        block: null,
        blocks: [],
        attributes: [],
        uses: [],
      };
      entities.set(name.id, entity);
    }
    entity.uses.push(name);
    return entity;
  };
  const nameAt = (written: string, from: number): ErName | null => {
    const quoted = written.startsWith('"');
    const id = quoted ? written.slice(1, -1) : written;
    if (!id || (!quoted && KEYWORDS.test(id))) return null;
    return { id, range: { from, to: from + written.length }, quoted };
  };

  // Behind the header, on its own line, only space or a comment.
  let position = header.to;
  {
    const end = lineEndAt(code, position);
    if (!/^[ \t]*(%%.*)?\r?$/.test(code.slice(position, end))) {
      understood = false;
    }
    position = end + 1;
  }
  /** Inside a block of attributes, or `accDescr { … }`: until its `}`. */
  let inside: { statement: EntityStatement | null } | null = null;
  while (position < code.length) {
    const end = lineEndAt(code, position);
    const line = code.slice(position, end);
    const range = trimmed(code, position, end);
    const text = code.slice(range.from, range.to);
    position = end + 1;

    if (inside) {
      const close = line.indexOf('}');
      if (close !== -1) {
        if (inside.statement?.block)
          inside.statement.block.to = range.from + text.indexOf('}') + 1;
        // Nothing may follow the `}` on its line.
        if (line.slice(close + 1).trim() !== '') understood = false;
        inside = null;
      } else if (line.includes('{')) {
        understood = false;
      }
      continue;
    }
    if (!text || text.startsWith('%%')) continue;

    const statement = read(text, range, statements.length);
    if (!statement) {
      understood = false;
      continue;
    }
    statements.push(statement);
    if (statement.type === 'entity' && statement.block) {
      const written = code.slice(statement.block.from, statement.range.to);
      if (!written.includes('}')) inside = { statement };
      else if (!/^\{[^{}]*\}$/.test(written)) understood = false;
    }
    if (statement.type === 'plain' && /^accDescr\s*\{[^}]*$/i.test(text)) {
      inside = { statement: null };
    }
  }
  if (inside) understood = false;

  // What the blocks say, now that each one's end is known.
  for (const entity of entities.values()) {
    for (const statement of entity.blocks) {
      const block = statement.block;
      if (!block || code[block.to - 1] !== '}') continue;
      const read = readAttributes(code, block.from + 1, block.to - 1);
      if (!read) {
        understood = false;
        continue;
      }
      for (const attribute of read) {
        entity.attributes.push({
          ...attribute,
          entity: entity.id,
          index: entity.attributes.length,
        });
      }
    }
  }

  function read(text: string, range: Range, index: number): ErStatement | null {
    const at = range.from;
    const base = { index, range };

    const plain = PLAIN.exec(text);
    if (plain) {
      const keyword = plain[1].toLowerCase();
      const names: ErName[] = [];
      if (keyword === 'style' || keyword === 'class') {
        // `style A,B fill:…` / `class A,B name`: the names come first.
        const list = /^[a-z]+[ \t]+([^ \t]+)/i.exec(text);
        if (!list) return null;
        let from = at + list[0].length - list[1].length;
        for (const part of list[1].split(',')) {
          const name = nameAt(part, from);
          if (!name || !BARE_NAME.test(name.id)) return null;
          names.push(name);
          from += part.length + 1;
        }
      }
      return { type: 'plain', keyword, names, ...base };
    }

    const relationship = RELATIONSHIP.exec(text);
    if (relationship) {
      const [, first, left, line, right, second, rawLabel] = relationship;
      const from = nameAt(first, at);
      const specFrom = at + text.indexOf(left + line + right, first.length);
      const specTo = specFrom + left.length + line.length + right.length;
      const secondFrom = at + text.indexOf(second, specTo - at);
      const to = nameAt(second, secondFrom);
      const label = rawLabel.trim();
      // The label is a word, or anything in quotes.
      const quoted = /^"[^"]*"$/.test(label);
      if (!from || !to || !label || (!quoted && /["\s]/.test(label))) {
        return null;
      }
      const labelFrom = at + text.length - label.length;
      meet(from);
      meet(to);
      const statement: RelationshipStatement = {
        type: 'relationship',
        number: relationships++,
        from,
        to,
        left: LEFT.get(left) as Cardinality,
        right: RIGHT.get(right) as Cardinality,
        line: LINE.get(line) as ErLine,
        specRange: { from: specFrom, to: specTo },
        label: quoted ? decodeText(label.slice(1, -1)) : label,
        labelRange: { from: labelFrom, to: labelFrom + label.length },
        ...base,
      };
      return statement;
    }

    const entity = ENTITY.exec(text);
    if (entity) {
      const [, written, bracketed, aliasText, block] = entity;
      const name = nameAt(written, at);
      if (!name) return null;
      let alias: EntityStatement['alias'] = null;
      if (bracketed) {
        const aliasFrom = at + text.indexOf(bracketed, written.length);
        const shown = aliasText.startsWith('"')
          ? aliasText.slice(1, -1)
          : aliasText;
        if (!shown.trim()) return null;
        alias = {
          range: { from: aliasFrom, to: aliasFrom + bracketed.length },
          text: decodeText(shown.trim()),
        };
      }
      const blockFrom = block ? at + text.length - block.length : -1;
      const statement: EntityStatement = {
        type: 'entity',
        name,
        alias,
        block: block ? { from: blockFrom, to: at + text.length } : null,
        ...base,
      };
      const found = meet(name);
      // (Mermaid keeps the last alias it is given.)
      if (alias) {
        found.aliased = statement;
        found.text = alias.text;
      }
      if (block) {
        found.block ??= statement;
        found.blocks.push(statement);
      }
      return statement;
    }
    return null;
  }

  return {
    code,
    header,
    statements,
    entities: [...entities.values()],
    relationships: statements.filter(
      (statement): statement is RelationshipStatement =>
        statement.type === 'relationship',
    ),
    understood,
  };
}

/** A type or a name of an attribute, as Mermaid reads one. */
export const ATTRIBUTE_WORD = /^[\p{L}_*][\p{L}\p{N}_\-[\]().,*]*$/u;
const KEY = /^(PK|FK|UK)$/i;

function isAttributeWord(word: string): boolean {
  // (A comma only inside parentheses: `varchar(10,2)`.)
  const commas = word.replace(/\([^()]*\)/g, '');
  return ATTRIBUTE_WORD.test(word) && !commas.includes(',') && !KEY.test(word);
}

/** The keys behind a name, `PK, FK`: null if that is not what they are. */
export function readKeys(written: string): string[] | null {
  const keys = written.split(',').map((key) => key.trim());
  return keys.every((key) => KEY.test(key)) ? keys : null;
}

type ReadAttribute = Omit<ErAttribute, 'entity' | 'index'>;

/**
 * The attributes between `from` and `to` (inside a block's braces): a type
 * and a name, then perhaps keys and a comment, as many as there are — one
 * to a line as a rule, but Mermaid does not insist. Null if anything there
 * is not an attribute.
 */
export function readAttributes(
  code: string,
  from: number,
  to: number,
): ReadAttribute[] | null {
  interface Token {
    text: string;
    from: number;
    to: number;
    quoted: boolean;
  }
  const tokens: Token[] = [];
  let at = from;
  while (at < to) {
    if (/\s/.test(code[at])) {
      at++;
    } else if (code.startsWith('%%', at)) {
      at = Math.min(lineEndAt(code, at), to);
    } else if (code[at] === '"') {
      const close = code.indexOf('"', at + 1);
      if (close === -1 || close >= to || code.slice(at, close).includes('\n')) {
        return null;
      }
      tokens.push({
        text: code.slice(at, close + 1),
        from: at,
        to: close + 1,
        quoted: true,
      });
      at = close + 1;
    } else {
      let end = at;
      while (end < to && !/[\s"]/.test(code[end])) end++;
      tokens.push({
        text: code.slice(at, end),
        from: at,
        to: end,
        quoted: false,
      });
      at = end;
    }
  }

  const attributes: ReadAttribute[] = [];
  let next = 0;
  while (next < tokens.length) {
    const [type, name] = [tokens[next], tokens[next + 1]];
    if (
      !name ||
      type.quoted ||
      name.quoted ||
      !isAttributeWord(type.text) ||
      !isAttributeWord(name.text)
    ) {
      return null;
    }
    next += 2;
    let last = name;
    // Keys: `PK`, `PK,FK`, `PK , FK`… over as many words as they take.
    let written = '';
    let end = next;
    while (
      end < tokens.length &&
      !tokens[end].quoted &&
      /^[,\s]*((PK|FK|UK)[,\s]*)+$|^,$/i.test(tokens[end].text)
    ) {
      written += tokens[end].text;
      end++;
    }
    let keys: string[] = [];
    if (end > next) {
      const read = readKeys(written);
      if (!read) return null;
      keys = read;
      last = tokens[end - 1];
      next = end;
    }
    let comment: string | null = null;
    if (tokens[next]?.quoted) {
      comment = decodeText(tokens[next].text.slice(1, -1));
      last = tokens[next];
      next++;
    }
    attributes.push({
      type: type.text,
      name: name.text,
      keys,
      comment,
      range: { from: type.from, to: last.to },
    });
  }
  return attributes;
}

function lineEndAt(code: string, position: number): number {
  const end = code.indexOf('\n', position);
  return end === -1 ? code.length : end;
}

function trimmed(code: string, from: number, to: number): Range {
  while (from < to && /\s/.test(code[from])) from++;
  while (to > from && /\s/.test(code[to - 1])) to--;
  return { from, to };
}

/** The id Mermaid gives a relationship's line in its drawing. */
export function relationshipId(
  model: ErModel,
  relationship: RelationshipStatement,
): string {
  const number = (name: ErName) =>
    model.entities.find((entity) => entity.id === name.id)?.number ?? 0;
  return `id_entity-${relationship.from.id}-${number(relationship.from)}_entity-${relationship.to.id}-${number(relationship.to)}_${relationship.number}`;
}
