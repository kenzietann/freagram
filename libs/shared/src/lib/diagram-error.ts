/** A problem with the diagram source, positioned in the text as written. */
export interface DiagramError {
  /** One-line summary. */
  message: string;
  /** Mermaid's full report (snippet, expected tokens), when it has one. */
  detail: string | null;
  /** 1-based line in the source, or null when Mermaid gave no position. */
  line: number | null;
  /** 0-based column within that line. */
  column: number | null;
}
