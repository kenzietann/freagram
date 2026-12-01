/**
 * Comparing two versions of a text line by line: what a person needs to see
 * before agreeing to a change somebody else (an assistant, say) wrote.
 */

/** One line of the comparison. */
export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  /** Its number (from 1) in the old text; null for a line that is new. */
  before: number | null;
  /** Its number (from 1) in the new text; null for a line that is gone. */
  after: number | null;
}

/** What is shown of a comparison: lines, and stretches of nothing new. */
export type DiffRow =
  | { kind: 'line'; line: DiffLine }
  | { kind: 'unchanged'; lines: DiffLine[] };

/**
 * Past this many differing lines, working out the smallest set of changes
 * costs more than it tells: the two texts are then shown as one block
 * replaced by another.
 */
const MAX_EDITS = 1000;

/**
 * The lines of a text. A line break at the very end ends the last line; it
 * does not start an empty one. `\r\n` counts as a line break like `\n`.
 */
export function splitLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''));
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/**
 * Whether two texts say the same, line for line — whatever their line
 * endings are, and whether or not the last line is ended.
 */
export function sameLines(before: string, after: string): boolean {
  const a = splitLines(before);
  const b = splitLines(after);
  return a.length === b.length && a.every((line, index) => line === b[index]);
}

/**
 * Myers' algorithm: the fewest insertions and deletions that turn `a` into
 * `b`. Returns, for every number of edits tried, how far each diagonal got
 * — enough to walk the path back. Null if it takes more than `MAX_EDITS`.
 */
function shortestEdit(a: string[], b: string[]): Int32Array[] | null {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  const offset = max + 1;
  const reach = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  for (let edits = 0; edits <= max; edits++) {
    if (edits > MAX_EDITS) return null;
    for (let k = -edits; k <= edits; k += 2) {
      // Down (a line of `b` added) or right (a line of `a` removed):
      // whichever gets further along this diagonal.
      const down =
        k === -edits ||
        (k !== edits && reach[offset + k - 1] < reach[offset + k + 1]);
      let x = down ? reach[offset + k + 1] : reach[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      reach[offset + k] = x;
      if (x >= n && y >= m) {
        trace.push(reach.slice(offset - edits, offset + edits + 1));
        return trace;
      }
    }
    trace.push(reach.slice(offset - edits, offset + edits + 1));
  }
  return trace;
}

type Step = { type: DiffLine['type']; a: number; b: number };

/** The steps from `a` to `b`, in order. */
function steps(a: string[], b: string[]): Step[] {
  const trace = shortestEdit(a, b);
  if (!trace) {
    return [
      ...a.map((_, index): Step => ({ type: 'removed', a: index, b: -1 })),
      ...b.map((_, index): Step => ({ type: 'added', a: -1, b: index })),
    ];
  }
  const found: Step[] = [];
  let x = a.length;
  let y = b.length;
  for (let edits = trace.length - 1; edits > 0; edits--) {
    const k = x - y;
    const previous = trace[edits - 1];
    const at = (diagonal: number) => previous[diagonal + edits - 1];
    const down = k === -edits || (k !== edits && at(k - 1) < at(k + 1));
    const fromK = down ? k + 1 : k - 1;
    const fromX = at(fromK);
    const fromY = fromX - fromK;
    while (x > fromX && y > fromY) {
      x--;
      y--;
      found.push({ type: 'same', a: x, b: y });
    }
    if (down) {
      y--;
      found.push({ type: 'added', a: -1, b: y });
    } else {
      x--;
      found.push({ type: 'removed', a: x, b: -1 });
    }
  }
  while (x > 0 && y > 0) {
    x--;
    y--;
    found.push({ type: 'same', a: x, b: y });
  }
  return found.reverse();
}

/**
 * Compares two texts line by line. Where lines were replaced, the old ones
 * come first, then the new ones.
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = splitLines(before);
  const b = splitLines(after);

  // What the two have in common at both ends needs no working out.
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail++;
  }

  const lines: DiffLine[] = [];
  const same = (indexA: number, indexB: number) =>
    lines.push({
      type: 'same',
      text: a[indexA],
      before: indexA + 1,
      after: indexB + 1,
    });
  for (let index = 0; index < head; index++) same(index, index);

  const middle = steps(
    a.slice(head, a.length - tail),
    b.slice(head, b.length - tail),
  );
  // Within one change: everything that went, then everything that came.
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flush = () => {
    lines.push(...removed, ...added);
    removed = [];
    added = [];
  };
  for (const step of middle) {
    if (step.type === 'same') {
      flush();
      same(head + step.a, head + step.b);
    } else if (step.type === 'removed') {
      removed.push({
        type: 'removed',
        text: a[head + step.a],
        before: head + step.a + 1,
        after: null,
      });
    } else {
      added.push({
        type: 'added',
        text: b[head + step.b],
        before: null,
        after: head + step.b + 1,
      });
    }
  }
  flush();

  for (let index = tail; index > 0; index--) {
    same(a.length - index, b.length - index);
  }
  return lines;
}

/** How many lines a comparison adds and takes away. */
export function diffStats(lines: readonly DiffLine[]): {
  added: number;
  removed: number;
} {
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.type === 'added') added++;
    else if (line.type === 'removed') removed++;
  }
  return { added, removed };
}

/**
 * Folds away what did not change, except for a few lines around each change
 * (`context`): a long text with one small change is shown as that change.
 */
export function foldUnchanged(
  lines: readonly DiffLine[],
  context = 3,
): DiffRow[] {
  // Which unchanged lines are near enough to a change to be shown.
  const shown = new Array<boolean>(lines.length).fill(false);
  lines.forEach((line, index) => {
    if (line.type === 'same') return;
    const from = Math.max(0, index - context);
    const to = Math.min(lines.length - 1, index + context);
    for (let near = from; near <= to; near++) shown[near] = true;
  });

  const rows: DiffRow[] = [];
  let hidden: DiffLine[] = [];
  const flush = () => {
    if (hidden.length === 0) return;
    // Folding a single line saves nothing: the fold takes a line itself.
    if (hidden.length === 1) rows.push({ kind: 'line', line: hidden[0] });
    else rows.push({ kind: 'unchanged', lines: hidden });
    hidden = [];
  };
  lines.forEach((line, index) => {
    if (shown[index]) {
      flush();
      rows.push({ kind: 'line', line });
    } else {
      hidden.push(line);
    }
  });
  flush();
  return rows;
}
