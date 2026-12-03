#!/usr/bin/env bash
# Check the live site for server errors after a merge to main.
#
#   scripts/factory/prod-check.sh [--since 15m] [--wait] [--self-test [ok|error]]
#
# 1. With --wait: waits until the Vercel production deploy of origin/main has
#    succeeded (GitHub commit status "Vercel"). Without it, just warns if the
#    deploy isn't finished yet.
# 2. Reads production request logs (HTTP >= 500) and runtime error logs from the
#    Vercel CLI for the last --since window (default 15m; the Hobby plan keeps
#    runtime logs only ~1h, so don't ask for more).
# 3. Prints one verdict line and exits 0 (OK), 1 (errors found) or 2 (couldn't
#    check: tool/log failure, deploy failed — never reported as OK).
#
# Read-only. Uses only Vercel logs and the GitHub commit status: never
# production env vars or the production database. Messages are truncated.
#
# --self-test runs the verdict logic on canned JSON with no network:
#   --self-test error  prints an error verdict and exits 1
#   --self-test ok     prints an OK verdict and exits 0
#   --self-test        checks both and exits 0 if they behave
set -euo pipefail

PROJECT=movie-app
SCOPE=bobgreenlees-gmailcoms-projects
SINCE=15m; WAIT=0; SELF=""
while [ $# -gt 0 ]; do
  case $1 in
    --since) [ $# -ge 2 ] || { echo "prod-check: --since needs a value" >&2; exit 2; }; SINCE=$2; shift 2 ;;
    --wait) WAIT=1; shift ;;
    --self-test) SELF=all; if [ "${2:-}" = ok ] || [ "${2:-}" = error ]; then SELF=$2; shift; fi; shift ;;
    -h|--help) sed -n '2,19p' "$0"; exit 0 ;;
    *) echo "usage: prod-check.sh [--since 15m] [--wait] [--self-test [ok|error]]" >&2; exit 2 ;;
  esac
done
[[ $SINCE =~ ^[0-9]+[smhd]$ ]] || { echo "prod-check: bad --since '$SINCE' (e.g. 15m)" >&2; exit 2; }

# verdict <requests.jsonl> <runtime.jsonl>: prints the verdict line; exit 0 OK, 1 errors.
verdict() {
  local req=$1 rt=$2 n_req n_rt line
  n_req=$(jq -s '[.[] | select(.type=="request")] | length' "$req")
  n_rt=$(jq -s '[.[] | select(.type!="summary")] | length' "$rt")
  if [ "$n_req" -eq 0 ] && [ "$n_rt" -eq 0 ]; then
    echo "prod-check: OK, 0 errors in $SINCE"
    return 0
  fi
  if [ "$n_req" -gt 0 ]; then
    # "<n> × <status> on <path>" for the most frequent status+path.
    line=$(jq -rs '[.[] | select(.type=="request") | .data]
      | group_by([.httpStatus, .requestPath]) | max_by(length)
      | "\(length) × \(.[0].httpStatus) on \(.[0].requestPath)"' "$req")
    [ "$n_req" -gt "${line%% *}" ] && line="$n_req × 5xx (top: $line)"
  else
    line="$n_rt runtime error logs"
  fi
  # First runtime error message (newest first from the CLI), truncated.
  msg=$(jq -rs '[.[] | select(.type!="summary") | .data
      | (.message // .text // .messageText // .error // empty) | tostring] | first // ""' "$rt" \
    | tr '\n' ' ' | cut -c1-200)
  if [ -n "$msg" ]; then echo "prod-check: $line: $msg"; else echo "prod-check: $line"; fi
  return 1
}

if [ -n "$SELF" ]; then
  d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
  printf '%s\n' '{"type":"summary","recordsReturned":0}' > "$d/empty"
  {
    for _ in 1 2 3; do echo '{"type":"request","data":{"httpStatus":500,"requestPath":"/api/rate/queue"}}'; done
    echo '{"type":"summary","recordsReturned":3}'
  } > "$d/req500"
  echo '{"type":"log","data":{"level":"error","message":"relation \"rate_skips\" does not exist"}}' > "$d/rt"
  echo '{"type":"summary","recordsReturned":1}' >> "$d/rt"
  case $SELF in
    ok) verdict "$d/empty" "$d/empty"; exit $? ;;
    error) verdict "$d/req500" "$d/rt"; exit $? ;;
    all)
      out=$(verdict "$d/empty" "$d/empty") && [[ $out == *"OK, 0 errors"* ]] || { echo "self-test FAILED (ok case): $out" >&2; exit 1; }
      rc=0; out=$(verdict "$d/req500" "$d/rt") || rc=$?
      [ "$rc" -eq 1 ] && [[ $out == *"3 × 500 on /api/rate/queue"* && $out == *rate_skips* ]] \
        || { echo "self-test FAILED (error case, rc=$rc): $out" >&2; exit 1; }
      echo "prod-check: self-test passed"; exit 0 ;;
  esac
