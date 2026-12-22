# Coverage and freshness

## Coverage

45 packs ship today. Technologies with no pack, or with a version outside a pack's range, go through `clean-research`, which writes a conventions file for the project. Each technology pack's Checks section gives pre-commit entries for its tools and names the tool's own baseline for existing violations. Outdated tech packs are flagged by the weekly check described in [Keeping packs current](#keeping-packs-current).

Only technology packs are copied into a repo, as `docs/conventions/<tech>.md`. Domain packs are folded into the architecture docs, area packs into the reviewer agents, and `principles` into the `AGENTS.md` rules.

| Layer | Packs |
|---|---|
| Universal | `principles` |
| Domain | `backend-service`, `cli-tool`, `data-pipeline`, `frontend-app`, `game`, `infrastructure`, `library-sdk`, `systems-embedded` |
| Area | `auth`, `billing`, `deploy`, `migrations`, `personal-data` |

Technology packs, with the versions each covers:

| Pack | Versions |
|---|---|
| `python` | >=3.10 |
| `typescript` | >=5.0 <8 |
| `go` | >=1.22 |
| `java` | >=17 |
| `kotlin` | >=2.0 <3 |
| `rust` | >=1.85 |
| `csharp` | .NET >=8 <12 |
| `fastapi` | >=0.100 <1.0 |
| `django` | >=5.2 <7 |
| `flask` | >=3.0 <4 |
| `express` | >=4.17 <6 |
| `nestjs` | >=10.0 <13 |
| `spring-boot` | 3.x \|\| 4.x |
| `aspnet-core` | >=8 <12 |
| `go-http` | >=5 <6 |
| `react` | >=18.2 <20 |
| `nextjs` | >=15.0 <17 |
| `vue` | >=3.4 <4 |
| `sqlalchemy` | >=2.0 <3.0 |
| `pydantic` | >=2.0 <3.0 |
| `prisma` | >=6.0 <8 |
| `jpa-hibernate` | 6.x \|\| 7.x |
| `ef-core` | >=8 <12 |
| `postgresql` | >=13 |
| `docker` | Engine >=27 (Dockerfile and Compose) |
| `kubernetes` | >=1.33 <2.0 |
| `helm` | >=3.14 <5 (Helm 3 and 4) |
| `terraform` | >=1.6 <2.0 (and OpenTofu) |
| `github-actions` | hosted runner >=2.320 <3 |
| `gitlab-ci` | GitLab >=17.0 <20 |
| `ansible` | ansible-core >=2.16 <3 |

## Keeping packs current

Every technology pack records `upstream` (the registry or endoflife.date entry that tracks its releases) and `checked` (the date someone last verified it against the upstream docs). `npm run check-freshness` looks up the latest stable release of each and prints one line per pack:

- `OK`: the pack's `versions` covers the latest release and `checked` is under 180 days old.
- `OUTDATED`: the latest stable release is outside `versions`.
- `STALE`: `checked` is older than 180 days (`--max-age <days>` to change).
- `ERROR`: the registry lookup failed.

A weekly GitHub Action (`.github/workflows/pack-freshness.yml`) runs the same check and keeps one open issue labelled `pack-freshness` listing the OUTDATED and STALE packs, plus any packs whose registry lookup failed (ERROR) in the same run. When lookups fail but nothing is OUTDATED or STALE, or the check crashes, the run fails without opening an issue.

To refresh a pack:

1. Re-verify it against the official docs and release notes for the current stable release.
2. Update the content and `versions`. Don't just widen the range: check that the idioms still hold for the new release.
3. Bump `checked` to today, then run `npm run check-packs`, `npm run check-neutral`, `npm run check-index`, `npm test` and `npm run check-freshness`. CI runs all of them except freshness on every push.

Repos pick up a refreshed pack when setup is re-run. Each `docs/conventions/<tech>.md` starts with a header that records the pack, its range and its `checked` date:

```
<!-- housekeeper pack fastapi, versions ">=0.100 <1.0", checked 2026-12-21 -->
```

When the plugin's pack has a newer date or a different range, or the project's version has left the recorded range, setup shows the diff and offers the update.
