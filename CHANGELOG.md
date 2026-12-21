# Changelog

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
