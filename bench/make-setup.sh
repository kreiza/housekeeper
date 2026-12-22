#!/usr/bin/env bash
# Regenerate a repo's housekeeper setup with the current plugin: a real clean-init proposal, then the standard
# answer (setups/answer.md), then commit and write setups/<setup>-<version>.patch.
# usage: bench/make-setup.sh <repo> [version] [task]   (version defaults to the plugin's, e.g. 1.3)
# With a task, the setup is made at that task's commit and named after the 1.2 setup it uses (task.json
# setup_patch, e.g. dispatch-0623); otherwise at the repo's commit, named after repos.json setup_patch.
# Edits that hit Claude Code's protected paths (.claude/) go to the logging approver, as in run.mjs.
set -eu
bench="$(cd "$(dirname "$0")" && pwd)"
plugin="$(cd "$bench/../plugins/housekeeper" && pwd)"
repo=$1
task=${3:-}
version=${2:-$(node -p 'require(process.argv[1]).version.split(".").slice(0, 2).join(".")' "$plugin/.claude-plugin/plugin.json")}
field() { node -e 'const r = require(process.argv[1])[process.argv[2]]; const v = eval("r." + process.argv[3]); console.log(Array.isArray(v) ? v.join("\n") : v ?? "")' "$bench/repos.json" "$repo" "$1"; }
taskfield() { [ -n "$task" ] && [ -f "$bench/tasks/$repo/$task/task.json" ] && node -e 'console.log(require(process.argv[1])[process.argv[2]] ?? "")' "$bench/tasks/$repo/$task/task.json" "$1" || true; }
commit=$(taskfield commit); commit=${commit:-$(field commit)}
setup=$(taskfield setup_patch); setup=$(basename "${setup:-$(field setup_patch)}" .patch)
scratch=${BENCH_WORK:-${TMPDIR:-/tmp}/housekeeper-bench}/setup
work=$scratch/$setup
rm -rf "$work" && mkdir -p "$scratch"
git clone -q "$(field source)" "$work"
cd "$work"
git checkout -q "$commit"
git config user.name bench && git config user.email bench@example.invalid
# repos that need an older Node get it first on PATH, as in run.mjs
node_version=$(field node)
if [ -n "$node_version" ]; then
  node_bin=$(dirname "$(npx -y "node@$node_version" -p process.execPath | tail -1)")
  export PATH="$node_bin:$PATH"
fi
# the repo's env (DATABASE_URL and the like), with a database name for setup
eval "$(node -e 'for (const [k, v] of Object.entries(require(process.argv[1])[process.argv[2]].env ?? {})) console.log(`export ${k}=${JSON.stringify(v.replace("{db}", "bench_setup"))}`)' "$bench/repos.json" "$repo")"
while IFS= read -r cmd; do [ -n "$cmd" ] && bash -c "$cmd"; done < <(field prep)
before=$scratch/$setup-before.json
node "$bench/setup-files.mjs" snapshot "$before"
# housekeeper's own paths, and the files under them the repo's .gitignore hides (saleor ignores .claude/):
# git status never lists those, so they are force-added below when setup creates them
hk_paths=$(node -e 'import(process.argv[1]).then((m) => console.log(m.HOUSEKEEPER_FILES.join("\n")))' "$bench/housekeeper-files.mjs")
ignored_hk() { printf '%s\n' "$hk_paths" | tr '\n' '\0' | xargs -0 git ls-files --others --ignored --exclude-standard -- | sort; }
ignored_before=$(ignored_hk)

read_tools=(Read Grep Glob Skill WebFetch WebSearch "Bash(node:*)" "Bash(ls:*)" "Bash(cat:*)" "Bash(git ls-files:*)" "Bash(git log:*)" "Bash(find:*)" "Bash(grep:*)" "Bash(wc:*)" "Bash(uv run:*)" "Bash(.venv/bin/ruff:*)" "Bash(.venv/bin/python:*)" "Bash(.venv/bin/lint-imports:*)" "Bash(go:*)" "Bash(cargo:*)" "Bash(./mvnw:*)" "Bash(npx:*)" "Bash(npm run:*)")
apply_tools=("${read_tools[@]}" Edit Write "Bash(mkdir:*)" "Bash(mktemp:*)" "Bash(git status:*)" "Bash(git diff:*)" "Bash(uv add:*)" "Bash(uv lock:*)")
log=$scratch/$setup-approvals.jsonl
mcp=$scratch/$setup-mcp.json
rm -f "$log"
# the approver's denials name the allowed list, so a refused command doesn't read as "no shell at all"
node -e 'const [node, server, log, ...tools] = process.argv.slice(1); console.log(JSON.stringify({ mcpServers: { approver: { type: "stdio", command: node, args: [server],
  env: { BENCH_APPROVALS: log, BENCH_APPROVE_TOOLS: "Edit,Write,MultiEdit,NotebookEdit", BENCH_ALLOWED_TOOLS: JSON.stringify(tools) } } } }))' \
  "$(command -v node)" "$bench/approver-mcp.mjs" "$log" "${apply_tools[@]}" > "$mcp"
common=(--plugin-dir "$plugin" --setting-sources project,local --model sonnet --output-format json
  --mcp-config "$mcp" --strict-mcp-config --permission-prompt-tool mcp__approver__approve)
claude -p "set up housekeeper in this repository" "${common[@]}" --allowedTools "${read_tools[@]}" --max-budget-usd "${PROPOSE_BUDGET:-6}" < /dev/null > "$scratch/$setup-propose.json"
sid=$(node -p 'require(process.argv[1]).session_id' "$scratch/$setup-propose.json")
claude -p "$(cat "$bench/setups/answer.md")" --resume "$sid" "${common[@]}" --allowedTools "${apply_tools[@]}" --max-budget-usd "${APPLY_BUDGET:-8}" < /dev/null > "$scratch/$setup-apply.json"
node -e 'for (const f of process.argv.slice(1)) { const j = require(f); console.log(`== ${f}: $${j.total_cost_usd}`); console.log(j.result) }' "$scratch/$setup-propose.json" "$scratch/$setup-apply.json"

# commit only what setup wrote, not what prep left behind
node "$bench/setup-files.mjs" changed "$before" | xargs -0 git add --
comm -13 <(printf '%s\n' "$ignored_before") <(ignored_hk) | while IFS= read -r f; do [ -n "$f" ] && { echo "force-adding ignored $f"; git add -f -- "$f"; }; done
git status --short
git commit -q -m "housekeeper $version setup"
git format-patch -1 --stdout > "$bench/setups/$setup-$version.patch"
echo "wrote setups/$setup-$version.patch (commit $commit); approvals logged in $log"
