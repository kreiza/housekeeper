# housekeeper

Skills, checks and safeguards that keep AI coding agents writing code that fits your project: the right layer, the framework's real idioms, existing helpers reused instead of rewritten, and a human approval before anyone touches billing, auth, migrations, deploys or personal data.

Full documentation, the benchmark and the changelog: https://github.com/kreiza/housekeeper

## What it does

- **`clean-init`**: say *"set up housekeeper"*. The agent reads your repo and proposes a profile (layers, reuse map, conventions), packs for your stack and versions, checks and sensitive areas. Nothing is written until you approve. It then writes `AGENTS.md` and a `.housekeeper/` folder in your repo.
- **`clean-work`**: while you build, the agent looks for code to reuse, puts new code in the right layer, runs the project's checks (only new violations fail) and keeps the profile current.
- **`clean-safeguard`**: changes to a sensitive area get a focused AI review against that area's checklist, then your approval, once per plan.
- **`clean-audit`**: say *"audit this codebase"* for a ranked improvement plan. It doesn't edit code.
- **`clean-research`**: for a technology or version without a pack, the agent reads the official docs and writes a pack for your project.
- **`using-housekeeper`**: decides when the other skills apply.

45 packs cover 8 domains, 7 languages, 17 frameworks and data libraries, 7 DevOps tools and 5 sensitive areas.

## What it runs, reads and sends

- **Hooks** (`hooks/hooks.json`): on session start and before each tool call, `hooks/run-hook.sh` runs `skills/clean-init/scripts/hook.mjs` with Node. It reads `.housekeeper/` in the current repo and blocks edits to sensitive paths until you approve. It runs locally and sends nothing. Without Node 18+, it prints a warning and lets tool calls through.
- **Checks**: the commands you approved in `.housekeeper/checks.json` (your project's own linters and tests), run locally.
- **Files**: writes only inside your repo: `AGENTS.md`, `CLAUDE.md`/`GEMINI.md` pointers, `.housekeeper/`, and, if you choose one during setup, a pre-commit hook or CI step.
- **Network**: none in normal use. The optional `freshness` command, used to maintain packs, asks public registries for the latest release of each pack's technology (registry.npmjs.org, pypi.org, Maven Central, api.nuget.org, proxy.golang.org, crates.io, endoflife.date, api.github.com). It sends only package names, plus a GitHub token if you set `HOUSEKEEPER_GITHUB_TOKEN` yourself. `clean-research` uses the agent's own web search to read official docs.
- No telemetry, no accounts, no npm dependencies.

## Requirements

Node 18 or newer for hooks and checks. Linters for your stack are optional, and setup tells you which ones it would use.

## License

MIT
