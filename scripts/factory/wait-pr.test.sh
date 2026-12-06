#!/usr/bin/env bash
# Scripted check of wait-pr.sh with a fake `gh`. Run: scripts/factory/wait-pr.test.sh
# Issue 1's PR passes at once; issue 2's PR is pending for two polls, then fails.
# wait-pr must report both and only then exit 0 (it used to exit after the first).
set -uo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail=0
has() { [[ $2 == *"$3"* ]] && echo "ok   $1" || { echo "FAIL $1: [$3] not in [$2]"; fail=1; }; }
mkdir -p "$T/bin" "$T/ws"
cat > "$T/bin/gh" <<'G'
#!/usr/bin/env bash
# `gh pr list ... -q <jq>`: the jq filter is ignored; answer by which issue the filter names.
if [ "$1 $2" = "pr list" ]; then
  if   [[ "$*" == *"#1"* ]]; then echo 11
  elif [[ "$*" == *"#2"* ]]; then echo 22
  fi
  exit 0
fi
if [ "$1 $2" = "pr checks" ]; then
  case $3 in
    11) printf 'ci\tpass\t1s\n' ;;
    22) n=$(cat "$T_COUNT" 2>/dev/null || echo 0); echo $((n + 1)) > "$T_COUNT"
        if [ "$n" -lt 2 ]; then printf 'ci\tpending\t0s\n'; else printf 'ci\tfail\t1s\n'; fi ;;
  esac
  exit 0
fi
exit 0
G
chmod +x "$T/bin/gh"
out=$(PATH="$T/bin:$PATH" T_COUNT="$T/count" FACTORY_WORKSPACES="$T/ws" \
  "$D/wait-pr.sh" 1 2 --interval 0 2>"$T/err"); rc=$?
has "exit 0 once all done" "rc=$rc" "rc=0"
has "issue 1 reported" "$out" "issue=1 pr=11 ci=pass"
has "issue 2 reported after pending polls" "$out" "issue=2 pr=22 ci=fail"
lines=$(printf '%s\n' "$out" | grep -c '^issue=')
[ "$lines" = 2 ] && echo "ok   one line per issue" || { echo "FAIL one line per issue: got $lines"; fail=1; }

[ $fail = 0 ] && echo "wait-pr.test: all passed" || { echo "wait-pr.test: FAILED"; exit 1; }
