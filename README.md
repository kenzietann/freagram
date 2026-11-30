# Freagram

Unlimited, free Mermaid diagramming — with AI agents as first-class users.

Diagrams are written in [Mermaid](https://mermaid.js.org) and shown on an
interactive canvas. There is no paid tier and there are no product limits:
unlimited diagrams, unlimited lines, unlimited collaborators. The only limits
are anti-abuse ones (rate limits and 1 MB per diagram). Everything a person can
do in the UI, an agent can do through the REST API and the MCP server.

> **Status:** under construction, milestone by milestone. See
> [Roadmap](#roadmap) for what exists today.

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
  shared/      TypeScript types and DTO interfaces shared by all of the above
scripts/       CI script
```

`frontend/*` and `backend/*` never import each other; both may import
`@freagram/shared`. ESLint enforces this (`@nx/enforce-module-boundaries`).

## Requirements

- Node.js 24.11 or newer (npm 11)
- Docker with Compose v2 (PostgreSQL, the e2e test database and the full stack)

## Quick start (development)

```bash
npm install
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
# The API runs in production mode here and refuses the placeholder secret:
sed -i.bak "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env && rm .env.bak
docker compose up --build
```

Open <http://localhost:8080>. Set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
and/or `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` in `.env` to be able to sign
in. When deploying for real, set `COMPOSE_APP_URL` to the public origin (for
example `https://freagram.example.com`) and serve it over HTTPS.

| Service    | Image                        | Reachable from                                    |
| ---------- | ---------------------------- | ------------------------------------------------- |
| `web`      | nginx (unprivileged)         | The host, on `WEB_PORT` (default 8080)            |
| `api`      | Node 24                      | `web` only (proxied under `/api`, `/mcp`, `/ws`)  |
| `renderer` | Node 24                      | `api` only — internal network, no internet egress |
| `postgres` | PostgreSQL 18                | `api`; also `127.0.0.1:5433` for local development |

## Sign-in

Freagram has no passwords. People sign in with **Google** or **GitHub**; a
provider is enabled when both its client id and secret are set.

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
- **One person, one account**: if the same email arrives from both providers
  they are linked to one user — but only when the provider says the email is
  **verified**. Unverified addresses are refused.
- More providers can be connected (and disconnected) under
  *Settings → Connected accounts*; the last one cannot be removed.

### Sign in without OAuth apps (development only)

```bash
npm run dev:mock-oauth        # a stand-in for Google and GitHub on :4010
```

Then uncomment the "Development only" block in `.env` and restart the API.
"Continue with Google/GitHub" now opens a local page where you choose who to
sign in as. The API refuses this configuration when `NODE_ENV=production`.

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
npm run e2e:api         # API: supertest against the real NestJS app
npx playwright install chromium   # once
npm run e2e:web         # browser: Playwright, with a mocked OAuth provider
npm run test:db:down

npm run ci              # everything above, exactly as CI runs it
```

The browser suite starts its own private stack (mock OAuth `:4011`, API
`:3001`, web `:4201`) so it never touches a running dev server or your
development database. The two e2e suites share the test database, so run them
one after the other, not at the same time.

`scripts/ci.sh` is the single definition of "CI passes"; GitHub Actions
(`.github/workflows/ci.yml`) just calls it.

## Health checks

| Endpoint               | Meaning                                                        |
| ---------------------- | -------------------------------------------------------------- |
| `GET /api/health/live` | The API process is up.                                         |
| `GET /api/health`      | The API is up **and** can reach PostgreSQL (`503` otherwise).  |
| `GET /health`          | Renderer liveness (internal network only).                     |

## Configuration

All configuration is environment variables, documented in
[`.env.example`](.env.example). The API validates them at startup and refuses
to boot with a readable error if something is missing or malformed.

## Roadmap

1. ✅ Workspace, Docker Compose, PostgreSQL + TypeORM + first migration, health endpoint, CI script
2. ✅ Google + GitHub sign-in, sessions, user menu, settings shell
3. ✅ Diagrams + folders, dashboard, trash, search, templates
4. ⬜ Editor: CodeMirror + live canvas, ELK layout, themes, autosave
5. ⬜ Export (SVG/PNG/PDF) + version history
6. ⬜ Sharing: collaborators, share links, public view
7. ⬜ API keys, REST API, OpenAPI docs, renderer service
8. ⬜ MCP server + "Connect an AI agent" page
9. ⬜ Real-time collaboration (Yjs)
10. ⬜ Visual editor (flowchart, then sequence diagrams)
11. ⬜ AI assistant with your own Anthropic key
12. ⬜ Hardening: security review, rate limits, accessibility, performance, deployment guide
