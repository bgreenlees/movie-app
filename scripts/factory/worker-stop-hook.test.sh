#!/usr/bin/env bash
# Scripted check of worker-stop-hook.sh with a fake `gh`. Run: scripts/factory/worker-stop-hook.test.sh
set -uo pipefail
HOOK="$(cd "$(dirname "$0")" && pwd)/worker-stop-hook.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir "$T/bin"
cat > "$T/bin/gh" <<'G'
#!/usr/bin/env bash
echo "${FAKE_PRS:-0}"
G
chmod +x "$T/bin/gh"; export PATH="$T/bin:$PATH"
mk() { mkdir -p "$T/$1"; git -C "$T/$1" init -q -b "$2" 2>/dev/null; git -C "$T/$1" commit -q --allow-empty -m x; }
mk worker-1 feature; mk reviewer-1 feature; mk worker-2 main
fail=0
check() { # name expect(block|allow) dir [FAKE_PRS]
  out=$(echo "{\"cwd\":\"$T/$3\"}" | FAKE_PRS=${4:-0} "$HOOK")
  got=allow; [[ $out == *'"decision": "block"'* ]] && got=block
  [ "$got" = "$2" ] && echo "ok   $1" || { echo "FAIL $1 (got $got)"; fail=1; }
}
check "worker, no PR -> blocked" block worker-1
check "worker, PR exists -> allowed" allow worker-1 1
rm -f "$T"/worker-1/.git/factory-stop-blocks
check "reviewer, no PR -> untouched" allow reviewer-1
check "worker on main -> untouched" allow worker-2
check "worker block 1" block worker-1; check "worker block 2" block worker-1; check "worker block 3" block worker-1; check "worker 4th stop (cap) -> allowed" allow worker-1
rm -f "$T"/worker-1/.git/factory-stop-blocks; touch "$T/worker-1/.git/factory-blocked"
check "worker with blocked marker -> allowed" allow worker-1
exit $fail
