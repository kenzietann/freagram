import { buildSourceMap } from './source-map';

/** A problem with the diagram source, positioned in the editor's text. */
export interface DiagramError {
  /** One-line summary. */
  message: string;
  /** Mermaid's full report (snippet, expected tokens), when it has one. */
  detail: string | null;
  /** 1-based line in the editor, or null when Mermaid gave no position. */
  line: number | null;
  /** 0-based column within that line. */
  column: number | null;
}

interface JisonLikeError {
  message?: unknown;
  hash?: {
    text?: unknown;
    loc?: { first_line?: unknown; first_column?: unknown };
  };
}

function firstMatch(text: string, pattern: RegExp): number | null {
  const match = pattern.exec(text);
  return match ? Number(match[1]) : null;
}

function lineText(code: string, line: number): string {
  return code.replace(/\r\n?/g, '\n').split('\n')[line - 1] ?? '';
}

/**
 * Turns whatever Mermaid threw into a positioned error.
 *
 * Mermaid reports positions in its preprocessed text (see source-map.ts), and
 * its parsers do not all preprocess alike, so the line is mapped back with
 * both variants and the one whose editor line actually contains the offending
 * token wins.
 */
export function toDiagramError(error: unknown, code: string): DiagramError {
  const raw = (error ?? {}) as JisonLikeError;
  const full =
    typeof raw.message === 'string' && raw.message.trim()
      ? raw.message.trim()
      : typeof error === 'string'
        ? error
        : 'The diagram could not be rendered.';

  if (/No diagram type detected/i.test(full)) {
    return {
      message:
        'Unknown diagram type. The first line must be a Mermaid diagram keyword such as flowchart, sequenceDiagram or classDiagram.',
      detail: null,
      line: buildSourceMap(code).toOriginal(1).line,
      column: 0,
    };
  }
  if (/Maximum text size|maxTextSize/i.test(full)) {
    return {
      message: 'This diagram is larger than Mermaid can render (1 MB).',
      detail: null,
      line: null,
      column: null,
    };
  }

  const [summary, ...rest] = full.split('\n');
  const detail = rest.join('\n').trimEnd() || null;

  const processedLine =
    firstMatch(full, /\bline[:\s]+(\d+)/i) ??
    (typeof raw.hash?.loc?.first_line === 'number'
      ? raw.hash.loc.first_line
      : null);
  if (processedLine === null) {
    return { message: summary, detail, line: null, column: null };
  }
  const processedColumn =
    firstMatch(full, /\bcol(?:umn)?[:\s]+(\d+)/i) ??
    (typeof raw.hash?.loc?.first_column === 'number'
      ? raw.hash.loc.first_column
      : 0);

  const stripped = buildSourceMap(code, true).toOriginal(
    processedLine,
    processedColumn,
  );
  const kept = buildSourceMap(code, false).toOriginal(
    processedLine,
    processedColumn,
  );
  let position = stripped;
  const token = typeof raw.hash?.text === 'string' ? raw.hash.text.trim() : '';
  if (token && stripped.line !== kept.line) {
    const inStripped = lineText(code, stripped.line).includes(token);
    const inKept = lineText(code, kept.line).includes(token);
    if (inKept && !inStripped) position = kept;
  }

  return {
    // "Parse error on line 3:" would contradict the mapped line number.
    message:
      summary.replace(/\s+on line \d+\s*:?/i, '').replace(/:$/, '') ||
      'Syntax error',
    detail,
    line: position.line,
    column: position.column,
  };
}
