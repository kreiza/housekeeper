---
id: docker
layer: technology
kind: tool
versions: ">=27"
upstream: endoflife:docker-engine
checked: 2026-12-21
applies: ["**/Dockerfile", "**/Dockerfile.*", "**/*.Dockerfile", "**/.dockerignore", "**/compose.yaml", "**/compose.yml", "**/docker-compose.yml", "**/docker-compose.yaml", "**/compose.*.yaml"]
summary: Multi-stage, cache-friendly, non-root Dockerfiles with BuildKit secrets and pinned bases, and Compose files without the obsolete version key, with hadolint (SARIF) and compose config
detect:
  files: ["**/Dockerfile", "**/Dockerfile.*", "**/*.Dockerfile", "**/compose.yaml", "**/compose.yml", "**/docker-compose.yml", "**/docker-compose.yaml"]
---
## Idioms

**Dockerfile**

- **Start with `# syntax=docker/dockerfile:1`.** It pins the frontend to the stable 1.x line and enables `RUN --mount`, heredocs and `COPY --link`. BuildKit is the default builder on every supported Engine.
- **Multi-stage builds.** Build tools, compilers and dev dependencies live in a `build` stage. The final stage copies only the artefact (`COPY --from=build /app/dist ./dist`) onto a small runtime base (`-slim`, distroless, or `scratch` for static binaries). Name stages (`AS build`) and target them in CI (`--target test`).
- **Pin the base image.** A specific tag (`python:3.12-slim-bookworm`, not `python:3` or `latest`), plus a digest (`@sha256:…`) where builds must be reproducible. Renovate or Dependabot updates both.
- **Order layers for the cache.** Copy the dependency manifests first, install, *then* copy the source, so a code change doesn't reinstall dependencies:
  ```dockerfile
  COPY pyproject.toml uv.lock ./
  RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-install-project
  COPY . .
  ```
  Use `RUN --mount=type=cache` for package-manager caches instead of deleting them in the same layer.
- **Secrets never enter a layer.** Build-time secrets use `RUN --mount=type=secret,id=npmrc,target=/root/.npmrc` and `docker build --secret id=npmrc,src=…`. `ARG` and `ENV` values are stored in the image history; `COPY`ing a `.npmrc` and deleting it later still leaves it in a lower layer.
- **Run as a non-root user.** Create one (or use the base image's, such as `node`, `nonroot`) and switch with `USER` before `CMD`. Use `COPY --chown=app:app` instead of a recursive `chown` layer.
- **Exec form for `CMD` and `ENTRYPOINT`:** `CMD ["gunicorn", "app:app"]`. Shell form wraps the process in `/bin/sh -c`, which doesn't forward `SIGTERM`, so containers get killed after the grace period instead of shutting down cleanly.
- **One concern per container.** No process supervisors running the app plus a cron plus nginx. Separate containers, or sidecars in the orchestrator.
- **Keep the context small.** A `.dockerignore` with `.git`, `node_modules`, build output, local env files and secrets. Without it, `COPY . .` ships them into the image and busts the cache on every change.
- **apt in one layer:** `apt-get update && apt-get install -y --no-install-recommends <pkgs> && rm -rf /var/lib/apt/lists/*`. A separate `apt-get update` layer gets cached and installs stale indexes.
- **OCI labels** for provenance: `org.opencontainers.image.source`, `.revision`, `.version`, set from build args in CI.

**Compose**

- **No top-level `version:` key.** It's obsolete in the Compose Specification and only produces a warning. The file is `compose.yaml`; the command is `docker compose`, not the retired `docker-compose` binary.
- **Readiness, not start order:** `depends_on: { db: { condition: service_healthy } }` with a `healthcheck` on `db`. Plain `depends_on` only orders container starts.
- **Configuration from the environment:** `${VAR:?message}` for required values, `env_file` for local defaults, a committed `.env.example` and an ignored `.env`. Secrets through `secrets:` files, not literal `environment:` values.
- **Split by purpose:** `include:` for shared stacks, `profiles:` for optional services (debug tools, workers), `compose.override.yaml` for local-only tweaks. `develop.watch` for live sync in development instead of bind-mounting everything.
- Compose v5 delegates builds to BuildKit through Bake, the same builder `docker build` uses, so `build:` options behave like `docker buildx bake`.

## LLM anti-patterns

- `FROM node:latest`, `FROM ubuntu` plus installing the runtime by hand, or a full SDK image as the runtime stage.
- `COPY . .` before installing dependencies, so every code change reinstalls them.
- `ARG NPM_TOKEN` / `ENV AWS_SECRET_ACCESS_KEY=…` for build secrets; `.env` files copied into the image.
- No `USER`, so the app runs as root. `chmod -R 777` to fix a permission error.
- Shell-form `CMD npm start` behind `npm`, which swallows signals; `ENTRYPOINT ["sh", "-c", "…"]` for no reason.
- `RUN apt-get update` in its own layer, `apt-get upgrade` in the image, no `--no-install-recommends`.
- `version: "3.8"` at the top of a new Compose file; `docker-compose` (v1) in scripts; `depends_on` used as a readiness check, papered over with `sleep 10`.
- `restart: always` and `privileged: true` added to make a local problem go away.

## When not to

- **Local-only Compose** for development may bind-mount source, run as root and skip digests. Don't apply production hardening to a laptop stack, but keep secrets out of git.
- **Images built by a tool** (Jib, ko, Cloud Native Buildpacks, `nix`) don't need a hand-written Dockerfile. Follow the tool's configuration.
- **Distroless or `scratch`** runtimes have no shell; don't add one back for a `HEALTHCHECK` when the orchestrator has its own probes.

## Checks

hadolint, from its official pre-commit repo. It lints Dockerfiles, and runs ShellCheck on `RUN` lines. Compose validation is a `repo: local` hook:

```yaml
# .pre-commit-config.yaml
repos:
  - repo: https://github.com/hadolint/hadolint
    rev: v2.17.0
    hooks:
      - id: hadolint-docker   # or `hadolint`, which uses the binary on PATH
  - repo: local
    hooks:
      - id: compose-config
        name: docker compose config
        entry: docker compose -f compose.yaml config --quiet
        language: system
        pass_filenames: false
        files: '(^|/)(docker-)?compose[^/]*\.ya?ml$'
```

**Existing violations:** none; hadolint has no baseline, and pre-commit runs it on changed Dockerfiles only. When a file you touched fails, fix the lines you changed, add a gap to `docs/architecture/gaps.md` for the rest, and ask the human how to proceed. `compose config` has none: it must pass today.

- Project-wide ignores and trusted registries go in `.hadolint.yaml` (`ignored: [DL3008]`, `trustedRegistries: [...]`), each with a comment saying why.
- Use the same hadolint version in CI as in `rev` (v2.17 or later).
- `compose config` fails on schema errors and undefined required variables. It needs Docker on the machine; leave the hook out where some contributors have no Docker.
