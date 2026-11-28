#!/usr/bin/env bash
# Deployment smoke test for https://staging.orlon.org. Credentials stay in
# the operator's home directory, never in this repository.
set -euo pipefail
CREDENTIALS="${ORLON_STAGING_CREDENTIALS:-$HOME/.config/orlon/staging-credentials}"
if [[ ! -f "$CREDENTIALS" ]]; then
  echo "Missing $CREDENTIALS (basic_user, basic_password)." >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$CREDENTIALS"
BASE="${ORLON_STAGING_URL:-https://staging.orlon.org}"
AUTH="$basic_user:$basic_password"

status=$(curl -sS -o /dev/null -w '%{http_code}' "$BASE/")
[[ "$status" == "401" ]] || {
  echo "Expected the unauthenticated page to be 401, got $status" >&2
  exit 1
}

health=$(curl -fsS -u "$AUTH" "$BASE/api/health")
grep -q '"status":"ok"' <<<"$health"
grep -q '"storage":"d1"' <<<"$health"

probe=$(curl -fsS -u "$AUTH" "$BASE/api/orlon/health/storage")
grep -q '"ok":true' <<<"$probe"
grep -q '"storage":"d1"' <<<"$probe"

discover=$(curl -fsS -u "$AUTH" "$BASE/api/orlon/discover/categories")
grep -q '"categories"' <<<"$discover"

write_status=$(curl -sS -o /tmp/orlon-staging-write.json -w '%{http_code}' \
  -u "$AUTH" -X POST -H 'Content-Type: application/json' -d '{}' \
  "$BASE/api/chat")
[[ "$write_status" == "403" ]] || {
  echo "Read-only guard failed: /api/chat returned $write_status" >&2
  exit 1
}
grep -q 'staging_read_only' /tmp/orlon-staging-write.json
rm -f /tmp/orlon-staging-write.json

echo "staging smoke test passed: $BASE"
