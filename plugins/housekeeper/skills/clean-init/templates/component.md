# <Component>

<!-- One file per major component. Start from the domain pack's Structure section as vocabulary, then describe what the code actually does: the code wins when they disagree. Delete these hints. -->

<One or two sentences: what this component is responsible for, and what it is not.>

## Layers

<!-- One row per layer or module: path, what lives there, what it may depend on. Use the project's own names. The first table shows typical layers from three domain packs; delete it once yours is filled. -->

| backend-service | game | cli-tool |
|---|---|---|
| transport (routers, controllers, consumers) | scenes and engine objects | entry and argument parsing | <!-- neutral-ok -->
| application and domain | systems | commands |
| persistence and integrations | data and resources | core logic |
| jobs | input, UI, tools | I/O, output, config |

| Layer | Path | What lives there | May depend on |
|---|---|---|---|
| `<layer>` | `<path>/` | `<one line>` | `<layers>` |

Never:
- `<layer>` imports `<layer>`. <!-- the one or two directions that must not happen -->

<!-- If the domain pack has lint rules for these boundaries (Enforcing the structure), record the rule and its config file here, and wire it into pre-commit. -->
Enforced by: `<tool and rule, config path>`, run on commit. <!-- delete if nothing enforces it -->

## Conventions

<!-- Rules specific to this component that a newcomer would get wrong. 3–10 lines. Examples: "amounts are integer minor units", "systems never hold references to scenes", "commands return exit codes, core raises errors". -->

- <convention>

## Idioms

<!-- The idioms this component relies on most, each linking into docs/conventions/. At most 8 lines. -->

- <idiom>: see [docs/conventions/<tech>.md](../conventions/<tech>.md#<section>)
