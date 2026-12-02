#!/usr/bin/env bash
# TEST SERVER ONLY: docker compose with the test-server files, from any directory and in any new SSH session (no variable to set).
#   ./deploy/test-server/dc.sh up -d      ./deploy/test-server/dc.sh ps      ./deploy/test-server/dc.sh logs api
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ ! -f .env.production ]; then
  echo "ERROR: .env.production is missing in $(pwd) (README step 6)." >&2
  exit 1
fi
# Our nameservers (README step 13) run only when they are configured.
if grep -qE '^DNS_HOSTING_API_URL=.+' .env.production; then
  export COMPOSE_PROFILES="${COMPOSE_PROFILES:+${COMPOSE_PROFILES},}dns"
fi
exec docker compose -f docker-compose.prod.yml -f deploy/test-server/docker-compose.test-server.yml --env-file .env.production "$@"
