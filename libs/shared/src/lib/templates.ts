import type { DiagramKind } from './diagram-type';

export interface DiagramTemplate {
  id: string;
  kind: DiagramKind;
  name: string;
  description: string;
  /** Title given to a diagram created from this template. */
  title: string;
  code: string;
  /**
   * The texts in `code` that people read (labels, not ids or keywords), so
   * that a diagram started in another language can be written in it.
   */
  phrases?: readonly string[];
}

/** What a brand-new, blank diagram starts with. */
export const DEFAULT_DIAGRAM_CODE = `flowchart TD
    A[Start] --> B{Decision}
    B -- Yes --> C[Do the thing]
    B -- No --> D[Skip it]
    C --> E[Done]
    D --> E
`;

/** A diagram with nothing on it: just the type, ready to be filled in. */
export const EMPTY_DIAGRAM_CODE = 'flowchart TD\n';

/** The texts people read in `DEFAULT_DIAGRAM_CODE`. */
export const DEFAULT_DIAGRAM_PHRASES: readonly string[] = [
  'Start',
  'Decision',
  'Do the thing',
  'Skip it',
  'Done',
  'Yes',
  'No',
];

/** Characters that mean something to Mermaid and so may not come in with a translation. */
const SYNTAX = /["[\]{}()<>:;,#|\n]/g;

/**
 * `code` with each of its `phrases` replaced by `translate(phrase)`. A phrase
 * is only replaced where it stands on its own (not inside a longer word), and
 * a translation never brings in a character that would change the syntax
 * unless the English phrase had it already.
 */
export function localizeCode(
  code: string,
  phrases: readonly string[],
  translate: (phrase: string) => string,
): string {
  const list = [...new Set(phrases)]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!list.length) return code;
  const escaped = list.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${escaped.join('|')})(?![\\p{L}\\p{N}_])`,
    'gu',
  );
  const done = new Map<string, string>();
  return code.replace(pattern, (phrase) => {
    let text = done.get(phrase);
    if (text === undefined) {
      text = translate(phrase)
        .replace(SYNTAX, (c) => (phrase.includes(c) ? c : ''))
        .trim();
      if (!text) text = phrase;
      done.set(phrase, text);
    }
    return text;
  });
}

/** A template in another language: its title and code, through `translate`. */
export function localizeTemplate(
  template: DiagramTemplate,
  translate: (text: string) => string,
): { title: string; code: string } {
  return {
    title: translate(template.title),
    code: localizeCode(template.code, template.phrases ?? [], translate),
  };
}

/**
 * One starter per Mermaid diagram type. Every entry is rendered by the test
 * suite, so a template that stops parsing after a Mermaid upgrade fails CI.
 */
export const DIAGRAM_TEMPLATES: readonly DiagramTemplate[] = [
  {
    id: 'flowchart',
    kind: 'flowchart',
    name: 'Flowchart',
    description: 'Steps, decisions and the paths between them.',
    title: 'Request flow',
    phrases: [
      'Request received',
      'Signed in?',
      'Load diagram',
      'Redirect to sign-in',
      'Render on canvas',
      'Done',
      'Yes',
      'No',
    ],
    code: `flowchart TD
    start([Request received]) --> auth{Signed in?}
    auth -- Yes --> load[Load diagram]
    auth -- No --> login[Redirect to sign-in]
    login --> auth
    load --> render[Render on canvas]
    render --> done([Done])
`,
  },
  {
    id: 'sequence',
    kind: 'sequence',
    name: 'Sequence diagram',
    description: 'Who talks to whom, and in what order.',
    title: 'Saving a diagram',
    phrases: [
      'User',
      'Web app',
      'Database',
      'Edit diagram',
      'Save new version',
      'Updated',
      'Saved',
      'Conflicting edits return 409',
    ],
    code: `sequenceDiagram
    autonumber
    actor user as User
    participant web as Web app
    participant api as API
    participant db as Database

    user->>web: Edit diagram
    web->>api: PATCH /diagrams/:id
    activate api
    api->>db: Save new version
    db-->>api: OK
    api-->>web: 200 Updated
    deactivate api
    web-->>user: Saved
    Note over web,api: Conflicting edits return 409
