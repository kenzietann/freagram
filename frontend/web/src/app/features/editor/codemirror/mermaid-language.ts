import {
  HighlightStyle,
  LanguageSupport,
  StreamLanguage,
  type StreamParser,
  syntaxHighlighting,
} from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

/**
 * A lightweight tokenizer for Mermaid. Mermaid is really thirty-odd small
 * languages; rather than a grammar per diagram type, this recognises what
 * they have in common — the header keyword, comments, directives, front
 * matter, strings, arrows, brackets and statement keywords — which is what
 * makes source readable at a glance.
 */

const HEADER =
  /^(?:flowchart-elk|flowchart|graph|sequenceDiagram|classDiagram-v2|classDiagram|stateDiagram-v2|stateDiagram|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|C4(?:Context|Container|Component|Dynamic|Deployment)|sankey(?:-beta)?|xychart(?:-beta)?|block(?:-beta)?|packet(?:-beta)?|architecture(?:-beta)?|kanban|radar(?:-beta)?|treemap(?:-beta)?|ishikawa(?:-beta)?|usecase(?:-beta)?|eventmodeling|venn(?:-beta)?|treeView(?:-beta)?|wardley(?:-beta)?|cynefin(?:-beta)?|railroad(?:-(?:ebnf|abnf|peg))?(?:-beta)?|swimlanes?(?:-beta)?|zenuml)(?![\w-])/;

export const MERMAID_KEYWORDS: ReadonlySet<string> = new Set([
  // flowchart
  'subgraph',
  'end',
  'direction',
  'click',
  'href',
  'call',
  'style',
  'classDef',
  'class',
  'linkStyle',
  'interpolate',
  'default',
  // sequence
  'participant',
  'actor',
  'as',
  'note',
  'Note',
  'over',
  'of',
  'left',
  'right',
  'loop',
  'alt',
  'else',
  'opt',
  'par',
  'and',
  'critical',
  'option',
  'break',
  'rect',
  'activate',
  'deactivate',
  'autonumber',
  'box',
  'create',
  'destroy',
  'links',
  'link',
  'properties',
  'details',
  // class / state / er
  'namespace',
  'state',
  'choice',
  'fork',
  'join',
  'annotation',
  'callback',
  'cssClass',
  'PK',
  'FK',
  'UK',
  // gantt / pie / journey / timeline
  'title',
  'section',
  'dateFormat',
  'axisFormat',
  'tickInterval',
  'excludes',
  'includes',
  'todayMarker',
  'weekday',
  'weekend',
  'done',
  'active',
  'crit',
  'milestone',
  'after',
  'until',
  'showData',
  'accTitle',
  'accDescr',
  // git
  'commit',
  'branch',
  'checkout',
  'switch',
  'merge',
  'cherry-pick',
  'tag',
  'id',
  'type',
  'order',
  'parent',
  'NORMAL',
  'REVERSE',
  'HIGHLIGHT',
  // charts
  'x-axis',
  'y-axis',
  'bar',
  'line',
  'quadrant-1',
  'quadrant-2',
  'quadrant-3',
  'quadrant-4',
  'axis',
  'curve',
  'max',
  'min',
  'ticks',
  'graticule',
  'showLegend',
  // requirement
  'requirement',
  'functionalRequirement',
  'interfaceRequirement',
  'performanceRequirement',
  'physicalRequirement',
  'designConstraint',
  'element',
  'text',
  'risk',
  'verifymethod',
  'docref',
  'satisfies',
  'derives',
  'refines',
  'verifies',
  'traces',
  'contains',
  'copies',
  // block / architecture / packet / misc
  'columns',
  'space',
  'block',
  'group',
  'service',
  'junction',
  'in',
  'anchor',
  'component',
  'size',
  'evolve',
  'pipeline',
  'set',
  'union',
  'tf',
  'ui',
  'cmd',
  'evt',
  'rmo',
  'complex',
  'complicated',
  'clear',
  'chaotic',
  'confusion',
  'root',
]);

const DIRECTIONS: ReadonlySet<string> = new Set(['TB', 'TD', 'BT', 'LR', 'RL']);

// Lines and arrows of every diagram family: -->, ---, ==>, -.->, --o, <-->,
// ->>, -->>, -x, --), <|--, *--, ..>, ||--o{, }o..|{, ~~~ …
const ARROW =
  /^(?:<<|<\||<|\|\||\|o|\}o|\}\||\*)?(?:-{2,}|={2,}|\.{2,}|-\.+-?|~{3,})(?:>>|\|>|o\{|\|\{|(?:\|\||o\|)(?=\s|$)|>|o|x|\*|\))?/;
const SHORT_ARROW = /^-(?:>>?|x|\))/;
// A circle or cross on the *leading* end ("o--o", "x--x") is only an arrow
// head when it stands on its own; "ox--" starts with an identifier.
const HEADED_ARROW = /^[ox](?:-{2,}|={2,})(?:[>ox])?/;
const WORD =
  /^[A-Za-z_\u00C0-\uFFFF][\w\u00C0-\uFFFF]*(?:-(?![->.=)x])[\w\u00C0-\uFFFF]+)*/;

interface MermaidState {
  phase: 'start' | 'frontMatter' | 'body';
  inDirective: boolean;
  headerSeen: boolean;
  /** Nesting of [ ( { on the current line: inside, words are label text. */
  depth: number;
}

