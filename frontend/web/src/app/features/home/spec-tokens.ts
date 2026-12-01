export type TokenKind = 'keyword' | 'operator' | 'string' | 'bracket' | 'name';

export interface Token {
  kind: TokenKind;
  text: string;
}

const TOKEN =
  /(flowchart|LR|TD)\b|(-->)|(\|[^|]*\|)|([[\](){}]+)|([^\s[\](){}|-]+|-|\s+)/g;

/** Colours a line the way the editor does: enough for a few lines of a flow. */
export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  for (const match of line.matchAll(TOKEN)) {
    const kind: TokenKind = match[1]
      ? 'keyword'
      : match[2]
        ? 'operator'
        : match[3]
          ? 'string'
          : match[4]
            ? 'bracket'
            : 'name';
    tokens.push({ kind, text: match[0] });
  }
  return tokens;
}

const LABELS = /\[[^\]]*\]|\{[^}]*\}|\([^)]*\)|\|[^|]*\|/g;
const WORD = /[A-Za-z_][\w-]*/g;

/**
 * The names a line of a flowchart mentions outside its labels: the nodes it
 * is about. (`pay -->|yes| pack[Pack the parcel]` is about `pay` and `pack`.)
 */
export function namesIn(line: string): string[] {
  return [...line.replace(LABELS, ' ').matchAll(WORD)].map((match) => match[0]);
}
