# syntax=docker/dockerfile:1
# Build context: repository root.

FROM node:24-alpine AS build
WORKDIR /repo
ENV CI=true NX_DAEMON=false NX_TUI=false
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
# The build also emits a package.json + package-lock.json listing only the
# dependencies the bundle imports; the runtime stage installs just those.
RUN NODE_ENV=production npx nx build renderer

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /repo/dist/backend/renderer/package.json /repo/dist/backend/renderer/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev && npm cache clean --force
COPY --from=build /repo/dist/backend/renderer ./
USER node
EXPOSE 3100
CMD ["node", "main.js"]
