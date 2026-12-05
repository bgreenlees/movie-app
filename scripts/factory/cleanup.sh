#!/usr/bin/env bash
# Remove a finished PR's Orca worktrees, so Orca only shows live work.
#
#   scripts/factory/cleanup.sh <pr> [--dry-run]
#
# A worktree belongs to the PR if it is linked to it in Orca, is named `<role>-<n>-pr<PR>`
# (reviewer/verifier), or is named `<role>-<issue>` for the issue the PR closes/refs.
# It is removed (`orca worktree rm --force`) only when ALL hold:
#   - it lives directly under ~/orca/workspaces/movie-app/ and is not nereid or lead-*
#   - no agent is working in it
#   - no uncommitted changes
#   - its work is merged (PR state MERGED and nothing local beyond the PR head),
#     or its role is read-only (reviewer / verifier)
# Prints what it removed and what it skipped, and why. --dry-run removes nothing.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/lib.sh"
die() { echo "cleanup: $*" >&2; exit 1; }
[ $# -ge 1 ] || die "usage: cleanup.sh <pr> [--dry-run]"
PR=$1; shift; DRY=0
while [ $# -gt 0 ]; do
  case $1 in --dry-run) DRY=1; shift ;; *) die "unknown option: $1" ;; esac
done
[[ $PR =~ ^[0-9]+$ ]] || die "pr must be a number"
ORCA=${ORCA_CLI_COMMAND:-orca}

read -r STATE HEAD_OID BODY_ISSUE < <(gh pr view "$PR" --json state,headRefOid,body \
  -q '[.state, .headRefOid, ((.body | capture("(?i)(closes|fixes|resolves|refs) #(?<n>[0-9]+)") | .n) // "")] | @tsv') \
  || die "can't read PR #$PR"
[ -n "${STATE:-}" ] || die "can't read PR #$PR"

# Orca worktrees (path, linked PR) and the paths where an agent is working right now.
WTS=$("$ORCA" worktree list --json | python3 -c '
import json, sys
for w in json.load(sys.stdin)["result"]["worktrees"]:
    print(w["path"] + "\t" + str(w.get("linkedPR") or ""))')
BUSY=$("$ORCA" agent list --json 2>/dev/null | python3 -c '
import json, sys
try: agents = json.load(sys.stdin)["result"]["agents"]
except Exception: sys.exit()
for a in agents:
    if a.get("state") == "working" and "::" in a.get("worktreeId", ""): print(a["worktreeId"].split("::", 1)[1])') || true

removed=0; skipped=0
while IFS=$'\t' read -r path linked; do
  [ -n "$path" ] || continue
  case $path in "$FACTORY_WORKSPACES"/*) ;; *) continue ;; esac   # outside the factory folder: not ours
  name=${path##*/}
  role=${name%%-*}
  mine=0
  [ "$linked" = "$PR" ] && mine=1
  [[ $name == *-pr$PR ]] && mine=1
  [ -n "${BODY_ISSUE:-}" ] && [[ $name =~ ^[a-z]+-$BODY_ISSUE$ ]] && mine=1
  [ $mine -eq 1 ] || continue
  skip() { echo "cleanup: skip   $name: $1"; skipped=$((skipped + 1)); }
  is_protected_name "$name" && { skip "protected"; continue; }
  grep -qxF "$path" <<<"$BUSY" && { skip "an agent is working in it"; continue; }
  [ -d "$path" ] || { skip "folder missing"; continue; }
  [ -z "$(git -C "$path" status --porcelain 2>/dev/null)" ] || { skip "uncommitted changes"; continue; }
  case $role in
    reviewer|verifier) ;;   # read-only: nothing of value in it
    *)
      [ "$STATE" = MERGED ] || { skip "PR #$PR is $STATE, not merged"; continue; }
      # The PR is squash-merged, so compare with its head: local commits beyond it are unmerged work.
      if [ "$(git -C "$path" rev-parse HEAD 2>/dev/null)" != "$HEAD_OID" ] \
         && ! git -C "$path" merge-base --is-ancestor HEAD "$HEAD_OID" 2>/dev/null; then
        skip "commits not in the PR"; continue
      fi ;;
  esac
  if [ $DRY -eq 1 ]; then
    echo "cleanup: would remove $name"
  else
    "$ORCA" worktree rm --worktree "path:$path" --force --json >/dev/null \
      && echo "cleanup: removed $name" || { skip "orca refused to remove it"; continue; }
  fi
  removed=$((removed + 1))
done <<<"$WTS"
echo "cleanup: PR #$PR ($STATE): $removed $([ $DRY -eq 1 ] && echo "would be ")removed, $skipped skipped"
