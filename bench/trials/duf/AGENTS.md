<!-- housekeeper:start -->
## housekeeper

This section is written by housekeeper's `clean-init`. Edit it freely between the markers, keep the markers, and keep it under 120 lines. The project's own docs and conventions beat housekeeper's defaults.

duf is a Go command-line tool that shows mounted filesystems and disk usage.

### Rules

- Search before adding: name the existing code you reuse, or say why there's none.
- Put code in the layer or module the component doc says, and depend only in the directions it allows.
- Build for the current task: no options, hooks or abstractions for callers that don't exist yet.
- Keep one rule in one place, but don't merge code that only looks alike.
- Follow the project's existing patterns over textbook ones; raise a disagreement as a gap.
- Don't fix unrelated debt; add it to `docs/architecture/gaps.md`.
- Results go to stdout, errors to stderr, and `os.Exit` is called only from `main()`. `--json` output and exit codes are a contract.
- Run the checks before saying a change is done.
- Update the docs in the same change when structure, shared code or flows change.
- Comments say why, not what. No commented-out code.

### Map

- `docs/architecture/overview.md`: what duf is, its data flow, and "Where things live".
- `docs/architecture/duf.md`: layers, allowed dependencies and conventions of the binary.
- `docs/architecture/testing.md`: how to run tests and what exists.
- `docs/architecture/gaps.md`: known debt. Add to it; don't fix out of scope.
- `docs/conventions/go.md`: Go idioms and anti-patterns.
- `.claude/agents/architecture-reviewer.md`: reviews plans and diffs against the component doc, gaps and decisions.
- `README.md`: user-facing flags and install notes.

### Stack

- `go 1.23.0`: `docs/conventions/go.md`
- `spf13/pflag`, `jedib0t/go-pretty`, `muesli/termenv`, `muesli/mango`: no conventions file.

### Sensitive areas

None. duf reads local mount information only and has no secrets, users or money.

### Checks

- `golangci-lint run` (config: `.golangci.yml`)
- `go vet ./...`
- `go test ./...`
- These are not wired to commits or CI by housekeeper; CI already runs lint and tests (`.github/workflows/`).

### Skills

- Planning, writing or changing code: load `clean-work`.
- Reviewing or cleaning up existing code: load `clean-audit`.
- A technology or version with no conventions file: load `clean-research`.
- The stack or structure changed, or setup needs re-running: load `clean-init`.
<!-- housekeeper:end -->