`,
  },
  {
    id: 'class',
    kind: 'class',
    name: 'Class diagram',
    description: 'Types, their members and how they relate.',
    title: 'Domain model',
    code: `classDiagram
    class User {
        +String email
        +String name
    }
    class Folder {
        +String name
        +add(Diagram d)
    }
    class Diagram {
        +String title
        +String code
        +render() Svg
    }
    User "1" --> "*" Diagram : owns
    User "1" --> "*" Folder : owns
    Folder "1" o-- "*" Diagram : contains
`,
  },
  {
    id: 'state',
    kind: 'state',
    name: 'State diagram',
    description: 'The states something can be in and what moves it on.',
    title: 'Document lifecycle',
    phrases: [
      'submit',
      'request changes',
      'approve',
      'publish',
      'reviewer opens',
    ],
    code: `stateDiagram-v2
    [*] --> Draft
    Draft --> InReview : submit
    InReview --> Draft : request changes
    InReview --> Approved : approve
    Approved --> Published : publish
    Published --> [*]

    state InReview {
        [*] --> Waiting
        Waiting --> Reading : reviewer opens
        Reading --> [*]
    }
`,
  },
  {
    id: 'er',
    kind: 'er',
    name: 'Entity relationship',
    description: 'Tables, columns and the relationships between them.',
    title: 'Data model',
    code: `erDiagram
    USER ||--o{ DIAGRAM : owns
    USER ||--o{ FOLDER : owns
    FOLDER ||--o{ DIAGRAM : contains
    DIAGRAM ||--o{ VERSION : has
    USER {
        uuid id PK
        string email UK
        string name
    }
    FOLDER {
        uuid id PK
        string name
    }
    DIAGRAM {
        uuid id PK
        uuid owner_id FK
        string title
        text code
    }
    VERSION {
        uuid id PK
        uuid diagram_id FK
        timestamp created_at
    }
`,
  },
  {
    id: 'gantt',
    kind: 'gantt',
    name: 'Gantt chart',
    description: 'A schedule: tasks, durations and dependencies.',
    title: 'Launch plan',
    phrases: [
      'Product launch',
      'Design',
      'Research',
      'Wireframes',
      'Build',
      'Backend',
      'Frontend',
      'Launch',
      'Beta',
      'Public release',
    ],
    code: `gantt
    title Product launch
    dateFormat YYYY-MM-DD
    excludes weekends

    section Design
    Research        :done, research, 2026-01-05, 5d
    Wireframes      :active, wire, after research, 7d

    section Build
    Backend         :backend, after wire, 10d
    Frontend        :frontend, after wire, 12d

    section Launch
    Beta            :milestone, beta, after frontend, 0d
    Public release  :release, after beta, 3d
`,
  },
  {
    id: 'pie',
    kind: 'pie',
    name: 'Pie chart',
    description: 'How a whole divides into parts.',
    title: 'Where the time goes',
    phrases: [
      'Where the time goes',
      'Building',
      'Reviewing',
      'Meetings',
      'Planning',
      'Support',
    ],
    code: `pie showData
    title Where the time goes
    "Building" : 45
    "Reviewing" : 20
    "Meetings" : 15
    "Planning" : 12
    "Support" : 8
`,
  },
  {
    id: 'journey',
    kind: 'journey',
    name: 'User journey',
    description: 'The steps a person takes and how each one feels.',
    title: 'A first diagram',
    phrases: [
      'A first diagram',
      'Getting started',
      'Sign in',
      'Pick a template',
      'Editing',
      'Write Mermaid',
      'See it render live',
      'Sharing',
      'Invite a teammate',
      'Edit together',
      'Visitor',
      'Author',
      'Teammate',
    ],
    code: `journey
    title A first diagram
    section Getting started
      Sign in: 5: Visitor
      Pick a template: 4: Visitor
    section Editing
      Write Mermaid: 3: Author
      See it render live: 5: Author
    section Sharing
      Invite a teammate: 4: Author, Teammate
      Edit together: 5: Author, Teammate
`,
  },
  {
    id: 'gitGraph',
    kind: 'gitGraph',
    name: 'Git graph',
    description: 'Commits, branches and merges.',
    title: 'Release branches',
    code: `gitGraph
    commit id: "init"
    commit id: "add editor"
    branch sharing
    checkout sharing
    commit id: "share links"
    commit id: "invites"
    checkout main
    commit id: "fix zoom"
    merge sharing tag: "v1.0"
    commit id: "polish"
`,
  },
  {
    id: 'mindmap',
    kind: 'mindmap',
    name: 'Mindmap',
    description: 'Ideas branching out from a central topic.',
    title: 'Product map',
    phrases: [
      'Editor',
      'Code panel',
      'Live canvas',
      'Visual editing',
      'Collaboration',
      'Share links',
      'Live cursors',
      'Agents',
      'Export',
    ],
    code: `mindmap
  root((Freagram))
    Editor
      Code panel
      Live canvas
      Visual editing
    Collaboration
      Share links
      Live cursors
    Agents
      REST API
      MCP server
    Export
      SVG
      PNG
      PDF
`,
  },
  {
    id: 'timeline',
    kind: 'timeline',
    name: 'Timeline',
    description: 'Events in the order they happen.',
    title: 'Project milestones',
    phrases: [
      'Project milestones',
      'Foundation',
      'Week 1',
      'Week 2',
      'Week 3',
      'Week 4',
      'Week 5',
      'Week 6',
      'Workspace',
      'Database',
      'Sign-in',
      'Sessions',
      'Product',
      'Dashboard',
      'Folders',
      'Editor',
      'Export',
      'Reach',
      'Sharing',
      'Collaboration',
      'Agent API',
    ],
    code: `timeline
    title Project milestones
    section Foundation
      Week 1 : Workspace : Database
      Week 2 : Sign-in : Sessions
    section Product
      Week 3 : Dashboard : Folders
      Week 4 : Editor : Export
    section Reach
      Week 5 : Sharing : Collaboration
      Week 6 : Agent API
`,
  },
  {
    id: 'quadrant',
    kind: 'quadrant',
    name: 'Quadrant chart',
    description: 'Items placed on two axes, in four quadrants.',
    title: 'Feature prioritisation',
    phrases: [
      'Feature prioritisation',
      'Low effort',
      'High effort',
      'Low impact',
      'High impact',
      'Plan carefully',
      'Do first',
      'Maybe later',
      'Reconsider',
      'Live preview',
      'Share links',
      'Visual editor',
      'Custom fonts',
      'Plugin system',
    ],
    code: `quadrantChart
    title Feature prioritisation
    x-axis Low effort --> High effort
    y-axis Low impact --> High impact
    quadrant-1 Plan carefully
    quadrant-2 Do first
    quadrant-3 Maybe later
    quadrant-4 Reconsider
    Live preview: [0.25, 0.9]
    Share links: [0.35, 0.7]
    Visual editor: [0.8, 0.85]
    Custom fonts: [0.3, 0.2]
    Plugin system: [0.9, 0.35]
`,
  },
  {
    id: 'requirement',
    kind: 'requirement',
    name: 'Requirement diagram',
    description: 'Requirements and the elements that satisfy them.',
    title: 'Product requirements',
    phrases: [
      'Users can create any number of diagrams',
      'Agents can do everything a person can',
    ],
    code: `requirementDiagram

    requirement unlimited_diagrams {
        id: 1
        text: "Users can create any number of diagrams"
        risk: low
        verifymethod: test
    }

    functionalRequirement agent_access {
        id: 2
        text: "Agents can do everything a person can"
        risk: medium
        verifymethod: demonstration
    }

    element rest_api {
        type: service
    }

    element mcp_server {
        type: service
    }

    rest_api - satisfies -> agent_access
    mcp_server - satisfies -> agent_access
    agent_access - derives -> unlimited_diagrams
`,
  },
  {
    id: 'c4',
    kind: 'c4',
    name: 'C4 context',
    description: 'A system, its users and the systems around it.',
    title: 'System context',
    phrases: [
      'System context for Freagram',
      'Author',
      'Writes and shares diagrams',
      'AI agent',
      'Creates and edits diagrams through the API',
      'Mermaid diagramming with real-time collaboration',
      'Identity provider',
      'Google or GitHub sign-in',
      'Edits diagrams in',
      'Calls',
      'Authenticates with',
    ],
    code: `C4Context
    title System context for Freagram
    Person(author, "Author", "Writes and shares diagrams")
    Person(agent, "AI agent", "Creates and edits diagrams through the API")
    System(freagram, "Freagram", "Mermaid diagramming with real-time collaboration")
    System_Ext(idp, "Identity provider", "Google or GitHub sign-in")

    Rel(author, freagram, "Edits diagrams in", "HTTPS")
    Rel(agent, freagram, "Calls", "REST / MCP")
    Rel(freagram, idp, "Authenticates with", "OAuth 2.0")
`,
  },
  {
    id: 'sankey',
    kind: 'sankey',
    name: 'Sankey diagram',
    description: 'Flows between stages, sized by quantity.',
    title: 'Sign-up funnel',
    // No phrases: Mermaid's Sankey parser reads only ASCII text.
    code: `sankey-beta

%% source,target,value
Visitors,Signed up,620
Visitors,Left,380
Signed up,Created a diagram,480
Signed up,Idle,140
Created a diagram,Shared it,260
Created a diagram,Kept private,220
`,
  },
  {
    id: 'xychart',
    kind: 'xychart',
    name: 'XY chart',
    description: 'Bars and lines on a pair of axes.',
    title: 'Diagrams per month',
    phrases: ['Diagrams created per month', 'Diagrams'],
    code: `xychart-beta
    title "Diagrams created per month"
    x-axis [Jan, Feb, Mar, Apr, May, Jun]
    y-axis "Diagrams" 0 --> 500
    bar [120, 180, 240, 310, 390, 460]
    line [120, 180, 240, 310, 390, 460]
`,
  },
  {
    id: 'block',
    kind: 'block',
    name: 'Block diagram',
    description: 'Blocks arranged on a grid, with links.',
    title: 'System blocks',
    phrases: ['Browser', 'Web app', 'Renderer'],
    code: `block-beta
    columns 3
    browser["Browser"]:3
    space:3
    web["Web app"] api["API"] renderer["Renderer"]
    space:3
    db[("PostgreSQL")]:3

    browser --> web
    web --> api
    api --> renderer
    api --> db
`,
  },
  {
    id: 'packet',
    kind: 'packet',
    name: 'Packet diagram',
    description: 'The bit layout of a network packet or binary format.',
    title: 'Message frame',
    phrases: [
      'Message frame',
      'Version',
      'Type',
      'Length',
      'Sequence number',
      'Checksum',
      'Payload (variable)',
    ],
    code: `---
title: "Message frame"
---
packet
0-7: "Version"
8-15: "Type"
16-31: "Length"
32-63: "Sequence number"
64-95: "Checksum"
96-127: "Payload (variable)"
`,
  },
  {
    id: 'architecture',
    kind: 'architecture',
    name: 'Architecture diagram',
    description: 'Services, groups and how they connect.',
    title: 'Service architecture',
    phrases: ['Web app', 'Renderer'],
    code: `architecture-beta
    group cloud(cloud)[Freagram]

    service web(internet)[Web app] in cloud
    service api(server)[API] in cloud
    service renderer(server)[Renderer] in cloud
    service db(database)[PostgreSQL] in cloud

    web:R --> L:api
    api:R --> L:renderer
    api:B --> T:db
`,
  },
  {
    id: 'kanban',
    kind: 'kanban',
    name: 'Kanban board',
    description: 'Work items moving through columns.',
    title: 'Team board',
    phrases: [
      'Backlog',
      'More diagram themes',
      'Plugin system',
      'In progress',
      'Visual editor for sequence diagrams',
      'In review',
      'PDF export',
      'Done',
      'Share links',
      'Live cursors',
    ],
    code: `kanban
  backlog[Backlog]
    themes[More diagram themes]
    plugins[Plugin system]@{ priority: 'Low' }
  doing[In progress]
    visual[Visual editor for sequence diagrams]@{ assigned: 'ada', priority: 'High' }
  review[In review]
    export[PDF export]@{ assigned: 'grace' }
  done[Done]
    share[Share links]
    collab[Live cursors]
`,
  },
  {
    id: 'radar',
    kind: 'radar',
    name: 'Radar chart',
    description: 'Several measures compared around a circle.',
    title: 'Release comparison',
    phrases: [
      'Release comparison',
      'Speed',
      'Ease of use',
      'Collaboration',
      'Export',
      'Themes',
      'This release',
      'Last release',
    ],
    code: `---
title: "Release comparison"
---
radar-beta
  axis speed["Speed"], ease["Ease of use"], collab["Collaboration"]
  axis api["API"], export["Export"], themes["Themes"]
  curve current["This release"]{80, 85, 90, 95, 75, 70}
  curve previous["Last release"]{60, 70, 50, 40, 65, 55}

  max 100
  min 0
`,
  },
  {
    id: 'treemap',
    kind: 'treemap',
    name: 'Treemap',
    description: 'Nested rectangles sized by value.',
    title: 'Storage breakdown',
    phrases: [
      'Storage',
      'Diagrams',
      'Flowcharts',
      'Sequence',
      'Class',
      'History',
      'Versions',
      'Exports',
    ],
    code: `treemap-beta
"Storage"
    "Diagrams"
        "Flowcharts": 420
        "Sequence": 260
        "Class": 140
    "History"
        "Versions": 380
    "Exports"
        "PNG": 90
        "PDF": 60
`,
  },
  {
    id: 'ishikawa',
    kind: 'ishikawa',
    name: 'Ishikawa (fishbone)',
    description: 'Possible causes of a problem, grouped by category.',
    title: 'Slow page load',
    phrases: [
      'Slow page load',
      'Frontend',
      'Large bundle',
      'Unoptimised images',
      'Backend',
      'Slow queries',
      'No caching',
      'Network',
      'High latency',
      'No compression',
      'Process',
      'No performance budget',
    ],
    code: `ishikawa-beta
    Slow page load
    Frontend
        Large bundle
        Unoptimised images
    Backend
        Slow queries
        No caching
    Network
        High latency
        No compression
    Process
        No performance budget
`,
  },
  {
    id: 'usecase',
    kind: 'usecase',
    name: 'Use case diagram',
    description: 'Actors and the things they can do.',
    title: 'Use cases',
    phrases: [
      'Author',
      'Viewer',
      'AI agent',
      'Create a diagram',
      'Edit a diagram',
      'Share a diagram',
      'View a diagram',
    ],
    code: `usecase-beta
actor author("Author")
actor viewer("Viewer")
actor agent("AI agent")
CreateDiagram("Create a diagram")
EditDiagram("Edit a diagram")
ShareDiagram("Share a diagram")
ViewDiagram("View a diagram")
author --> CreateDiagram
author --> EditDiagram
author --> ShareDiagram
viewer --> ViewDiagram
agent --> CreateDiagram
agent --> EditDiagram
`,
  },
  {
    id: 'eventmodeling',
    kind: 'eventmodeling',
    name: 'Event model',
    description: 'Screens, commands, events and read models over time.',
    title: 'Sharing a diagram',
    code: `eventmodeling

tf 01 ui Editor
tf 02 cmd SaveDiagram
tf 03 evt DiagramSaved
tf 04 rmo DiagramList ->> 03
tf 05 ui ShareDialog
tf 06 cmd CreateShareLink
tf 07 evt ShareLinkCreated
tf 08 rmo SharedDiagram ->> 07
`,
  },
  {
    id: 'venn',
    kind: 'venn',
    name: 'Venn diagram',
    description: 'Sets and where they overlap.',
    title: 'A good diagram tool',
    phrases: [
      'What makes a good diagram tool',
      'Pleasant to use together',
      'Works with agents',
      'Fits in a pipeline',
      'The goal',
    ],
    code: `venn-beta
    title "What makes a good diagram tool"
    set Fast
    set Collaborative
    set Scriptable
    union Fast,Collaborative["Pleasant to use together"]
    union Collaborative,Scriptable["Works with agents"]
    union Fast,Scriptable["Fits in a pipeline"]
    union Fast,Collaborative,Scriptable["The goal"]
`,
  },
  {
    id: 'treeView',
    kind: 'treeView',
    name: 'Tree view',
    description: 'A file or folder hierarchy.',
    title: 'Repository layout',
    code: `treeView-beta
    freagram/
        frontend/
            web/
            web-e2e/
        backend/
            api/
            renderer/
        libs/
            shared/
        docker-compose.yml
        README.md
`,
  },
  {
    id: 'wardley',
    kind: 'wardley',
    name: 'Wardley map',
    description: 'A value chain plotted against evolution.',
    title: 'Diagramming service',
    phrases: ['Diagramming service'],
    code: `wardley-beta
title Diagramming service
size [1100, 800]

anchor Author [0.95, 0.60]
component Diagram editor [0.80, 0.55]
component Live collaboration [0.68, 0.40]
component Rendering [0.60, 0.70]
component Mermaid [0.45, 0.80]
component Database [0.30, 0.85]
component Compute [0.12, 0.90]

Author -> Diagram editor
Diagram editor -> Live collaboration
Diagram editor -> Rendering
Rendering -> Mermaid
Live collaboration -> Database
Rendering -> Compute
Database -> Compute
`,
  },
  {
    id: 'cynefin',
    kind: 'cynefin',
    name: 'Cynefin framework',
    description: 'Sorting problems by how predictable they are.',
    title: 'Triage for incoming work',
    phrases: [
      'Triage for incoming work',
      'Explore with a prototype',
      'Run a small experiment',
      'Ask a specialist',
      'Analyse the data',
      'Follow the checklist',
      'Apply the known fix',
      'Stabilise first',
      'Break the problem down',
    ],
    code: `cynefin-beta
  title Triage for incoming work

  complex
    "Explore with a prototype"
    "Run a small experiment"

  complicated
    "Ask a specialist"
    "Analyse the data"

  clear
    "Follow the checklist"
    "Apply the known fix"

  chaotic
    "Stabilise first"

  confusion
    "Break the problem down"
`,
  },
  {
    id: 'railroad',
    kind: 'railroad',
    name: 'Railroad diagram',
    description: 'A grammar drawn as tracks (EBNF).',
    title: 'Version number grammar',
    phrases: ['Version number'],
    code: `railroad-ebnf-beta
    title Version number

    version = number "." number "." number ( "-" tag )* ;
    number = digit+ ;
    tag = letter ( letter | digit )* ;
    digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" ;
    letter = "a" | "b" | "c" | "x" | "y" | "z" ;
`,
  },
  {
    id: 'swimlane',
    kind: 'swimlane',
    name: 'Swimlane diagram',
    description: 'A flow split into lanes by who does each step.',
    title: 'Review workflow',
    phrases: [
      'Draft diagram',
      'Revise',
      'Review',
      'Validate syntax',
      'Valid',
      'Errors',
      'Changes requested',
    ],
    code: `swimlane-beta LR
  subgraph Author
    draft[Draft diagram]
    revise[Revise]
  end

  subgraph Reviewer
    review[Review]
  end

  subgraph Agent
    check[Validate syntax]
  end

  draft --> check
  check -->|Valid| review
  check -->|Errors| revise
  revise --> check
  review -->|Changes requested| revise
`,
  },
];

export function findTemplate(id: string): DiagramTemplate | undefined {
  return DIAGRAM_TEMPLATES.find((template) => template.id === id);
}
