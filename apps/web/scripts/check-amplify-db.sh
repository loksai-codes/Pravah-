#!/usr/bin/env bash
set -euo pipefail

# Run from the isolated Amplify compute root with a test DATABASE_URL.
: "${DATABASE_URL:?Set a disposable PostgreSQL connection URL}"
engine=$(find . \( -name 'libquery_engine-*' -o -name 'query_engine-*.node' -o -name 'query-engine-*' \) -print -quit)
if [[ -n "$engine" ]]; then
  echo "Unexpected native Prisma query engine in the Amplify bundle: $engine" >&2
  exit 1
fi

export PRAVAH_HEALTH_SECRET=amplify-db-smoke-test-local-fixture
export NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 AWS_LAMBDA_HTTP_ENDPOINT=127.0.0.1:3080
node index.js &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT

status=$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  --retry-connrefused --retry 20 --retry-delay 1 --retry-max-time 30 --max-time 5 \
  -H "Authorization: Bearer $PRAVAH_HEALTH_SECRET" "http://$AWS_LAMBDA_HTTP_ENDPOINT/api/health/db")
if [[ "$status" != 204 ]]; then
  echo "Packaged database health route returned HTTP $status (expected 204)" >&2
  exit 1
fi
echo "Amplify compute queried PostgreSQL without a native Prisma query engine."
