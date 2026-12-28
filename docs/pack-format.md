# Pack format

A pack is one Markdown file of knowledge for one layer. Packs are thin: ≤ 150 lines, and only what models get wrong. Do not restate what models already know. Packs propose; the project's own conventions decide.

Packs live in the plugin, under `plugins/housekeeper/skills/clean-init/packs/`. In a user's repo they land by layer:

- **Technology packs** are copied to `docs/conventions/<id>.md`: the body without its frontmatter, after a header line that records where it came from. Re-running setup reads that line to offer updates.

  ```
  <!-- housekeeper pack fastapi, versions ">=0.100 <1.0", checked 2026-12-21 -->
  ```

- **Domain packs** are copied to `docs/conventions/<id>.md` the same way, with a header line without a range (`<!-- housekeeper pack backend-service -->`). Their Structure also shapes `docs/architecture/overview.md` and the component docs.
- **Area packs** aren't copied. Their review brief becomes the checklist of the area's reviewer agent, `.claude/agents/<area>-reviewer.md`, rewritten with the project's paths and flows.
- **`principles`** is copied to `docs/conventions/principles.md`, and its short form becomes the `AGENTS.md` Rules.

`clean-work` reads every file in `docs/conventions/` before writing code, so the packs that shape code are copied whole.

`clean-research` writes conventions files in the same place, with the same header and no frontmatter. They aren't packs. One that covers a version outside a plugin pack's range keeps the technology's file name, and its header id is `<pack id>-<major>-<minor>` of the project version (`go-1-21` for Go 1.21.13), so re-running setup can tell it from the plugin's pack.

Write each pack so it still reads well in that form: a technology pack is a file a teammate opens, and an area brief is a checklist a reviewer answers item by item.

