import { locateDiagramHeader } from '@freagram/shared';
import { decodeText } from '../labels';
import type { Range } from '../text';

/**
 * A reader for sequence diagram source that remembers where everything is
 * written (see `flowchart/parse.ts` for why the editor needs its own).
 *
 * Sequence diagrams are written one statement to a line, which makes this
 * reader a simple one: it sorts each line into the kind of statement it is.
 * A line it cannot place makes the whole source "not understood".
 */

/**
 * Arrows, in the order in which they have to be tried: one that starts
 * like another, but goes on, before that other.
 */
export const SEQUENCE_ARROWS = [
  '<<-->>',
  '<<->>',
  '-->>',
  '->>',
  '--x',
  '-x',
  '--)',
  '-)',
  // Half an arrowhead, above or below the line: `-|\` and `-|/` filled,
  // `-\\` and `-//` as a stroke. Written the other way round, the head is
  // at the start of the line.
  '--|\\',
  '--|/',
  '--\\\\',
  '--//',
  '/|--',
  '\\|--',
  '//--',
  '\\\\--',
  '-|\\',
  '-|/',
  '-\\\\',
  '-//',
  '/|-',
  '\\|-',
  '//-',
  '\\\\-',
  '-->',
  '->',
] as const;
export type SequenceArrow = (typeof SEQUENCE_ARROWS)[number];

interface StatementBase {
  index: number;
  /** The statement, without the space and comment around it. */
  range: Range;
  /** How many blocks (`loop`, `alt`…) it is written inside. */
  depth: number;
}

/** A name in the source, and the participant it names. */
export interface NameUse {
  id: string;
  range: Range;
}

/** `participant A as Alice`, `actor B`, `create participant C` */
export interface ParticipantStatement extends StatementBase {
  type: 'participant';
  keyword: 'participant' | 'actor';
  keywordRange: Range;
  name: NameUse;
  /** `as Alice`: what is shown instead of the id. */
  alias: { range: Range; text: string } | null;
  /** `@{ "type": "database" }`: a look this editor does not offer. */
  configured: boolean;
}

/** `A->>+B: Hello` */
export interface MessageStatement extends StatementBase {
  type: 'message';
  from: NameUse;
  to: NameUse;
  arrow: SequenceArrow;
  arrowRange: Range;
  /** `+` activates the receiver, `-` deactivates the sender. */
  activation: { sign: '+' | '-'; range: Range } | null;
  text: string;
  /** Behind the colon. Empty (but placed) for a message that says nothing. */
  textRange: Range;
}

/** `Note over A,B: Both agree` */
export interface NoteStatement extends StatementBase {
  type: 'note';
  names: NameUse[];
  /** All the names, as one stretch: `A,B`. */
  namesRange: Range;
  text: string;
  textRange: Range;
}

/** `loop Every minute`, `alt`, `box Team`… — and the `else`s and `end`. */
export interface BlockStatement extends StatementBase {
  type: 'open' | 'branch' | 'close';
  keyword: string;
}

/** `activate A`, `deactivate A`, `destroy A`, `links A: {…}` */
export interface NamingStatement extends StatementBase {
  type: 'naming';
  keyword: string;
  name: NameUse;
}

/** `autonumber`, `title …`: nothing the editor needs to look into. */
export interface PlainStatement extends StatementBase {
  type: 'plain';
  keyword: string;
}

export type SequenceStatement =
  | ParticipantStatement
  | MessageStatement
  | NoteStatement
  | BlockStatement
  | NamingStatement
  | PlainStatement;

export interface SequenceParticipant {
  id: string;
  /** What is shown: the alias, or the id. */
  text: string;
  /** How it is drawn. Null if it is never declared. */
  keyword: 'participant' | 'actor' | null;
  /** Its `participant …` line, if it has one. */
  declaration: ParticipantStatement | null;
  /** Everywhere its name is written. */
  uses: NameUse[];
}

export interface SequenceModel {
  code: string;
  /** `sequenceDiagram` */
  header: Range;
  statements: SequenceStatement[];
  /** In the order they are drawn, left to right. */
  participants: SequenceParticipant[];
  messages: MessageStatement[];
  notes: NoteStatement[];
  understood: boolean;
}

const OPENERS =
  /^(loop|alt|opt|par_over|par|critical|break|rect|box)(?![\w-])/i;
const BRANCHES = /^(else|and|option)(?![\w-])/i;
const NAMING =
  /^(activate|deactivate|destroy|links|link|properties|details)[ \t]+/i;
