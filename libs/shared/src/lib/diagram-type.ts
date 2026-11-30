/**
 * Every Mermaid diagram family Freagram knows about. Used for icons, the
 * template gallery and (later) the visual-editing adapters.
 */
export const DIAGRAM_KINDS = [
  'flowchart',
  'sequence',
  'class',
  'state',
  'er',
  'gantt',
  'pie',
  'journey',
  'gitGraph',
  'mindmap',
  'timeline',
  'quadrant',
  'requirement',
  'c4',
  'sankey',
  'xychart',
  'block',
  'packet',
  'architecture',
  'kanban',
  'radar',
  'treemap',
  'ishikawa',
  'usecase',
  'eventmodeling',
  'venn',
  'treeView',
  'wardley',
  'cynefin',
  'railroad',
  'swimlane',
  'zenuml',
  'unknown',
] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];

export const DIAGRAM_KIND_LABELS: Record<DiagramKind, string> = {
  flowchart: 'Flowchart',
  sequence: 'Sequence diagram',
  class: 'Class diagram',
  state: 'State diagram',
  er: 'Entity relationship',
  gantt: 'Gantt chart',
  pie: 'Pie chart',
  journey: 'User journey',
  gitGraph: 'Git graph',
  mindmap: 'Mindmap',
  timeline: 'Timeline',
  quadrant: 'Quadrant chart',
  requirement: 'Requirement diagram',
  c4: 'C4 diagram',
  sankey: 'Sankey diagram',
  xychart: 'XY chart',
  block: 'Block diagram',
  packet: 'Packet diagram',
  architecture: 'Architecture diagram',
  kanban: 'Kanban board',
  radar: 'Radar chart',
  treemap: 'Treemap',
  ishikawa: 'Ishikawa (fishbone)',
  usecase: 'Use case diagram',
  eventmodeling: 'Event model',
  venn: 'Venn diagram',
  treeView: 'Tree view',
  wardley: 'Wardley map',
  cynefin: 'Cynefin framework',
  railroad: 'Railroad diagram',
  swimlane: 'Swimlane diagram',
  zenuml: 'ZenUML',
  unknown: 'Diagram',
};

/** First keyword of the diagram body → diagram family. Order matters: longest first. */
const KEYWORDS: ReadonlyArray<readonly [RegExp, DiagramKind]> = [
  [/^(flowchart|graph)(-elk)?\b/, 'flowchart'],
  [/^sequenceDiagram\b/, 'sequence'],
  [/^classDiagram(-v2)?\b/, 'class'],
  [/^stateDiagram(-v2)?\b/, 'state'],
  [/^erDiagram\b/, 'er'],
  [/^gantt\b/, 'gantt'],
  [/^pie\b/, 'pie'],
  [/^journey\b/, 'journey'],
  [/^gitGraph\b/, 'gitGraph'],
  [/^mindmap\b/, 'mindmap'],
  [/^timeline\b/, 'timeline'],
  [/^quadrantChart\b/, 'quadrant'],
  [/^requirementDiagram\b/, 'requirement'],
  [/^C4(Context|Container|Component|Dynamic|Deployment)\b/, 'c4'],
  [/^sankey(-beta)?\b/, 'sankey'],
  [/^xychart(-beta)?\b/, 'xychart'],
  [/^block(-beta)?\b/, 'block'],
  [/^packet(-beta)?\b/, 'packet'],
  [/^architecture(-beta)?\b/, 'architecture'],
  [/^kanban\b/, 'kanban'],
  [/^radar(-beta)?\b/, 'radar'],
  [/^treemap(-beta)?\b/, 'treemap'],
  [/^ishikawa(-beta)?\b/, 'ishikawa'],
  [/^usecase(-beta)?\b/, 'usecase'],
  [/^eventmodeling\b/, 'eventmodeling'],
  [/^venn(-beta)?\b/, 'venn'],
  [/^treeView(-beta)?\b/, 'treeView'],
  [/^wardley(-beta)?\b/, 'wardley'],
  [/^cynefin(-beta)?\b/, 'cynefin'],
  [/^railroad(-(ebnf|abnf|peg))?(-beta)?\b/, 'railroad'],
  [/^swimlanes?(-beta)?\b/, 'swimlane'],
  [/^zenuml\b/, 'zenuml'],
];

/**
 * The part of the source that starts with the diagram keyword: front matter
 * (`---` … `---`), `%%{ init }%%` directives, `%%` comments and blank lines
 * are skipped. Returns the offset too, for editors that rewrite the header.
 */
export function locateDiagramHeader(code: string): {
  offset: number;
  line: string;
} {
  let index = 0;
  const length = code.length;

  const skipWhitespace = () => {
    while (index < length && /\s/.test(code[index])) index++;
  };

  skipWhitespace();
  // YAML front matter must be the very first thing in the document.
  if (code.startsWith('---', index)) {
    const closing = /\n---[ \t]*(\r?\n|$)/.exec(code.slice(index + 3));
    if (closing) index += 3 + closing.index + closing[0].length;
  }

  for (;;) {
    skipWhitespace();
    if (code.startsWith('%%{', index)) {
      const end = code.indexOf('}%%', index);
      if (end === -1) break;
      index = end + 3;
      continue;
    }
    if (code.startsWith('%%', index)) {
      const end = code.indexOf('\n', index);
      if (end === -1) {
        index = length;
        break;
      }
      index = end + 1;
      continue;
    }
    break;
  }

  const lineEnd = code.indexOf('\n', index);
  return {
    offset: index,
    line: code.slice(index, lineEnd === -1 ? length : lineEnd).trim(),
  };
}

/** Which diagram family a piece of Mermaid source belongs to. Never throws. */
export function detectDiagramKind(code: string): DiagramKind {
  const { line } = locateDiagramHeader(code);
  for (const [pattern, kind] of KEYWORDS) {
    if (pattern.test(line)) return kind;
  }
  return 'unknown';
}
