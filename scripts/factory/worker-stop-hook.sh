#!/usr/bin/env bash
# Claude Code `Stop` hook (registered in .claude/settings.json). Stops a factory WORKER from
# finishing before it has opened a PR. See docs/factory.md "Worker Stop hook".
#
# Scope: acts only when the session's directory is a worker worktree (named worker-<issue>,
# which is what dispatch.sh creates) on a branch other than main. Every other session
# (coordinator, reviewer, verifier, designer, planner, researcher, lead) exits 0 untouched.
#
# Escape hatches, so a worker can still escalate:
#   - it has been blocked MAX_BLOCKS times already (default 3), or
#   - the worker creates the marker file named in the block message (genuinely blocked).
# Fails open: if gh/jq are missing or gh errors, the agent may stop (never trap a session).
set -uo pipefail

INPUT=$(cat)
CWD=${WORKER_HOOK_CWD:-$(printf '%s' "$INPUT" | jq -r '.cwd // empty' 2>/dev/null)}
[ -n "$CWD" ] || CWD=$PWD
case $(basename "$CWD") in worker-[0-9]*) ;; *) exit 0 ;; esac

BRANCH=$(git -C "$CWD" rev-parse --abbrev-ref HEAD 2>/dev/null) || exit 0
case $BRANCH in main|HEAD|"") exit 0 ;; esac

GITDIR=$(git -C "$CWD" rev-parse --absolute-git-dir 2>/dev/null) || exit 0
[ -e "$GITDIR/factory-blocked" ] && exit 0

# Any PR (open, merged or closed) from this branch counts.
PRS=$(cd "$CWD" && gh pr list --head "$BRANCH" --state all --json number -q 'length' 2>/dev/null) || exit 0
[ "${PRS:-0}" -gt 0 ] && exit 0

COUNT_FILE="$GITDIR/factory-stop-blocks"
COUNT=$(cat "$COUNT_FILE" 2>/dev/null || echo 0)
[ "$COUNT" -ge "${MAX_BLOCKS:-3}" ] && exit 0
echo $((COUNT + 1)) > "$COUNT_FILE"

REASON="You can't stop yet: branch '$BRANCH' has no pull request. Commit, rebase on main, run npx tsc --noEmit / npm run lint / npm test, push, then run gh pr create (ready, not draft, body with 'Closes #<issue>', why, and how to verify) and wait for gh pr checks --watch. If you are genuinely blocked, run: echo '<why>' > '$GITDIR/factory-blocked' and stop, saying so in your final reply. (Block $((COUNT + 1)) of ${MAX_BLOCKS:-3}.)"
jq -n --arg r "$REASON" '{decision:"block", reason:$r}'
