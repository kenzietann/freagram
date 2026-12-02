# syntax=docker/dockerfile:1
# Build context: repository root.

FROM node:24-alpine AS build
WORKDIR /repo
ENV CI=true NX_DAEMON=false NX_TUI=false
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npx nx build web --configuration=production

# Unprivileged nginx: runs as a non-root user and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
COPY frontend/web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/dist/frontend/web/browser /usr/share/nginx/html
# The licenses of the libraries in the bundle, which they ask to travel with it.
COPY --from=build /repo/dist/frontend/web/3rdpartylicenses.txt /usr/share/nginx/html/3rdpartylicenses.txt
# Where the daily access logs go (a volume in docker-compose.yml).
USER root
RUN mkdir -p /var/log/freagram && chown 101:101 /var/log/freagram
USER 101
ENV API_UPSTREAM=api:3000
EXPOSE 8080
