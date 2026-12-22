#!/usr/bin/env bash
# Regenerate a repo's housekeeper setup with the current plugin: a real clean-init proposal, then the standard
# answer (setups/answer.md), then commit and write setups/<repo>-<version>.patch.
# usage: bench/make-setup.sh <repo> [version]   (version defaults to the plugin's, e.g. 1.3)
# Edits that hit Claude Code's protected paths (.claude/) go to the logging approver, as in run.mjs.
set -eu
bench="$(cd "$(dirname "$0")" && pwd)"
plugin="$(cd "$bench/../plugins/housekeeper" && pwd)"
repo=$1
version=${2:-$(node -p 'require(process.argv[1]).version.split(".").slice(0, 2).join(".")' "$plugin/.claude-plugin/plugin.json")}
field() { node -e 'const r = require(process.argv[1])[process.argv[2]]; const v = eval("r." + process.argv[3]); console.log(Array.isArray(v) ? v.join("\n") : v ?? "")' "$bench/repos.json" "$repo" "$1"; }
scratch=${BENCH_WORK:-${TMPDIR:-/tmp}/housekeeper-bench}/setup
work=$scratch/$repo
rm -rf "$work" && mkdir -p "$scratch"
git clone -q "$(field source)" "$work"
cd "$work"
git checkout -q "$(field commit)"
git config user.name bench && git config user.email bench@example.invalid
# the repo's env (DATABASE_URL and the like), with a database name for setup
eval "$(node -e 'for (const [k, v] of Object.entries(require(process.argv[1])[process.argv[2]].env ?? {})) console.log(`export ${k}=${JSON.stringify(v.replace("{db}", "bench_setup"))}`)' "$bench/repos.json" "$repo")"
while IFS= read -r cmd; do [ -n "$cmd" ] && bash -c "$cmd"; done < <(field prep)
before=$(git status --porcelain --untracked-files=all | sort)

read_tools=(Read Grep Glob Skill WebFetch WebSearch "Bash(node:*)" "Bash(ls:*)" "Bash(cat:*)" "Bash(git ls-files:*)" "Bash(git log:*)" "Bash(find:*)" "Bash(grep:*)" "Bash(wc:*)" "Bash(uv run:*)" "Bash(.venv/bin/ruff:*)" "Bash(.venv/bin/python:*)" "Bash(.venv/bin/lint-imports:*)" "Bash(go:*)" "Bash(cargo:*)" "Bash(./mvnw:*)" "Bash(npx:*)" "Bash(npm run:*)")
apply_tools=("${read_tools[@]}" Edit Write "Bash(mkdir:*)" "Bash(mktemp:*)" "Bash(git status:*)" "Bash(git diff:*)" "Bash(uv add:*)" "Bash(uv lock:*)")
log=$scratch/$repo-approvals.jsonl
mcp=$scratch/$repo-mcp.json
rm -f "$log"
# the approver's denials name the allowed list, so a refused command doesn't read as "no shell at all"
node -e 'const [node, server, log, ...tools] = process.argv.slice(1); console.log(JSON.stringify({ mcpServers: { approver: { type: "stdio", command: node, args: [server],
  env: { BENCH_APPROVALS: log, BENCH_APPROVE_TOOLS: "Edit,Write,MultiEdit,NotebookEdit", BENCH_ALLOWED_TOOLS: JSON.stringify(tools) } } } }))' \
  "$(command -v node)" "$bench/approver-mcp.mjs" "$log" "${apply_tools[@]}" > "$mcp"
common=(--plugin-dir "$plugin" --setting-sources project,local --model sonnet --output-format json
  --mcp-config "$mcp" --strict-mcp-config --permission-prompt-tool mcp__approver__approve)
claude -p "set up housekeeper in this repository" "${common[@]}" --allowedTools "${read_tools[@]}" --max-budget-usd "${PROPOSE_BUDGET:-6}" < /dev/null > "$scratch/$repo-propose.json"
sid=$(node -p 'require(process.argv[1]).session_id' "$scratch/$repo-propose.json")
claude -p "$(cat "$bench/setups/answer.md")" --resume "$sid" "${common[@]}" --allowedTools "${apply_tools[@]}" --max-budget-usd "${APPLY_BUDGET:-8}" < /dev/null > "$scratch/$repo-apply.json"
node -e 'for (const f of process.argv.slice(1)) { const j = require(f); console.log(`== ${f}: $${j.total_cost_usd}`); console.log(j.result) }' "$scratch/$repo-propose.json" "$scratch/$repo-apply.json"

# commit only what setup wrote, not what prep left behind
comm -13 <(echo "$before") <(git status --porcelain --untracked-files=all | sort) | cut -c4- | while IFS= read -r f; do git add -- "$f"; done
git status --short
git commit -q -m "housekeeper $version setup"
git format-patch -1 --stdout > "$bench/setups/$repo-$version.patch"
echo "wrote setups/$repo-$version.patch; approvals logged in $log"
