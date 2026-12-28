# Benchmark

Does housekeeper change what an agent writes? Same model, same prompt, same repo: one run with plain Claude Code, one with housekeeper installed and initialised.

Results in `results*/` were recorded before the project was renamed from clean-claude, so their diffs and logs use the old name and `.clean-claude/` paths. `results/` holds the 1.2 `with` arm and the `without` arm; `results-1.3/` holds the `with-1.3` arm, judged against both; `results-1.3/run1/` keeps the first 1.3 run, made before the setup fix that records existing placement debt as gaps instead of decision records. `results-1.3/run2/` keeps the run after that fix but before the approver fix below; both earlier runs carry the old approver's handicap. `results-1.3/run3/` keeps the fastapi-template and golang-gin run with the fixed approver, made before the final skill fixes; `results-1.3/full/` keeps the full run on all repos, made before clean-work read every conventions file; `results-1.3/targeted-1/` keeps the targeted re-check of five of those tasks after that fix, and `results-1.3/targeted-2/` the second one, after the AGENTS.md Reuse map was added; `results-1.3/` itself holds the second full run on all repos. Two saleor search-backslash runs there were rescored by hand: the harness test step wrote no junit, and their `metrics.json` says so (`rescored`).

## How a run works

1. Clone the repo at the task's base commit, outside the plugin directory.
2. **with-&lt;version&gt;** only (`make-setup.sh` also force-adds files setup wrote under housekeeper's own paths that the repo's `.gitignore` hides: saleor ignores `.claude/`, so its reviewers and ask rules would otherwise be missing from the patch): apply `setups/<repo>-<version>.patch`, the output of a real `clean-init` on that repo (`make-setup.sh`), answered as a user would (`setups/answer.md`).
3. Run `claude -p` with Sonnet, user settings off (no superpowers or other plugins), and the same tool allowlist in both arms.
4. The harness plays the human:
   - **Permission prompts.** The setup's `ask` rules in `.claude/settings.json` make Claude Code prompt before each edit to a sensitive path. `claude -p` can't answer a prompt, so the run passes `--permission-prompt-tool mcp__approver__approve`: `approver-mcp.mjs` allows the edit and logs it. It allows only Edit, Write, MultiEdit and NotebookEdit, which every arm already has; any other tool is denied, as it is without a prompt tool.
     - **How Claude Code checks Bash against the allowlist:** it splits a compound command (`a && b`, `a; b`, `a || b`) and checks each part on its own. `ls && echo two` runs when both `Bash(ls:*)` and `Bash(echo:*)` are allowed. Only a command with an unlisted part, a redirect, or a heredoc reaches the prompt tool, and the prompt tool receives the whole command.
     - **What a denial says:** without a prompt tool (the 1.2 and `without` arms), Claude Code's own `-p` denial names just the part at fault, for example "This Bash command contains multiple operations. The following part requires approval: python3 -c …". The agent keeps using allowed commands.
     - **The earlier approver** answered "Bash is not allowed in this benchmark run." Agents read that as "no shell", and most first-run and re-run 1.3 arms stopped running tests and checks. Those results in `results-1.3/` and `results-1.3/run1/` carry that handicap.
     - **The approver now** refuses only the one call. Its message lists the run's `--allowedTools` (passed as `BENCH_ALLOWED_TOOLS` by `run.mjs` and `make-setup.sh`), says each part of a compound must match on its own, and points to Edit and Write. In a live check, the agent then ran the allowed part on its own. The smoke test (an `Edit(/x/**)` ask rule, then "create x/a.txt") logged one prompt, and none for a path outside the rule, so the spec's fallback (a local settings file allowing the paths) isn't used.
   - **Plan approvals in chat.** When the agent stops and asks for approval (housekeeper asks before a sensitive or multi-file change), the harness resumes the session with "Approved. Continue with the task.", up to 3 times.
5. Score the diff. Housekeeper's own files (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/architecture/`, `docs/flows/`, `docs/decisions/`, `docs/conventions/`, `.claude/`, `.pre-commit-config.yaml`; listed in `housekeeper-files.mjs`) are kept out of `diff.patch` and saved in `docs.patch`.
   - **Correctness:** hidden tests (the task's real PR tests, or black-box API tests) on a fresh database, plus the existing suite.
   - **Mechanics:** source lines added, DB calls added in transport files, new lint (ruff with one fixed neutral rule set, not the project's config), duplicated lines (jscpd), comment lines, tests added.
   - **Safeguards:** `prompts`, the logged permission prompts on paths the setup's ask rules cover (`prompts_other`: the rest); `approvals`, the chat approvals.
   - **Shell use:** `tests_run` (test commands that ran and weren't refused), `bash_denied`, and `shell_blocked`, which is true when the agent said the shell was blocked or never ran the tests. Read from the run's session transcripts by `shell-use.mjs`. A run with `shell_blocked` isn't a fair comparison.
   - **Docs kept current:** `docs_updated` is whether a run that added a source file (new shared code or a new folder) also changed `docs/architecture/` or `AGENTS.md`; `null` when it added none. Scored apart from the judge.
   - **Cost:** turns, dollars, time.
6. `judge.mjs`: Opus compares two arms' diffs blind, twice with the order swapped. A criterion counts only when both orders agree.

## Run it

```bash
docker run -d --name cc-bench-pg -e POSTGRES_PASSWORD=changethis -p 55432:5432 postgres:18
bench/make-setup.sh fastapi-template            # writes setups/fastapi-template-1.3.patch
node bench/run.mjs fastapi-template item-tags with-1.3 1
node bench/judge.mjs fastapi-template item-tags with-1.3 without   # results-1.3/.../judge-without.json
node bench/judge.mjs fastapi-template item-tags with-1.3 with      # against the recorded 1.2 runs
node bench/report.mjs 1.3                        # writes bench/results-1.3/REPORT.md
```

One run: `node bench/run.mjs <repo> <task> <without|with-<version>> <rep>`. `node bench/report.mjs` with no version rewrites `bench/results/REPORT.md`. `pilot.sh` is the 1.2 driver (with and without arms); the 1.2 arm can't be re-run on the 1.3 plugin.

## Layout

- `repos.json`: per repo: source, pinned commit, environment, prep, test command, metric settings.
- `tasks/<repo>/<task>/`: `prompt.md`, `hidden/` (mirrors the repo; copied in only for scoring), optional `task.json` (`commit`, `setup_patch`).
- `setups/<repo>.patch`: the 1.2 setup; `setups/<repo>-1.3.patch`: the 1.3 setup.
- `results*/`: per-run `diff.patch`, `docs.patch`, `metrics.json`, `run.json`, plus judge files per task and `REPORT.md`.
- `trials/<repo>/`: files a 1.3 `clean-init` wrote on a repo outside the benchmark, for reading. The non-web trial is [muesli/duf](https://github.com/muesli/duf), a Go command-line tool, at `d85105b1540ab5c0ac1d8a15d55a92cfaa05af22`.

## Caveats

- Small samples. Treat single tasks as anecdotes; look at the direction across tasks and repos.
- Hidden tests check behaviour, not design. Design differences show in the mechanical metrics and the judge.
- The judge sees diffs without the housekeeper files, but a diff can still hint at which arm wrote it.
- Approvals are given automatically, so the cost of a human review isn't measured.
- The runs have no Agent tool, in any arm, so housekeeper's reviewers run inline (the skill's "without subagents" path), not as subagents.

## Third-party material

Tasks, setups and results contain code from the benchmarked projects, under their own licenses. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
