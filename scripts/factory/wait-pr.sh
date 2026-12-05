#!/usr/bin/env bash
# Wait until a PR for any of the given issues is open AND its `ci` check has finished.
#
#   scripts/factory/wait-pr.sh <issue> [<issue>...] [--interval SECONDS]
#
# Matches PRs by "Closes #N" in the PR body, not by branch name (workers pick
# their own branch names). Prints "issue=<N> pr=<M> ci=<pass|fail>" for the
# first one ready and exits 0. As soon as a PR is open it also runs `status.sh <issue> in-review
# --pr <PR>` so Orca shows the PR link and the in-review status. Run it in the background; it never times out
# on its own.
set -euo pipefail

ISSUES=(); INTERVAL=60; MARKED=" "
while [ $# -gt 0 ]; do
  case $1 in
    --interval) INTERVAL=$2; shift 2 ;;
    *) [[ $1 =~ ^[0-9]+$ ]] || { echo "wait-pr: not an issue number: $1" >&2; exit 2; }; ISSUES+=("$1"); shift ;;
  esac
done
[ ${#ISSUES[@]} -gt 0 ] || { echo "usage: wait-pr.sh <issue>... [--interval S]" >&2; exit 2; }

while :; do
  for i in "${ISSUES[@]}"; do
    pr=$(gh pr list --state open --json number,body \
      -q ".[] | select(.body | test(\"(?i)(closes|fixes|resolves) #$i\\\\b\")) | .number" | head -1)
    [ -n "$pr" ] || continue
    # PR is open: link it and move that issue's worktrees to in-review (once per issue).
    case $MARKED in *" $i "*) ;; *) "$(dirname "$0")/status.sh" "$i" in-review --pr "$pr" >&2 || true; MARKED="$MARKED$i " ;; esac
    ci=$(gh pr checks "$pr" 2>/dev/null | awk '$1=="ci"{print $2}' || true)  # gh exits 8 while checks are pending
    if [ "$ci" = pass ] || [ "$ci" = fail ]; then
      echo "issue=$i pr=$pr ci=$ci"
      exit 0
    fi
  done
  sleep "$INTERVAL"
done
