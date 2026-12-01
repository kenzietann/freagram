/** A stretch of the source: from `from` up to, not including, `to`. */
export interface Range {
  from: number;
  to: number;
}

/** Replace `[from, to)` of the source with `insert`. */
export interface TextEdit extends Range {
  insert: string;
}

/**
 * Applies edits. They may be given in any order; all positions refer to the
 * text as it is before any of them is applied. Edits must not overlap —
 * except removals, which may (removing a stretch twice is removing it).
 */
export function applyEdits(code: string, edits: readonly TextEdit[]): string {
  const ordered = [...edits].sort((a, b) => a.from - b.from || a.to - b.to);
  let result = '';
  let position = 0;
  let removing = false;
  for (const edit of ordered) {
    if (edit.from < position) {
      if (!removing || edit.insert !== '') throw new Error('Overlapping edits');
      position = Math.max(position, edit.to);
      continue;
    }
    result += code.slice(position, edit.from) + edit.insert;
    position = edit.to;
    removing = edit.insert === '';
  }
  return result + code.slice(position);
}

/** The line break the source uses. */
export function newlineOf(code: string): string {
  return code.includes('\r\n') ? '\r\n' : '\n';
}

/** Start of the line that `position` is on. */
export function lineStart(code: string, position: number): number {
  return code.lastIndexOf('\n', position - 1) + 1;
}

/** End of the line that `position` is on: the index of its line break. */
export function lineEnd(code: string, position: number): number {
  const end = code.indexOf('\n', position);
  if (end === -1) return code.length;
  return end > 0 && code[end - 1] === '\r' ? end - 1 : end;
}

/** Index just behind the line break that ends the line `position` is on. */
export function nextLineStart(code: string, position: number): number {
  const end = code.indexOf('\n', position);
  return end === -1 ? code.length : end + 1;
}

/** The whitespace a line starts with. */
export function indentAt(code: string, position: number): string {
  const start = lineStart(code, position);
  let end = start;
  while (end < code.length && (code[end] === ' ' || code[end] === '\t')) end++;
  return code.slice(start, end);
}

/**
 * The edit that takes `range` out of the source. If nothing else is written
 * on its line(s), the lines go as well — no empty line is left behind.
 *
 * @param trailing what may follow the range on its line without counting
 *                 as "something else": by default, only space
 */
export function removal(
  code: string,
  range: Range,
  trailing = /^[ \t\r]*$/,
): TextEdit {
  const start = lineStart(code, range.from);
  const end = lineEnd(code, range.to);
  const alone =
    /^[ \t]*$/.test(code.slice(start, range.from)) &&
    trailing.test(code.slice(range.to, end));
  if (!alone) return { from: range.from, to: range.to, insert: '' };
  const next = nextLineStart(code, range.to);
  // The last line of the source has no line break of its own to give up:
  // take the one before it instead.
  if (next === code.length && end === code.length && start > 0) {
    const before = code[start - 2] === '\r' ? start - 2 : start - 1;
    return { from: before, to: code.length, insert: '' };
  }
  return { from: start, to: next, insert: '' };
}

/**
 * The edit that adds `lines` as new lines right after the line that
 * `position` is on.
 */
export function insertLinesAfter(
  code: string,
  position: number,
  lines: readonly string[],
): TextEdit {
  const newline = newlineOf(code);
  const end = lineEnd(code, position);
  return {
    from: end,
    to: end,
    insert: lines.map((line) => newline + line).join(''),
  };
}
