# Flow: <name>

<!-- One file per critical flow in a sensitive area, 1–3 in all. Examples: an order lifecycle, a login session, a firmware update, a save-game migration. Draft from the code, then ask the human to correct it: reviewers rely on this file. Delete these hints. -->

<One or two sentences: what the flow does, where it starts and where it ends.>

Code: `<paths>`. Area: `<area>`. Reviewer: `<area>-reviewer`.

## States and transitions

<!-- Every state, and every allowed transition with what triggers it. Anything not listed is not allowed. -->

| From | To | Triggered by | Where |
|---|---|---|---|
| `<state>` | `<state>` | `<event, call, timer>` | `<path>` |

Terminal states: `<states>`.

## Invariants

<!-- What must always hold. Each is something a reviewer can check in a diff. -->

- <e.g. "an invoice is never edited after it's issued", "a device boots the old image until the new one is verified", "a save file is never overwritten before the migrated copy is written">

## Idempotency and retries

- Steps that can run twice: `<step>`. Repeat runs are safe because `<key, check, unique constraint>`.
- Retried by: `<who: a queue, the user, a provider, a watchdog>`, `<how often, for how long>`.
- On failure halfway: `<what state is left, and how it recovers>`.

## Money and time rules

<!-- Delete what doesn't apply. -->

- Amounts: `<type, currency handling, rounding rule and where it happens>`.
- Time: `<time zone, clock source, deadlines and timeouts>`.

## External systems

- `<system>`: `<what we send, what we receive, how a reply is verified>`.