const PLAIN = /^(autonumber|title|accTitle|accDescr)(?![\w-])/i;
/** What a name cannot contain (Mermaid's own rule for "actor" tokens). */
const NOT_IN_A_NAME = /[+<>:\n,;]/;

function trimmed(code: string, from: number, to: number): Range {
  while (from < to && /\s/.test(code[from])) from++;
  while (to > from && /\s/.test(code[to - 1])) to--;
  return { from, to };
}

/**
 * Where a statement ends on its line: at a `;`, at a `#` comment, or with
 * the line. (`%%` only makes a comment of a whole line; behind a statement
 * it is part of the text.)
 */
function endOfStatement(code: string, from: number, lineEnd: number): number {
  for (let position = from; position < lineEnd; position++) {
    const char = code[position];
    if (char === ';') return position;
    if (char === '#') {
      // `#35;` is a character written as a code, not a comment.
      const entity = /#\w+;/y;
      entity.lastIndex = position;
      const match = entity.exec(code);
      if (!match) return position;
      position += match[0].length - 1;
    }
  }
  return lineEnd;
}

/**
 * Reads sequence diagram source. Null if the source is not a sequence
 * diagram at all. Never throws.
 */
export function parseSequence(code: string): SequenceModel | null {
  const { offset } = locateDiagramHeader(code);
  const head = /^sequenceDiagram(?![\w-])/i.exec(code.slice(offset));
  if (!head) return null;
  const header = { from: offset, to: offset + head[0].length };

  const statements: SequenceStatement[] = [];
  const participants = new Map<string, SequenceParticipant>();
  let understood = true;
  let depth = 0;

  const meet = (name: NameUse): SequenceParticipant => {
    let participant = participants.get(name.id);
    if (!participant) {
      participant = {
        id: name.id,
        text: name.id,
        keyword: null,
        declaration: null,
        uses: [],
      };
      participants.set(name.id, participant);
    }
    participant.uses.push(name);
    return participant;
  };
  const nameAt = (from: number, to: number): NameUse | null => {
    const range = trimmed(code, from, to);
    const id = code.slice(range.from, range.to);
    return id && !NOT_IN_A_NAME.test(id) ? { id, range } : null;
  };

  let position = header.to;
  /** Inside `accDescr { … }`, which runs over several lines. */
  let describing = false;
  while (position < code.length) {
    const lineEnd = (() => {
      const end = code.indexOf('\n', position);
      return end === -1 ? code.length : end;
    })();
    if (describing) {
      describing = !code.slice(position, lineEnd).includes('}');
      position = lineEnd + 1;
      continue;
    }
    // A line that starts with `%` is a comment (or a `%%{ directive }%%`).
    if (/^[ \t]*%/.test(code.slice(position, lineEnd))) {
      position = lineEnd + 1;
      continue;
    }
    // A line can hold several statements, with `;` between them.
    let start = position;
    while (start < lineEnd) {
      const end = endOfStatement(code, start, lineEnd);
      const range = trimmed(code, start, end);
      // After a comment there is nothing more on the line.
      const next = code[end] === ';' ? end + 1 : lineEnd;
      if (range.to > range.from) {
        const index = statements.length;
        const text = code.slice(range.from, range.to);
        const base = { index, range, depth };
        const statement = read(text, range.from, base);
        if (/^accDescr\s*\{[^}]*$/i.test(text)) describing = true;
        if (statement) {
          if (statement.type === 'open') depth++;
          if (statement.type === 'close') {
            depth = Math.max(0, depth - 1);
            statement.depth = depth;
          }
          if (statement.type === 'branch') statement.depth = depth - 1;
          statements.push(statement);
        } else {
          understood = false;
          statements.push({ type: 'plain', keyword: '', ...base });
        }
      }
      start = next;
    }
    position = lineEnd + 1;
  }
  if (depth !== 0) understood = false;

  function read(
    text: string,
    at: number,
    base: StatementBase,
  ): SequenceStatement | null {
    // --- participant / actor ---------------------------------------------------
    const declared = /^(create[ \t]+)?(participant|actor)[ \t]+/i.exec(text);
    if (declared) {
      const keywordFrom = at + (declared[1]?.length ?? 0);
      const keyword = declared[2].toLowerCase() as 'participant' | 'actor';
      const rest = at + declared[0].length;
      const tail = text.slice(declared[0].length);
      const config = /@\{[^}]*\}/.exec(tail);
      const as = /[ \t]+as[ \t]+/i.exec(tail);
      const nameEnd = config ? config.index : as ? as.index : tail.length;
      const name = nameAt(rest, rest + nameEnd);
      // With an alias (or a look), the id is a single word.
      if (!name || ((as || config) && /\s/.test(name.id))) return null;
      let alias: ParticipantStatement['alias'] = null;
      if (as) {
        const range = trimmed(
          code,
          rest + as.index + as[0].length,
          at + text.length,
        );
        if (range.to === range.from) return null;
        alias = { range, text: decodeText(code.slice(range.from, range.to)) };
      }
      const participant = meet(name);
      const statement: ParticipantStatement = {
        type: 'participant',
        keyword,
        keywordRange: { from: keywordFrom, to: keywordFrom + keyword.length },
        name,
        alias,
        configured: !!config,
        ...base,
      };
      // The first declaration decides how it is drawn; any may name it.
      participant.declaration ??= statement;
      participant.keyword ??= keyword;
      if (alias) participant.text = alias.text;
      return statement;
    }

    // --- note --------------------------------------------------------------------
    const note = /^note[ \t]+(left of|right of|over)[ \t]+/i.exec(text);
    if (note) {
      const colon = text.indexOf(':', note[0].length);
      if (colon === -1) return null;
      const namesFrom = at + note[0].length;
      const namesRange = trimmed(code, namesFrom, at + colon);
      const names: NameUse[] = [];
      let from = namesRange.from;
      for (const part of code
        .slice(namesRange.from, namesRange.to)
        .split(',')) {
        const name = nameAt(from, from + part.length);
        if (!name) return null;
        names.push(name);
        from += part.length + 1;
      }
      if (names.length === 0 || names.length > 2) return null;
      names.forEach(meet);
      const textRange = trimmed(code, at + colon + 1, at + text.length);
      return {
        type: 'note',
        names,
        namesRange,
        text: decodeText(code.slice(textRange.from, textRange.to)),
        textRange,
        ...base,
      };
    }

    // --- blocks ------------------------------------------------------------------
    const opener = OPENERS.exec(text);
    if (opener) {
      return { type: 'open', keyword: opener[1].toLowerCase(), ...base };
    }
    const branch = BRANCHES.exec(text);
    if (branch) {
      return { type: 'branch', keyword: branch[1].toLowerCase(), ...base };
    }
    // (Behind `end`, and only there, `%%` does start a comment.)
    if (/^end([ \t]+%.*)?$/i.test(text)) {
      return { type: 'close', keyword: 'end', ...base };
    }

    // --- statements that name one participant --------------------------------
    const naming = NAMING.exec(text);
    if (naming) {
      const keyword = naming[1].toLowerCase();
      const colon = text.indexOf(':', naming[0].length);
      const end = colon === -1 ? text.length : colon;
      const name = nameAt(at + naming[0].length, at + end);
      if (!name) return null;
      meet(name);
      return { type: 'naming', keyword, name, ...base };
    }
    const plain = PLAIN.exec(text);
    if (plain) {
      return { type: 'plain', keyword: plain[1].toLowerCase(), ...base };
    }

    // --- message -----------------------------------------------------------------
    for (let position = 1; position < text.length; position++) {
      const arrow = SEQUENCE_ARROWS.find((candidate) =>
        text.startsWith(candidate, position),
      );
      if (!arrow) continue;
      const colon = text.indexOf(':', position + arrow.length);
      if (colon === -1) return null;
      let toFrom = position + arrow.length;
      while (/[ \t]/.test(text[toFrom] ?? '')) toFrom++;
      const sign = text[toFrom];
      const activation =
        sign === '+' || sign === '-'
          ? {
              sign: sign as '+' | '-',
              range: { from: at + toFrom, to: at + toFrom + 1 },
            }
          : null;
      const from = nameAt(at, at + position);
      const to = nameAt(at + toFrom + (activation ? 1 : 0), at + colon);
      // Names with characters this reader does not expect in a name.
      if (!from || !to || /[/\\()]/.test(from.id + to.id)) return null;
      meet(from);
      meet(to);
      const textRange = trimmed(code, at + colon + 1, at + text.length);
      return {
        type: 'message',
        from,
        to,
        arrow,
        arrowRange: { from: at + position, to: at + position + arrow.length },
        activation,
        text: decodeText(code.slice(textRange.from, textRange.to)),
        textRange,
        ...base,
      };
    }
    return null;
  }

  return {
    code,
    header,
    statements,
    participants: [...participants.values()],
    messages: statements.filter(
      (statement): statement is MessageStatement =>
        statement.type === 'message',
    ),
    notes: statements.filter(
      (statement): statement is NoteStatement => statement.type === 'note',
    ),
    understood,
  };
}
