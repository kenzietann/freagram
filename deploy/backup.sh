#!/bin/sh
# Backs up the Freagram database, and keeps the last KEEP_DAYS days of dumps.
#
# Run it from cron on the server (see docs/DEPLOYMENT.md, "Backups"):
#
#   17 3 * * * flock -n /tmp/freagram-backup.lock $HOME/apps/freagram-prod/deploy/backup.sh >> $HOME/backups/freagram/backup.log 2>&1
#
# A dump on the same disk does not survive the disk. When
# ~/.config/freagram/restic.env exists, each dump (and .env, which holds the
# secrets the data needs) is also sent, encrypted, to the restic repository it
# names, and old snapshots there are thinned out.
set -eu

APP_DIR=${APP_DIR:-$HOME/apps/freagram-prod}
BACKUP_DIR=${BACKUP_DIR:-$HOME/backups/freagram}
KEEP_DAYS=${KEEP_DAYS:-14}
RESTIC_ENV=${RESTIC_ENV:-$HOME/.config/freagram/restic.env}

say() { echo "$(date -u +%FT%TZ) $*"; }
fail() {
  say "FAILED: $*"
  # Optional: a dead man's switch (healthchecks.io or the like) learns of it.
  if [ -n "${BACKUP_PING_URL:-}" ]; then
    curl -fsS -m 10 --retry 3 "$BACKUP_PING_URL/fail" > /dev/null || true
  fi
  exit 1
}

if [ -f "$RESTIC_ENV" ]; then
  # shellcheck disable=SC1090
  set -a; . "$RESTIC_ENV"; set +a
fi

umask 077
mkdir -p "$BACKUP_DIR"
cd "$APP_DIR" || fail "no $APP_DIR"

stamp=$(date -u +%Y%m%dT%H%MZ)
file="$BACKUP_DIR/freagram-$stamp.dump"

# A consistent snapshot; the service keeps running. Written beside the final
# name first, so a half-written dump never looks like a good one.
docker compose exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$file.partial" \
  || fail "pg_dump"
# The dump must read back as one, not only exist.
docker compose exec -T postgres pg_restore --list < "$file.partial" > /dev/null \
  || fail "the dump does not read back"
mv "$file.partial" "$file"
say "dumped $(du -h "$file" | cut -f1) to $file"

find "$BACKUP_DIR" -name 'freagram-*.dump' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name 'freagram-*.dump.partial' -delete

if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  restic backup --quiet --tag freagram "$file" "$APP_DIR/.env" \
    || fail "restic backup"
  restic forget --quiet --tag freagram --prune \
    --keep-daily 14 --keep-weekly 8 --keep-monthly 12 \
    || fail "restic forget"
  say "sent off the machine"
else
  say "no RESTIC_REPOSITORY in $RESTIC_ENV: this dump stays on this machine only"
fi

if [ -n "${BACKUP_PING_URL:-}" ]; then
  curl -fsS -m 10 --retry 3 "$BACKUP_PING_URL" > /dev/null || true
fi
