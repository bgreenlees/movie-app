#!/usr/bin/env bash
# Scripted check of send.sh with a fake `orca`. Run: scripts/factory/send.test.sh
# Two sibling worktrees share one display name (what Orca shows), so only the
# worktree path can tell them apart.
set -uo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail=0
eq() { [ "$2" = "$3" ] && echo "ok   $1" || { echo "FAIL $1: got [$2] want [$3]"; fail=1; }; }
has() { [[ $2 == *"$3"* ]] && echo "ok   $1" || { echo "FAIL $1: [$3] not in [$2]"; fail=1; }; }

mkdir -p "$T/bin"
echo "body" > "$T/body.md"
# Fake orca: `agent list --json` returns three agents; `orchestration send` logs its target.
cat > "$T/bin/orca" <<'O'
#!/usr/bin/env bash
case "$1 $2" in
  "agent list") cat <<'J'
{"result":{"agents":[
 {"orcaSessionId":"AAA","state":"working","updatedAt":100,"worktreeId":"r::/w/ws/worker-167","workspace":"#167 Title · build"},
 {"orcaSessionId":"BBB","state":"working","updatedAt":200,"worktreeId":"r::/w/ws/worker-167-2","workspace":"#167 Title · build"},
 {"orcaSessionId":"CCC","state":"working","updatedAt":300,"worktreeId":"r::/w/ws/worker-16","workspace":"other"},
 {"orcaSessionId":"DDD","state":"idle","updatedAt":null,"worktreeId":"r::/w/ws/worker-167-2","workspace":"#167 Title · build"}
]}}
J
  ;;
  "orchestration send") echo "$*" >> "$SEND_LOG"; echo '{"ok":true}' ;;
esac
O
chmod +x "$T/bin/orca"
export SEND_LOG="$T/send.log" ORCA_CLI_COMMAND="$T/bin/orca"

run() { : > "$SEND_LOG"; "$D/send.sh" "$1" "subj" "$T/body.md" >/dev/null 2>"$T/err"; echo $?; }
rc=$(run worker-167);   eq "worker-167 exits 0" "$rc" 0
has "worker-167 goes to AAA" "$(cat "$SEND_LOG")" "orca_session_id:AAA"
rc=$(run worker-167-2); eq "worker-167-2 exits 0" "$rc" 0
has "worker-167-2 goes to BBB" "$(cat "$SEND_LOG")" "orca_session_id:BBB"
rc=$(run worker-16);    eq "worker-16 exits 0" "$rc" 0
has "worker-16 goes to CCC" "$(cat "$SEND_LOG")" "orca_session_id:CCC"
rc=$(run worker-1);     eq "unknown prefix fails" "$rc" 1
has "unknown prefix says no agent" "$(cat "$T/err")" "no agent found in worktree 'worker-1'"
rc=$(run nope);         eq "unknown name fails" "$rc" 1

[ $fail = 0 ] && echo "send.test: all passed" || { echo "send.test: FAILED"; exit 1; }
