# Testing

## Running tests

- All: `go test ./...`
- One test: `go test -run TestGetFields .`
- Tests for other OSes don't run on the host; CI runs the build on Linux, macOS and Windows (`.github/workflows/build.yml`).

## What to test where

| Kind | Path | Covers | Uses |
|---|---|---|---|
| unit | `mounts_linux_test.go` | mountinfo line parsing (`TestGetFields`) | plain strings |

- A new rule gets a unit test next to the code it lives in. Coverage is thin today: only mountinfo parsing is tested.
- A bug fix starts with a test that fails without the fix.
- Pure functions (`stringToSize`, `parseCommaSeparatedValues`, `findInKey`) are easy to test and have none yet.

## Fixtures and helpers

None. Pass literal `Mount` values and strings.

## What not to mock

- The tests read no real mount table; keep parsing functions pure so that real strings can be passed in.
- Mock only at the edge the project owns: the OS mount table and terminal detection.
