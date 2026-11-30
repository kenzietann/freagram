/**
 * Mermaid does not parse the text the user wrote. Before parsing it removes
 * the YAML front matter, `%%{ … }%%` directives and (for most diagram types)
 * every `%%` comment line — so the line numbers in its parse errors refer to
 * that shortened text, not to the editor's.
 *
 * This module replays the same preprocessing while remembering where each
 * surviving character came from, so an error line can be mapped back to the
 * line the user actually sees.
 */

// The three expressions below are Mermaid's own (preprocess.ts / utils.ts).
const FRONT_MATTER = /^-{3}\s*[\n\r](.*?)[\n\r]-{3}\s*[\n\r]+/s;
const DIRECTIVE =
  /%{2}{\s*(?:(\w+)\s*:|(\w+))\s*(?:(\w+)|((?:(?!}%{2}).|\r?\n)*))?\s*(?:}%{2})?/gi;
const COMMENT_LINE = /^\s*%%(?!{)[^\n]+\n?/gm;

interface Segment {
  /** Offset in the normalised original text. */
  origin: number;
  length: number;
}

/** Text after some removals, with the origin of every remaining character. */
class TrackedText {
  private segments: Segment[];

  constructor(public text: string) {
    this.segments = [{ origin: 0, length: text.length }];
  }

  /** Removes [start, start + length) of the *current* text. */
  remove(start: number, length: number): void {
    if (length <= 0) return;
    const end = start + length;
    const next: Segment[] = [];
    let position = 0;
    for (const segment of this.segments) {
      const segmentEnd = position + segment.length;
      if (segmentEnd <= start || position >= end) {
        next.push(segment);
      } else {
        if (position < start) {
          next.push({ origin: segment.origin, length: start - position });
        }
        if (segmentEnd > end) {
          next.push({
            origin: segment.origin + (end - position),
            length: segmentEnd - end,
          });
        }
      }
      position = segmentEnd;
    }
    this.segments = next;
    this.text = this.text.slice(0, start) + this.text.slice(end);
  }

  /** Removes every match of a global expression. */
  removeAll(pattern: RegExp): void {
    const matches = [...this.text.matchAll(pattern)];
    // Back to front, so earlier offsets stay valid.
    for (const match of matches.reverse()) {
      this.remove(match.index, match[0].length);
    }
  }

  /** Where the character at `offset` of the current text was originally. */
  originOf(offset: number): number {
    let position = 0;
    for (const segment of this.segments) {
      if (offset < position + segment.length) {
        return segment.origin + (offset - position);
      }
      position += segment.length;
    }
    const last = this.segments.at(-1);
    return last ? last.origin + last.length : 0;
  }
}

function lineOfOffset(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset && index < text.length; index++) {
    if (text.charCodeAt(index) === 10) line++;
  }
  return line;
}

function offsetOfLine(text: string, line: number): number {
  let offset = 0;
  for (let current = 1; current < line; current++) {
    const next = text.indexOf('\n', offset);
    if (next === -1) return text.length;
    offset = next + 1;
  }
  return offset;
}

export interface SourceMap {
  /** The text Mermaid's parser sees. */
  processed: string;
  /** Maps a 1-based line (and optional column) of `processed` to the editor. */
  toOriginal(line: number, column?: number): { line: number; column: number };
}

/**
 * @param stripComments most diagram types parse with comment lines removed;
 *                      a few newer ones keep them.
 */
export function buildSourceMap(code: string, stripComments = true): SourceMap {
  // Same normalisation as Mermaid; it never changes the number of lines.
  const normalised = code.replace(/\r\n?/g, '\n');
  const tracked = new TrackedText(normalised);

  const frontMatter = FRONT_MATTER.exec(tracked.text);
  if (frontMatter) tracked.remove(0, frontMatter[0].length);

  tracked.removeAll(DIRECTIVE);

  if (stripComments) {
    tracked.removeAll(COMMENT_LINE);
    const leading = tracked.text.length - tracked.text.trimStart().length;
    tracked.remove(0, leading);
  }

  return {
    processed: tracked.text,
    toOriginal(line, column = 0) {
      const processedOffset = offsetOfLine(tracked.text, Math.max(1, line));
      const lineEnd = tracked.text.indexOf('\n', processedOffset);
      const lineLength =
        (lineEnd === -1 ? tracked.text.length : lineEnd) - processedOffset;
      const clampedColumn = Math.min(Math.max(0, column), lineLength);
      const origin = tracked.originOf(processedOffset + clampedColumn);
      const originalLine = lineOfOffset(normalised, origin);
      return {
        line: originalLine,
        column: origin - offsetOfLine(normalised, originalLine),
      };
    },
  };
}
