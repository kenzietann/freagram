# Deploying Freagram

How to run Freagram for real: on one machine, with Docker Compose, over HTTPS.
Everything below has been run as written; `scripts/check-deployment.mjs`
checks the result from the outside.

- [What gets deployed](#what-gets-deployed)
- [Deploy in six steps](#deploy-in-six-steps)
- [Behind your own proxy or load balancer](#behind-your-own-proxy-or-load-balancer)
- [Configuration](#configuration)
- [Rate limits](#rate-limits)
- [Backups, upgrades, secrets](#backups-upgrades-secrets)
- [Capacity](#capacity)
- [Logs and monitoring](#logs-and-monitoring)
- [Security checklist](#security-checklist)
- [When something is wrong](#when-something-is-wrong)

## What gets deployed

```mermaid
flowchart LR
  people(["Browsers and agents"]) -->|"https, wss"| caddy["caddy<br/>TLS, HSTS"]
  caddy --> web["web<br/>nginx: the app,<br/>security headers"]
  web -->|"/api, /mcp, /ws"| api["api<br/>NestJS"]
  api --> postgres[("postgres")]
  api -->|"shared token"| renderer["renderer<br/>headless Chromium"]
```

| Service    | What it does                                                       | Reachable from                               |
| ---------- | ------------------------------------------------------------------ | -------------------------------------------- |
| `caddy`    | Ends TLS, gets and renews the certificate, redirects http to https | The internet: ports 80 and 443               |
| `web`      | Serves the built app; proxies `/api`, `/mcp`, `/ws` to the API     | `caddy` only                                 |
| `api`      | REST API, MCP server, live collaboration, sign-in                  | `web` only                                   |
| `renderer` | Draws and validates diagrams for the API                           | `api` only; it has no route to the internet  |
| `postgres` | All data                                                           | `api`; and `127.0.0.1:5433` on the host      |

`caddy` comes from `docker-compose.tls.yml`, the rest from
`docker-compose.yml`. Without the first file you get the same stack on plain
http at port 8080 — right for trying it on your own machine, and for putting
it [behind a proxy you already run](#behind-your-own-proxy-or-load-balancer).

## Deploy in six steps

You need a Linux machine with Docker Engine and the Compose plugin (v2.24 or
newer: `docker compose version`), a host name that points to it, and ports 80
and 443 open. Two CPU cores and 2 GB of memory are enough to start with; the
renderer alone may use 1 GB.

### 1. Get the code and an environment file

```bash
git clone <your fork or copy of this repository> freagram
cd freagram
cp .env.example .env
```

`.env` holds every secret of the deployment. It is ignored by git; keep it
that way, and readable by you alone (`chmod 600 .env`).

### 2. Set the secrets

```bash
sed -i.bak \
  -e "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" \
  -e "s|^RENDERER_TOKEN=.*|RENDERER_TOKEN=$(openssl rand -hex 32)|" \
  -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" \
  -e "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$(openssl rand -hex 24)|" \
  .env && rm .env.bak
```

The API refuses to start in production with the placeholder `JWT_SECRET` or
without a `RENDERER_TOKEN`. The database password is only read when the
database is first created: set it now, before the first start. (Keep it to
letters and digits, as above — it becomes part of a connection URL.)

### 3. Say where it lives

In `.env`:

```bash
SITE_ADDRESS=freagram.example.com
```

That one line sets the address Caddy asks a certificate for, and — as
`https://freagram.example.com` — the address sign-in callbacks, share links
and live collaboration are bound to.

### 4. Let people sign in

Freagram has no passwords: create an OAuth app with Google, GitHub or both
(see [Sign-in](../README.md#sign-in)) and register these callback addresses
with them, exactly:

```text
https://freagram.example.com/api/auth/google/callback
https://freagram.example.com/api/auth/github/callback
```

Then put the client ids and secrets into `.env` (`GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`). A
provider without both is simply not offered. Leave the "Development only"
block commented out: a mock provider is refused in production.

### 5. Start it

```bash
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
```

The first build takes a few minutes. The API applies the database migrations
before it starts answering; `web` waits for it. Caddy asks for the certificate
as it starts, which is why ports 80 and 443 must already be reachable under
the host name.

To save typing those two `-f` on every command, add this line to `.env`:

```bash
COMPOSE_FILE=docker-compose.yml:docker-compose.tls.yml
```

The commands in the rest of this guide assume you did.

### 6. Check it

From any machine that has this repository and Node 24 (`npm ci` once):

```bash
node scripts/check-deployment.mjs https://freagram.example.com
```

It signs in nowhere and changes nothing. It checks that the API and the
database answer, which sign-in providers are on (and which callback addresses
they need), every security header, that the page works under its Content
Security Policy, that http redirects to https, that `/mcp` and WebSockets get
through to the API, that pages from other sites cannot open a live
connection, and that rate limits are on. It exits with `1` and says what is
wrong if anything is.

Then sign in, create a diagram, and open it in a second window: what you type
in one should appear in the other.

## Behind your own proxy or load balancer

If TLS already ends somewhere else (a cloud load balancer, Traefik, your own
nginx), leave `docker-compose.tls.yml` out and send the traffic to the `web`
container's port (`WEB_PORT`, 8080 by default). Three things in `.env`:

```bash
COMPOSE_APP_URL=https://freagram.example.com   # the address people use
COMPOSE_TRUST_PROXY_HOPS=2                     # nginx + your proxy; +1 per further proxy
WEB_PORT=127.0.0.1:8080                        # if the proxy runs on this machine
```

`COMPOSE_TRUST_PROXY_HOPS` is the one that is easy to get wrong and hard to
notice: it tells the API how many proxies a request has passed, so that it
can tell clients apart. Too low, and every visitor looks like your proxy —
all of them sharing one rate limit, 30 sign-in requests a minute between
them. Too high, and a client can pick its own address by sending an
`X-Forwarded-For` header. Count the bundled nginx (1), your proxy (2), and a
CDN in front of that (3).

What your proxy must do:

| It must                                                              | Because                                                                          |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Serve HTTPS only, and redirect http                                  | Session cookies are `Secure`                                                     |
| Send `Strict-Transport-Security`                                     | nginx inside cannot know that TLS is in use                                      |
| Pass the `Host` and `Origin` headers on unchanged                    | Live collaboration only accepts connections from pages of `COMPOSE_APP_URL`      |
| Pass WebSocket upgrades for `/ws/`                                   | Live collaboration                                                               |
| Keep idle connections open for more than 30 s (an hour is better)    | The API pings every 30 s; a shorter timeout disconnects people who stopped typing |
| Not buffer responses under `/mcp`                                    | MCP may stream its answers                                                       |
| Accept request bodies of 3 MB                                        | A diagram may be 1 MB, and JSON escaping needs room                              |
| Append the client's address to `X-Forwarded-For` (or set it)         | See `COMPOSE_TRUST_PROXY_HOPS` above                                             |
| Leave the response headers alone                                     | The Content Security Policy and its companions are set by `web`                  |

For an nginx in front, that is:

```nginx
map $http_upgrade $connection_upgrade {
  default upgrade;
  ''      close;
}

server {
  listen 443 ssl;
  http2 on;
  server_name freagram.example.com;
  # ssl_certificate, ssl_certificate_key …

  add_header Strict-Transport-Security "max-age=31536000" always;
  client_max_body_size 3m;

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_buffering off;
    proxy_read_timeout 3600s;
  }
}
```

Run `node scripts/check-deployment.mjs` afterwards, as in step 6: a proxy that
swallows WebSocket upgrades or replaces a header shows up there.

## Configuration

Everything is an environment variable in `.env`; [`.env.example`](../.env.example)
describes each one. The API validates them when it starts and refuses to run
with a message that names the variable (never its value). These matter when
deploying:

| Variable                                | Meaning                                                                                  |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| `SITE_ADDRESS`                          | Host name, with `docker-compose.tls.yml`                                                 |
| `COMPOSE_APP_URL`                       | Public origin. Defaults to `https://SITE_ADDRESS`; set it yourself behind your own proxy |
| `COMPOSE_TRUST_PROXY_HOPS`              | Proxies between a visitor and the API (1 plain, 2 with Caddy — set for you)              |
| `JWT_SECRET`                            | Signs access tokens, CSRF tokens and sign-ins in progress. At least 32 characters        |
| `RENDERER_TOKEN`                        | Shared between the API and the renderer; nothing else may ask the renderer for anything  |
| `POSTGRES_USER` / `_PASSWORD` / `_DB`   | Used once, to create the database, and by the API to connect                             |
| `GOOGLE_*`, `GITHUB_*`                  | Sign-in providers                                                                        |
| `COOKIE_SECURE`                         | Leave `true`. (The TLS file forces it.)                                                  |
| `RATE_LIMIT_*`                          | See [Rate limits](#rate-limits)                                                          |
| `COLLAB_*`                              | Live collaboration: when it saves, and its anti-abuse caps                               |
| `RENDERER_POOL_SIZE`, `_QUEUE_LIMIT`, `_TIMEOUT_MS`, `RENDERER_MEMORY_LIMIT` | See [Capacity](#capacity)                           |
| `WEB_PORT`, `TLS_HTTP_PORT`, `TLS_HTTPS_PORT`, `POSTGRES_HOST_PORT` | Ports on the host                                            |

`APP_URL`, `TRUST_PROXY_HOPS`, `DATABASE_URL`, `API_*` and `RENDERER_URL` in
`.env` are for running the code on your own machine (`npm run dev`). In
Docker, Compose sets them itself.

## Rate limits

Freagram has no product limits. These exist so that one client cannot take
the service down for everybody else:

| Limit                          | Default      | Counted per                            | Applies to                                    |
| ------------------------------ | ------------ | -------------------------------------- | --------------------------------------------- |
| `RATE_LIMIT_PER_MINUTE`        | 600 / minute | client address; API key or signed-in person | Every request to the API and the MCP server |
| `RATE_LIMIT_AUTH_PER_MINUTE`   | 30 / minute  | client address                         | Sign-in, refreshing a session                 |
| `RATE_LIMIT_RENDER_PER_MINUTE` | 120 / minute | client address (REST); API key (MCP)   | Validating and rendering diagrams             |
| Live connections               | 10 000 in all, 50 per person, 120 new ones per person a minute | person | `/ws/`                         |
| Size of a diagram              | 1 MB         |                                        | Everywhere, typed live included               |
| Renderer queue                 | 32 waiting   | whole deployment                       | Beyond that: `503`, "try again in 2 seconds"  |

A request over a limit gets `429 Too Many Requests` with a `Retry-After`
header (seconds); `X-RateLimit-*` headers on every answer say how much is
left. Through MCP the same refusal is a tool error with `retryAfterSeconds`,
so an agent knows how long to wait.

The counters live in the API's memory: they start again when it restarts,
and they are one more reason to run a single API container (see
[Capacity](#capacity)).

## Backups, upgrades, secrets

**What to back up:** the database — it is the only place with data — and
`.env`. The `caddy_data` volume holds the certificate; losing it only means
Caddy asks for a new one.

```bash
# Back up (a consistent snapshot; the service keeps running)
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' \
  > "freagram-$(date +%F).dump"

# Restore into a running stack (replaces what is there)
docker compose stop api
docker compose exec -T postgres sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < freagram-2026-12-01.dump
docker compose start api
```

Run the backup from cron and copy the file off the machine. Try a restore
once before you need one. `deploy/backup.sh` does all of that: it dumps,
checks the dump reads back, keeps 14 days of dumps, and, when
`~/.config/freagram/restic.env` exists, sends each one with `.env`,
encrypted, to a [restic](https://restic.net) repository (any S3 bucket, such
as Cloudflare R2, works):

```bash
# Every night at 03:17
17 3 * * * flock -n /tmp/freagram-backup.lock $HOME/apps/freagram-prod/deploy/backup.sh

# ~/.config/freagram/restic.env (chmod 600)
RESTIC_REPOSITORY=s3:https://<account-id>.r2.cloudflarestorage.com/<bucket>
RESTIC_PASSWORD=<openssl rand -hex 32; keep a copy away from the server>
AWS_ACCESS_KEY_ID=<R2 token access key>
AWS_SECRET_ACCESS_KEY=<R2 token secret>
# Optional: pinged after each run, so a silent failure gets noticed
BACKUP_PING_URL=https://hc-ping.com/<uuid>
```

`deploy/restore-test.sh` loads the newest dump into a throwaway database
with no network and counts users and diagrams: a restore test that leaves
the running service alone.

**Automatic deploys:** `deploy/auto-deploy.sh`, run from cron every two
minutes, deploys `main` by itself once CI has passed for that exact commit
(for a merge its pull request already tested, CI passes in about a minute).
It takes a backup, runs `docker compose up -d --build --wait`, and checks
`/api/health`; if that fails it goes back to the commit that was running and
emails `DEPLOY_NOTIFY_TO` (from `.env`, sent through Resend). A commit that
failed CI or its health check is not tried again; the next one is. The
server only asks GitHub, so it needs no open port and GitHub holds no key to
it.

```bash
*/2 * * * * flock -n /tmp/freagram-deploy.lock $HOME/apps/freagram-prod/deploy/auto-deploy.sh
```

The scripts keep their own logs and make the folders for them
(`~/logs/freagram/deploy.log`, `~/backups/freagram/backup.log` and
`prune-logs.log`; `LOG_FILE` names another). Do not send their output to a
file from the cron line: if that file's folder goes missing, cron cannot
start the job at all and nothing says so. To hear when the deploy job has
stopped running for any reason, set `DEPLOY_PING_URL` in `.env` to a dead
man's switch (such as a healthchecks.io check with a period of a few
minutes): every run pings it.

Going back restores the code, not the database: a migration that already
ran stays, and the backup taken just before the deploy is the way back.

**Upgrading:**

```bash
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > before-upgrade.dump
git pull
docker compose up -d --build
node scripts/check-deployment.mjs https://freagram.example.com
```

The API applies new migrations when it starts. Migrations only go forward:
to go back to an older version, restore the dump you took before upgrading.
For the seconds the API restarts, the editor tells people they are offline;
what they type meanwhile is merged when it is back.

**Changing a secret:**

| Secret              | How                                                          | Effect                                                               |
| ------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| `JWT_SECRET`        | Change it in `.env`, `docker compose up -d`                  | Expect everybody to have to sign in again. API keys keep working     |
| `RENDERER_TOKEN`    | Change it in `.env`, `docker compose up -d` (restarts both)  | None for users                                                       |
| OAuth client secret | New secret at the provider, then `.env`, `docker compose up -d` | None for people already signed in                                 |
| `REDIS_PASSWORD`    | Change it in `.env`, `docker compose up -d`                  | Sign-ups waiting for their email link are lost                       |
| `POSTGRES_PASSWORD` | `ALTER USER` in the database first, then `.env`, then `up -d` | Changing `.env` alone locks the API out of its database             |

## Capacity

- **One API container.** Live documents and the rate-limit counters are held
  in its memory. A second one would not damage anything — every save is
  conditional on the stored version — but people connected to different ones
  would not see each other type. Give the one container more CPU and memory
  instead.
- **Renderer.** `RENDERER_POOL_SIZE` (2) diagrams are drawn at once, each in
  its own Chromium page; `RENDERER_QUEUE_LIMIT` (32) may wait;
  `RENDERER_TIMEOUT_MS` (15 s) ends one that takes too long. Raise
  `RENDERER_MEMORY_LIMIT` (1 GB) along with the pool. The renderer keeps no
  state: it may be restarted at any time. It only serves the REST API and
  MCP — the editor draws in the browser.
- **Database.** The API holds up to `DB_POOL_SIZE` (10) connections. Every
  saved change keeps a version in the history, so the database grows with
  editing, not just with the number of diagrams.
- **Large diagrams.** A diagram of a few hundred nodes is drawn in a second or
  two in the browser. The editor draws one at a time and waits longer between
  drawings when one is slow, so typing stays fluid; Mermaid refuses diagrams
  with more than 10 000 edges.

## Logs and monitoring

```bash
docker compose logs -f api          # errors, slow queries, housekeeping
docker compose logs -f web          # one line per request
docker compose ps                   # health of every container
```

Each container keeps at most five log files of 10 MB.

| Check                                         | Means                                                   |
| --------------------------------------------- | ------------------------------------------------------- |
| `GET /api/health` is `200`                    | The API is up and reaches PostgreSQL (`503` otherwise)  |
| `GET /api/health/live` is `200`               | The API process is up                                   |
| `docker compose ps` shows `renderer` healthy  | Rendering works (it is not reachable from outside)      |

Point an uptime monitor at `/api/health`.

What the logs never contain, by design: the content of a diagram, API keys,
session or share tokens, sign-in codes. The access log of `web` leaves out
query strings and writes `/s/-` for the address of a share link; errors in
`api` name the route (`/api/v1/shared/:token`), not the address. With a proxy
in front, the address at the start of an access-log line is the proxy's — the
visitor's is in the proxy's own log.

## Security checklist

- [ ] HTTPS only; `check-deployment.mjs` passes without warnings
- [ ] `JWT_SECRET`, `RENDERER_TOKEN` and `POSTGRES_PASSWORD` are generated, not the examples
- [ ] `.env` is not in git and not world-readable
- [ ] Only ports 80 and 443 are open to the internet (PostgreSQL listens on `127.0.0.1` only; the renderer on nothing)
- [ ] `COMPOSE_TRUST_PROXY_HOPS` matches the proxies actually in front
- [ ] The OAuth apps list exactly the two callback addresses, nothing wider
- [ ] The mock sign-in block in `.env` is commented out
- [ ] Backups run, leave the machine, and a restore has been tried
- [ ] The host gets security updates; `docker compose build --pull && docker compose up -d` now and then picks up fixes in the base images

What the application takes care of itself: a strict Content Security Policy
(no inline scripts; the only script from another site is Cloudflare Web
Analytics, which Cloudflare adds when it is turned on for the domain), Mermaid in `strict`
mode with every drawing sanitised, `httpOnly` `Secure` `SameSite=Lax` session
cookies with CSRF tokens, hashed API keys and refresh tokens, parameterised
SQL throughout, and a renderer that runs unprivileged, read-only and without
network access.

## When something is wrong

| What you see                                                    | Likely cause                                                                                                  |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `api` keeps restarting; its log says "Invalid environment configuration" | The line names the variable: a placeholder secret, a missing `RENDERER_TOKEN`, an `http://` sign-in endpoint |
| The sign-in page shows no buttons                               | No provider has both its id and its secret set                                                                |
| The provider says "redirect URI mismatch"                       | The callback registered there is not exactly `<address>/api/auth/<provider>/callback`                         |
| Signing in works, then you are signed out again at once         | The site is reached over plain http, or under another address than `COMPOSE_APP_URL`                          |
| The editor says live editing is unavailable                     | A proxy does not pass WebSockets on `/ws/`, or `COMPOSE_APP_URL` is not the address in the browser            |
| People are disconnected whenever they pause                     | A proxy closes idle connections in under 30 s                                                                 |
| Everybody gets `429` at busy times                              | `COMPOSE_TRUST_PROXY_HOPS` is too low: all visitors share the proxy's address                                 |
| Rendering through the API answers `503`                         | The renderer is restarting or its queue is full: `docker compose logs renderer`                               |
| A blank page after an upgrade                                   | An intermediate proxy cached `index.html`; it is sent with `Cache-Control: no-store` — do not override that    |
| Caddy cannot get a certificate                                  | The host name does not point here yet, or ports 80/443 are closed: `docker compose logs caddy`                |
