#!/bin/sh
# Deploys main by itself: when main has moved on and CI passed for that very
# commit, takes a backup, deploys, checks /api/health, and goes back to the
# version that was running if the check fails.
#
# The server asks GitHub; GitHub never reaches the server. It needs no open
# port, no SSH key in GitHub and no runner on this machine, and it reads only
# public information (the repository and its check results).
#
# Run it from cron on the server (see docs/DEPLOYMENT.md, "Automatic deploys"):
#
#   */2 * * * * flock -n /tmp/freagram-deploy.lock $HOME/apps/freagram-prod/deploy/auto-deploy.sh
#
# It writes to ~/logs/freagram/deploy.log (LOG_FILE).
#
# Going back restores the code, not the database: a migration that already
# ran stays. The backup taken just before the deploy is there for that.
set -eu

# The script keeps its own log, and makes the folder for it: cron only runs
# it. (Sent to a log by the cron line instead, a folder that has gone missing
# stops the job before it starts, and nothing says so: no deploy for eleven
# days in December 2026.) Run by hand, it speaks to the terminal.
LOG_FILE=${LOG_FILE:-$HOME/logs/freagram/deploy.log}
if [ -z "${FREAGRAM_LOGGING:-}" ] && [ ! -t 1 ]; then
  if mkdir -p "$(dirname "$LOG_FILE")" 2> /dev/null; then
    exec >> "$LOG_FILE" 2>&1
  fi
  # (What this script runs writes to the same log.)
  export FREAGRAM_LOGGING=1
fi

# A deploy replaces this very file; run from a copy so that the shell does
# not read the new version halfway through.
if [ -z "${AUTO_DEPLOY_COPY:-}" ]; then
  copy=$(mktemp)
  cp "$0" "$copy"
  status=0
  AUTO_DEPLOY_COPY=1 sh "$copy" "$@" || status=$?
  rm -f "$copy"
  exit $status
fi

APP_DIR=${APP_DIR:-$HOME/apps/freagram-prod}
REPO=${REPO:-kenzietann/freagram}
BRANCH=${BRANCH:-main}
# The CI job whose result decides (.github/workflows/ci.yml).
CI_CHECK=${CI_CHECK:-checks}
STATE_DIR=${STATE_DIR:-$HOME/.local/state/freagram}
export COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.yml:docker-compose.tunnel.yml}

say() { echo "$(date -u +%FT%TZ) $*"; }

cd "$APP_DIR"
mkdir -p "$STATE_DIR"
HEALTH_URL=${HEALTH_URL:-$(sed -n 's/^COMPOSE_APP_URL=//p' .env | tail -n 1)/api/health}

# Tells the operator, by the email the app already sends with (Resend), when
# a deploy did not go as planned. Quiet when email is not set up.
notify() {
  subject=$1
  body=$2
  key=$(sed -n 's/^RESEND_API_KEY=//p' .env | tail -n 1)
  to=${DEPLOY_NOTIFY_TO:-$(sed -n 's/^DEPLOY_NOTIFY_TO=//p' .env | tail -n 1)}
  [ -n "$key" ] && [ -n "$to" ] || return 0
  host=$(printf '%s' "$HEALTH_URL" | sed -E 's|^https?://([^/]+).*|\1|')
  SUBJECT=$subject BODY=$body TO=$to FROM="Freagram <noreply@$host>" \
    python3 -c 'import json,os; print(json.dumps({"from":os.environ["FROM"],"to":[os.environ["TO"]],"subject":os.environ["SUBJECT"],"text":os.environ["BODY"]}))' \
    | curl -fsS -m 20 -o /dev/null https://api.resend.com/emails \
      -H "Authorization: Bearer $key" -H 'Content-Type: application/json' \
      -A freagram-auto-deploy --data-binary @- \
    || say "could not send the notification email"
}

# Whether CI passed for a commit: "success", "pending" or "failure".
ci_result() {
  curl -fsS -m 20 -A freagram-auto-deploy \
    -H 'Accept: application/vnd.github+json' \
    "https://api.github.com/repos/$REPO/commits/$1/check-runs?check_name=$CI_CHECK" \
    | python3 -c '
import json, sys
runs = json.load(sys.stdin).get("check_runs", [])
if not runs: print("pending")
elif any(r["status"] != "completed" for r in runs): print("pending")
elif all(r["conclusion"] == "success" for r in runs): print("success")
else: print("failure")'
}

healthy() {
  i=0
  while [ $i -lt 30 ]; do
    if curl -fsS -m 5 -o /dev/null "$HEALTH_URL"; then return 0; fi
    i=$((i + 1))
    sleep 3
  done
  return 1
}

up() { docker compose up -d --build --wait --wait-timeout 300; }

# Optional: a dead man's switch (healthchecks.io or the like) hears from
# every run that got this far, so that a job that has stopped running at all
# is noticed too: DEPLOY_PING_URL, here or in .env.
ping=${DEPLOY_PING_URL:-$(sed -n 's/^DEPLOY_PING_URL=//p' .env | tail -n 1)}
if [ -n "$ping" ]; then
  curl -fs -m 10 -o /dev/null "$ping" || true
fi

git fetch --quiet origin "$BRANCH"
current=$(git rev-parse HEAD)
target=$(git rev-parse "origin/$BRANCH")
[ "$current" = "$target" ] && exit 0

short=$(git rev-parse --short "$target")
# A commit that already failed here is not tried again; a newer one will be.
if grep -qx "$target" "$STATE_DIR/failed" 2> /dev/null; then exit 0; fi
if ! git merge-base --is-ancestor "$current" "$target"; then
  say "$short does not follow the running $(git rev-parse --short HEAD): not deploying"
  exit 1
fi

result=$(ci_result "$target") || { say "could not ask GitHub about $short"; exit 1; }
case $result in
  pending) exit 0 ;;
  failure)
    say "CI failed for $short: not deploying"
    echo "$target" >> "$STATE_DIR/failed"
    exit 0
    ;;
esac

say "deploying $short ($(git log -1 --format=%s "$target"))"
"$APP_DIR/deploy/backup.sh" || { say "the backup failed: not deploying"; exit 1; }

if git merge --quiet --ff-only "$target" && up && healthy; then
  say "deployed $short"
  exit 0
fi

say "$short is not healthy: going back to $(git rev-parse --short "$current")"
echo "$target" >> "$STATE_DIR/failed"
git reset --quiet --hard "$current"
if up && healthy; then
  say "back on $(git rev-parse --short "$current")"
  notify "Freagram: deploy of $short failed, rolled back" \
    "The deploy of $short failed its health check, so the server went back to $(git rev-parse --short "$current"), which is healthy again. It will not try $short again; a newer commit on $BRANCH will be deployed as usual. A migration that ran stays; the backup taken just before is in ~/backups/freagram. Details: ~/logs/freagram/deploy.log on the server."
else
  say "STILL NOT HEALTHY after going back"
  notify "Freagram is down: deploy of $short and the rollback both failed" \
    "The deploy of $short failed, and going back to $(git rev-parse --short "$current") did not make it healthy either. Freagram needs a look now. Details: ~/logs/freagram/deploy.log on the server; the backup taken just before the deploy is in ~/backups/freagram."
fi
exit 1
