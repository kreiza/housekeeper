---
name: clean-work
description: Use when planning, writing or changing code in a repository whose AGENTS.md has a housekeeper section, including while following a superpowers plan - reuses what the docs list, follows the component docs and conventions, runs the checks, and keeps the docs and gaps current in the same change
---

# clean-work

Write each change the way a senior engineer on this project would: reuse what exists, put code in the right layer, use the stack's idioms, prove it with the project's checks, and leave the docs true. Run every command from the repository root, with root-relative paths.

## 1. Migrate a 1.x setup first

If `.housekeeper/` exists in the repository root, the repo was set up with housekeeper 1.x. Tell the human, offer to run `clean-init` to migrate it, and stop: don't plan or edit until they answer. If they decline, tell them plainly that the old sensitive areas are not enforced until they migrate: there is no reviewer and no ask rule for them. Then carry on from step 2 and ignore `.housekeeper/`.

## 2. Plan

1. Read the housekeeper section of `AGENTS.md`. Then, before you read any code:
   - read **every** file in `docs/conventions/`, each with its own Read call (or `cat` of that one file): list the folder, then open the files one by one. Don't `cat` them all at once and don't use `head`, `tail` or line ranges; output that long gets cut to a preview and you lose the rest. They are short, and they hold the principles, the domain's structure and each technology's idioms and anti-patterns. Don't skip this step: it is what the rest of this skill relies on;
   - `docs/architecture/overview.md`: the components and "Where things live";
   - the component doc (`docs/architecture/<component>.md`) for each component you'll change;
   - the flow doc in `docs/flows/` if the change is on that flow;
   - the entries in `docs/architecture/gaps.md` and `docs/decisions/` that name the paths you'll touch.
2. The project's docs beat any pack and any habit. A decision record is deliberate: follow it, don't "fix" it.
3. Write the plan: each file you'll create or edit, its component and layer, the reuse findings from step 3, and the sensitive areas it touches.
4. A change is in a sensitive area when a file's path matches one under "Sensitive areas" in `AGENTS.md`, or when it adds or alters a function an area's line in "Sensitive areas" names, or adds a new instance of the same kind of check (such as another ownership check). A change that merely sounds related to an area is not in it. If any is, do step 5 before editing anything: it runs the area's reviewer on the plan or diff. The ask prompts in Claude Code still cover only the paths.
5. When you hand work to subagents, put only the doc sections that apply in each one's prompt, instead of having each reload every doc.

## 3. Reuse search

Before creating a function, type, model, schema, validator or module:

1. Check the Reuse map in `AGENTS.md`, then "Where things live" in `overview.md`.
2. Search by name, with likely synonyms: `rg -n "<name>"` (or your search tool).
3. Search by concept (`rg -il "<concept>"`, e.g. `refund`, `checksum`, `retry`, `currency`), and read the hits that look related.

Then state the result in one or two lines, in exactly this form:

- `Reusing <x> (<path>)`
- `No existing <x>; adding <y> in <path> because <reason>`

Extend an existing helper over adding a near-duplicate. If two existing ones overlap, say so rather than adding a third. If the block you need exists only inline in a sibling (a lookup, an ownership check, a response mapping), extract it into one helper and use it from both: that is part of this change, not unrelated debt. Fix the sibling's edge-case bugs in the helper as you extract it, and say which in the plan. Otherwise the callers you switch to the helper behave exactly as before: don't add checks, change status codes or tighten rules in code the task didn't ask you to change.

**Copying code copies its bugs.** Before you reuse, copy or extract existing code (a lookup, a parser, a save routine), or write new code you model on a sibling (a handler, a command, a migration, a scene script), check it against this task's edge cases: invalid, zero or empty ids and inputs, not found, not allowed. If it gets one wrong, fix it in the shared place when that is in scope; otherwise add a gap and guard your new path.

Check your own plan too: if the same new definition (a validated type, a constant, a query, a check) would go into two or more places, define it once, where the project keeps that kind of shared piece, and use it from each place.

## 4. Follow the component doc and the conventions

