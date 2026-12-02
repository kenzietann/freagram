import { encodeLine } from '../labels';
import {
  type Range,
  type TextEdit,
  applyEdits,
  indentAt,
  insertLinesAfter,
  removal,
} from '../text';
import {
  type MessageStatement,
  type NoteStatement,
  type SequenceArrow,
  type SequenceModel,
  type SequenceParticipant,
  type SequenceStatement,
  parseSequence,
} from './parse';

/**
 * Changes to a sequence diagram, each written back into its source as the
 * smallest edit that does the job (see `flowchart/edit.ts`).
 */
export type Outcome = { code: string } | { reason: string };

export const NEW_PARTICIPANT_TEXT = 'New participant';
export const NEW_MESSAGE_TEXT = 'Message';

/** The arrows on offer, by a name for each. */
export const MESSAGE_ARROWS: Record<string, SequenceArrow> = {
  solid: '->>',
  dashed: '-->>',
  async: '-)',
  'async-dashed': '--)',
  cross: '-x',
  line: '->',
  'dashed-line': '-->',
};

/** What may stand behind a statement on its line and go with it. */
const TRAILING = /^[ \t]*;?[ \t]*(#.*)?\r?$/;
const drop = (model: SequenceModel, range: Range) =>
  removal(model.code, range, TRAILING);

/** Words that start a statement: not what a participant can be called. */
const KEYWORDS =
  /^(participant|actor|create|destroy|note|loop|alt|else|opt|par|par_over|and|critical|option|break|rect|box|end|activate|deactivate|autonumber|title|links?|properties|details|as|accTitle|accDescr|sequenceDiagram)\b/i;

/**
 * Whether a text can serve as the name participants are written by — in
 * `A->>B: …` — or needs an id of its own and an `as` (`participant p1 as …`).
 */
function canBeName(text: string): boolean {
  return /^[\p{L}\p{N}_][\p{L}\p{N}_ .]*$/u.test(text) && !KEYWORDS.test(text);
}

function finish(model: SequenceModel, edits: TextEdit[]): Outcome {
  const code = applyEdits(model.code, edits);
  if (!parseSequence(code)?.understood) {
    return { reason: 'That change could not be written into the code.' };
  }
  return { code };
}

function bodyIndent(model: SequenceModel): string {
  const first = model.statements.find((statement) => statement.depth === 0);
  return first ? indentAt(model.code, first.range.from) : '    ';
}

/** A position on the last line of the diagram: new things go below it. */
function lastLine(model: SequenceModel): number {
  return (model.statements.at(-1)?.range ?? model.header).to;
}

function participantOf(
  model: SequenceModel,
  id: string,
): SequenceParticipant | undefined {
  return model.participants.find((participant) => participant.id === id);
}

function freeName(model: SequenceModel, wanted: string): string {
  const used = new Set(model.participants.map((participant) => participant.id));
  if (!used.has(wanted)) return wanted;
  for (let number = 2; ; number++) {
    if (!used.has(`${wanted} ${number}`)) return `${wanted} ${number}`;
  }
}

/**
 * Lines that declare a participant which so far only appears in messages —
 * without changing the order participants are drawn in. That order is the
 * order of first mention, so everyone who comes before it and is not yet
 * declared at the top has to be declared along with it.
 */
function declare(
  model: SequenceModel,
  participant: SequenceParticipant,
  line: string,
): TextEdit {
  const firstOther = model.statements.find(
    (statement) =>
      statement.type !== 'participant' && statement.type !== 'plain',
  );
  const leading = model.statements.filter(
    (statement) =>
      statement.type === 'participant' &&
      statement.depth === 0 &&
      (!firstOther || statement.index < firstOther.index),
  );
  const declared = new Set(
    leading.map((statement) =>
      statement.type === 'participant' ? statement.name.id : '',
    ),
  );
  const indent = bodyIndent(model);
  const lines: string[] = [];
  for (const other of model.participants) {
    if (other === participant) break;
    if (!declared.has(other.id)) lines.push(`${indent}participant ${other.id}`);
  }
  lines.push(indent + line);
  const after = leading.at(-1)?.range.to ?? model.header.to;
  return insertLinesAfter(model.code, after, lines);
}

// --- Participants -----------------------------------------------------------------------

export function setParticipantText(
  model: SequenceModel,
  id: string,
  text: string,
): Outcome & { id?: string } {
  const participant = participantOf(model, id);
  if (!participant) {
    return { reason: 'That participant is no longer in the diagram.' };
  }
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { reason: 'A participant needs a name.' };
  const declaration = participant.declaration;

  // Shown under another name already: that name changes.
  if (declaration?.alias) {
    return {
      ...finish(model, [
        { ...declaration.alias.range, insert: encodeLine(clean) },
      ]),
      id,
    };
  }
  if (clean === id) return { code: model.code, id };

  // The name is the id: rename it wherever it is written.
  if (canBeName(clean) && !participantOf(model, clean)) {
    return {
      ...finish(
        model,
        participant.uses.map((use) => ({ ...use.range, insert: clean })),
      ),
      id: clean,
    };
  }
  // A name that cannot be written into messages: keep the id, show the name.
  if (/\s/.test(id)) {
    return {
      reason:
        "That name has characters a participant's name cannot have. Try letters, digits and spaces.",
    };
  }
  const alias = ` as ${encodeLine(clean)}`;
  if (declaration) {
    const at = declaration.range.to;
    return { ...finish(model, [{ from: at, to: at, insert: alias }]), id };
  }
  return {
    ...finish(model, [
      declare(model, participant, `participant ${id}${alias}`),
    ]),
    id,
  };
}

export function setParticipantKind(
  model: SequenceModel,
  id: string,
  keyword: 'participant' | 'actor',
): Outcome {
  const participant = participantOf(model, id);
  if (!participant) {
    return { reason: 'That participant is no longer in the diagram.' };
  }
  const declaration = participant.declaration;
  if (declaration?.configured) {
    return { reason: 'This participant has a look set in the code.' };
  }
  if (declaration) {
    return finish(model, [{ ...declaration.keywordRange, insert: keyword }]);
  }
  return finish(model, [declare(model, participant, `${keyword} ${id}`)]);
}

export function addParticipant(
  model: SequenceModel,
  text = NEW_PARTICIPANT_TEXT,
): Outcome & { id?: string } {
  const id = freeName(model, text.trim() || NEW_PARTICIPANT_TEXT);
  // Declared last, it is drawn last: at the right.
  const outcome = finish(model, [
    insertLinesAfter(model.code, lastLine(model), [
      `${bodyIndent(model)}participant ${id}`,
    ]),
  ]);
  return 'code' in outcome ? { ...outcome, id } : outcome;
}

// --- Messages and notes -----------------------------------------------------------------

export function addMessage(
  model: SequenceModel,
  from: string,
  to: string,
  text = NEW_MESSAGE_TEXT,
): Outcome & { index?: number } {
  if (!participantOf(model, from) || !participantOf(model, to)) {
    return { reason: 'One of the two is no longer in the diagram.' };
  }
  const outcome = finish(model, [
    insertLinesAfter(model.code, lastLine(model), [
      `${bodyIndent(model)}${from}->>${to}: ${text.replace(/[\n;#]/g, ' ').trim() || NEW_MESSAGE_TEXT}`,
    ]),
  ]);
  return 'code' in outcome
    ? { ...outcome, index: model.messages.length }
    : outcome;
}

export function setMessageText(
  model: SequenceModel,
  index: number,
  text: string,
): Outcome {
  const message = model.messages[index];
  if (!message) return { reason: 'That message is no longer in the diagram.' };
  const encoded = encodeLine(text);
  // `A->>B:` with nothing behind the colon: put a space in between.
  const gap =
    encoded && model.code[message.textRange.from - 1] === ':' ? ' ' : '';
  return finish(model, [{ ...message.textRange, insert: gap + encoded }]);
}

export function setMessageArrow(
  model: SequenceModel,
  index: number,
  arrow: SequenceArrow,
): Outcome {
  const message = model.messages[index];
  if (!message) return { reason: 'That message is no longer in the diagram.' };
  return finish(model, [{ ...message.arrowRange, insert: arrow }]);
}

export function setNoteText(
  model: SequenceModel,
  index: number,
  text: string,
): Outcome {
  const note = model.notes[index];
  if (!note) return { reason: 'That note is no longer in the diagram.' };
  if (!text.trim()) return { reason: 'A note needs some text.' };
  const encoded = encodeLine(text);
  const gap = model.code[note.textRange.from - 1] === ':' ? ' ' : '';
  return finish(model, [{ ...note.textRange, insert: gap + encoded }]);
}

// --- Deleting ---------------------------------------------------------------------------

/**
 * `A->>+B` starts an activation of B that `B-->>-A` (or `deactivate B`)
 * ends. Each end is paired with its start here, so that taking one away
 * can take the other's mark away with it — or Mermaid refuses the diagram.
 */
function activationPairs(model: SequenceModel): Map<number, number> {
  const pairs = new Map<number, number>();
  const open = new Map<string, number[]>();
  const start = (id: string, index: number) =>
    open.set(id, [...(open.get(id) ?? []), index]);
  const end = (id: string, index: number) => {
    const partner = open.get(id)?.pop();
    if (partner === undefined) return;
    pairs.set(index, partner);
    pairs.set(partner, index);
  };
  for (const statement of model.statements) {
    if (statement.type === 'message' && statement.activation) {
      if (statement.activation.sign === '+') {
        start(statement.to.id, statement.index);
      } else {
        end(statement.from.id, statement.index);
      }
    } else if (statement.type === 'naming') {
      if (statement.keyword === 'activate') {
        start(statement.name.id, statement.index);
      } else if (statement.keyword === 'deactivate') {
        end(statement.name.id, statement.index);
      }
    }
  }
  return pairs;
}

export function remove(
  model: SequenceModel,
  participantIds: ReadonlySet<string>,
  messages: ReadonlySet<MessageStatement>,
  notes: ReadonlySet<NoteStatement>,
): Outcome {
  const gone = new Set<number>();
  const edits: TextEdit[] = [];

  for (const statement of model.statements) {
    switch (statement.type) {
      case 'participant':
      case 'naming':
        if (participantIds.has(statement.name.id)) gone.add(statement.index);
        break;
      case 'message':
        if (
          messages.has(statement) ||
          participantIds.has(statement.from.id) ||
          participantIds.has(statement.to.id)
        ) {
          gone.add(statement.index);
        }
        break;
      case 'note': {
        const stay = statement.names.filter(
          (name) => !participantIds.has(name.id),
        );
        if (notes.has(statement) || stay.length === 0) {
          gone.add(statement.index);
        } else if (stay.length < statement.names.length) {
          // `Note over A,B` without B is a note over A.
          edits.push({
            ...statement.namesRange,
            insert: stay.map((name) => name.id).join(','),
          });
        }
        break;
      }
    }
  }
  if (gone.size === 0 && edits.length === 0) return { code: model.code };

  // The other half of an activation that loses one half.
  for (const [index, partner] of activationPairs(model)) {
    if (!gone.has(index) || gone.has(partner)) continue;
    const other = model.statements[partner];
    if (other.type === 'message' && other.activation) {
      edits.push({ ...other.activation.range, insert: '' });
    } else {
      gone.add(partner);
    }
  }

  // A `loop` (or `box`…) with nothing left in it goes too.
  const stack: Array<{ lines: number[]; filled: boolean }> = [];
  const fill = () => stack.forEach((block) => (block.filled = true));
  for (const statement of model.statements) {
    if (statement.type === 'open') {
      stack.push({ lines: [statement.index], filled: false });
    } else if (statement.type === 'branch') {
      stack.at(-1)?.lines.push(statement.index);
    } else if (statement.type === 'close') {
      const block = stack.pop();
      if (!block) continue;
      block.lines.push(statement.index);
      if (!block.filled) block.lines.forEach((line) => gone.add(line));
    } else if (!gone.has(statement.index)) {
      fill();
    }
  }

  for (const index of gone) {
    edits.push(drop(model, model.statements[index].range));
  }
  return finish(model, edits);
}

/** The statements of a kind, for looking one up by its place among them. */
export function nth<T extends SequenceStatement>(
  list: readonly T[],
  id: string,
): T | undefined {
  return /^\d+$/.test(id) ? list[Number(id)] : undefined;
}
