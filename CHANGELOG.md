# Changelog

## 1.3.0 (2026-12-27)

**Docs first, Markdown only.** The plugin is now skills, packs and templates, all Markdown. It ships no hooks and no scripts, and needs no Node. What it writes into a repo is documentation a team would keep anyway.

**Benchmark:** 21 of 30 blind pairs won against plain Claude on 5 repos (1.2: 22), at about 2.6× the cost per task. Reuse wins rose from 8 to 13 after the `AGENTS.md` Reuse map was added. Known: agents often skip the conventions files, and the gin comment-edit task still copies a zero-id lookup bug; both are for 1.3.1.

- **Setup writes plain docs.** `docs/architecture/` (an overview with "Where things live", one doc per component, `security.md`, `testing.md`, `gaps.md`), flow docs for the sensitive paths, decision records for deliberate choices that look wrong, and `docs/conventions/<tech>.md` for the stack. `AGENTS.md` becomes a short index of them. Setup proposes create, extend or link for each file, so existing architecture docs and ADRs are extended, never duplicated.
- **Pack layers land where they're used.** Technology packs, domain packs and `principles` are copied to `docs/conventions/`, with a header line recording the pack (and, for technologies, its range and `checked` date); re-running setup uses it to offer updates. `clean-work` reads every conventions file before writing code. `AGENTS.md` gains a Reuse map: up to 15 shared helpers, lookups and checks new work tends to re-invent, and `clean-work` extracts a sibling's inline block into one helper rather than copying it. Area packs fold into the reviewers. Setup warns when `.gitignore` hides the files it wrote. Each domain pack gains a `## Structure` section, so a game, a CLI or firmware gets its own vocabulary for layers.
- **Safeguards are reviewer agents plus Claude Code ask rules.** Each sensitive area gets a read-only `.claude/agents/<area>-reviewer.md`, and there's an `architecture-reviewer`. Sensitive paths become `Edit(/<pattern>)` ask rules merged into `.claude/settings.json`, so Claude Code itself prompts before each edit. Approval is per edit, or per session with "don't ask again", instead of once per plan. A sensitive function in a mixed file is named on its area's line in `AGENTS.md` instead: a change to it, or a new check of the same kind, gets the reviewer but no edit prompt.
- **Checks run through pre-commit** or a plain git hook. Existing violations use each tool's own baseline, or pre-commit's changed-files-only default, with old violations recorded as gaps. housekeeper's own ratchet is gone.
- **Gaps.** Agents record debt they notice outside a task in `gaps.md` instead of fixing it there. `clean-work` deletes an entry when a change fixes it, and `clean-audit` writes its findings there, after checking the decision records.
- **Five skills.** `using-housekeeper` is removed; `clean-init` triggers on "set up housekeeper", and the `AGENTS.md` Skills section says which skill to load when.
- **Neutral wording.** The shared skills, templates, universal, area and language packs no longer lean on web vocabulary. A maintainer lint (`npm run check-neutral`) keeps it that way in CI.
- Maintainer tooling (pack and skill checks, the pack index, freshness, the neutral lint) lives in repo-root `scripts/` and isn't installed with the plugin.

### Migrating from 1.x

1.3 has no hooks, so there's no session-start notice. Instead:

1. Update the plugin (`/plugin marketplace update housekeeper`, then `/plugin update housekeeper@housekeeper`, then restart Claude Code; or `npx skills update`).
2. In each repo, say *"set up housekeeper"*. Starting any task works too: `clean-work` sees `.housekeeper/` and offers to migrate before it plans or edits.
3. Review the proposal. It maps `profile.md` to the overview, component docs and `AGENTS.md` Stack; `safeguards.json` to ask rules and reviewers, keeping your own review docs where they are; `checks.json` to pre-commit hooks, with baselines moved to the tools' own where possible; and the packs to `docs/conventions/` by layer.
4. Approve. Nothing is deleted before you do, and `.housekeeper/` is removed only after the new files are written. The old hook entry in your pre-commit config and the old `AGENTS.md` section are replaced.
5. Run `pre-commit install` once if you chose the pre-commit framework, and correct the flow docs, since reviewers rely on them.