- Put each piece in the layer or module the component doc assigns it, and depend only in the directions it allows. Follow the project's naming and file locations.
- Use the idioms from the conventions files that apply. Respect their `When not to` sections. Don't add interfaces, factories, base classes, wrappers or layers the change doesn't need.
- **Add or update tests** the way `docs/architecture/testing.md` says: where they live, what they use, how they run. Cover the new behaviour and its failure cases: not found, not allowed, empty or invalid input, concurrent or repeated edits, whichever apply.
- Comments explain *why*: constraints, trade-offs, non-obvious decisions. Never restate what the code does. No section-banner or changelog comments, no commented-out code. Never cite housekeeper's docs in code (`see G6`, `per docs/conventions`): a reader of the code can't follow that reference.
- Keep the change to what the task needs. Debt you notice outside that scope becomes a gap (step 7); don't fix it here.
- **Don't reformat code you aren't changing.** Run the project's formatter only on files you changed, and only if the project runs it. If it rewrites untouched lines, revert those hunks before you finish: unrelated churn hides the real change in review.
- **Existing debt isn't a pattern to follow.** If the file you're editing already breaks its component doc (storage calls in input-handling code, game rules in rendering code, I/O inside a command's core logic), your new code still follows the doc, even when its neighbours don't. A native baseline or a lint exception covers the old code only. If your change removes the last violation an exception covers, remove the exception too.

## 5. Sensitive areas: `clean-safeguard`

If the plan touches a sensitive area (step 2.4), load `clean-safeguard` before editing anything, and finish its review first, and the human's approval too when a path matches or the change alters a named function. A change that only adds another check of the kind an area holds needs the reviewer alone. It runs the area's reviewer on the plan.

In Claude Code, an edit to a sensitive path asks the human first. If they decline, stop and ask what to change. Never write the file another way, such as a shell command, a script or a copy.

## 6. Run the checks

1. Run them on what you changed:
   - with the pre-commit framework (`.pre-commit-config.yaml` exists): `pre-commit run --files <changed files>`;
   - otherwise: the commands listed in the Checks section of `AGENTS.md`.
2. A failure means fix the code. Never add suppression comments (`# noqa`, `# type: ignore`, `eslint-disable`, `//nolint`), ignore entries or baseline entries, never edit a tool's config to get a pass, and never commit with `--no-verify`. If a rule seems wrong for this code, ask the human.
3. Violations that were already in a file you touched: fix the ones on lines you changed. If the rest still fail, add a gap for them and ask the human whether to fix the file now or relax the rule.
4. A check that can't run (a tool missing, a broken config): tell the human. Don't work around it.
5. Self-review your diff (`git diff`):
   - **Placement:** each piece is in the layer its component doc says, and no dependency points the wrong way.
   - **Duplication:** nothing you added already existed (repeat step 3 for each new symbol), and nothing appears twice in the diff; reused code, and code you modelled on a sibling, handles this task's edge cases, including the checks the sibling lacks.
   - **Tests:** the new behaviour and its failure cases have tests, in the place and style `testing.md` gives.
   - **Comment noise:** delete comments that restate the code.
   - **Idioms:** the conventions files' idioms are used, and none of their LLM anti-patterns appear.
6. Fix what you found, then run the checks again.

## 7. Update the docs in the same change

The docs must describe the code as it is after your change, in the same commit. Compare your diff with them and change only what the diff changed. Docs the team wrote: extend them, never rewrite their prose.

- **"Where things live"** in `overview.md`: add code you made for reuse elsewhere (a helper, type, error class, fixture), with its path and what it's for. Update entries you moved or renamed, and remove ones you deleted. Leave out one-off code.
- **Component docs:** add a new layer or module, or a new allowed dependency. Never rewrite a layer's description to fit code that breaks it: that is a gap.
- **Flow docs:** update the states, transitions and invariants your change adds or alters.
- **The `AGENTS.md` Stack:** if you changed a manifest or lockfile, update the version on the technology's line. If the new version is outside the range in its conventions file's header, tell the human and suggest `clean-research`. For a new technology with no conventions file, suggest `clean-research` too. Don't edit a conventions file yourself.
- **Gaps:** for debt you noticed outside the task, add an entry to `docs/architecture/gaps.md` in its format, with the id from its `Next id: G<n>` line (raise that line by one) and `- **Found:** <YYYY-MM-DD>, work`. Delete the gap entries the change fixes, but only when every place the entry lists is fixed.
- **New sensitive code:** if you added code for a sensitive concern (money, credentials, personal data, a firmware update path) that no area's paths match, tell the human and suggest the path. Don't edit `.claude/settings.json` or the reviewers yourself.

## 8. Done

End your final report with one line: `Docs: <files updated>` or `Docs: no change`.

## With superpowers

When superpowers is active, keep its workflow: don't add a separate planning step.

- **While writing or reviewing a superpowers plan**, add to its tasks:
  - the reuse findings from step 3 (the `Reusing …` and `No existing …` lines);
  - the component and layer of each file;
  - the sensitive areas, each with its reviewer's verdict from `clean-safeguard`, so that approving the plan approves them too;
  - the docs and gaps each task updates.
- **During execution**, apply steps 3 to 7 to each task, so each task's commit carries its own doc updates. Step 8 runs when the plan is complete.

## Without superpowers

- For a single-file change, go straight through the steps.
- For a multi-file change, write the plan from step 2 in chat, and get the human's approval before editing.
