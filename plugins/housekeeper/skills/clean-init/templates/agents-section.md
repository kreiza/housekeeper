<!-- housekeeper:start -->
## housekeeper

This section is written by housekeeper's `clean-init`. Edit it freely between the markers, keep the markers, and keep it under 120 lines. The project's own docs and conventions beat housekeeper's defaults.

<!-- Fill each section from the approved setup proposal, then delete these hints. Keep the line budgets. -->

### Rules

At most 10: replace, don't append.

- Search before adding: name the existing code you reuse, or say why there's none.
- Put code in the layer or module the component doc says, and depend only in the directions it allows.
- Build for the current task: no options, hooks or abstractions for callers that don't exist yet.
- Keep one rule in one place, but don't merge code that only looks alike.
- Follow the project's existing patterns for naming, layout, error shape and libraries over textbook ones; raise a disagreement as a gap. A check missing from the code you model on is a bug, not a pattern. Debt listed in `docs/architecture/gaps.md` is not a pattern to follow.
- Don't fix unrelated debt; add it to `docs/architecture/gaps.md`.
- Before editing a sensitive area, run its reviewer on the plan.
- Run the checks before saying a change is done.
- Update the docs in the same change when structure, shared code or flows change.
- Comments say why, not what. No commented-out code.

### Map

<!-- One line per doc and reviewer that exists, with what it is for. At most 15 lines. -->
- `docs/architecture/overview.md`: what the system is, its components, the main data flow, and "Where things live".
- `docs/architecture/<component>.md`: layers, allowed dependencies and conventions of `<component>`.
- `docs/architecture/security.md`: trust boundaries, secrets, and who may do what.
- `docs/architecture/testing.md`: how to run tests, what to test where, what not to mock.
- `docs/architecture/gaps.md`: known debt and planned changes. Add to it; don't fix out of scope.
- `docs/flows/<flow>.md`: states, transitions and invariants of `<flow>`.
- `docs/decisions/`: deliberate choices that look wrong. Read before "fixing" one.
- `docs/conventions/`: the idioms for each technology in the stack.
- `.claude/agents/<area>-reviewer.md`: reviews plans and diffs that touch `<area>`.
- `.claude/agents/architecture-reviewer.md`: reviews plans and diffs against the component docs, gaps and decisions.

### Reuse map

<!-- The shared code new work most often re-invents, from "Where things live" in overview.md: helpers, lookups, ownership and permission checks, error builders, serializers or mappers, validators and validation types, test fixtures. Include blocks that siblings repeat inline (name the file and function that has the best copy). One line each, at most 15 lines. -->
- `<symbol>` (`<path>`): <what it does>. Use it for <when>.

Before writing a lookup, check, mapper or fixture, find it here or in "Where things live". If a sibling has the block you need inline, extract it into one helper both use instead of copying it.

### Stack

<!-- One line per technology: name, version in use, conventions file. At most 10 lines. -->
- `<technology> <version>`: `docs/conventions/<tech>.md`

### Sensitive areas

<!-- One line per area: paths, the sensitive functions in mixed files (from the reviewer's checklist), reviewer, flow doc. Examples: billing, auth, firmware update, save-game migration. -->
- `<area>`: `<paths>`; functions `<file>:<function>`. Reviewer `<area>-reviewer`; flow `docs/flows/<flow>.md`.

Before changing these paths, run the area's reviewer on the plan and ask the human to approve the plan. A change that adds or alters one of the named functions, or adds another check of the same kind (such as another ownership check), also gets the reviewer on the plan or diff. In Claude Code, each edit to these paths also asks first.

### Checks

<!-- How to run the approved checks by hand. At most 5 lines. -->
- `pre-commit run --files <changed files>` <!-- or the commands themselves, one per line. Audits run them on all files. -->
- The same checks run on every commit. Fix what fails; don't skip the hook.

### Skills

<!-- Which housekeeper skill to load when. At most 8 lines. -->
- Planning, writing or changing code: load `clean-work`.
- Changing a sensitive area, or an edit was refused: load `clean-safeguard`.
- Reviewing or cleaning up existing code: load `clean-audit`.
- A technology or version with no conventions file: load `clean-research`.
- The stack or structure changed, or setup needs re-running: load `clean-init`.
<!-- housekeeper:end -->
