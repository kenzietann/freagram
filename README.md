# Freagram

Unlimited, free Mermaid diagramming — with AI agents as first-class users.

Diagrams are written in [Mermaid](https://mermaid.js.org) and shown on an
interactive canvas. There is no paid tier and there are no product limits:
unlimited diagrams, unlimited lines, unlimited collaborators. The only limits
are anti-abuse ones (rate limits and 1 MB per diagram). Everything a person can
do in the UI, an agent can do through the REST API and the MCP server.

> **Status:** all twelve milestones of the [roadmap](#roadmap) are built.
> To run it for real, see the [deployment guide](docs/DEPLOYMENT.md).

## Repository layout

One Nx workspace, with the frontend and the backend in separate folders:

```
frontend/
  web/         Angular app (standalone components, signals, SCSS)
  web-e2e/     Playwright end-to-end tests for the web app
backend/
  api/         NestJS API: REST, MCP server, WebSockets, auth, database
  renderer/    Internal Mermaid → SVG/PNG rendering service (not public)
libs/
  shared/          Types, DTO interfaces and pure helpers shared by everything
  diagram-edit/    The visual editor's model: reads Mermaid source, and writes
                   a change (rename, connect, delete…) back into it. Pure code.
  diagram-render/  Drawing and exporting diagrams (Mermaid, DOMPurify, SVG/PNG):
                   browser code, used by the web app and by the renderer's pages
scripts/           CI script, dev runner, renderer page bundler, deployment check
deploy/            Caddyfile for the HTTPS deployment
docs/              Deployment guide
```

`frontend/*` and `backend/*` never import each other; they share the
libraries. `diagram-render` needs a DOM, so the API may not import it. ESLint
enforces all of this (`@nx/enforce-module-boundaries`).

## Requirements

- Node.js 24.11 or newer (npm 11)
- Docker with Compose v2 (PostgreSQL, the e2e test database and the full stack)
- Headless Chromium for the renderer and the browser tests:
  `npx playwright install chromium` (the Docker image brings its own)

## Quick start (development)

```bash
npm install
npx playwright install chromium   # once: the renderer draws in headless Chromium
cp .env.example .env

# 1. PostgreSQL in Docker, on localhost:5433
npm run db:up

# 2. API (http://localhost:3000), renderer (http://127.0.0.1:3100)
#    and web app (http://localhost:4200) with live reload
npm run dev
```

Open <http://localhost:4200>. The dev server proxies `/api`, `/mcp` and `/ws`
to the API, so the browser only ever talks to one origin.

Pending migrations are applied when the API starts (`DB_RUN_MIGRATIONS=true`
in `.env`). To run a single app: `npm run dev:api`, `npm run dev:web`,
`npm run dev:renderer`.

To sign in you need at least one provider — see [Sign-in](#sign-in). For local
development the quickest route is the bundled mock provider.

## Run the whole stack in Docker

```bash
cp .env.example .env
# Production mode refuses the placeholder secrets. Generate real ones:
sed -i.bak \
  -e "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" \
  -e "s|^RENDERER_TOKEN=.*|RENDERER_TOKEN=$(openssl rand -hex 32)|" \
  .env && rm .env.bak
docker compose up --build
```

Open <http://localhost:8080>. Set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
and/or `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` in `.env` to be able to sign
in.

**Deploying for real** — HTTPS with certificates that renew themselves,
backups, upgrades, running behind your own proxy, what to check afterwards —
is in the [deployment guide](docs/DEPLOYMENT.md). In short:

```bash
echo "SITE_ADDRESS=freagram.example.com" >> .env
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
node scripts/check-deployment.mjs https://freagram.example.com
```

| Service    | Image                        | Reachable from                                    |
| ---------- | ---------------------------- | ------------------------------------------------- |
| `web`      | nginx (unprivileged)         | The host, on `WEB_PORT` (default 8080)            |
| `api`      | Node 24                      | `web` only (proxied under `/api`, `/mcp`, `/ws`)  |
| `renderer` | Node 24 + headless Chromium  | `api` only — internal network, no internet egress |
| `postgres` | PostgreSQL 18                | `api`; also `127.0.0.1:5433` for local development |

## Sign-in

People sign in with a **username or email and a password** (always
available), or with **Google** or **GitHub**; a provider is enabled when both
its client id and secret are set.

| Provider | Create an OAuth app at                                  | Authorised redirect / callback URL        |
| -------- | ------------------------------------------------------- | ----------------------------------------- |
| Google   | Google Cloud Console → APIs & Services → Credentials    | `<APP_URL>/api/auth/google/callback`      |
| GitHub   | GitHub → Settings → Developer settings → OAuth Apps     | `<APP_URL>/api/auth/github/callback`      |

`<APP_URL>` is `http://localhost:4200` with `npm run dev` and
`http://localhost:8080` (or your `COMPOSE_APP_URL`) with Docker Compose.
Google needs the `openid email profile` scopes; GitHub `read:user user:email`.

How it works:

- **Sessions** are a short-lived access JWT (15 min) plus a rotating refresh
  token (30 days), both in `httpOnly`, `Secure`, `SameSite=Lax` cookies. Only
  a SHA-256 of each refresh token is stored. Re-using a rotated refresh token
  is treated as theft and revokes the whole session.
- **CSRF**: every cookie-authenticated, state-changing request must carry the
  `X-CSRF-Token` header. The token is signed and bound to the session.
- **Passwords** (`/signup`, `/login`) are hashed with scrypt (N = 2^15,
  r = 8), salted per account. A wrong name and a wrong password get the same
  answer in the same time. Usernames are 3–30 lower-case letters, digits,
  `_` or `-`; passwords 8–128 characters. The sign-in endpoints share the
  tight `auth` rate limit.
- **One person, one account**: if the same email arrives from both providers
  they are linked to one user — but only when the provider says the email is
  **verified**. Unverified addresses are refused.
- **Signing up waits for the email link.** The sign-up (name, username,
  address, the password already hashed) is kept only in **Redis**, under keys
  that expire after `SIGNUP_CONFIRM_HOURS` (24 by default), and a link is
  mailed to the address. Following it makes the account in PostgreSQL and
  signs in; a sign-up nobody confirms disappears with its keys. A username is
  held for a pending sign-up until then. Signing in before confirming says to
  confirm first.
- **Forgot password**: `/forgot-password` mails a link (one use, one hour)
  if the address has an account, and answers the same either way. Choosing the
  new password signs out every session at once. **Settings → Password** sets a
  first password (after signing up with Google or GitHub) or changes it, which
  signs out the other sessions, and re-sends the address confirmation.
- **Without email** (no `RESEND_API_KEY`), sign-ups are made at once instead,
  their address unconfirmed: nothing shared with an unconfirmed address
  reaches the account until Google or GitHub, or a confirmation link, vouches
  for it. Someone who later signs in with a provider that verified the address
  takes such an account over: its password, sessions and API keys are
  cancelled.
- **Sessions end at once**: every request checks that its session still exists
  (remembered for ten seconds), so signing out, a password reset or a password
  change takes effect immediately.
- More providers can be connected (and disconnected) under
  *Settings → Connected accounts*; the last way in cannot be removed (a
  password counts).
- **Signing out** returns to the front page.

### Sign in without OAuth apps (development only)

```bash
npm run dev:mock-oauth        # a stand-in for Google and GitHub on :4010
```

Then uncomment the "Development only" block in `.env` and restart the API.
"Continue with Google/GitHub" now opens a local page where you choose who to
sign in as. The API refuses this configuration when `NODE_ENV=production`.

## Email

Freagram mails five things: the link that confirms a sign-up, a password
reset link, the link that confirms an existing account's address, a note
to somebody a diagram is shared with (only for a new invitation or a changed
role, never twice for the same), and a note to somebody @mentioned in a
comment (it names who wrote it and links to the thread, but never quotes the
comment; at most one per diagram and person every 10 minutes, and at most 50
a day from one writer). It sends them through
[Resend](https://resend.com), from a domain verified there.

| Setting                | What it is                                                               |
| ---------------------- | ------------------------------------------------------------------------ |
| `RESEND_API_KEY`       | A Resend API key. Without it nothing is mailed (in development, the email is written to the API log instead, link included). |
| `EMAIL_FROM`           | Who emails come from. Defaults to `Freagram <noreply@<APP_URL's domain>>`. |
| `REDIS_URL`            | Where pending sign-ups wait (`redis://127.0.0.1:6379`; the Compose stack runs its own). |
| `SIGNUP_CONFIRM_HOURS` | How long a sign-up waits for its link (24).                               |

Docker Compose starts Redis (`redis`, kept in memory only) and passes
`RESEND_API_KEY` and `EMAIL_FROM` from `.env` to the API. The test suites point
`RESEND_API_URL` at the mock server, which keeps emails instead of sending
them.

## Languages and themes

The interface speaks **English, Japanese (日本語), Simplified Chinese
(简体中文), Korean (한국어) and Spanish (Español)**. The language follows the
browser on a first visit and can be changed on the front page, the sign-in
page and under *Settings → Appearance*; it is remembered per device and
switches at once, without a reload. Diagrams are never translated.

Texts are keyed by their English wording: a template writes
`{{ t('Sign in') }}`, code writes `this.t('Moved to {folder}', { folder })`,
and a label kept for later is marked `msg('Undo')`. Each language is one file
in `frontend/web/src/app/core/i18n/locales/`, fetched only when chosen.
`node scripts/check-i18n.mjs` (part of CI) fails when a language lacks a text
or a translation drops a `{placeholder}`; `--missing ja` lists what one
language lacks. To add a language, add a file and a line to `locales/index.ts`.

**Light and dark are one setting for the whole app, the canvas included.**
Every diagram theme has a light and a dark twin (Blueline ↔ Blueprint,
Default ↔ Redux dark, Classic ↔ Dark, Neo ↔ Neo dark…); the canvas shows the twin that matches the
app, so a dark diagram never sits in a light app or the other way round.
Choosing a dark theme for a diagram turns the app dark with it. What is stored
with the diagram does not change when someone only switches the app's theme,
and exports use the theme that is on screen.

## Database and migrations

PostgreSQL through TypeORM. `synchronize` is always `false`: **every schema
change ships as a migration**, and an e2e test fails if the entities and the
migrations ever disagree.

```bash
npm run db:migrate            # apply pending migrations
npm run db:migrate:show       # list migrations and their state
npm run db:migrate:revert     # undo the most recent migration

# Generate a migration from entity changes (review the SQL before committing)
npm run db:migrate:generate -- backend/api/src/database/migrations/AddSomething
```

After creating a migration, add its class to
`backend/api/src/database/migrations/index.ts` and any new entity to
`backend/api/src/database/entities/index.ts`. Both lists are explicit so that
the bundled API, the CLI and the tests always see the same schema.

## Tests and quality checks

```bash
npm run lint            # ESLint for every project
npm test                # unit tests (Jest for backend + shared, Vitest for Angular)
npm run format:check    # Prettier

# End-to-end tests against a real PostgreSQL in Docker
npm run test:db:up      # disposable, in-memory database on localhost:5434
npx playwright install chromium   # once
npx nx run renderer:e2e # renderer: real diagrams in headless Chromium
npm run e2e:api         # API: supertest against the real NestJS app (and renderer)
npm run e2e:web         # browser: Playwright, with a mocked OAuth provider
npm run test:db:down

npm run ci              # everything above, exactly as CI runs it
```

What the suites cover beyond "it works":

- **Accessibility.** `a11y.spec.ts` runs axe-core (WCAG 2.1 A and AA) over
  every page and dialog, in the light and in the dark theme. Keyboard use is
  tested feature by feature, next to the feature.
- **Security.** The browser tests run under the same Content Security Policy
  as production; `scripts/check-built-index.mjs` fails the build if the built
  page needs anything that policy forbids (an inline script, say); the API
  e2e suite covers access rules, CSRF, rate limits and what may appear in logs.
- **Large diagrams.** `large-diagram.spec.ts` draws a flowchart of 300 steps
  and checks that typing into it is not held up by the drawing.

The browser suite starts its own private stack (mock OAuth `:4011`, API
`:3001`, web `:4201`) so it never touches a running dev server or your
development database. The two e2e suites share the test database, so run them
one after the other, not at the same time.

`scripts/ci.sh` is the single definition of "CI passes"; GitHub Actions
(`.github/workflows/ci.yml`) runs it in five parts side by side (`core`, and
the browser tests in four quarters), and its `checks` job passes when all of
them did. A merge into `main` whose files are exactly those its pull request
already tested is not tested again.

## The editor

Mermaid source on the left (CodeMirror 6: syntax highlighting, line numbers,
autocomplete with snippets, search), the live canvas on the right.

- **Live render** as you type. If the source has an error, the last good
  drawing stays on screen (dimmed) and the error is marked on the right line —
  also when the source has comments, directives or front matter above it.
- **Live, and saved by itself.** Everyone who has the diagram open edits the
  same document (see [Real-time collaboration](#real-time-collaboration));
  the indicator next to the title says whether it is saved.
- **Layout** (ELK or Dagre) for the graph-like diagram types, **direction** for
  flowcharts, and a **theme** per diagram: Mermaid's own plus five Freagram
  themes (Tidewater, Blueline, Blueprint, Ember, Graphite). The canvas takes
  the colour of the diagram's theme; where the app is dark and the diagram is
  not, the editor offers to switch the diagram to Blueprint.
- **Made to be read.** The default look is white boxes with dark outlines
  (Mermaid's own lavender is the theme _Classic_), and each group gets a
  pale tint of its own unless the code gives it a colour. In every theme
  lines are 2px, the label of a line sits on a small chip, and a line stops
  short of a group's title instead of running through it. The drawing is
  redrawn sharp at every zoom, up to 800%. Zoomed out on a big diagram,
  lines and outlines keep their thickness on screen; selecting a box or a
  line fades what it is not joined to, so one path can be followed through
  a busy diagram.

| Shortcut                | Action                                      |
| ----------------------- | ------------------------------------------- |
| `Ctrl/⌘ + K`            | Command palette — everywhere in the app     |
| `Ctrl/⌘ + S`            | Save now, as a version of its own           |
| `Ctrl/⌘ + \\`           | Show / hide the code panel                  |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Shift + Z` | Undo / redo — your own edits only |
| `Ctrl/⌘ + F`            | Search in the source                        |
| `Ctrl/⌘ + /`            | Toggle comment                              |
| `Esc`, then `Tab`       | Leave the code editor with the keyboard     |
| `+` / `−` (canvas)      | Zoom in / out                               |
| `0` / `1` (canvas)      | Fit to screen / actual size                 |
| Arrow keys (canvas)     | Pan                                         |
| `F` (canvas)            | Full screen                                 |
| `Enter` or `F2` (canvas) | Edit the text of the selected element      |
| `Delete` or `Backspace` (canvas) | Delete what is selected             |
| `Esc` (canvas)          | Let go of the selection                     |
| `Enter` (prompt box)    | Ask the assistant; `Shift + Enter` for a new line |
| `Esc` (prompt box)      | Stop waiting for an answer                  |

### Command palette and keyboard

`Ctrl/⌘ + K` (or **Commands** in the top bar) opens the command palette: type
a few letters of what you want — "zoom", "png", "dark" — and press `Enter`.
It lists what can be done where you are: going places and changing the
appearance everywhere; in the editor also saving, undo and redo, zoom and
fit, showing and hiding the code, layout and direction, export, sharing,
history, the assistant, and adding to the diagram. Shortcuts are shown next
to the commands that have one. The pages of the app are numbered like the
sheets of a drawing set (the number is in the top bar): typing "03" and
`Enter` goes to *Shared with me*.

Everything in the app can be done from the keyboard, and says what it is to a
screen reader: every control has a name, focus is always visible and is put
somewhere sensible when a dialog opens or closes, changes that happen by
themselves (saved, somebody joined, a syntax error) are announced, and
animation is reduced for people who ask their system for that. The colours of
both themes meet WCAG AA contrast.

Very large diagrams stay workable: only one drawing is in progress at a time,
changes made meanwhile are drawn together afterwards, and the editor waits
longer after a keystroke when a drawing is slow (up to two seconds) — so
typing never queues up behind Mermaid. **Fit** goes down to 1 %, enough for a
chain of several hundred steps.

### Editing on the canvas

Flowcharts, sequence diagrams and ER diagrams can also be edited by pointing
at them. The
canvas and the code are two views of one thing: what is done on either shows
on the other at once, and is saved, shared with collaborators and undone in
the same way.

Mermaid lays a diagram out by itself, so there is nothing to drag into place.
What is edited is the graph:

| To…                        | With the pointer                                                  | With the keyboard                                  |
| -------------------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| Select                     | Click; `Shift` + click adds or removes                            | **Select** in the toolbar above the diagram        |
| Change a text              | Double-click                                                      | `Enter` or `F2`                                    |
| Change a shape or an arrow | **Shape** / **Line style** / **Drawn as** in the toolbar; the ends and line of a relationship | The same menus |
| Add a node, participant or entity | **Add** in the toolbar; **Add a connected node** (or related entity) on one | The same buttons |
| Connect                    | Drag from a handle of the selected element onto another           | **Connect to**                                     |
| Label an edge              | Double-click it                                                   | `Enter`                                            |
| Group nodes                | Select them, then **Group**; **Ungroup** keeps what was inside    | The same buttons                                   |
| Delete                     | Select, then the bin                                              | `Delete` or `Backspace`                            |
| Undo, redo                 |                                                                   | `Ctrl/⌘ + Z`, `Ctrl/⌘ + Shift + Z` — on the canvas too |

While typing a text on the canvas, `Enter` confirms, `Shift + Enter` starts a
new line and `Esc` leaves the text as it was.

- **The code stays yours.** A change rewrites only the part of the source it
  is about. Comments, blank lines, indentation, quotes and the order of the
  statements stay as they were written:

  ```
  flowchart LR                           flowchart LR
      %% the way to a release                %% the way to a release
      plan[Plan] --> build[Build]    ⟶       plan[Plan] --> build{"Build & test"}
      build --> ship[Ship it]                build --> ship[Ship it]
                                             build --> n1[Review]
  ```

- **Both ways.** Selecting something on the canvas marks where it is written
  in the code; putting the caret in the code points at the element on the
  canvas.
- **Sequence diagrams:** participants (renaming changes the name a
  participant is shown under: its alias if it has one, otherwise its name
  wherever it is written; _Box_ or _Person_), messages (drag from a
  participant onto another one's lifeline; seven kinds of arrow) and notes.
- **ER diagrams:** entities (renaming changes the name everywhere it is
  written, or gives the entity an alias where the text cannot be a name) and
  relationships (reword them; choose how many at either end — exactly one,
  zero or one, one or more, zero or more — and a solid or dashed line, each
  from a menu that pictures it in crow's-foot notation). Attributes are rows
  of their own: click one to select it, double-click to rewrite it
  (`varchar(255) email PK, UK "sign-in"`), **Add attribute** on an entity,
  and comment on any of them.
- **Only what is certain.** The visual editor reads the source with a reader
  of its own, and offers its tools only if it understood all of it _and_ the
  drawing shows exactly what it read. Where a diagram uses syntax it has not
  learnt, the toolbar says that this diagram can only be edited as code;
  nothing is guessed. While the source has an error the tools wait, and
  viewers have none.
- Other kinds of diagram (class, state, mindmap…) are edited as code for now.
  What each of them needs is listed in
  [`libs/diagram-edit/src/lib/TODO.md`](libs/diagram-edit/src/lib/TODO.md).

Under the hood, each kind of diagram has an _adapter_ in `libs/diagram-edit`
(source → model → a small edit of the source) and a _locator_ in
`libs/diagram-render` (which element of Mermaid's SVG is which part of the
model). Both depend on how Mermaid reads and draws, so
`backend/renderer/test/visual-edit.e2e-spec.ts` checks them against the real
Mermaid in a real browser: every element is found, and every kind of change
to every element yields source that Mermaid still draws.

### Version history

Every diagram keeps its history; open it with **History** in the editor.

- A version is recorded when someone has stopped typing for 30 seconds, when
  you save explicitly (`Ctrl/⌘ + S`), and for every change made through the
  API or MCP. Continuous typing is one version, not one per keystroke — but
  never longer than five minutes of work in a single version.
- Click a version to **preview** it on the canvas (nothing changes yet), then
  **Restore this version** to make it current. Restoring adds a new version on
  top; nothing is ever removed from the history by restoring.
- Each entry shows who made it; changes made by an agent are labelled with the
  API key's name.
- The newest 1 000 versions of a diagram are kept (an anti-abuse bound, like
  the 1 MB size limit — not a plan limit).

### Comments

**Comments** in the editor opens the comments at the side, next to the canvas;
the number on the button is how many threads are still open.

- **New**, then click a box, arrow, participant or note to comment on it — or
  choose *On the whole diagram*. With something already selected on the canvas,
  the comment is about that. A numbered marker shows on the part in the
  drawing; clicking a thread shows its part on the canvas and in the code.
- Reply, **Resolve** and **Open again** (a reply reopens a resolved thread too).
  Authors can change or delete their own comments for as long as they may
  comment; the owner can delete any.
- Typing `@` offers the people who can open the diagram; whoever is named gets
  an email with a link straight to the thread.
- A comment remembers its part by id and by its text. If the id changed, the
  part is found again by its text; if it is gone, the thread says so and stays.
- Comments appear for everyone who has the diagram open, as they are written.
- Anybody who can open a diagram can read its comments. Writing them needs
  *Can comment* or *Can edit*. Up to 500 threads per diagram and 200 replies
  per thread, 4 000 characters each (anti-abuse bounds, not plan limits).

### Export

**Export** in the editor offers:

| Format | Options                                                                          |
| ------ | -------------------------------------------------------------------------------- |
| SVG    | Transparent or solid background; optional *portable text* (labels as plain SVG text instead of embedded HTML, for design and office tools) |
| PNG    | 1×, 2× or 4×; transparent or solid background                                    |
| PDF    | One page exactly the size of the diagram                                         |
| Code   | Copy the Mermaid source to the clipboard                                         |

Exports are produced entirely in the browser: the diagram is not sent anywhere
to be converted. Files are self-contained (the font is embedded), so they look
the same outside the app. A PNG larger than a browser canvas allows is exported
at the largest scale that fits, and the dialog says so beforehand. The PDF
contains a high-resolution image of the diagram, not selectable text.

## AI assistant (bring your own key)

On the canvas of every diagram you can edit there is a prompt box: _describe
a diagram or a change_. An AI model writes the Mermaid for it, using **your
own API key** from the provider you choose: **Anthropic** (Claude), **OpenAI**,
**Google Gemini**, **xAI Grok**, **Mistral**, **DeepSeek**, **Groq** or
**OpenRouter** (which reaches many more).

- **Three things it does:** draft a new diagram from a description, change
  the one you have ("add a review step before shipping"), and fix a syntax
  error — from the prompt box, or with **Fix with AI** where the error is
  shown.
- **Nothing changes until you say so.** What comes back opens as a proposal:
  the code as a line-by-line diff against the diagram as it is now, next to a
  preview of the diagram it would make. **Accept** makes it the diagram (one
  step to undo, saved and shared like any edit); **Reject** leaves everything
  as it was.
- **It checks its own work.** An answer that is not valid Mermaid goes back
  to Claude once, with what Mermaid reported, before you see it. If it still
  does not draw, the proposal says so.
- **From your text or a picture.** _New diagram → From your text_ takes notes,
  an article, a request ("an ER diagram of a library's loans") or a picture
  (a whiteboard photo, a sketch, a screenshot of an old diagram: paste it,
  drop it or choose a file) and draws it four ways to pick from. The picture
  is made smaller in the browser (longest side 1568 px, JPEG) and goes to
  your provider like the text does; the model must be one that reads
  pictures.
- When Claude has a question instead of a diagram, or something goes wrong
  (the key is not accepted, the model is not available to it, Anthropic is
  busy), the box says so in plain words.

### Setting it up

**Settings → AI assistant**: choose a provider, paste a key from its console,
and choose a model. Each provider keeps its own key and model, so switching
back and forth loses nothing. **Check key** asks the provider whether the key
works and may use that model; **Show the models your key can use** lists them
all to choose from. Neither writes anything or costs anything.

| Provider      | Key from                                                     | Suggested model        | Spoken to through          |
| ------------- | ------------------------------------------------------------ | ---------------------- | -------------------------- |
| Anthropic     | [Claude Console](https://platform.claude.com/settings/keys)  | `claude-sonnet-5-5`    | Anthropic's SDK            |
| OpenAI        | [OpenAI Platform](https://platform.openai.com/api-keys)      | `gpt-6.2-sol`          | OpenAI chat API            |
| Google Gemini | [Google AI Studio](https://aistudio.google.com/apikey)       | `gemini-3.8-flash`     | Gemini's OpenAI-style API  |
| xAI Grok      | [xAI Console](https://console.x.ai)                          | `grok-4.7`             | OpenAI-style API           |
| Mistral       | [Mistral console](https://console.mistral.ai/api-keys)       | `mistral-medium-latest`| OpenAI-style API           |
| DeepSeek      | [DeepSeek Platform](https://platform.deepseek.com/api_keys)  | `deepseek-v4-pro`      | OpenAI-style API           |
| Groq          | [GroqCloud](https://console.groq.com/keys)                   | `openai/gpt-oss-120b`  | OpenAI-style API           |
| OpenRouter    | [OpenRouter](https://openrouter.ai/settings/keys)            | `openrouter/auto`      | OpenAI-style API           |

Model names change often: the suggested ones are those current when this was
written, and any model id the key can use can be chosen or typed in. Every
provider listed accepts requests from a web page, so the key goes from the
browser to the provider directly. The provider list is
`frontend/web/src/app/core/ai/ai-providers.ts`; a new OpenAI-compatible one is
an entry there plus its host in the Content Security Policy.

The model can also be switched from the prompt box itself.

### Where your key and your diagrams go

| What                                   | Where it is                                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The API key                            | In this browser's `localStorage`, under your account. Nowhere else.                                |
| A request                              | Straight from the page to the chosen provider (for example `api.anthropic.com` through Anthropic's own SDK, or `api.openai.com`). |
| What a request contains                | Your key, what you typed, the Mermaid source of the diagram, and Mermaid's error message if any.    |
| Freagram's server                      | Takes no part. It never sees the key, what you asked, or what the model answered.                   |
| The bill                               | The provider's, to the account the key belongs to. The review shows the tokens each answer took.    |

Things worth knowing before you paste a key:

- **A key in a browser can be read by whoever can use that browser profile**
  — and by a browser extension with access to the page. Use a key with a
  spending limit, and remove it (**Remove key**) on a computer that is not
  yours. Deleting your account removes it too; signing out does not.
- The key is kept per account: somebody else who signs in to Freagram in the
  same browser does not get yours.
- The page may connect to exactly the providers' hosts listed above
  (`connect-src` in the [Content Security Policy](#rendering-and-security-in-the-browser)).
  Remove one from `frontend/web/csp.txt` (and the two places that repeat it)
  to turn that provider off on an installation, or all of them to run one on
  which the assistant cannot be used at all.
- What a collaborator wrote in a shared diagram is sent to Claude as part of
  that diagram. It can influence what Claude proposes — which is why a
  proposal is always something you look at, never something applied by
  itself.

### Limits

- Each request stands alone: Claude sees the diagram as it is and what you
  typed, not what was asked before.
- It writes the whole diagram out again each time, so it is not offered for
  diagrams larger than 50 000 characters.
- If Claude declines a request there is no second model that takes over: the
  box says that it declined.
- People who can only view a diagram have no assistant.

## Real-time collaboration

Open a diagram that others have open too, and you are editing it together:

- What anyone types appears for everyone as it is typed — in the code and on
  the canvas — and so do changes to the title, theme and layout.
- Everyone's **cursor and selection** show in the code, in their colour, with
  their name. The **avatars** in the header show who is here; click them for
  the list (and who is editing, who is only viewing).
- People with view access watch live, read-only.
- Changes made through the **REST API or MCP** appear in open editors at once,
  and the API always reads what was typed a moment ago. An agent's write still
  says which version it is based on; if somebody typed since, it gets a `409`
  and re-reads — so an agent and a person never silently overwrite each other.
- The server **saves by itself**: a second after the last keystroke, and at
  least every five seconds while typing goes on. `Ctrl/⌘ + S` saves at once,
  as a point of its own in the history. The history credits everyone who typed
  in the same stretch of editing ("Ada and Grace").
- **Offline?** Keep typing. The indicator says so, and what you typed is
  merged with what the others did when the connection is back.

Access works exactly as everywhere else — and keeps being checked while you
are connected. If your access is removed, the link you came by is revoked or
expires, the diagram goes to the trash, or you sign out, the live connection
ends: immediately for the first three, within `COLLAB_ACCESS_CHECK_SECONDS`
(20 s) for an expiry or a sign-out.

The public page of a share link (`/s/…`) is a snapshot: reload it to see
changes. Editing together needs an account, like all editing.

### How it works

| | |
| --- | --- |
| Document | One [Yjs](https://yjs.dev) document per diagram; the source is a `Y.Text` named `code`. |
| Transport | A WebSocket at `/ws/diagrams/<diagram id>`, speaking the `y-websocket` protocol, plus one message type of the server's own (how the stored diagram stands: title, version, "saved"). |
| Who gets in | The session cookie, then the same access check as the REST API. Browsers do not apply CORS to WebSockets, so the `Origin` header must be `APP_URL`'s origin. API keys cannot connect: agents use REST and MCP. |
| What is believed | Nothing a client says about itself. Edits from viewers are ignored; names, avatars and colours in presence are set by the server; nobody can speak for another person's cursor. |
| Storage | The text is saved to `diagrams` like any other change (with a history entry), together with the document's state in `diagram_collab_states`, so that a tab that was offline merges cleanly after a restart. |
| The same rules | 1 MB per diagram and "no NUL characters" hold for what is typed live, too: what breaks them is taken out again. |
| Anti-abuse | Message size and rate limits per connection; `COLLAB_MAX_CONNECTIONS` in total and `COLLAB_MAX_CONNECTIONS_PER_USER` per person (not limits on collaborators: 10 000 and 50 by default). |

Things to know when deploying:

- **One API instance.** Live documents are held in the API's memory. A second
  instance would not corrupt anything (saves are conditional on the stored
  version), but people connected to different instances would not see each
  other's keystrokes.
- **The proxy must pass WebSockets** for `/ws/` (the bundled nginx does) and
  leave the `Origin` header alone; `APP_URL` must be the address people use.
- **If the live service cannot be reached** (a proxy that blocks WebSockets),
  the editor says so and falls back to saving through the REST API. Then — and
  only then — a change made elsewhere shows up as a conflict to resolve
  ("Load their version" / "Overwrite with mine") instead of appearing live.

## Sharing

Only the owner of a diagram decides who else can open it: **Share** in the
editor.

**People.** Invite someone by email as *Can view*, *Can comment* or *Can edit*. If the address
belongs to an account, they have access at once and find the diagram under
**Shared with me**. If nobody has signed in with that address yet, the
invitation waits and turns into access the first time someone signs in with it
(the sign-in provider must have verified the address). Freagram does not send
emails: tell the person, or send them the diagram's address from the dialog.

**Links.** A share link opens the diagram for anyone who has it — no account
needed — on a read-only page with pan, zoom and export. Each link is *Can view*,
*Can comment* or *Can edit* and can be given an expiry.

- Commenting and editing always require signing in, so every change has an
  author. A signed-in visitor with a comment or edit link gets a "Comment on
  this diagram" or "Edit this diagram" button; the diagram then appears under
  their **Shared with me**.
- **Revoke** stops a link immediately, including for people who added the
  diagram to their account through it. Expiry does the same.
- The link is the secret: it is a 256-bit random address, never listed
  anywhere, and the page asks search engines not to index it.

| What                                   | Viewer | Commenter | Editor | Owner |
| -------------------------------------- | :----: | :-------: | :----: | :---: |
| Open, pan/zoom, export, make a copy    |   ✓    |     ✓     |   ✓    |   ✓   |
| Read comments                          |   ✓    |     ✓     |   ✓    |   ✓   |
| Write, reply to and resolve comments   |        |     ✓     |   ✓    |   ✓   |
| Edit title, source, theme, layout      |        |           |   ✓    |   ✓   |
| Version history: view and restore      |        |           |   ✓    |   ✓   |
| Delete anybody's comment               |        |           |        |   ✓   |
| Folder, favourite, trash, delete       |        |           |        |   ✓   |
| Share: invite, links, remove people    |        |           |        |   ✓   |

A diagram in the trash is closed to everyone but its owner, and its links lead
nowhere until it is restored. Anyone can leave a diagram that was shared with
them (**Remove from my list**).

Every request — web app, REST, and later MCP and WebSocket — goes through one
access check (`DiagramAccessService`); a diagram you have no access to is
indistinguishable from one that does not exist.

## API keys and the REST API

Everything the web app does with diagrams is also a REST API under `/api/v1`,
documented interactively at **`/api/docs`** (OpenAPI document:
`/api/openapi.json`). The reference is generated from the code that validates
the requests, so it cannot drift from what the API accepts.

**Keys.** Create them under *Settings → API keys*: a name and what the key may
do. The key (`fg…_…`) is shown once — only its SHA-256 is stored — and can be
revoked at any time. A key acts as the person who created it, never as more.

| Scope            | Allows                                                              |
| ---------------- | ------------------------------------------------------------------- |
| `diagrams:read`  | List, search, open, validate and render diagrams, folders, history  |
| `diagrams:write` | Create, edit, move, delete, restore and share diagrams and folders  |

Managing the account and its keys is only possible signed in to the web app: a
key can never create or revoke keys.

```bash
export KEY=fgXXXXXXXXXX_…        # from Settings → API keys
export API=http://localhost:4200/api/v1

# Create a diagram
curl -s -X POST "$API/diagrams" -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Checkout","code":"flowchart TD\n  Cart --> Pay --> Done\n"}'

# Change its code — saying which version the change is based on
curl -s -X PATCH "$API/diagrams/<id>" -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' -H 'If-Match: "1"' \
  -d '{"code":"flowchart TD\n  Cart --> Pay --> Ship --> Done\n"}'

# Check Mermaid code without saving anything
curl -s -X POST "$API/validate" -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' -d '{"code":"flowchart TD\n  A -> -> B\n"}'

# Get a picture of a diagram
curl -s "$API/diagrams/<id>/render?format=png&scale=2" \
  -H "Authorization: Bearer $KEY" -o diagram.png
```

- **No silent overwrites.** A diagram's `version` increases whenever its code
  changes. Changing the code requires the version you started from (`version`
  in the body or `If-Match`); if the diagram has moved on you get
  `409 version_conflict` with the `currentVersion`, and nothing is written.
- **History.** Every change made with a key is a version of its own, signed
  “*key name* (API)”.
- **Errors** always look like `{ "statusCode", "code", "message" }`. `code` is
  stable — branch on it. A diagram you cannot access is `404
  diagram_not_found`, exactly like one that does not exist.
- **Rate limits** (anti-abuse, per minute): `RATE_LIMIT_PER_MINUTE` per person,
  per API key and per address; `RATE_LIMIT_RENDER_PER_MINUTE` for validating
  and rendering. Exceeding one answers `429` with `Retry-After` (seconds);
  `X-RateLimit-*` headers say how much is left. The
  [deployment guide](docs/DEPLOYMENT.md#rate-limits) lists them all.

### Validating and rendering

| Endpoint                           | What it does                                              |
| ---------------------------------- | --------------------------------------------------------- |
| `POST /api/v1/validate`            | Parses Mermaid code; answers the first error and its line |
| `POST /api/v1/render`              | Draws Mermaid code; the response body is the image        |
| `GET /api/v1/diagrams/:id/render`  | Draws a stored diagram (supports `If-None-Match`)         |

Options: `format` (`svg`, `png`), `theme`, `layout`, `scale` (PNG, 1–4,
default 2) and `background` (`solid` — the theme's surface, the default — or
`transparent`). A diagram that cannot be drawn answers `422 invalid_diagram`
with `diagramError` (message, line, column).

The images come from the **renderer**, a separate internal service that draws
in headless Chromium with exactly the code the editor uses (`libs/diagram-render`)
— so an image from the API is the image the editor would export.

It runs untrusted input in a browser, so it is boxed in:

- reachable only by the API (internal Docker network) and only with the shared
  `RENDERER_TOKEN`;
- its pages are offline, every request they make is blocked, and they run
  under a Content-Security-Policy that allows nothing but the bundled script —
  a diagram cannot make the renderer fetch anything, from the internet or your
  network;
- a fixed number of pages draw at once (`RENDERER_POOL_SIZE`), a bounded number
  of jobs may wait (`RENDERER_QUEUE_LIMIT`), and a diagram that takes longer
  than `RENDERER_TIMEOUT_MS` loses its page;
- in Docker the container has a read-only file system, no capabilities, and
  memory and process limits. (Chromium's own sandbox is switched off inside
  that container; on your own machine it is used where the system allows.)

## MCP server (for AI agents)

Freagram is an [MCP](https://modelcontextprotocol.io) server: agents that
speak the Model Context Protocol work with your diagrams directly. In the web
app, **Connect an agent** walks through it — the address, a key, and
copy-paste setup for Claude Code, Cursor, VS Code, Claude Desktop and others.

- **Address:** `<your Freagram URL>/mcp` (Streamable HTTP).
- **Authentication:** either of
  - **signing in (OAuth 2.1)** — for apps like claude.ai and ChatGPT: add
    the address as a custom connector, and the app sends you to Freagram to
    say yes. No API key and no AI bill from Freagram: your own subscription
    does the thinking, Freagram only stores and draws;
  - **an API key**, `Authorization: Bearer <key>` — the same keys as the
    REST API, for tools you configure by hand.

```bash
claude mcp add --transport http freagram http://localhost:4200/mcp \
  --header "Authorization: Bearer fgXXXXXXXXXX_…"
```

### Signing in apps (OAuth)

Freagram follows the
[MCP authorization spec](https://modelcontextprotocol.io/specification/latest/basic/authorization):

| What                              | Where                                                   |
| --------------------------------- | ------------------------------------------------------- |
| Protected-resource metadata       | `/.well-known/oauth-protected-resource/mcp` (RFC 9728)  |
| Authorization-server metadata     | `/.well-known/oauth-authorization-server` (RFC 8414)    |
| Authorization (the consent page)  | `/oauth/authorize`, in the web app                      |
| Token, registration, revocation   | `/api/oauth/token`, `/api/oauth/register`, `/api/oauth/revoke` |

- Apps are known by a **client ID metadata document** (an `https://` URL as
  `client_id`, as claude.ai and ChatGPT use) or by **dynamic client
  registration** (RFC 7591).
- Authorization code with **PKCE (S256)** only; the `resource` parameter
  (RFC 8707) must name this server's `/mcp`, and tokens are refused anywhere
  else. Every answer carries `iss` (RFC 9207).
- The person picks what the app may do on the consent page (reading always;
  writing and sharing if ticked). A request from an app Freagram cannot
  identify is never redirected.
- Access tokens last an hour, refresh tokens 30 days and are replaced at each
  use; using an old one again ends the connection. Tokens are stored only as
  hashes, like API keys, and work only on `/mcp`.
- **Settings → Connected apps** lists every app and disconnects it at once.
- Changes are signed with the app's name, like an API key's.

### Prompts

`visualize_text` (needs `diagrams:write`) turns a text into a diagram the
person chooses: the AI drafts 3–4 different kinds (flowchart, mindmap,
timeline, the best fit), checks each with `validate_mermaid`, shows them with
`render_diagram`, and saves only the one picked, with `create_diagram`.

| Tool                  | What it does                                                    |
| --------------------- | --------------------------------------------------------------- |
| `list_diagrams`       | List your diagrams, or the ones shared with you, by folder      |
| `search_diagrams`     | Find diagrams by words in their title or code                   |
| `get_diagram`         | Read a diagram: code, version, settings                         |
| `create_diagram`      | Create a diagram from Mermaid code                              |
| `update_diagram`      | Replace a diagram's code — requires the version it is based on  |
| `rename_diagram`      | Change the title                                                |
| `move_diagram`        | File it in a folder, or at the top level                        |
| `delete_diagram`      | Move it to the trash (or, from there, delete it for good)       |
| `restore_diagram`     | Take it back out of the trash                                   |
| `list_folders`        | List folders, with their full paths                             |
| `create_folder`       | Create a folder                                                 |
| `validate_mermaid`    | Check code; get the line of the first error                     |
| `render_diagram`      | Get a picture (PNG image content, or SVG) of a diagram or code  |
| `get_diagram_history` | List versions, or read one                                      |
| `restore_version`     | Make a past version current again                               |
| `create_share_link`   | Create a view, comment or edit link, optionally expiring        |
| `list_comments`       | Read the comment threads, open or resolved                      |
| `add_comment`         | Start a thread (on a part, or the whole diagram), or reply      |
| `resolve_comment`     | Resolve a thread, or open it again                              |

Diagrams are also MCP **resources**: `diagram://<id>` is a diagram's Mermaid
source.

How it behaves:

- **An agent is its key's (or sign-in's) owner, no more.** Tools call the same code as the
  REST API and the web app, so the same access rules apply: a diagram the
  person cannot see does not exist for the agent either. A key without
  `diagrams:write` is simply not offered the tools that change things.
- **No silent overwrites.** `update_diagram` needs the version the agent read.
  If someone edited the diagram in the meantime the tool fails with
  `version_conflict` and tells the agent exactly how to recover (read again,
  re-apply, retry).
- **Feedback the agent can act on.** `create_diagram` and `update_diagram`
  report whether Mermaid can draw what was saved, with the line of the error
  if not. Errors carry a stable `code` and, where it helps, a `hint`.
- **Attribution.** Every change is a version of its own in the diagram's
  history, signed “*key name* (API)”.
- **Stateless.** Every request stands on its own (no session to open), so the
  server needs no sticky routing and survives restarts unnoticed. Rendering
  and validating count against the render rate limit, per key.

## Rendering and security in the browser

Diagrams are rendered by Mermaid with `securityLevel: 'strict'`, and every SVG
is sanitised with DOMPurify before it is inserted into the page. The app is
served with a strict Content Security Policy — no inline scripts, no `eval` —
defined once in `frontend/web/csp.txt` and applied by the dev server, the e2e
stack and nginx (`node scripts/check-csp.mjs` fails CI if they drift apart).
One deliberate consequence: diagrams cannot load images from other sites.
The one other origin the page may connect to is `api.anthropic.com`, for the
[AI assistant](#ai-assistant-bring-your-own-key) — with the key of whoever
uses it, never one of the application's.

Around that:

- **Headers.** Besides the policy: `X-Content-Type-Options: nosniff`, no
  framing (`X-Frame-Options: DENY`, `frame-ancestors 'none'`), a strict
  `Referrer-Policy`, a `Permissions-Policy` that turns off camera, microphone,
  location, payment and USB, `Cross-Origin-Opener-Policy: same-origin`, and —
  where TLS ends — `Strict-Transport-Security`.
- **Sessions.** `httpOnly`, `Secure`, `SameSite=Lax` cookies; a signed CSRF
  token on everything that changes something; WebSockets only from the app's
  own origin.
- **Secrets at rest.** API keys and refresh tokens are stored as hashes only.
- **Logs.** Never the content of a diagram, a key, a token or a sign-in code.
  The access log drops query strings and masks share tokens; error lines name
  the route pattern, not the address.
- **The renderer** runs a browser on input it does not control, so it gets
  nothing it does not need: no privileges, a read-only filesystem, bounded
  memory, no network route out, and it answers only to the API's token.
- **Dependencies.** `npm audit --omit=dev` — what runs in production — is
  clean at the time of writing.

## Health checks

| Endpoint               | Meaning                                                        |
| ---------------------- | -------------------------------------------------------------- |
| `GET /api/health/live` | The API process is up.                                         |
| `GET /api/health`      | The API is up **and** can reach PostgreSQL (`503` otherwise).  |
| `GET /health`          | Renderer liveness (internal network only).                     |

## Configuration

All configuration is environment variables, documented in
[`.env.example`](.env.example). The API validates them at startup and refuses
to boot with a readable error if something is missing or malformed. Which of
them matter in production, and why, is in the
[deployment guide](docs/DEPLOYMENT.md#configuration).

## Roadmap

1. ✅ Workspace, Docker Compose, PostgreSQL + TypeORM + first migration, health endpoint, CI script
2. ✅ Google + GitHub sign-in, sessions, user menu, settings shell
3. ✅ Diagrams + folders, dashboard, trash, search, templates
4. ✅ Editor: CodeMirror + live canvas, ELK layout, themes, autosave
5. ✅ Export (SVG/PNG/PDF) + version history
6. ✅ Sharing: collaborators, share links, public view
7. ✅ API keys, REST API, OpenAPI docs, renderer service
8. ✅ MCP server + "Connect an AI agent" page
9. ✅ Real-time collaboration (Yjs): live cursors, presence, offline merge
10. ✅ Visual editor: flowcharts, sequence diagrams and ER diagrams, edited on the canvas and in step with the code
11. ✅ AI assistant with your own Anthropic key: draft, change and fix diagrams, reviewed as a diff
12. ✅ Hardening: security review, rate limits, command palette, accessibility audit, large diagrams, deployment guide