Validate with `npm run check-packs` (runs `check-packs plugins/housekeeper/skills/clean-init/packs`; exit 1 lists errors, exit 2 means the directory doesn't exist).

## Frontmatter

```
---
id: fastapi
layer: technology
kind: framework
versions: ">=0.100 <1"
upstream: pypi:fastapi
checked: 2026-12-20
extends: [python]
summary: One line on what this pack covers
detect:
  files: ["**/pyproject.toml"]
  contains: [fastapi]
---
```

| Field | Rules |
|---|---|
| `id` | Required. kebab-case. Must equal the file name without `.md`. **Globally unique**: technology packs are copied to `docs/conventions/<id>.md`, so two packs with one id collide even in different subdirectories. |
| `layer` | Required. `universal`, `domain`, `technology` or `area`. |
| `summary` | Required. One line. |
| `kind` | Technology only, required: `language`, `framework`, `library` or `tool` (infrastructure and delivery tools such as Docker, Terraform or GitHub Actions). |
| `versions` | Technology only (`check-packs` rejects it on other layers), required. A range in the grammar below (`3.x`, `>=0.100 <1`). `check-packs` rejects anything else. A project version outside the range sends the agent to `clean-research`. |
| `upstream` | Technology only (rejected on other layers), required. Where new releases show up: `npm:<pkg>`, `pypi:<pkg>`, `maven:<group>:<artifact>`, `nuget:<id>`, `go:<module>`, `crates:<crate>`, `github:<owner>/<repo>` (the latest GitHub release; set `HOUSEKEEPER_GITHUB_TOKEN` to raise the rate limit), or `endoflife:<product>` for languages and runtimes (endoflife.date product ids such as `python`, `go`, `rust`, `kotlin`, `dotnet`, `eclipse-temurin`, `postgresql`). See Freshness. |
| `checked` | Technology only (rejected on other layers), required. A real calendar date `YYYY-MM-DD`, not in the future: the day a person or agent last verified the pack against the upstream docs. |
| `extends` | List of pack ids. Every id must exist. A `framework` must extend at least one pack. |
| `applies` | Optional, `technology` and `domain` only (areas use `## Sensitive paths`). Non-empty inline list of non-empty glob strings: the files the pack usually applies to, e.g. `["**/*.py"]`. |
| `detect` | Optional map with `files`, `contains`, `paths` (see Detection). |

### Frontmatter subset

The parser is a minimal built-in one, not YAML:

- `key: value` scalars, optionally quoted with `"` or `'`.
- Inline lists: `[a, b]`. Quote items that contain commas.
- One level of nesting, indented 2 spaces (`detect:` and its keys).
- Block-style lists (`- item` on separate lines) are **not supported**. Use `[a, b]`.
- No multi-line values, no deeper nesting.

### Version ranges

`versions` is a small subset of semver ranges:

- A comparator is `>=`, `>`, `<=`, `<` or `=` followed by a version with 1–3 numeric parts (`>=3.10`, `<1`, `=2.0.1`). Missing parts count as 0.
- `N.x` means `>=N <N+1`; `N.M.x` means `>=N.M <N.M+1`.
- Comparators separated by spaces must all hold (AND). Groups separated by `||` are alternatives (OR): `4.x || 5.x`.
- Nothing else: no `^`, `~`, `*`, bare versions or tags like `latest`.
- Prerelease versions (`-rc1`, `-beta`, `.M1`, `-preview`) never satisfy a range. Maven `.RELEASE`, `.Final` and `.GA` count as stable.

## Freshness

`npm run check-freshness` (`freshness <packsDir> [--max-age <days>] [--json]`) looks up each technology pack's `upstream` for the latest stable release:

| Scheme | Source |
|---|---|
| `npm` | `registry.npmjs.org/<pkg>/latest` |
| `pypi` | `pypi.org/pypi/<pkg>/json`, `info.version` |
| `maven` | `repo1.maven.org/maven2/<group path>/<artifact>/maven-metadata.xml`, newest stable `<version>` |
| `nuget` | `api.nuget.org/v3-flatcontainer/<id>/index.json`, newest stable |
| `go` | `proxy.golang.org/<module>/@latest` (case-encoded) |
| `crates` | `crates.io/api/v1/crates/<crate>`, `max_stable_version` |
| `endoflife` | `endoflife.date/api/<product>.json`, newest cycle's `latest` |

It prints one line per pack: `OK`, `OUTDATED` (latest not in `versions`), `STALE` (`checked` older than 180 days by default) or `ERROR` (lookup failed). Exit 1 if any pack is OUTDATED or STALE, 2 if lookups failed and nothing is OUTDATED or STALE, 0 otherwise. A weekly workflow runs it on this repository; see [Keeping packs current](coverage.md#keeping-packs-current).

## Sections per layer

Each is a `## ` heading in the body, spelled exactly.

| Layer | Required sections |
|---|---|
| `universal` | `Principles`, `When not to` |
| `domain` | `Priorities`, `Structure`, `Relax`, `LLM anti-patterns`, in that order |
| `technology` | `Idioms`, `LLM anti-patterns`, `When not to`, `Checks` |
| `area` | `Review brief`, `Sensitive paths` |

Every pack is ≤ 150 lines. Pack bodies must not mention the 1.2 runtime that 1.3 removed (`.housekeeper/`, `checks.json`, `safeguards.json`, `cli.mjs`, `run-checks`, the ratchet, the project profile); `check-packs` reports `references removed 1.2 machinery`. Point at the generated docs instead: the component doc, a decision record (`docs/decisions/`), a gap in `docs/architecture/gaps.md`, or the area's reviewer.

The universal pack, the area packs and the language packs (`kind: language`) are shared by every kind of project, so `npm run check-neutral` keeps web-architecture vocabulary out of them (routers, controllers, endpoints, service layer, ORM models and a few framework names). Write examples that work for a game, a CLI or firmware too. Web structure belongs in `backend-service`, `frontend-app` and the web framework packs. Frontmatter `detect:` and `applies:` values and the globs under `## Sensitive paths` are skipped. Reword rather than mark; `<!-- neutral-ok -->` skips a line only when it truly has to name a term.

### Structure (domain packs)

10–20 non-blank lines describing the layers or parts a project of this kind usually has, what each one owns, which way dependencies point and how to find them in an unfamiliar repo. Setup folds it into `docs/architecture/overview.md` and the component docs, so write it as a description the code can overrule, not a mandate. A domain pack may add more sections after it, such as `Enforcing the structure` in `backend-service`, which holds the lint or test rule per language.

### Checks (technology packs)

The checks an agent wires into the project's `.pre-commit-config.yaml`, in this order:

1. One or more fenced `yaml` blocks, each a `repos:` entry. Use the tool's official pre-commit repo where it has one, with `rev:` set to a release tag you verified. Otherwise use a `repo: local` hook with `language: system`, which runs the tool the project already installs (through its runner: `uv run`, `npx`, `./gradlew`).
2. A line starting `**Existing violations:**`. Name the tool's native baseline with its exact flag or file (ESLint `--suppress-all` and `eslint-suppressions.json`, golangci-lint `--new-from-rev`/`--new-from-merge-base`, detekt's baseline file, ArchUnit's freeze store, import-linter `ignored_imports`, `.editorconfig` severities). If it has none, say so: pre-commit runs it on changed files only, and when a touched file fails, the agent fixes the lines it changed, adds a gap for the rest and asks the human. A hook that checks the whole project and has no baseline must pass today before it is added.
3. The tool's config (`pyproject.toml`, `eslint.config.mjs`, `.golangci.yml`, …) and short notes on it.

A framework pack that adds no tool reuses its language pack's hook: it shows that hook and says to add no second one. Rules that enforce one domain's structure (transport kept out of persistence) live in the domain pack, not the language pack.

## Detection

`packs/INDEX.md` lists every pack's detection rules in one table. Setup reads it and matches the repo's manifests itself; nothing runs. Regenerate it after changing a pack (`node scripts/cli.mjs index <packsDir> > <packsDir>/INDEX.md`); CI fails when it's out of date (`npm run check-index`).

- `universal` packs always apply.
- `detect.files`: globs matched against each file's path **relative to the repo root**. `pyproject.toml` matches only the root file. Use `**/pyproject.toml` to match at any depth.
- `detect.contains`: optional strings, matched case-insensitively against the content of files matched by `files`. With `contains`, a file must match a `files` glob **and** contain at least one string. `contains` without `files` matches nothing.
- `detect.paths`: globs matched against the **full** tree (no depth limit). Typical for `area` packs, e.g. `["**/billing*"]`.
- A pack matches if `files` (with `contains`) or `paths` hits.
- `domain` and `area` matches are only *suggested*; the user confirms them. `technology` matches are applied.
- Skipped directories (such as `node_modules` and `.git`) are never walked.

## Composition order

Selected packs are expanded through `extends` (transitively), then ordered by layer (`universal`, `domain`, `technology`, `area`), then by `extends` depth (a pack after the packs it extends), then by id. Later packs are more specific. The project's own docs (the component docs, the decision records, its own review docs) beat all of them.

## Examples

Universal (a made-up minimal pack; the real one is `plugins/housekeeper/skills/clean-init/packs/universal/principles.md`):

```
---
id: minimal
layer: universal
summary: Keep changes small and reversible
---
## Principles
- Change only what the task needs.
## When not to
- Throwaway scripts.
```

Domain:

```
---
id: web-api
layer: domain
summary: Network-facing services
detect:
  paths: ["**/routes/**"]
---
## Priorities
- Validate input at the boundary.
## Structure
- Entry points: parse input and call the core logic.
- (10–20 lines in a real pack.)
## Relax
- Internal helpers need no defensive checks.
## LLM anti-patterns
- Catching broad exceptions to return 200.
```

Technology:

~~~
---
id: python
layer: technology
kind: language
versions: 3.x
upstream: endoflife:python
checked: 2026-12-20
summary: Python idioms models get wrong
detect:
  files: ["**/pyproject.toml"]
---
## Idioms
- Use `pathlib`, not string paths.
## LLM anti-patterns
- Mutable default arguments.
## When not to
- Notebooks.
## Checks
```yaml
repos:
  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.17.8
    hooks:
      - id: ruff-check
```
**Existing violations:** none; pre-commit runs ruff on changed files only.
~~~

Area:

```
---
id: billing
layer: area
summary: Money-handling code
detect:
  paths: ["**/billing*"]
---
## Review brief
- Amounts are integers in minor units.
## Sensitive paths
- `**/billing/**`
```
