#!/usr/bin/env bash
set -euo pipefail
umask 077

root=$(realpath "${1:?Usage: publish-status.sh COMPETITION_ROOT}")
cd -- "$(dirname -- "$0")/.."
node=${NODE_BIN:-node}
git=${GIT_BIN:-git}
npm=${NPM_BIN:-npm}
if ! command -v "$node" >/dev/null && command -v wslpath >/dev/null &&
   [[ $(wslpath -w "$PWD") =~ ^[A-Za-z]: ]] && command -v node.exe >/dev/null; then
  node=node.exe
  git=${GIT_BIN:-git.exe}
  npm=${NPM_BIN:-npm.cmd}
fi

fail() { printf '%s\n' "$*" >&2; exit 1; }
command -v "$node" >/dev/null || fail "Node 24+ is required"
command -v "$git" >/dev/null || fail "Git is required"
[[ -d .git ]] || fail "Use a dedicated public Fieldbook checkout"
exec 9>.git/fieldbook-publish.lock
flock -n 9 || fail "A Fieldbook publication is already running"
[[ $("$git" branch --show-current) == main ]] || fail "Switch the Fieldbook checkout to main"
[[ -z $("$git" status --porcelain) ]] || fail "The Fieldbook checkout must be clean"
case $("$git" remote get-url origin) in
  https://github.com/renepajta/ple-status|https://github.com/renepajta/ple-status.git|git@github.com:renepajta/ple-status.git) ;;
  *) fail "Unexpected Fieldbook remote" ;;
esac
export GIT_TERMINAL_PROMPT=0
"$git" fetch --no-tags origin main
if "$git" merge-base --is-ancestor HEAD origin/main; then
  "$git" merge --ff-only origin/main
elif ! "$git" merge-base --is-ancestor origin/main HEAD ||
     [[ $("$git" diff --name-only origin/main HEAD) != site/activity.json ]]; then
  fail "Local main diverged or has unpublished non-activity changes"
fi

if [[ ! -f node_modules/typescript/bin/tsc ]]; then
  if [[ "$npm" == npm.cmd ]]; then
    cmd.exe /d /c npm.cmd ci
  else
    "$npm" ci
  fi
fi
python3 -B -m unittest discover -s test -p 'test_*.py'
previous=$(mktemp)
cp -- site/activity.json "$previous"
cleanup() {
  if [[ -f "$previous" ]]; then
    mv -f -- "$previous" site/activity.json
  fi
}
trap cleanup EXIT
python3 -B scripts/run_activity.py "$root" site/rings.json | "$node" scripts/import-activity.mjs
"$node" scripts/check-public-tree.mjs
"$node" --test
"$node" scripts/build.mjs
rm -- "$previous"
trap - EXIT
if ! "$git" diff --quiet -- site/activity.json; then
  "$git" add -- site/activity.json
  "$git" commit -m "Refresh Fieldbook run activity" \
    -m "Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>"
fi
if [[ $("$git" rev-parse HEAD) != "$("$git" rev-parse origin/main)" ]]; then
  "$git" push origin HEAD:main
else
  printf 'Fieldbook activity unchanged; no push needed.\n'
fi
