---
id: gitlab-ci
layer: technology
kind: tool
versions: ">=17.0 <20"
upstream: endoflife:gitlab
checked: 2026-12-21
applies: [".gitlab-ci.yml", "**/.gitlab-ci.yml", "**/*.gitlab-ci.yml", "**/templates/**/*.yml", ".gitlab/ci/**"]
summary: GitLab CI/CD pipelines with rules instead of only/except, workflow rules, needs for a DAG, pinned components with typed inputs, protected environments, OIDC id_tokens and lockfile-keyed caches
detect:
  files: [".gitlab-ci.yml"]
---
## Idioms

The pack's `versions` track the GitLab instance (self-managed) or GitLab.com. Read the instance version before using newer keywords; CI/CD components and the catalog are generally available from 17.0.

- **`rules:`, not `only:`/`except:`.** `only`/`except` aren't being developed further and can't express `when`, `changes` with `compare_to`, or variables the same way. One style per pipeline.
- **`workflow: rules`** decides when a pipeline runs at all, and prevents duplicate branch plus merge request pipelines:
  ```yaml
  workflow:
    rules:
      - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      - if: $CI_COMMIT_BRANCH && $CI_OPEN_MERGE_REQUESTS
        when: never
      - if: $CI_COMMIT_BRANCH
  ```
- **`needs:` for a DAG** so jobs start when their inputs are ready, not when the whole previous stage finishes. Pass files with `artifacts:` plus `needs`, with `expire_in` set.
- **Reuse through components and includes,** not copy-paste:
  - CI/CD components with `include: - component: $CI_SERVER_FQDN/group/project/name@1.4.2`, pinned to a release or SHA (never `~latest` in production pipelines). Declare typed `spec: inputs:` (with `default`, `options`, `type`) in components the project publishes.
  - `include: local:` to split a large file; `extends:` and `!reference` for shared job fragments. YAML anchors only within one file.
- **Caches keyed on lock files:** `cache: { key: { files: [package-lock.json] }, paths: [.npm/] }`, with `policy: pull` on jobs that only read. Caches are best-effort; artifacts are for passing build output.
- **Deploys:** `environment: { name: production, deployment_tier: production }` with protected environments and approvals, `resource_group: production` so deploys don't overlap, and `rules` limiting the job to the default branch or tags.
- **Credentials:** masked *and* protected CI/CD variables (or the external secrets integration); cloud access through `id_tokens:` (OIDC) with the cloud role scoped to the project and branch. No keys in the YAML.
- **Bounded, cancellable jobs:** `interruptible: true` on CI jobs with auto-cancel of redundant pipelines, `timeout:` on long jobs, `retry: { max: 2, when: [runner_system_failure, stuck_or_timeout_failure] }` for infrastructure flakes only.
- **Pinned images:** `image: node:22.11-bookworm-slim`, not `node:latest`; tag plus digest for deploy tooling images.

## LLM anti-patterns

- `only: [main]`/`except: [tags]` in new jobs, or mixed with `rules:` in the same pipeline.
- No `workflow: rules`, so every push to a branch with an open MR runs two pipelines.
- Stage-by-stage pipelines where every job waits for the slowest job of the previous stage.
- The same job body copied per environment instead of `extends:` or a component with inputs; components included with `~latest`.
- `allow_failure: true` on tests or security scans to get a green pipeline.
- Tokens and passwords in `variables:` in the YAML; `echo $DEPLOY_TOKEN` for debugging; unprotected variables used by deploy jobs.
- `when: manual` deploy jobs without `resource_group` or protected environments.
- `cache:` used to pass build output between jobs.

## When not to

- **A one-job pipeline** for a small library doesn't need components, DAGs or environments.
- **Parent-child or multi-project pipelines** are worth it for monorepos with independent parts; for a single app they add indirection.
- **Shared templates owned by a platform team** are consumed as published; change them upstream, not by overriding half the jobs locally.

## Checks

GitLab validates pipeline configuration server-side, so there's no reliable offline linter for the full syntax (includes and components resolve against the instance). Where the team has `glab` authenticated, add `glab ci lint` as a manual-stage hook:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: local
    hooks:
      - id: gitlab-ci-lint
        name: glab ci lint
        entry: glab ci lint .gitlab-ci.yml
        language: system
        pass_filenames: false
        files: ^\.gitlab-ci\.yml$
        stages: [manual]   # run with: pre-commit run --hook-stage manual gitlab-ci-lint
```

**Existing violations:** none; GitLab checks the whole configuration, which must be valid today.

- `glab ci lint` calls the instance's CI Lint API, so it needs network access and a token. That's why it runs in the manual stage, not on every commit.
- Otherwise, rely on the merge request pipeline's own validation, and keep YAML well-formed with the project's YAML linter if it has one.
