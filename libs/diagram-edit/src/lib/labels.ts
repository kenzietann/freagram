/**
 * Text in Mermaid source and the text a person reads are not the same
 * thing: `"Say #quot;hi#quot;<br/>twice"` reads
 *
 *     Say "hi"
 *     twice
 *
 * These two functions go back and forth between them.
 */

const NAMED_ENTITIES: Record<string, string> = {
  quot: '"',
  amp: '&',
  lt: '<',
  gt: '>',
  apos: "'",
  nbsp: ' ',
};

export interface DecodedLabel {
  /** What it says. Line breaks are `\n`. */
  text: string;
  /** Written in double quotes. */
  quoted: boolean;
  /** A Markdown string (`"`…`"`): keeps its own formatting characters. */
  markdown: boolean;
}

/** Reads a label as it stands in the source (without its brackets). */
export function decodeLabel(raw: string): DecodedLabel {
  let text = raw.trim();
  let quoted = false;
  let markdown = false;
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    quoted = true;
    text = text.slice(1, -1);
    if (text.length >= 2 && text.startsWith('`') && text.endsWith('`')) {
      markdown = true;
      text = text.slice(1, -1);
    }
  }
  return { text: decodeText(text, markdown), quoted, markdown };
}

/** Line breaks and entity codes (`#quot;`, `#35;`) as plain characters. */
export function decodeText(text: string, markdown = false): string {
  const breaks = markdown ? text : text.replace(/<br\s*\/?>/gi, '\n');
  return breaks.replace(/#(\w+);/g, (whole, code: string) => {
    if (/^\d+$/.test(code)) {
      const value = Number(code);
      return value > 0 && value <= 0x10ffff
        ? String.fromCodePoint(value)
        : whole;
    }
    return NAMED_ENTITIES[code] ?? whole;
  });
}

/** Text Mermaid reads the same with or without quotes around it. */
const PLAIN = /^[\p{L}\p{N}][\p{L}\p{N} _.,:!?'/+*=@$-]*$/u;
/** Words that mean something to Mermaid when they stand unquoted. */
const RESERVED =
  /\b(end|subgraph|graph|flowchart|style|class|click|default)\b/i;

export interface EncodeOptions {
  /** Keep the quotes the label had, even if it would not need them now. */
  quoted?: boolean;
  markdown?: boolean;
}

/**
 * Writes a label for the source. Quotes are added whenever the text could
 * otherwise be taken for syntax.
 */
export function encodeLabel(text: string, options: EncodeOptions = {}): string {
  const clean = text
    .replace(/\r\n?/g, '\n')
    .trim()
    // `#42;` typed by a person is those four characters, not a code for `*`.
    .replace(/#(?=\w+;)/g, '#35;')
    .replace(/"/g, '#quot;');
  if (options.markdown) return `"\`${clean}\`"`;
  const oneLine = clean
    .split('\n')
    .map((line) => line.trim())
    .join('<br/>');
  const plain =
    !options.quoted && PLAIN.test(oneLine) && !RESERVED.test(oneLine);
  return plain ? oneLine : `"${oneLine}"`;
}

/**
 * Text for places where Mermaid reads to the end of the line and quotes
 * mean nothing (a message, a note, a participant's name). `#` would start
 * a comment there and `;` the next statement: both are written as the
 * codes Mermaid has for them.
 */
export function encodeLine(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .join('<br/>')
    .replace(/[#;]/g, (char) => (char === '#' ? '#35;' : '#59;'));
}
