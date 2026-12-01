import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  snippetCompletion,
} from '@codemirror/autocomplete';
import {
  DIAGRAM_KIND_LABELS,
  type DiagramKind,
  detectDiagramKind,
  locateDiagramHeader,
} from '@freagram/shared';

/** Diagram headers, offered while the document does not have one yet. */
const HEADERS: ReadonlyArray<readonly [text: string, kind: DiagramKind]> = [
  ['flowchart TD', 'flowchart'],
  ['flowchart LR', 'flowchart'],
  ['sequenceDiagram', 'sequence'],
  ['classDiagram', 'class'],
  ['stateDiagram-v2', 'state'],
  ['erDiagram', 'er'],
  ['gantt', 'gantt'],
  ['pie', 'pie'],
  ['journey', 'journey'],
  ['gitGraph', 'gitGraph'],
  ['mindmap', 'mindmap'],
  ['timeline', 'timeline'],
  ['quadrantChart', 'quadrant'],
  ['requirementDiagram', 'requirement'],
  ['C4Context', 'c4'],
  ['sankey-beta', 'sankey'],
  ['xychart-beta', 'xychart'],
  ['block-beta', 'block'],
  ['packet', 'packet'],
  ['architecture-beta', 'architecture'],
  ['kanban', 'kanban'],
  ['radar-beta', 'radar'],
  ['treemap-beta', 'treemap'],
  ['ishikawa-beta', 'ishikawa'],
  ['usecase-beta', 'usecase'],
  ['eventmodeling', 'eventmodeling'],
  ['venn-beta', 'venn'],
  ['treeView-beta', 'treeView'],
  ['wardley-beta', 'wardley'],
  ['cynefin-beta', 'cynefin'],
  ['railroad-ebnf-beta', 'railroad'],
  ['swimlane-beta LR', 'swimlane'],
];

const keyword = (label: string, detail?: string): Completion => ({
  label,
  type: 'keyword',
  detail,
});

const snippet = (label: string, detail: string, template: string): Completion =>
  snippetCompletion(template, { label, detail, type: 'snippet', boost: 1 });

