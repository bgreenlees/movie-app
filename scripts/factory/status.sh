#!/usr/bin/env bash
# Set the Orca status (and PR link) on every worktree working an issue.
#
#   scripts/factory/status.sh <issue> <status> [--pr N] [--dry-run]
#
#   status   in-progress | in-review | completed | todo  (Orca's board ids; any id the
#            board defines also works, e.g. waiting-on-you if the owner adds that column)
#
# Worktrees are found by name: `<role>-<issue>` or `<role>-<issue>-pr<N>` under
# ~/orca/workspaces/movie-app/ (what dispatch.sh creates). Never nereid or lead-*.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/lib.sh"
die() { echo "status: $*" >&2; exit 1; }
[ $# -ge 2 ] || die "usage: status.sh <issue> <status> [--pr N] [--dry-run]"
ISSUE=$1; STATUS=$2; shift 2; PR=""; DRY=0
while [ $# -gt 0 ]; do
  case $1 in
    --pr) PR=${2:-}; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    *) die "unknown option: $1" ;;
  esac
done
[[ $ISSUE =~ ^[0-9]+$ ]] || die "issue must be a number"
[ -z "$PR" ] || [[ $PR =~ ^[0-9]+$ ]] || die "--pr must be a number"
[[ $STATUS =~ ^[a-z0-9-]+$ ]] || die "status must look like in-review"
ORCA=${ORCA_CLI_COMMAND:-orca}

found=0
for wt in "$FACTORY_WORKSPACES"/*-"$ISSUE" "$FACTORY_WORKSPACES"/*-"$ISSUE"-pr*; do
  [ -d "$wt" ] || continue
  name=$(basename "$wt")
  is_protected_name "$name" && continue
  [[ $name =~ ^[a-z]+-$ISSUE(-pr[0-9]+)?$ ]] || continue
  found=1
  args=(--worktree "path:$wt" --workspace-status "$STATUS")
  [ -z "$PR" ] || args+=(--pr "$PR")
  if [ $DRY -eq 1 ]; then
    echo "status: would set $name -> ${args[*]:2}"
  else
    "$ORCA" worktree set "${args[@]}" --json >/dev/null && echo "status: $name -> $STATUS${PR:+ (PR #$PR)}"
  fi
done
[ $found -eq 1 ] || echo "status: no worktree for issue #$ISSUE"
