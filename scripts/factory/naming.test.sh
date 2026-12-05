#!/usr/bin/env bash
# Scripted check of lib.sh, status.sh and cleanup.sh with fake `orca` and `gh`.
# Run: scripts/factory/naming.test.sh
set -uo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail=0
eq() { [ "$2" = "$3" ] && echo "ok   $1" || { echo "FAIL $1: got [$2] want [$3]"; fail=1; }; }
has() { [[ $2 == *"$3"* ]] && echo "ok   $1" || { echo "FAIL $1: [$3] not in [$2]"; fail=1; }; }
hasnt() { [[ $2 != *"$3"* ]] && echo "ok   $1" || { echo "FAIL $1: [$3] found in [$2]"; fail=1; }; }

. "$D/lib.sh"
eq "tag build" "$(role_tag worker)" build
eq "tag review" "$(role_tag reviewer)" review
eq "name" "$(display_name 245 'Title page' verifier)" "#245 Title page · verify"
eq "prefix dropped" "$(short_title 'Design: one title page')" "one title page"
eq "no prefix, unchanged" "$(short_title 'Add country filter')" "Add country filter"
eq "long title cut at a word, <= 40" "$(short_title 'Factory: name Orca worktrees by the work, with linked issue/PR')" "name Orca worktrees by the work"
eq "unclosed paren dropped" "$(short_title "Design: a list view for search results (and other pages)")" "a list view for search results"
eq "dangling articles dropped" "$(short_title "Let the owner see and test the new-user experience")" "Let the owner see and test the new-user"

# --- fake world: workspaces, git repos, orca, gh ---
export FACTORY_WORKSPACES="$T/ws" HOME="$T/home"; mkdir -p "$FACTORY_WORKSPACES" "$T/bin" "$T/outside"
mk() { mkdir -p "$FACTORY_WORKSPACES/$1"; git -C "$FACTORY_WORKSPACES/$1" init -q -b main; git -C "$FACTORY_WORKSPACES/$1" -c user.email=t@t -c user.name=t commit -q --allow-empty -m x; }
for n in worker-50 reviewer-50-pr60 verifier-50-pr60 nereid lead-recommendation worker-51 worker-52 worker-53; do mk "$n"; done
mkdir -p "$T/outside/worker-50"; git -C "$T/outside/worker-50" init -q -b main
echo dirty > "$FACTORY_WORKSPACES/worker-52/f"                                         # uncommitted
git -C "$FACTORY_WORKSPACES/worker-53" -c user.email=t@t -c user.name=t commit -q --allow-empty -m extra  # commit not in PR
HEAD_OID=$(git -C "$FACTORY_WORKSPACES/worker-50" rev-parse HEAD)
# Fake orca: PR 60 is linked to nereid, lead-recommendation and the outside folder (to prove they are
# protected anyway) and to worker-51/52/53; worker-51 has a running agent. Calls are logged.
export T HEAD_OID
cat > "$T/bin/orca" <<'O'
#!/usr/bin/env bash
echo "$@" >> "$T/orca.log"
case "$1 $2" in
  "worktree list") python3 -c '
import json, os
ws = os.environ["FACTORY_WORKSPACES"]
linked = {"nereid", "lead-recommendation", "worker-51", "worker-52", "worker-53"}
rows = [(ws + "/" + n, 60 if n in linked else None) for n in os.listdir(ws)]
rows.append((os.environ["T"] + "/outside/worker-50", 60))
print(json.dumps({"result": {"worktrees": [{"path": p, "linkedPR": l} for p, l in rows]}}))' ;;
  "agent list") echo '{"result":{"agents":[{"state":"working","worktreeId":"r::'"$FACTORY_WORKSPACES"'/worker-51"}]}}' ;;
  *) echo '{"result":{}}' ;;
esac
O
cat > "$T/bin/gh" <<'G'
#!/usr/bin/env bash
printf '%s\t%s\t%s\n' "${FAKE_STATE:-MERGED}" "$HEAD_OID" 50
G
chmod +x "$T/bin/orca" "$T/bin/gh"; export PATH="$T/bin:$PATH" ORCA_CLI_COMMAND="$T/bin/orca"  # the real env points ORCA_CLI_COMMAND at the real Orca

: > "$T/orca.log"
out=$("$D/cleanup.sh" 60 --dry-run 2>&1)
has "dry run: worker removed" "$out" "would remove worker-50"
has "dry run: reviewer removed" "$out" "would remove reviewer-50-pr60"
has "dry run: verifier removed" "$out" "would remove verifier-50-pr60"
has "nereid protected" "$out" "skip   nereid: protected"
has "lead protected" "$out" "skip   lead-recommendation: protected"
has "busy agent skipped" "$out" "skip   worker-51: an agent is working"
has "dirty skipped" "$out" "skip   worker-52: uncommitted"
has "unmerged commits skipped" "$out" "skip   worker-53: commits not in the PR"
hasnt "outside folder never mentioned" "$out" "outside"
hasnt "dry run removes nothing" "$(cat "$T/orca.log")" "worktree rm"

out=$(FAKE_STATE=OPEN "$D/cleanup.sh" 60 --dry-run 2>&1)
has "open PR: worker kept" "$out" "skip   worker-50: PR #60 is OPEN"
has "open PR: reviewer still removable" "$out" "would remove reviewer-50-pr60"

"$D/cleanup.sh" 60 >/dev/null 2>&1
rm_calls=$(grep -c "worktree rm" "$T/orca.log")
eq "real run removes exactly 3" "$rm_calls" 3
hasnt "real run never rm's nereid" "$(grep 'worktree rm' "$T/orca.log")" nereid

: > "$T/orca.log"
"$D/status.sh" 50 in-review --pr 60 >/dev/null
has "status sets in-review + pr" "$(cat "$T/orca.log")" "--workspace-status in-review --pr 60"
eq "status touches only issue 50's worktrees" "$(grep -c 'worktree set' "$T/orca.log")" 3
exit $fail