/** Keywords and ready-made constructs for the diagram being edited. */
const BY_KIND: Partial<Record<DiagramKind, Completion[]>> = {
  flowchart: [
    snippet('subgraph', 'group nodes', 'subgraph ${1:name}\n\t${2}\nend'),
    snippet('node', 'rectangle', '${1:id}[${2:Label}]'),
    snippet('decision', 'rhombus', '${1:id}{${2:Question?}}'),
    snippet('rounded', 'stadium', '${1:id}([${2:Label}])'),
    snippet('database', 'cylinder', '${1:id}[(${2:Label})]'),
    snippet('circle', 'circle', '${1:id}((${2:Label}))'),
    snippet('edge', 'arrow', '${1:A} --> ${2:B}'),
    snippet(
      'edge with text',
      'labelled arrow',
      '${1:A} -->|${2:label}| ${3:B}',
    ),
    snippet('dotted edge', 'dotted arrow', '${1:A} -.-> ${2:B}'),
    snippet('thick edge', 'thick arrow', '${1:A} ==> ${2:B}'),
    snippet(
      'classDef',
      'define a style class',
      'classDef ${1:name} fill:${2:#dde3fb},stroke:${3:#1e33cc}',
    ),
    snippet('class', 'apply a style class', 'class ${1:nodeId} ${2:className}'),
    snippet(
      'style',
      'style one node',
      'style ${1:nodeId} fill:${2:#fff2bf},stroke:${3:#7a5200}',
    ),
    snippet(
      'click',
      'link a node',
      'click ${1:nodeId} href "${2:https://example.com}"',
    ),
    snippet('direction', 'inside a subgraph', 'direction ${1:LR}'),
    keyword('linkStyle'),
    keyword('end'),
  ],
  sequence: [
    snippet('participant', 'declare a participant', 'participant ${1:Name}'),
    snippet(
      'participant as',
      'with a display name',
      'participant ${1:id} as ${2:Display name}',
    ),
    snippet('actor', 'declare a person', 'actor ${1:Name}'),
    snippet('message', 'solid arrow', '${1:A}->>${2:B}: ${3:message}'),
    snippet('reply', 'dashed arrow', '${1:B}-->>${2:A}: ${3:reply}'),
    snippet('async message', 'open arrow', '${1:A}-)${2:B}: ${3:message}'),
    snippet('loop', 'repeat', 'loop ${1:condition}\n\t${2}\nend'),
    snippet(
      'alt',
      'alternatives',
      'alt ${1:condition}\n\t${2}\nelse ${3:otherwise}\n\t${4}\nend',
    ),
    snippet('opt', 'optional', 'opt ${1:condition}\n\t${2}\nend'),
    snippet(
      'par',
      'in parallel',
      'par ${1:first}\n\t${2}\nand ${3:second}\n\t${4}\nend',
    ),
    snippet(
      'critical',
      'critical region',
      'critical ${1:action}\n\t${2}\noption ${3:failure}\n\t${4}\nend',
    ),
    snippet(
      'note over',
      'note across participants',
      'Note over ${1:A},${2:B}: ${3:text}',
    ),
    snippet(
      'note right of',
      'note beside a participant',
      'Note right of ${1:A}: ${2:text}',
    ),
    snippet(
      'rect',
      'highlight a region',
      'rect rgb(${1:215}, ${2:242}, ${3:238})\n\t${4}\nend',
    ),
    snippet('activate', 'start an activation', 'activate ${1:A}'),
    snippet('deactivate', 'end an activation', 'deactivate ${1:A}'),
    keyword('autonumber'),
    keyword('end'),
  ],
  class: [
    snippet(
      'class',
      'class with members',
      'class ${1:Name} {\n\t+${2:String} ${3:field}\n\t+${4:method}() ${5:void}\n}',
    ),
    snippet('inheritance', 'A extends B', '${1:Parent} <|-- ${2:Child}'),
    snippet('composition', 'A owns B', '${1:Whole} *-- ${2:Part}'),
    snippet('aggregation', 'A has B', '${1:Container} o-- ${2:Item}'),
    snippet('association', 'A uses B', '${1:A} --> ${2:B} : ${3:uses}'),
    snippet(
      'interface',
      'annotation',
      'class ${1:Name} {\n\t<<interface>>\n\t${2}\n}',
    ),
    snippet('namespace', 'group classes', 'namespace ${1:Name} {\n\t${2}\n}'),
    snippet('note', 'note for a class', 'note for ${1:Class} "${2:text}"'),
    keyword('direction'),
  ],
  state: [
    snippet('start', 'initial transition', '[*] --> ${1:State}'),
    snippet(
      'transition',
      'with an event',
      '${1:From} --> ${2:To} : ${3:event}',
    ),
    snippet('end', 'final transition', '${1:State} --> [*]'),
    snippet(
      'composite',
      'state with sub-states',
      'state ${1:Name} {\n\t[*] --> ${2:Inner}\n\t${3}\n}',
    ),
    snippet('choice', 'choice pseudo-state', 'state ${1:name} <<choice>>'),
    snippet('fork', 'fork pseudo-state', 'state ${1:name} <<fork>>'),
    snippet(
      'note',
      'note beside a state',
      'note right of ${1:State}\n\t${2:text}\nend note',
    ),
    keyword('direction'),
  ],
  er: [
    snippet(
      'entity',
      'entity with attributes',
      '${1:ENTITY} {\n\t${2:uuid} ${3:id} PK\n\t${4:string} ${5:name}\n}',
    ),
    snippet('one to many', '||--o{', '${1:ONE} ||--o{ ${2:MANY} : ${3:has}'),
    snippet('one to one', '||--||', '${1:A} ||--|| ${2:B} : ${3:is}'),
    snippet('many to many', '}o--o{', '${1:A} }o--o{ ${2:B} : ${3:relates}'),
    keyword('PK'),
    keyword('FK'),
    keyword('UK'),
  ],
  gantt: [
    snippet('title', 'chart title', 'title ${1:Plan}'),
    snippet('dateFormat', 'input date format', 'dateFormat ${1:YYYY-MM-DD}'),
    snippet('section', 'group of tasks', 'section ${1:Name}'),
    snippet(
      'task',
      'with id, start and duration',
      '${1:Task} :${2:id}, ${3:2026-01-05}, ${4:5d}',
    ),
    snippet(
      'task after',
      'starts after another',
      '${1:Task} :${2:id}, after ${3:other}, ${4:3d}',
    ),
    snippet(
      'milestone',
      'zero-length marker',
      '${1:Milestone} :milestone, ${2:id}, after ${3:other}, 0d',
    ),
    keyword('excludes', 'e.g. weekends'),
    keyword('axisFormat'),
    keyword('todayMarker'),
  ],
  pie: [
    snippet('title', 'chart title', 'title ${1:Title}'),
    snippet('slice', 'label and value', '"${1:Label}" : ${2:10}'),
    keyword('showData'),
  ],
  journey: [
    snippet('title', 'journey title', 'title ${1:Title}'),
    snippet('section', 'stage of the journey', 'section ${1:Stage}'),
    snippet('task', 'name: score: actors', '${1:Task}: ${2:5}: ${3:Actor}'),
  ],
  gitGraph: [
    snippet('commit', 'commit with id', 'commit id: "${1:message}"'),
    snippet('branch', 'create a branch', 'branch ${1:name}'),
    snippet('checkout', 'switch branch', 'checkout ${1:name}'),
    snippet('merge', 'merge a branch', 'merge ${1:name}'),
    snippet('tag', 'tagged commit', 'commit tag: "${1:v1.0.0}"'),
    snippet('cherry-pick', 'pick a commit', 'cherry-pick id: "${1:id}"'),
  ],
  mindmap: [
    snippet('root', 'central topic', 'root((${1:Topic}))'),
    snippet('square', 'square node', '${1:id}[${2:Text}]'),
    snippet('rounded', 'rounded node', '${1:id}(${2:Text})'),
    snippet('cloud', 'cloud node', '${1:id})${2:Text}('),
  ],
  timeline: [
    snippet('title', 'timeline title', 'title ${1:Title}'),
    snippet('section', 'period', 'section ${1:Period}'),
    snippet('event', 'time : event', '${1:2026} : ${2:Event}'),
  ],
  quadrant: [
    snippet('title', 'chart title', 'title ${1:Title}'),
    snippet('x-axis', 'left to right', 'x-axis ${1:Low} --> ${2:High}'),
    snippet('y-axis', 'bottom to top', 'y-axis ${1:Low} --> ${2:High}'),
    snippet('point', 'name: [x, y]', '${1:Item}: [${2:0.5}, ${3:0.5}]'),
    keyword('quadrant-1'),
    keyword('quadrant-2'),
    keyword('quadrant-3'),
    keyword('quadrant-4'),
  ],
};

