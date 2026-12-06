#!/usr/bin/env bash
# Scripted check of board.sh with a fake `gh`. Run: scripts/factory/board.test.sh
set -uo pipefail
BOARD="$(cd "$(dirname "$0")" && pwd)/board.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir "$T/bin"
# Fake gh: #61 is a closed PR, #70 an open PR, #260 an open issue, #108 a closed issue.
# Every call is logged to $T/calls.
cat > "$T/bin/gh" <<'G'
#!/usr/bin/env bash
echo "$*" >> "$GH_LOG"
case "$1 $2" in
  "pr view")    [[ "$3" =~ ^(61|70)$ ]] && exit 0 || exit 1 ;;
  "issue view") [[ "$3" =~ ^(260|108)$ ]] && exit 0 || exit 1 ;;
  "issue edit") exit 0 ;;
  "project view") echo '{"id":"P1"}' ;;
  "project field-list") echo '{"fields":[{"name":"Status","id":"F1","options":[{"name":"Waiting on you","id":"W"},{"name":"In review","id":"R"},{"name":"Done","id":"D"}]},{"name":"Area","id":"F2","options":[]}]}' ;;
  "project item-add") echo '{"id":"I1"}' ;;
  "project item-edit") exit 0 ;;
  "project item-list") cat <<'J'
{"items":[
 {"id":"I61","status":"Waiting on you","content":{"type":"PullRequest","number":61,"repository":"bgreenlees/movie-app"}},
 {"id":"I70","status":"In review","content":{"type":"PullRequest","number":70,"repository":"bgreenlees/movie-app"}},
 {"id":"I260","status":"Waiting on you","content":{"type":"Issue","number":260,"repository":"bgreenlees/movie-app"}},
 {"id":"I108","status":"Waiting on you","content":{"type":"Issue","number":108,"repository":"bgreenlees/movie-app"}},
 {"id":"I99","status":"Done","content":{"type":"Issue","number":99,"repository":"bgreenlees/movie-app"}},
 {"id":"IX","status":"Backlog","content":{"type":"DraftIssue","title":"idea"}}
]}
J
  ;;
  "api repos/bgreenlees/movie-app/pulls/61"|"api repos/bgreenlees/movie-app/issues/108") echo '{"state":"closed"}' ;;
  api*) echo '{"state":"open"}' ;;
  *) echo "fake gh: unexpected $*" >&2; exit 9 ;;
esac
G
chmod +x "$T/bin/gh"; export PATH="$T/bin:$PATH" GH_LOG="$T/calls"
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

: > "$T/calls"
"$BOARD" 70 "Waiting on you" >/dev/null 2>"$T/err"; rc=$?
[ $rc -eq 1 ] && grep -q "owner-action issue" "$T/err" && ! grep -q "item-edit" "$T/calls" && ok "PR to Waiting on you -> refused" || bad "PR to Waiting on you -> refused (rc $rc)"

: > "$T/calls"
"$BOARD" 260 "Waiting on you" >/dev/null && grep -q "issue edit 260 .*--add-label owner-action" "$T/calls" && grep -q "single-select-option-id W" "$T/calls" \
  && ok "issue to Waiting on you -> labelled owner-action and moved" || bad "issue to Waiting on you"

: > "$T/calls"
"$BOARD" 70 "In review" >/dev/null && grep -q "single-select-option-id R" "$T/calls" && ok "PR to In review -> moved" || bad "PR to In review"

: > "$T/calls"
out=$("$BOARD" --sweep --dry-run)
[[ $out == *"#61"* && $out == *"#108"* && $out != *"#70"* && $out != *"#260"* && $out == *"would move 2"* ]] && ! grep -q "item-edit" "$T/calls" \
  && ok "sweep dry run -> lists closed #61 and #108 only, moves nothing" || bad "sweep dry run: $out"

: > "$T/calls"
out=$("$BOARD" --sweep)
[ "$(grep -c "item-edit" "$T/calls")" -eq 2 ] && grep -q "item-edit --id I61 .*option-id D" "$T/calls" && grep -q "item-edit --id I108 .*option-id D" "$T/calls" \
  && ok "sweep -> moves closed #61 and #108 to Done" || bad "sweep: $out"
exit $fail
