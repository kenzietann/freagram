#!/bin/sh
# Proves a dump can be restored, without touching the running database: loads
# it into a throwaway PostgreSQL with no network, and counts what came back.
#
#   deploy/restore-test.sh                       # the newest dump
#   deploy/restore-test.sh path/to/some.dump
set -eu

BACKUP_DIR=${BACKUP_DIR:-$HOME/backups/freagram}
file=${1:-$(ls -1t "$BACKUP_DIR"/freagram-*.dump 2> /dev/null | head -n 1)}
[ -n "$file" ] && [ -f "$file" ] || { echo "no dump to test"; exit 1; }

name=freagram-restore-test-$$
cleanup() { docker rm -f "$name" > /dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

docker run -d --name "$name" --network none \
  -e POSTGRES_PASSWORD=restore-test -e POSTGRES_DB=freagram \
  postgres:18-alpine > /dev/null
until docker exec "$name" pg_isready -U postgres -d freagram > /dev/null 2>&1; do
  sleep 1
done
# The entrypoint restarts the server once after initialising; wait it out.
sleep 3
until docker exec "$name" pg_isready -U postgres -d freagram > /dev/null 2>&1; do
  sleep 1
done

docker exec -i "$name" pg_restore -U postgres -d freagram --no-owner --exit-on-error < "$file"

echo "Restored $file:"
docker exec "$name" psql -U postgres -d freagram -tA -F ' ' -c "
  select 'users', count(*) from users
  union all select 'diagrams', count(*) from diagrams
  union all select 'migrations', count(*) from migrations"
