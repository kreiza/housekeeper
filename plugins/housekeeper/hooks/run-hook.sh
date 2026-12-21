#!/bin/sh
# Runs housekeeper's hook with Node. Without Node, it can't read the safeguards,
# so it lets every tool call through and warns once per session, in housekeeper repos only.
if command -v node >/dev/null 2>&1; then
  exec node "$(dirname "$0")/../skills/clean-init/scripts/hook.mjs" "$@"
fi
cat >/dev/null
[ "$1" = "session-start" ] || exit 0
dir=$PWD
while [ ! -d "$dir/.housekeeper" ]; do
  [ "$dir" = "/" ] && exit 0
  dir=$(dirname "$dir")
done
msg="housekeeper: Node 18+ isn't installed, so its safeguards and checks are OFF in this repo. Sensitive areas aren't protected and checks don't run. Install Node 18 or newer, then restart."
printf '{"systemMessage":"%s","hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"%s Tell the user this once, at the start of your first reply. Still follow .housekeeper/profile.md and treat the sensitive areas in .housekeeper/safeguards.json with care."}}\n' "$msg" "$msg"
