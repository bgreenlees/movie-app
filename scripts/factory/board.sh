#!/usr/bin/env bash
# Move an issue or PR on the progress board (adds it if it isn't there yet).
#
#   scripts/factory/board.sh <issue|pr number> "<Stage>" ["<Area>"]
#   scripts/factory/board.sh --sweep [--dry-run]
#
#   Stage: Backlog | Up next | In progress | In review | Waiting on you | Done
#   Area:  Watch Together | Redesign | Factory | Security | App | Dependencies | iOS / TV
#
# Board: https://github.com/users/bgreenlees/projects/1 (needs the gh `project` scope).
# The coordinator calls this on every dispatch (In progress), PR open (In review),
# owner decision needed (Waiting on you) and merge (Done).
#
# Waiting on you is for owner-action issues only (see docs/factory.md, "The owner's
# column"). Moving a PR there is refused: open an owner-action issue that links the PR.
# Moving an issue there adds the owner-action label.
#
# --sweep moves every card whose issue or PR is closed (merged or not) to Done.
# Run it when a coordinator session starts and after every batch. Why: PR #61 was
# closed without merging and sat in Waiting on you for a week, because only merges
# moved cards to Done.
set -euo pipefail
OWNER=bgreenlees; PNUM=1; REPO=bgreenlees/movie-app

if [ "${1:-}" = "--sweep" ]; then
  DRY=0; [ "${2:-}" = "--dry-run" ] && DRY=1
  python3 - "$OWNER" "$PNUM" "$DRY" <<'PY'
import json, subprocess, sys
owner, pnum, dry = sys.argv[1], sys.argv[2], sys.argv[3] == '1'
gh = lambda *a: subprocess.run(['gh', *a], capture_output=True, text=True, check=True).stdout
proj = json.loads(gh('project', 'view', pnum, '--owner', owner, '--format', 'json'))
fields = {f['name']: f for f in json.loads(gh('project', 'field-list', pnum, '--owner', owner, '--format', 'json'))['fields']}
done_id = {o['name']: o['id'] for o in fields['Status']['options']}['Done']
items = json.loads(gh('project', 'item-list', pnum, '--owner', owner, '--format', 'json', '--limit', '1000'))['items']
moved = 0
for it in items:
    c = it.get('content') or {}
    status = it.get('status') or ''
    if status == 'Done' or c.get('type') not in ('Issue', 'PullRequest') or not c.get('number'):
        continue
    repo = (c.get('repository') or '').strip() or 'bgreenlees/movie-app'
    path = 'pulls' if c['type'] == 'PullRequest' else 'issues'
    state = json.loads(gh('api', f"repos/{repo}/{path}/{c['number']}", '--jq', '{state: .state}'))['state']
    if state != 'closed':
        continue
    print(f"board: sweep #{c['number']} ({status or 'no status'}) is closed -> Done" + (' [dry run]' if dry else ''))
    if not dry:
        gh('project', 'item-edit', '--id', it['id'], '--project-id', proj['id'],
           '--field-id', fields['Status']['id'], '--single-select-option-id', done_id)
    moved += 1
print(f"board: sweep {'would move' if dry else 'moved'} {moved} card(s) to Done")
PY
  exit 0
fi

[ $# -ge 2 ] || { echo "usage: board.sh <number> \"<Stage>\" [\"<Area>\"]  |  board.sh --sweep [--dry-run]" >&2; exit 2; }
N=$1; STAGE=$2; AREA=${3:-}
KIND=issues; gh pr view "$N" --repo "$REPO" >/dev/null 2>&1 && ! gh issue view "$N" --repo "$REPO" --json isPinned >/dev/null 2>&1 && KIND=pull
if [ "$STAGE" = "Waiting on you" ]; then
  if [ "$KIND" = pull ]; then
    echo "board: refused. PR #$N can't go to Waiting on you. Open an owner-action issue that asks the question, gives a recommendation and links this PR, then move that issue (docs/factory.md, \"The owner's column\")." >&2
    exit 1
  fi
  gh issue edit "$N" --repo "$REPO" --add-label owner-action >/dev/null
fi
URL="https://github.com/$REPO/$KIND/$N"
python3 - "$URL" "$STAGE" "$AREA" "$OWNER" "$PNUM" <<'PY'
import json, subprocess, sys
url, stage, area, owner, pnum = sys.argv[1:]
gh = lambda *a: subprocess.run(['gh', *a], capture_output=True, text=True, check=True).stdout
proj = json.loads(gh('project', 'view', pnum, '--owner', owner, '--format', 'json'))
fields = {f['name']: f for f in json.loads(gh('project', 'field-list', pnum, '--owner', owner, '--format', 'json'))['fields']}
item = json.loads(gh('project', 'item-add', pnum, '--owner', owner, '--url', url, '--format', 'json'))
def set_opt(field, value):
    opts = {o['name']: o['id'] for o in fields[field]['options']}
    if value not in opts: sys.exit(f"board: unknown {field} '{value}' (options: {', '.join(opts)})")
    gh('project', 'item-edit', '--id', item['id'], '--project-id', proj['id'], '--field-id', fields[field]['id'], '--single-select-option-id', opts[value])
set_opt('Status', stage)
if area: set_opt('Area', area)
print(f"board: {url.rsplit('/', 2)[-2]} #{url.rsplit('/', 1)[-1]} -> {stage}" + (f" [{area}]" if area else ''))
PY
