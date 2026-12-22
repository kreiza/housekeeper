# Gaps

Known debt and planned changes. One entry per gap.

- Add a gap when you notice debt outside the task's scope. Don't fix it in that change.
- Delete the entry in the change that fixes it.
- Before proposing a fix, check `docs/decisions/`: a deliberate choice is not a gap.
- Ids are never reused. A new gap takes the id on the `Next id` line, and that line goes up by one in the same change.

Next id: G3

### G1: Validation errors printed to stdout

- **Where:** `main.go:276`, `main.go:281`, `main.go:294`
- **What's wrong:** `fmt.Println(err)` sends errors to stdout, which corrupts piped output. Every other error in `main()` goes to stderr.
- **Suggested change:** use `fmt.Fprintln(os.Stderr, err)`. New code follows this.
- **Area or risk:** low risk
- **Found:** 2026-12-22, setup

### G2: `--json` render failure exits 0

- **Where:** `main.go:215-217`
- **What's wrong:** if `renderJSON` fails, the error goes to stderr and `main` returns with exit code 0, so scripts think it worked.
- **Suggested change:** `os.Exit(1)` after printing the error, as the other failures in `main()` do.
- **Area or risk:** low risk
- **Found:** 2026-12-22, setup
