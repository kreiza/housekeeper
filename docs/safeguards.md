# Safeguards and approval

Sensitive areas are the code where one bad edit costs money, data or trust: billing in a web service, auth, migrations, deploy config, personal data, a firmware update path, save-game migration in a game, or an area of your own. Setup proposes them, and you approve each one. Each area gets three things:

- a line under "Sensitive areas" in `AGENTS.md`: its paths, its reviewer and its flow doc;
- a **reviewer agent**, `.claude/agents/<area>-reviewer.md`;
- **ask rules** in `.claude/settings.json`, one `Edit(/<pattern>)` per path.

There's also `.claude/agents/architecture-reviewer.md`, which checks a plan or diff against the component docs, "Where things live", `gaps.md` and the decision records.

## Reviewers

A reviewer is a read-only subagent (`tools: Read, Grep, Glob`). Its file has:

- **Read first:** the area's flow docs, `docs/architecture/security.md`, `docs/decisions/`, and your own review docs.
- **Checklist:** the area pack's review brief, rewritten with your paths, flows and names.
- **Output:** findings marked `blocking` or `non-blocking`, each with `path:line`, and a last line that is exactly `Verdict: OK`, `Verdict: OK with notes` or `Verdict: BLOCK`.

Your own review docs win. If you have `docs/billing.md`, `SECURITY.md` or a review checklist in `CONTRIBUTING.md`, setup links it from the reviewer's "Read first", and the reviewer drops pack items your doc contradicts. A doc with no matching pack becomes a custom area named after it.

The reviewers are plain files you own. Edit the checklists when your flows change; re-running setup never rewrites a section you wrote.

## How approval works

1. The agent plans a change. If any file in the plan matches an area's paths, `clean-safeguard` takes over before any edit. A change that adds or alters a function the area's line in `AGENTS.md` names (a sensitive function in a mixed file), or adds another check of the same kind, gets the reviewer too, without the approval step or edit prompts. A change that merely sounds like billing isn't in the billing area.
2. It runs the area's reviewer on the plan, or on the proposed diff for a small change, and shows you the findings and the verdict line as they are.
3. `BLOCK` means no edits in the area. The agent fixes the plan and runs the reviewer again. Only you can override a `BLOCK`, by saying so in chat.
4. You approve the plan. With superpowers, the approved plan already carries the reviewer's verdict, so there's no second stop.
5. In Claude Code, each edit to a sensitive path then prompts you, because of the ask rules. "Yes, and don't ask again" lets that kind of edit through until the session ends.
6. If the final diff departs from the reviewed plan (other files, another approach), the reviewer runs again on the diff before the change counts as done.

## Ask rules

Setup merges rules like these into `.claude/settings.json`, keeping every existing key and rule:

```json
{"permissions": {"ask": ["Edit(/src/billing/**)", "Edit(/firmware/update/**)", "Edit(/Assets/Scripts/Save/**)"]}}
```

- One `Edit(...)` rule covers Claude Code's Edit, Write and NotebookEdit tools.
- Patterns use gitignore syntax, anchored to the repo root with a leading `/`.
- Ask beats allow: a broad `Edit` allow doesn't skip the prompt.
- Setup can also add `deny` rules for secret files it finds, such as `.env` files, approved path by path.

The agent never edits `.claude/settings.json` to loosen a rule, and never edits a reviewer to get a better verdict. If a rule is wrong, it tells you.

## Where checks run

The checks you approve run through the [pre-commit](https://pre-commit.com) framework (`.pre-commit-config.yaml`), a plain `.git/hooks/pre-commit`, a CI step you add yourself, or not at all, in which case the commands are listed in `AGENTS.md`. Setup recommends pre-commit when the repo already uses it, and a plain git hook otherwise. A plain hook isn't committed, so each clone installs it again.

Existing violations don't block day one. Each tool uses its own baseline where it has one (ESLint bulk suppressions, golangci-lint `--new-from-merge-base`, detekt baselines…); otherwise pre-commit checks changed files only, and the old violations are recorded in `gaps.md`.

## Limits

- Ask rules cover Claude Code's edit tools only. Bash can still write these paths, through a redirect, a script or a copy. The reviewer and your approval of the plan are the backstop, and the agent is told never to write a declined file another way.
- In `dontAsk` mode and headless `claude -p` runs, nobody answers the prompt, so the edit is refused.
- MCP filesystem tools aren't covered by `Edit(...)` rules.
- Agents other than Claude Code ignore `.claude/settings.json`. They get the `AGENTS.md` rules, the reviewer files as checklists, and the checks. Their approval step is an instruction, not enforced.
- Planned: CI-side safeguards for non-Claude agents, such as flagging PRs that touch sensitive areas or generating CODEOWNERS.
