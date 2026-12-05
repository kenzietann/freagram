#!/usr/bin/env bash
# Freagram CI: everything a pull request must pass, runnable locally.
#
#   npm run ci                      everything, one step after the other
#   bash scripts/ci.sh core         all but the browser e2e tests
#   bash scripts/ci.sh browser 2/4  the second quarter of the browser e2e tests
#
# GitHub Actions runs `core` and the four quarters of `browser` side by
# side (.github/workflows/ci.yml); together they are the same as `npm run ci`.
#
# Requires Node 24, Docker (for the disposable PostgreSQL used by the e2e
# tests) and Playwright's Chromium (`npx playwright install chromium`), which
# both the renderer and the browser tests use.
# Set TEST_DATABASE_URL to use an existing throwaway database instead of
# Docker — CI services do this.
set -euo pipefail

cd "$(dirname "$0")/.."

export CI=true
export NX_TUI=false
export NX_DAEMON=false
# Local servers must never be reached through an HTTP proxy.
export NO_PROXY="${NO_PROXY:-127.0.0.1,localhost}"
export no_proxy="${no_proxy:-$NO_PROXY}"

stage=${1:-all}
shard=${2:-}
case $stage in
  all | core | browser) ;;
  *)
    echo "usage: scripts/ci.sh [all | core | browser [n/total]]" >&2
    exit 2
    ;;
esac

step() {
  printf '\n\033[1m==> %s\033[0m\n' "$1"
}

if [[ $stage != browser ]]; then
  step "Format check"
  npm run --silent format:check

  step "Content Security Policy consistency"
  node scripts/check-csp.mjs

  echo "--- every language has every text"
  node scripts/check-i18n.mjs

  step "Lint"
  npx nx run-many -t lint

  step "Unit tests"
  npx nx run-many -t test

  step "Build"
  npx nx run-many -t build

  step "Built page against its Content Security Policy"
  node scripts/check-built-index.mjs
fi

started_test_db=false
if [[ -z "${TEST_DATABASE_URL:-}" ]]; then
  docker compose -f docker-compose.test.yml up -d --wait
  started_test_db=true
fi
cleanup() {
  if [[ "$started_test_db" == true ]]; then
    docker compose -f docker-compose.test.yml down -v >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [[ $stage != browser ]]; then
  step "Renderer e2e tests (headless Chromium)"
  npx nx run renderer:e2e

  step "API e2e tests (real PostgreSQL, real renderer)"
  npx nx run api:e2e
fi

if [[ $stage != core ]]; then
  step "Browser e2e tests (Playwright, mocked OAuth)${shard:+, part $shard}"
  npx nx run web-e2e:e2e ${shard:+-- --shard="$shard"}
fi

if [[ $stage == all ]]; then
  step "All checks passed"
else
  step "All $stage checks passed${shard:+ (part $shard)}"
fi
