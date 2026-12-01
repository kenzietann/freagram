---
version: 1
slug: "frontend-web-src-app-features-home-home-page-html"
primary_target: "frontend/web/src/app/features/home/home.page.html"
related_targets: ["frontend/web/src/app/features/home/home.page.scss","frontend/web/src/app/features/home/home.page.ts"]
---

# Homepage (signed-out `/`)

Mode: Persuade. Related surfaces that inherit this world in the Operate register: sign-in, dashboard,
editor, shared link page, Connect an agent, Settings, 404.

## Audience and job

Developers who describe systems as diagrams, arriving from a README link or a search, usually with an
IDE and an agent already open. They decide in one screen whether Freagram draws what they type and
whether their agent can work on it. Action: Start a diagram (sign-in). Secondary: Connect an agent.

## Proof and content on hand

- The app's own renderer draws the hero diagram from the code beside it, and redraws when the visitor
  retypes the code.
- The real Claude Code connect command for this server.
- Facts: free, no limit on diagrams, lines or collaborators; 1 MB per diagram and rate limits only.
- Grace and "Agent" in the hero are a synthetic demonstration, not customers. No testimonials,
  numbers or logos exist; none may be invented.

## Constraints

Strict CSP (self-hosted fonts, scripts, images). Light and dark themes both ship. Accessible names
and headings the end-to-end tests rely on stay as they are.

## Direction contract

THESIS: The code is the spec, the canvas is the plan, and every change is a signed revision. The
page is a drawing set, not a dark stage with a glow, a centred headline and a product window.

OWN-WORLD: Engineering drawing sets. Light theme is a blueline print: cool drafting-film ground,
ultramarine ink for every rule, frame and headline, redline red for changes, highlighter yellow for
what is new or selected, graphite for drafts. Dark theme is the same drawing as a blueprint: navy
ground, pale blue lines. Four inks and no fifth; extra tones come from hatching and inversion.
Square corners, ruled frames with zone marks, title blocks of labelled cells, revision clouds and
deltas. Sofia Sans Extra Condensed for display, Sofia Sans for text, JetBrains Mono for code and for
the small capital lettering of cells, tabs and sheet marks (pinned by the owner with the sketch).
People without a picture are drawn in the blue ink too, a lighter or a darker shade of it each. In the editor the diagram lies directly on a cross-and-dot grid canvas in the colour of its own
theme (pinned by the owner).

STORY: The visitor sees text become a drawing, changes a line and watches it redraw, sees a person
and an agent on the same sheet, learns it is free, and starts a diagram or copies the connect
command.

FIRST VIEWPORT: One drawing sheet on a table, inset from the viewport edges. Top strip inside the
frame is the navigation. Headline lettered top left at display scale in ultramarine. Under it the
lead, then the editable spec (the diagram's code, with Grace's and the Agent's cursors). Right half:
the live drawing under two translucent overlay sheets with name tabs, a red revision cloud and delta
on what the agent changed. Bottom right: the title block, whose largest cell is the primary action,
Start a diagram, with Connect an agent beside it. Bottom left: price and limits as a ruled strip.

FORM: Drawing sheet with title block, position 3 on the ordered list. seed:1e770a7c020c5247
Signature interaction: the linked spec. Typing in the spec redraws the sheet; pointing at a spec
line marks its element on the drawing. Motion grammar: drawn (lines stroke in), registered (sheets
and panels settle onto their pins), inked (fresh changes read wet, then dry). One easing, expo-out.
Raises: change stays marked until seen (gate board); four inks, no fifth (four-shade field); a sheet
number on every sheet of a set, which is the four sheets of this page and the pages of the signed-in
app, where the command palette goes to them by number, while the editor's title block carries the
diagram's own revision instead (teletext); panels push, never cover (floated pigment); opening is
one linked motion (Miura sheet); fresh ink dries by itself (scale shower).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
