#!/usr/bin/env bash
# Scripted check of dispatch.sh's main-checkout pull (sync_main), with a fake `git` (only `pull`
# is faked; everything else is real git), a fake `orca` and a fake `gh`.
# Run: scripts/factory/dispatch.test.sh
set -uo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
REAL_GIT=$(command -v git)
mkdir -p "$T/bin" "$T/repo/scripts/factory" "$T/repo/.claude/agents"
cp "$SRC/dispatch.sh" "$SRC/lib.sh" "$T/repo/scripts/factory/"
cp "$SRC/../../.claude/agents/worker.md" "$T/repo/.claude/agents/"
export CALLS="$T/calls"
: > "$CALLS"

# Fake git: logs every call; `pull` succeeds unless FAKE_PULL_FAIL is set; the rest is real git.
cat > "$T/bin/git" <<'G'
#!/usr/bin/env bash
echo "git $*" >> "$CALLS"
case "$*" in
  *" pull "*)
    if [ -n "${FAKE_PULL_FAIL:-}" ]; then echo "fatal: Not possible to fast-forward, aborting." >&2; exit 1; fi
    exit 0 ;;
esac
exec "$REAL_GIT" "$@"
G
# Fake orca: logs every call and answers just enough JSON for dispatch.sh.
cat > "$T/bin/orca" <<'O'
#!/usr/bin/env bash
echo "orca $*" >> "$CALLS"
case "$1 $2" in
  "agent list") echo '{"result":{"agents":[]}}' ;;
  "worktree create") echo '{"result":{"worktree":{"path":"/nonexistent/worker-277-new"}}}' ;;
  "agent launch") echo '{"result":{"outcome":{"kind":"launched"}}}' ;;
esac
exit 0
O
# Fake gh: one issue title, no open PRs.
cat > "$T/bin/gh" <<'G'
#!/usr/bin/env bash
echo "gh $*" >> "$CALLS"
case "$1 $2" in
  "issue view") echo "Factory: test issue" ;;
esac
exit 0
G
chmod +x "$T/bin/"*

"$REAL_GIT" -C "$T/repo" init -q -b main
"$REAL_GIT" -C "$T/repo" add -A
"$REAL_GIT" -C "$T/repo" -c user.email=t@t -c user.name=t commit -q -m init

export REAL_GIT
fail=0
ok()  { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

# Run dispatch.sh from the fake repo with the fakes first on PATH; output in $OUT, exit code in $RC.
dispatch() {
  : > "$CALLS"
  OUT=$(cd "$T/repo" && PATH="$T/bin:$PATH" TMPDIR="$T" ORCA_CLI_COMMAND="$T/bin/orca" \
    scripts/factory/dispatch.sh "$@" 2>&1); RC=$?
}
pulled()  { grep -q "^git .* pull " "$CALLS"; }
created() { grep -q "^orca worktree create" "$CALLS"; }

# 1. Dry run never touches the main checkout.
dispatch 277 worker --dry-run
[ $RC -eq 0 ] && ! pulled && ! created && ok "dry-run: no pull, no worktree" || bad "dry-run: no pull, no worktree (rc $RC)"

# 2. A fresh worktree: the pull happens, and before the worktree is created.
dispatch 277 worker --force
pull_line=$(grep -n "^git .* pull " "$CALLS" | head -1 | cut -d: -f1)
create_line=$(grep -n "^orca worktree create" "$CALLS" | head -1 | cut -d: -f1)
[ $RC -eq 0 ] && [ -n "$pull_line" ] && [ -n "$create_line" ] && [ "$pull_line" -lt "$create_line" ] \
  && grep -q "^git -C .* pull --ff-only --quiet" "$CALLS" \
  && ok "fresh worktree: fast-forward pull runs before worktree create" \
  || bad "fresh worktree: pull before create (rc $RC, pull line '$pull_line', create line '$create_line')"

# 3. The pull cannot fast-forward: stop loudly, create nothing.
FAKE_PULL_FAIL=1 dispatch 277 worker --force
[ $RC -ne 0 ] && [[ $OUT == *"can't fast-forward the main checkout"* ]] && ! created \
  && ok "cannot fast-forward: fails with a clear message, no worktree" \
  || bad "cannot fast-forward (rc $RC): $OUT"

# 4. Main checkout on another branch: stop before pulling.
"$REAL_GIT" -C "$T/repo" switch -q -c scratch
dispatch 277 worker --force
[ $RC -ne 0 ] && [[ $OUT == *"not main"* ]] && ! pulled && ! created \
  && ok "main checkout not on main: fails, no pull, no worktree" \
  || bad "main checkout not on main (rc $RC): $OUT"
"$REAL_GIT" -C "$T/repo" switch -q main

# 5. Resuming an existing worktree (--in): no pull, the agent is still launched.
"$REAL_GIT" -C "$T/repo" worktree add -q -b resume-branch "$T/worker-277-old"
dispatch 277 worker --in worker-277-old --force
[ $RC -eq 0 ] && ! pulled && grep -q "^orca agent launch" "$CALLS" \
  && ok "--in resume: no pull, agent launched" \
  || bad "--in resume (rc $RC): $OUT"

echo
[ $fail -eq 0 ] && echo "all dispatch checks passed" || echo "dispatch checks FAILED"
exit $fail
