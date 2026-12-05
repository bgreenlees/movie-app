#!/usr/bin/env bash
# Shared helpers for the factory scripts (sourced, never run).
#
# Naming and status (docs/factory.md "Naming and status"): a worktree is named by the
# work, `#<issue> <short task> · <role tag>`, and carries the issue/PR link and a status
# field, so Orca's sidebar shows what is active without opening anything.

# build | review | verify | design | plan | research (the role's tag in the display name)
role_tag() {
  case $1 in
    worker) echo build ;;
    reviewer) echo review ;;
    verifier) echo verify ;;
    designer) echo design ;;
    planner) echo plan ;;
    researcher) echo research ;;
    *) echo "$1" ;;
  esac
}

# Issue title -> short task (<= 40 chars, cut at a word boundary): drops a leading
# "Factory: " / "Design: " style prefix, then trims.
short_title() {
  local t=$1
  case $t in
    [A-Za-z]*:\ *) case ${t%%:*} in *[[:space:]]*) ;; *) t=${t#*: } ;; esac ;;
  esac
  if [ ${#t} -gt 40 ]; then
    t=${t:0:40}
    case $t in *" "*) t=${t% *} ;; esac   # drop the cut-off partial word
  fi
  case $t in *"("*) case ${t##*\(} in *")"*) ;; *) t=${t% (*} ;; esac ;; esac   # unclosed "(" from the cut
  local prev=
  while [ "$t" != "$prev" ]; do   # no dangling connector or punctuation
    prev=$t
    t=${t%[,;:-]}
    case $t in
      *" with"|*" and"|*" or"|*" the"|*" a"|*" an"|*" of"|*" to"|*" for"|*" in"|*" on"|*" by"|*" from") t=${t% *} ;;
    esac
  done
  printf '%s' "$t"
}

# "#245 Title page · build"
display_name() { # issue title role
  printf '#%s %s · %s' "$1" "$(short_title "$2")" "$(role_tag "$3")"
}

# Orca selector rules: only worktrees directly under this folder are ever touched,
# and never the coordinator or a lead.
FACTORY_WORKSPACES=${FACTORY_WORKSPACES:-$HOME/orca/workspaces/movie-app}
is_protected_name() { case $1 in nereid|lead-*) return 0 ;; *) return 1 ;; esac; }
