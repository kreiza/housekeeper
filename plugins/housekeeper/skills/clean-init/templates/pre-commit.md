# Pre-commit: the approved checks on every commit

Write one of the two below, whichever the human picks. Include only the checks they approved. Each technology pack's Checks section gives the hook entries and commands to use.

## With the pre-commit framework: `.pre-commit-config.yaml`

If the file exists, add the missing hooks to it and keep everything else. Otherwise write:

```yaml
# Checks approved during housekeeper setup. Run by hand on changed files: pre-commit run --files <files>; all files for audits: pre-commit run --all-files
repos:
  # Linters and type checkers: use each tool's own pre-commit repo where it has one.
  - repo: <tool's pre-commit repo URL>
    rev: <latest release tag, checked during setup>
    hooks:
      - id: <hook id>
        args: [<args from the technology pack, if any>]

  # Checks with no pre-commit repo, and tests if the human wants them on commit.
  - repo: local
    hooks:
      - id: <check name>
        name: <check name>
        entry: <command>
        language: system
        pass_filenames: false
        # files: ^<path>/   # limit to the paths the check covers
```

- Pin `rev` to a release tag, not a branch.
- Tests run as a `local` hook with `pass_filenames: false`, so they run once per commit, not once per file.
- After writing it, tell the human to run `pre-commit install` once, then `pre-commit run --all-files` to see the current state.

## Without the framework: `.git/hooks/pre-commit`

Check for an existing hook first:
- Run `git config core.hooksPath`. If it is set (husky, lefthook, a custom folder), git never runs `.git/hooks/pre-commit`. Add the checks to the hook in that path, or to the tool's own config, instead.
- If `.git/hooks/pre-commit` exists (a pre-commit shim, lefthook, a hand-written script), show it to the human and add the `run` function and lines to it, before any final `exec` or `exit`. Never replace it.

Otherwise write the script below. It is a plain file in the user's repo. It isn't versioned by git, so also note the commands in the `AGENTS.md` Checks section. Make it executable (`chmod +x .git/hooks/pre-commit`).

```sh
#!/bin/sh
# Checks approved during housekeeper setup. Runs each one and stops at the first failure.
# Skip once with `git commit --no-verify` only when the human says so.

run() {
  echo "pre-commit: $*"
  "$@" || {
    echo "pre-commit: failed: $*" >&2
    exit 1
  }
}

run <linter command>
run <type checker command>
run <test command>

exit 0
```

- One `run` line per approved check, with the command split into words as you would type it. For a command that needs a pipe or `&&`, use `run sh -c '<command>'`.
- Order them fastest first, so a lint error stops the commit before the tests start.

**A check that runs on changed files only** (it has existing violations and no native baseline) gets the staged files instead of the whole repo. Use this form for it, with the file pattern the check covers, in place of its `run` line:

```sh
files=$(git diff --cached --name-only --diff-filter=ACMR -- '<pattern, e.g. *.py>')
[ -z "$files" ] || run <linter command> $files
```

- It lints the working-tree copies of the staged files, so unstaged edits to them are linted too.
- `$files` is unquoted on purpose: the shell splits it into one argument per file. That breaks on file names with spaces; if the repo has them, run the check through the pre-commit framework instead.
- Checks that are clean today, type checkers that need the whole project, and tests keep the plain `run` line.