If you decline, the old sensitive areas aren't guarded until you migrate: 1.3 doesn't read `.housekeeper/`.

## 1.2.2 (2026-12-21)

- The plugin folder has its own README, covering what housekeeper runs, reads and sends, as Anthropic's plugin directory requires.
- The freshness check reads its optional GitHub token from `HOUSEKEEPER_GITHUB_TOKEN` instead of `GITHUB_TOKEN`, so it never picks up a token you set for something else.

## 1.2.1 (2026-12-21)

- **Clear warning without Node.** Hooks now run through a small shell wrapper. If Node isn't installed, session start in a housekeeper repo tells you (and the agent) that safeguards and checks are off until Node 18+ is installed, instead of failing with a hook error. Tool calls still go through; outside housekeeper repos nothing is shown.

## 1.2.0 (2026-12-21)

- **DevOps packs.** A new `infrastructure` domain pack (modules versus environments, idempotent runs, plan before apply, least privilege, no hand-made drift) and seven tool packs: Docker and Compose, Kubernetes, Helm (3 and 4), Terraform and OpenTofu, GitHub Actions, GitLab CI and Ansible (including the ansible-core 2.19 templating rules). Each has idioms, LLM anti-patterns, when-not-to rules and checks: hadolint, kubeconform, `helm lint`, `terraform fmt` and tflint, actionlint, `glab ci lint`, and ansible-lint.
- **Pack format:** a fourth technology kind, `tool`, and a `github:<owner>/<repo>` upstream that tracks a project's latest GitHub release. The weekly freshness workflow passes its token for these lookups.
- Moved to a SHA-1 repository, so `/plugin update` works. If an update fails with "GitHub didn't say whether this is still the same repository", run `/plugin marketplace remove housekeeper`, then add it and install again; updates work after that.

## 1.1.0 (2026-12-21)

- **The profile keeps itself current.** `clean-work` has a new step, "Update the profile", before Done. The agent compares its diff with `.housekeeper/profile.md` and updates the reuse map, the layers and the project versions in the packs table, in the same change. It reports new sensitive code no area covers, or a dependency that moved outside a pack's range, instead of editing protected files. Its final report ends with `Profile: …`.
- The `AGENTS.md` section tells other agents to do the same. Existing repos get that line the next time setup is re-run.

## 1.0.2 (2026-12-21)

- The plugin now lives in `plugins/housekeeper/`, and only that folder is installed: about 0.5 MB instead of 6 MB. The benchmark, tests and docs stay in the repo and are no longer copied into every install. Nothing changes for users; `/plugin update` picks it up as usual.

## 1.0.1 (2026-12-21)

- `npm test` runs on Node 22 and newer. Those versions treated the `tests/` directory argument as a single file, so no tests ran and the command failed; the script now passes the test files explicitly.
- CI runs the tests and the pack and skill checks on Node 18, 22 and 24 for every push and pull request.
- README rewritten, with the benchmark chart and a real before/after.

## 1.0.0 (2026-12-20)

First release, under the name **housekeeper** (previously developed as clean-claude).

- **Skills:** `clean-init` (set up a repo), `clean-work` (plan and write code that fits the project), `clean-audit` (find bad code and plan fixes), `clean-safeguard` (AI review plus human approval for sensitive areas), `clean-research` (write a pack for a missing or out-of-range technology), `using-housekeeper` (routing).
- **Packs:** 37 packs across universal principles, domains, technologies and business areas, each with version ranges and a freshness check (`npm run check-freshness`).
- **Checks:** project checks with ratchet baselines, so existing debt doesn't block work but new debt does. Optional pre-commit hook instead of forced CI.
- **Safeguards:** a hook protects `.housekeeper/` config and sensitive areas; changes there need an approved plan. Projects can register their own review docs (e.g. `docs/billing.md`) as area briefs.
- **Updates:** at session start, the agent says when a repo's `.housekeeper/bin/` scripts differ from the installed plugin.
- **Benchmark:** blind with/without A/B benchmark on 5 public repos in `bench/`.
