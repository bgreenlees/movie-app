#!/usr/bin/env bash
# One-off: put existing factory worktrees on the naming/status scheme.
#
#   scripts/factory/relabel.sh [--dry-run]
#
# Every worktree under ~/orca/workspaces/movie-app/ named `<role>-<issue>[-pr<N>]` gets
# `#<issue> <short task> · <role tag>`, the issue link, and (when the issue has an open or
# merged PR that closes it) the PR link + in-review; otherwise in-progress.
# The coordinator and the lead are named explicitly. Nothing is removed or moved.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/lib.sh"
DRY=0; [ "${1:-}" = --dry-run ] && DRY=1
ORCA=${ORCA_CLI_COMMAND:-orca}
set_wt() { # name display [extra orca args...]
  local wt=$FACTORY_WORKSPACES/$1 display=$2; shift 2
  [ -d "$wt" ] || { echo "relabel: no worktree $wt"; return; }
  if [ $DRY -eq 1 ]; then echo "relabel: would set $(basename "$wt") -> \"$display\" $*"
  else "$ORCA" worktree set --worktree "path:$wt" --display-name "$display" "$@" --json >/dev/null && echo "relabel: $(basename "$wt") -> \"$display\" $*"; fi
}
set_wt lead-recommendation "Recommendation Lead"
set_wt nereid "Coordinator"
for wt in "$FACTORY_WORKSPACES"/*; do
  name=$(basename "$wt")
  [[ $name =~ ^([a-z]+)-([0-9]+)(-pr[0-9]+)?$ ]] || continue
  role=${BASH_REMATCH[1]}; issue=${BASH_REMATCH[2]}
  title=$(gh issue view "$issue" --json title -q .title 2>/dev/null) || { echo "relabel: skip $name: can't read issue #$issue"; continue; }
  pr=$(gh pr list --state all --json number,body -q ".[] | select(.body | test(\"(?i)(closes|fixes|resolves|refs) #$issue\\\\b\")) | .number" | head -1)
  extra=(--issue "$issue" --workspace-status in-progress)
  [ -z "$pr" ] || extra=(--issue "$issue" --pr "$pr" --workspace-status in-review)
  set_wt "$name" "$(display_name "$issue" "$title" "$role")" "${extra[@]}"
done
