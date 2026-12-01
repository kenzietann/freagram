# syntax=docker/dockerfile:1
# Build context: repository root.

FROM node:24-alpine AS build
WORKDIR /repo
ENV CI=true NX_DAEMON=false NX_TUI=false
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
# Builds the service and the script its browser pages run (Mermaid and the
# diagram font are bundled into that script). The build also emits a
# package.json + package-lock.json listing only what the service imports.
RUN NODE_ENV=production npx nx build renderer

# Debian, not Alpine: Chromium needs glibc.
FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /app
COPY --from=build /repo/dist/backend/renderer/package.json /repo/dist/backend/renderer/package-lock.json ./
# Headless Chromium (the exact build this Playwright version drives) and the
# system libraries it needs.
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev \
 && npx playwright-core install --with-deps --only-shell chromium \
 && npm cache clean --force \
 && rm -rf /var/lib/apt/lists/* /tmp/*
COPY --from=build /repo/dist/backend/renderer ./

# The container is the sandbox: see `renderer` in docker-compose.yml for the
# other half (read-only file system, no capabilities, no network route out).
# Chromium's own sandbox needs kernel features containers rarely grant, so it
# is off here — and only here.
ENV RENDERER_HOST=0.0.0.0 \
    RENDERER_CHROMIUM_SANDBOX=false \
    HOME=/tmp
USER node
EXPOSE 3100
CMD ["node", "main.js"]
