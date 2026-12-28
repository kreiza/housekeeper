# housekeeper

Skills that keep AI coding agents writing code that fits your project: the right layer, the stack's real idioms, existing helpers reused instead of rewritten, and a reviewer plus a human approval before anyone touches billing, auth, migrations, deploys, a firmware update path or personal data.

housekeeper writes down how your project is built, in plain docs a team would keep anyway, and points every agent at them through `AGENTS.md`. It works for any kind of project: a web service, a game, a CLI, firmware, a data pipeline, infrastructure code.

Full documentation, the benchmark and the changelog: https://github.com/kreiza/housekeeper

## Install

```
/plugin install housekeeper --marketplace kreiza/housekeeper
```

On older Claude Code versions, run `/plugin marketplace add kreiza/housekeeper`, then `/plugin install housekeeper@housekeeper`. Then, in any repo, say *"set up housekeeper"*.

## What it does

- **`clean-init`**: say *"set up housekeeper"*. The agent reads your repo and proposes, file by file, the docs it will create, extend or link, the conventions for your stack and versions, the checks and the sensitive areas. Nothing is written until you approve. It also migrates a repo set up with housekeeper 1.x.
- **`clean-work`**: while you build, the agent reuses what the docs list, puts new code in the layer its component doc gives it, runs the project's checks, records debt it notices as gaps, and keeps the docs current in the same change.
- **`clean-safeguard`**: a change to a sensitive area goes to that area's reviewer agent first, then to you for approval of the plan.
- **`clean-audit`**: say *"audit this codebase"* for ranked findings, recorded as gaps, and a step-by-step improvement plan. It doesn't edit code.
- **`clean-research`**: for a technology or version without a pack, the agent reads the official docs and drafts a conventions file for your project.

45 packs cover 8 domains, 7 languages, 17 frameworks and data libraries, 7 DevOps tools and 5 sensitive areas.

## What it runs, reads and sends

- **Nothing runs.** The plugin is Markdown only: skills, packs and templates. It ships no hooks, no scripts and no MCP servers, and needs no Node or other runtime.
- **Reads**: your repository, so the agent can propose the setup and do its work.
- **Writes**, only inside your repo and only after you approve the proposal:
  - `AGENTS.md` (a marked housekeeper section), and an `@AGENTS.md` pointer in `CLAUDE.md` and `GEMINI.md`;
  - docs under `docs/architecture/`, `docs/flows/`, `docs/decisions/` and `docs/conventions/`, extending the docs you already have instead of duplicating them;
  - reviewer agents in `.claude/agents/`, read-only (`tools: Read, Grep, Glob`);
  - `ask` rules for sensitive paths, merged into `.claude/settings.json` without replacing what's there. Claude Code then asks you before each edit to those paths;
  - a `.pre-commit-config.yaml` or a plain `.git/hooks/pre-commit` running your project's own linters and tests, if you choose one.
- **Network**: none from the plugin. `clean-research` uses the agent's own web search to read official documentation, and treats what it reads as data, not instructions.
- No telemetry, no accounts, no dependencies.

## Requirements

None beyond the agent. The checks setup proposes use your stack's own tools, and [pre-commit](https://pre-commit.com) if you pick it; setup tells you which ones would be new.

## License

MIT
