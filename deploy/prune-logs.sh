#!/bin/sh
# Deletes access logs older than KEEP_DAYS (14, as the privacy policy says).
# nginx writes one file a day to the web container's /var/log/freagram volume.
#
#   23 3 * * * $HOME/apps/freagram-prod/deploy/prune-logs.sh >> $HOME/backups/freagram/prune-logs.log 2>&1
#
# Read them with, for example:
#   docker compose exec web sh -c 'cat /var/log/freagram/access-2026-12-03.log'
set -eu

APP_DIR=${APP_DIR:-$HOME/apps/freagram-prod}
KEEP_DAYS=${KEEP_DAYS:-14}

cd "$APP_DIR"
# Day N is the file for the date N days ago; keep today and the 13 days
# before it. -mtime counts whole days since the file was last written to.
docker compose exec -T web \
  find /var/log/freagram -name 'access-*.log' -mtime +$((KEEP_DAYS - 1)) -print -delete \
  | sed "s|^|$(date -u +%FT%TZ) deleted |"
