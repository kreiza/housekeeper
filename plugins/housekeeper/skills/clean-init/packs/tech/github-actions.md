---
id: github-actions
layer: technology
kind: tool
versions: ">=2.320 <3"
upstream: github:actions/runner
checked: 2026-12-21
applies: [".github/workflows/**", "**/action.yml", "**/action.yaml"]
summary: GitHub Actions workflows with least-privilege permissions, SHA-pinned actions, no script injection, OIDC instead of stored cloud keys, concurrency, reusable workflows and environments, with actionlint
detect:
  paths: [".github/workflows/*.yml", ".github/workflows/*.yaml", "**/action.yml", "**/action.yaml"]
---
## Idioms

The pack's `versions` track the hosted runner, which GitHub upgrades for you; the project has no version of its own to record. Action versions are pinned per workflow, below.

- **Least-privilege `GITHUB_TOKEN`.** A top-level `permissions: { contents: read }` (or `{}`), and each job asks for what it needs: `pull-requests: write` to comment, `id-token: write` for OIDC, `packages: write` to push images. Never `write-all`.
- **Pin actions by full commit SHA,** with the version in a comment: `uses: actions/checkout@<40-char sha> # v5.0.0`. Tags can be moved to point at other code; a SHA can't. Let Dependabot or Renovate update the SHAs. First-party `actions/*` at least by major tag if the project's rule allows it.
- **Untrusted input never goes into a script.** `${{ github.event.pull_request.title }}`, branch names, issue bodies and commit messages are attacker-controlled. Pass them through `env:` and quote them in the shell:
  ```yaml
  - run: echo "Title: $TITLE"
    env:
      TITLE: ${{ github.event.pull_request.title }}
  ```
- **`pull_request_target` and `workflow_run` run with secrets.** Never check out and execute the PR's code in them. Use `pull_request` for building and testing contributions.
- **`actions/checkout` with `persist-credentials: false`** unless a later step pushes; otherwise the token stays in `.git/config` for every later step.
- **Cloud access through OIDC** (`aws-actions/configure-aws-credentials`, `google-github-actions/auth`, `azure/login` with `id-token: write`), with the cloud role's trust policy scoped to the repo and branch or environment. No long-lived cloud keys in secrets.
- **Environments for deploys:** `environment: production` with required reviewers, branch restrictions and environment-scoped secrets. Deploy jobs depend (`needs:`) on test jobs.
- **`concurrency`** on deploys (`group: deploy-${{ github.ref }}`, `cancel-in-progress: false`) and on PR CI (`cancel-in-progress: true`).
- **Reuse:** reusable workflows (`on: workflow_call`) for whole pipelines shared across repos, composite actions for repeated step sequences. Not copy-pasted jobs.
- **Fast, bounded jobs:** `timeout-minutes` on every job, `setup-*` actions' built-in `cache:` input, `paths`/`paths-ignore` filters, a `matrix` for versions instead of copied jobs.
- **Step outputs** via `echo "name=value" >> "$GITHUB_OUTPUT"`; `set-output` and `save-state` commands are deprecated.
- **Runner images:** `ubuntu-latest` moves between releases. Pin `ubuntu-24.04` where builds must be reproducible.

## LLM anti-patterns

- No `permissions:` block (the repo default may be read-write) or `permissions: write-all`.
- `uses: some-org/some-action@main` or `@v1` for third-party actions.
- `run: echo "${{ github.event.issue.title }}"` and other direct interpolation of event data into shell.
- `pull_request_target` with `actions/checkout` of `github.event.pull_request.head.sha`, then `npm install`.
- `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` repository secrets where OIDC is available; secrets echoed for debugging.
- Hand-rolled `actions/cache` steps duplicating what `setup-node`/`setup-python` `cache:` already does.
- `continue-on-error: true` to hide a failing step; `if: always()` on deploy steps.
- The same 40-line job copied across five workflows.

## When not to

- **Private, single-maintainer repositories** may pin first-party and verified-publisher actions by tag if the project decides so; record it in a decision record (`docs/decisions/`).
- **Self-hosted runners** have their own image and caching story; `ubuntu-24.04` pinning and hosted-runner caches don't apply.
- **Workflow-dispatch maintenance scripts** don't need environments and concurrency groups unless they change production.

## Checks

actionlint, from its official pre-commit repo. It type-checks workflow syntax and `${{ }}` expressions, flags script injection and runs ShellCheck on `run:` steps:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/rhysd/actionlint
    rev: v1.7.12
    hooks:
      - id: actionlint   # builds actionlint; `actionlint-system` uses the binary on PATH
```

**Existing violations:** none; actionlint has no baseline, and pre-commit runs it on changed workflow files only. When a file you touched fails, fix the lines you changed, add a gap to `docs/architecture/gaps.md` for the rest, and ask the human how to proceed.

- Install ShellCheck alongside it, or the `run:` checks are skipped.