const parser: StreamParser<MermaidState> = {
  name: 'mermaid',

  startState: () => ({
    phase: 'start',
    inDirective: false,
    headerSeen: false,
    depth: 0,
  }),

  token(stream, state) {
    if (stream.sol()) state.depth = 0;

    // --- YAML front matter: only at the very top of the document -----------
    if (state.phase === 'frontMatter') {
      if (stream.sol() && stream.match(/^---\s*$/)) state.phase = 'body';
      else stream.skipToEnd();
      return 'meta';
    }

    // --- %%{ directives }%%, possibly spanning lines -------------------------
    if (state.inDirective) {
      if (stream.match(/^.*?\}%%/)) state.inDirective = false;
      else stream.skipToEnd();
      return 'meta';
    }

    if (stream.eatSpace()) return null;

    if (state.phase === 'start') {
      state.phase = 'body';
      if (stream.sol() && stream.match(/^---\s*$/)) {
        state.phase = 'frontMatter';
        return 'meta';
      }
    }

    if (stream.match('%%{')) {
      if (!stream.match(/^.*?\}%%/)) {
        state.inDirective = true;
        stream.skipToEnd();
      }
      return 'meta';
    }
    if (stream.match('%%')) {
      stream.skipToEnd();
      return 'comment';
    }

    if (!state.headerSeen && stream.match(HEADER)) {
      state.headerSeen = true;
      return 'typeName';
    }

    // --- Strings -------------------------------------------------------------------
    if (stream.match(/^"[^"\n]*"?/)) return 'string';
    const previous =
      stream.pos > 0 ? stream.string.charAt(stream.pos - 1) : ' ';
    if (!/\w/.test(previous) && stream.match(/^'[^'\n]*'/)) return 'string';

    // --- Arrows and other operators ---------------------------------------------
    if (/\s/.test(previous) && stream.match(HEADED_ARROW)) return 'operator';
    if (stream.match(ARROW) || stream.match(SHORT_ARROW)) return 'operator';
    if (stream.match(':::') || stream.match('&')) return 'operator';
    // |edge label|
    if (stream.match(/^\|[^|\n]*\|/)) return 'string';

    // --- Literals --------------------------------------------------------------------
    if (stream.match(/^#[0-9a-fA-F]{3,8}\b/)) return 'atom';
    if (stream.match(/^\d{4}-\d{2}-\d{2}/)) return 'number';
    if (stream.match(/^-?\d+(?:\.\d+)?%?(?![\w])/)) return 'number';

    // --- Brackets (node shapes, blocks) ---------------------------------------
    const next = stream.peek();
    if (next && '[({'.includes(next)) {
      stream.next();
      state.depth++;
      return 'bracket';
    }
    if (next && '])}'.includes(next)) {
      stream.next();
      state.depth = Math.max(0, state.depth - 1);
      return 'bracket';
    }

    // --- Words --------------------------------------------------------------------------
    const word = stream.match(WORD) as RegExpMatchArray | null;
    if (word) {
      if (state.depth > 0) return null; // label text
      if (MERMAID_KEYWORDS.has(word[0])) return 'keyword';
      if (DIRECTIONS.has(word[0])) return 'atom';
      return 'variableName';
    }

    stream.next();
    return null;
  },

  languageData: {
    commentTokens: { line: '%%' },
    closeBrackets: { brackets: ['(', '[', '{', '"'] },
  },
};

export const mermaidLanguage = StreamLanguage.define(parser);

/** Colours come from CSS custom properties, so they follow the app theme. */
const highlightStyle = HighlightStyle.define([
  { tag: t.typeName, color: 'var(--fg-code-header)', fontWeight: '700' },
  { tag: t.keyword, color: 'var(--fg-code-keyword)', fontWeight: '600' },
  { tag: t.operator, color: 'var(--fg-code-operator)' },
  { tag: t.string, color: 'var(--fg-code-string)' },
  { tag: t.comment, color: 'var(--fg-code-comment)', fontStyle: 'italic' },
  { tag: t.meta, color: 'var(--fg-code-meta)' },
  { tag: [t.number, t.atom], color: 'var(--fg-code-number)' },
  { tag: t.bracket, color: 'var(--fg-code-bracket)' },
  { tag: t.variableName, color: 'var(--fg-code-name)' },
]);

export function mermaid(): LanguageSupport {
  return new LanguageSupport(mermaidLanguage, [
    syntaxHighlighting(highlightStyle),
  ]);
}

/** Token types for one line of source — exposed for tests. */
export function tokenizeLine(
  line: string,
  state: MermaidState = parser.startState?.(2) as MermaidState,
): Array<{ text: string; type: string | null }> {
  const tokens: Array<{ text: string; type: string | null }> = [];
  // A minimal stand-in for CodeMirror's StringStream.
  const stream = {
    string: line,
    pos: 0,
    sol: () => stream.pos === 0,
    peek: () => line.charAt(stream.pos) || undefined,
    next: () =>
      stream.pos < line.length ? line.charAt(stream.pos++) : undefined,
    eatSpace: () => {
      const start = stream.pos;
      while (/[\s\u00a0]/.test(line.charAt(stream.pos))) stream.pos++;
      return stream.pos > start;
    },
    skipToEnd: () => {
      stream.pos = line.length;
    },
    match: (pattern: string | RegExp) => {
      if (typeof pattern === 'string') {
        if (!line.startsWith(pattern, stream.pos)) return false;
        stream.pos += pattern.length;
        return true;
      }
      const match = pattern.exec(line.slice(stream.pos));
      if (!match || match.index > 0) return null;
      stream.pos += match[0].length;
      return match;
    },
  };
  while (stream.pos < line.length) {
    const position = stream.pos;
    const type = parser.token(stream as never, state);
    if (stream.pos === position) stream.pos++; // never loop forever
    const text = line.slice(position, stream.pos);
    if (text.trim()) tokens.push({ text, type });
  }
  return tokens;
}
