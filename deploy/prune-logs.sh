#!/bin/sh
# Deletes access logs older than KEEP_DAYS (14, as the privacy policy says).
# nginx writes one file a day to the web container's /var/log/freagram volume.
#
#   23 3 * * * $HOME/apps/freagram-prod/deploy/prune-logs.sh
#
# It writes to ~/backups/freagram/prune-logs.log (LOG_FILE).
#
# Read them with, for example:
#   docker compose exec web sh -c 'cat /var/log/freagram/access-2026-12-03.log'
set -eu

APP_DIR=${APP_DIR:-$HOME/apps/freagram-prod}
KEEP_DAYS=${KEEP_DAYS:-14}

# The script keeps its own log, and makes the folder for it: cron only runs
# it. (Sent to a log by the cron line instead, a folder that has gone missing
# stops the job before it starts, and nothing says so: no deploy for eleven
# days in December 2026.) Run by hand, it speaks to the terminal.
LOG_FILE=${LOG_FILE:-$HOME/backups/freagram/prune-logs.log}
if [ -z "${FREAGRAM_LOGGING:-}" ] && [ ! -t 1 ]; then
  if mkdir -p "$(dirname "$LOG_FILE")" 2> /dev/null; then
    exec >> "$LOG_FILE" 2>&1
  fi
  # (What this script runs writes to the same log.)
  export FREAGRAM_LOGGING=1
fi

cd "$APP_DIR"
# Day N is the file for the date N days ago; keep today and the 13 days
# before it. -mtime counts whole days since the file was last written to.
docker compose exec -T web \
  find /var/log/freagram -name 'access-*.log' -mtime +$((KEEP_DAYS - 1)) -print -delete \
  | sed "s|^|$(date -u +%FT%TZ) deleted |"