fi

command -v jq >/dev/null || { echo "prod-check: jq is required (brew install jq)" >&2; exit 2; }
command -v vercel >/dev/null || { echo "prod-check: Vercel CLI is required (npm i -g vercel)" >&2; exit 2; }

git fetch -q origin main
SHA=$(git rev-parse origin/main)

# Deploy status of origin/main (GitHub commit status posted by Vercel).
deploy_state() {
  gh api "repos/{owner}/{repo}/commits/$SHA/status" \
    -q '[.statuses[] | select(.context=="Vercel") | .state] | first // "none"' 2>/dev/null || echo none
}
state=$(deploy_state)
if [ "$WAIT" -eq 1 ]; then
  tries=0
  while [ "$state" = pending ] || [ "$state" = none ]; do
    tries=$((tries + 1))
    [ "$tries" -le 60 ] || { echo "prod-check: gave up waiting 30m for the deploy of ${SHA:0:7} (state: $state)" >&2; exit 2; }
    sleep 30; state=$(deploy_state)
  done
fi
case $state in
  success) ;;
  failure|error) echo "prod-check: production deploy of ${SHA:0:7} FAILED (state: $state)"; exit 2 ;;
  *) echo "prod-check: warning: deploy of ${SHA:0:7} not finished (state: $state); use --wait" >&2 ;;
esac

d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
V=(--project "$PROJECT" --scope "$SCOPE" -e production --json --since "$SINCE" -n 1000)
# A failed query must never read as "OK": check the CLI's exit status.
vercel logs requests "${V[@]}" -q 'httpStatus >= 500' > "$d/req" 2>"$d/err" \
  || { echo "prod-check: could not read request logs: $(head -c 200 "$d/err" | tr '\n' ' ')"; exit 2; }
vercel logs runtime "${V[@]}" -q 'level:error' > "$d/rt" 2>"$d/err" \
  || { echo "prod-check: could not read runtime logs: $(head -c 200 "$d/err" | tr '\n' ' ')"; exit 2; }
# The CLI can also report a failure as a JSON line on stdout.
if jq -e -s 'any(.[]; .status=="error")' "$d/req" "$d/rt" >/dev/null 2>&1; then
  echo "prod-check: Vercel CLI returned an error: $(jq -rs '[.[]|select(.status=="error")|.message]|first' "$d/req" "$d/rt" | cut -c1-200)"
  exit 2
fi

rc=0; verdict "$d/req" "$d/rt" || rc=$?

# Schema reminder: the last merge touched prisma/schema.prisma.
if ! git diff --quiet "$SHA~1" "$SHA" -- prisma/schema.prisma 2>/dev/null; then
  cat <<MSG
prod-check: REMINDER: ${SHA:0:7} changed prisma/schema.prisma. The owner must compare the
  production schema before/after (prisma migrate diff) and apply any change by hand.
  NEVER run 'prisma db push' against production as-is: it would drop news_cache/price_cache.
MSG
fi
exit "$rc"