/** The diagram keywords themselves ("flowchart", "pie"…) are never names. */
const HEADER_WORDS: ReadonlySet<string> = new Set(
  HEADERS.map(([text]) => text.split(' ')[0]).concat('graph'),
);

/**
 * Names the document already uses (node ids, participants, classes…).
 * `taken` holds the labels offered as constructs, so nothing shows up twice;
 * other keywords stay eligible — `checkout` is a git keyword but a perfectly
 * good node id in a flowchart.
 */
function identifiersIn(
  document: string,
  except: string,
  taken: ReadonlySet<string>,
): Completion[] {
  const seen = new Set<string>();
  for (const match of document.matchAll(/[A-Za-z_][\w]{1,40}/g)) {
    const word = match[0];
    if (word !== except && !taken.has(word) && !HEADER_WORDS.has(word)) {
      seen.add(word);
    }
    if (seen.size >= 200) break;
  }
  return [...seen].map((label) => ({ label, type: 'variable', boost: -1 }));
}

/**
 * Completion source: diagram keywords before there is a header, then the
 * constructs of the detected diagram type plus the names already used in
 * the document (node ids, participants, classes).
 */
export function mermaidCompletions(
  context: CompletionContext,
): CompletionResult | null {
  const word = context.matchBefore(/[\w-]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  const document = context.state.doc.toString();
  const kind = detectDiagramKind(document);
  const line = context.state.doc.lineAt(context.pos);

  // Still writing the header line: offer the diagram types.
  const header = locateDiagramHeader(document);
  const onHeaderLine =
    header.offset >= line.from &&
    header.offset <= line.to &&
    word.from <= header.offset + 1;
  if (kind === 'unknown' || onHeaderLine) {
    if (
      word.from !==
      line.from + (line.text.length - line.text.trimStart().length)
    ) {
      return null;
    }
    return {
      from: word.from,
      validFor: /^[\w -]*$/,
      options: HEADERS.map(([text, headerKind]) => ({
        label: text,
        type: 'type',
        detail: DIAGRAM_KIND_LABELS[headerKind],
      })),
    };
  }

  const typed = document.slice(word.from, word.to);
  const constructs = BY_KIND[kind] ?? [];
  const taken = new Set(constructs.map((option) => option.label));
  return {
    from: word.from,
    validFor: /^[\w-]*$/,
    options: [...constructs, ...identifiersIn(document, typed, taken)],
  };
}
