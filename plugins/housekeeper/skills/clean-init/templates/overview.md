# <Project>: architecture overview

<!-- Written by housekeeper's clean-init from the code and the domain pack. Draft it, then ask the human to correct it. Delete these hints. If the repo already has an architecture doc, extend or link it instead of writing this file. -->

<One to three sentences: what the system does, for whom, and how it runs (a service, a game, a CLI, firmware, a library).>

## Components

<!-- One line per major component: what it is, where it lives, its doc. Small repos may have one component. -->

| Component | Path | What it does | Doc |
|---|---|---|---|
| `<component>` | `<path>/` | `<one line>` | [<component>.md](<component>.md) |

How they depend on each other:
- `<component A>` calls `<component B>` through `<interface: API, library call, message, file, shared memory>`.
- `<component B>` never depends on `<component A>`.

## Main data flow

<!-- The path one typical piece of work takes through the system, in 3–6 steps: a request, a frame, a command run, a sensor reading, a batch. -->

1. `<input arrives at>` (`<path>`)
2. `<is processed by>` (`<path>`)
3. `<result is stored or sent to>` (`<path>`)

Critical flows have their own docs in `docs/flows/`.

## Where things live

<!-- The shared code an agent should reuse instead of rewriting: modules, helpers, base classes, models, types, test fixtures. Search the code for what is imported most. 5–25 rows. -->

| What | Path | Use it for |
|---|---|---|
| `<symbol or module>` | `<path>` | `<when to reuse it>` |

## Terms

<!-- Optional. Only for domain terms that are easy to mix up (invoice, charge, payment; tick, frame, step). Delete the section if there are none. -->

- **<term>:** <what it means here, and what it is not>.
