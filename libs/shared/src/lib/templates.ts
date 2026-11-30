import type { DiagramKind } from './diagram-type';

export interface DiagramTemplate {
  id: string;
  kind: DiagramKind;
  name: string;
  description: string;
  /** Title given to a diagram created from this template. */
  title: string;
  code: string;
}

/** What a brand-new, blank diagram starts with. */
export const DEFAULT_DIAGRAM_CODE = `flowchart TD
    A[Start] --> B{Decision}
    B -- Yes --> C[Do the thing]
    B -- No --> D[Skip it]
    C --> E[Done]
    D --> E
`;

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
    code: `sequenceDiagram
    autonumber
    actor User
    participant Web as Web app
    participant API
    participant DB as Database

    User->>Web: Edit diagram
    Web->>API: PATCH /diagrams/:id
    activate API
    API->>DB: Save new version
    DB-->>API: OK
    API-->>Web: 200 Updated
    deactivate API
    Web-->>User: Show "Saved"
    Note over Web,API: Conflicting edits return 409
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
    code: `usecase-beta
actor Author("Author")
actor Viewer("Viewer")
actor Agent("AI agent")
CreateDiagram("Create a diagram")
EditDiagram("Edit a diagram")
ShareDiagram("Share a diagram")
ViewDiagram("View a diagram")
Author --> CreateDiagram
Author --> EditDiagram
Author --> ShareDiagram
Viewer --> ViewDiagram
Agent --> CreateDiagram
Agent --> EditDiagram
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
