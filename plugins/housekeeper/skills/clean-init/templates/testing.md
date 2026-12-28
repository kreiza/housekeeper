# Testing

<!-- Draft from the test tree and the test config, then ask the human to correct it. If the repo already documents testing, extend or link that instead. Delete these hints. -->

## Running tests

- All: `<command>`
- One file or test: `<command>`
- Slow or external tests: `<command, and what they need: a database, a device, an emulator, network>`

## What to test where

<!-- One row per kind of test that exists. -->

| Kind | Path | Covers | Uses |
|---|---|---|---|
| `<unit>` | `<path>` | `<core logic, rules>` | `<plain values, fakes>` |
| `<integration>` | `<path>` | `<storage, I/O, external systems>` | `<real dependency, container, fixture files>` |

- A new rule gets a unit test next to the code it lives in.
- A bug fix starts with a test that fails without the fix.

## Fixtures and helpers

<!-- Shared fixtures, factories, builders and fake clients. Reuse these before writing new ones. -->

- `<fixture or helper>` (`<path>`): <what it sets up>

## What not to mock

<!-- The things tests use for real, because mocks of them hid bugs before. -->

- <e.g. the project's own database, the file system in a temp dir, the game's data files>
- Mock only at the edge the project owns: `<third-party APIs, hardware, clock, randomness>`.
