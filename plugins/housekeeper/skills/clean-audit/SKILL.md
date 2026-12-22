---
name: clean-audit
description: Use when asked to review, assess, clean up or improve an existing codebase's quality - finds code in the wrong layer, skipped idioms, duplication, over- or under-abstraction and comment noise, records them as gaps after checking the decisions, and writes a ranked improvement plan without changing code
---

# clean-audit

Find what makes this codebase hard to work in, with evidence, and write a ranked, behaviour-preserving plan to fix it. **The audit never edits code.** It writes two files, new entries in `docs/architecture/gaps.md` and the plan in `docs/architecture/audits/<YYYY-MM-DD>-audit.md`, and then reports in a message. Run commands from the repository root.

## 1. Make sure the project is set up

If `.housekeeper/` exists in the repository root, the repo was set up with housekeeper 1.x: offer to run `clean-init` to migrate it first, and wait for the answer. If `AGENTS.md` has no housekeeper section, tell the human the audit needs setup, and offer to run `clean-init` first. Continue only after setup is done and approved. The audit measures the code against the docs setup writes.

## 2. Read what's already known

1. The housekeeper section of `AGENTS.md`, `docs/architecture/overview.md`, every component doc, and the conventions files in `docs/conventions/`.
2. `docs/architecture/gaps.md`: known debt. Don't report a known gap again. Note whether it got worse, and use its id.
3. Every record in `docs/decisions/`: choices made on purpose.
4. **The checks.** Run `git status` first. If the working tree has any changes, stop and ask the human to commit or stash them, so the restore below can never discard their work. Then run `pre-commit run --all-files`, or the commands in the `AGENTS.md` Checks section. Each failure is a finding. Some hooks fix files in place: afterwards, `git restore` exactly the files they rewrote.
5. **Native baselines:** lint suppression files, frozen-rule stores and ignore lists, the ones the conventions files' Checks sections name. Each entry is a known violation: group them by path and rule, and don't list them one by one.
6. Don't change any check config or baseline.

## 3. Review component by component

Take the components from `overview.md`, then one layer or top-level module at a time inside each (e.g. `src/billing/`, then `src/sync/`). For each part:

- Read its component doc, plus only the conventions files for the technologies it uses.
- Read its source files. If it has more than about 30, read the entry points, the public modules and the largest files, and list what you skipped in the plan's Summary.
- Look for:
  - **layering:** work in a layer the component doc doesn't give it, or a dependency in a direction it forbids. Examples: storage calls in input-handling code, game rules inside rendering code, file and network I/O inside a CLI's core logic.
  - **idiom:** an idiom from the conventions files not used where it applies, or one of their LLM anti-patterns.
  - **duplication:** helpers, types or models that repeat each other, or repeat what "Where things live" lists.
  - **over-abstraction:** interfaces with one implementation, factories, wrappers or base classes nothing needs (the conventions files' `When not to`).
  - **under-abstraction:** the same multi-line logic copied three or more times, or a long function that mixes layers.
  - **comments:** comments that restate code, banner or changelog comments, commented-out code.
  - **dead-code:** unused functions, modules, commands or flags. Confirm with a search for references.
  - **safety:** anything the area's reviewer checklist (`.claude/agents/<area>-reviewer.md`) flags, in a sensitive area.
- **With subagents:** run one subagent per part. Give it the paths, the docs to read, the category list above and the finding fields below. It returns findings only, and must not edit files.
- After all parts, do one cross-component pass for **duplication**: search for symbols and model names that occur in more than one component.

Each finding has a category, a `path:line`, the evidence (a short quote, a reference count, a check output line) and a one-line suggested fix in the project's layers and idioms. No evidence means no finding. Don't report style preferences that the docs and conventions don't back.

## 4. Check each finding against the decisions

Do this before writing anything:

- A decision record in `docs/decisions/` covers the finding: drop it. List it under `Dropped` in the plan's Summary, with the decision's number.
- A conventions file's `When not to`, or a component doc's Conventions, allows it: drop it the same way.
- It matches an existing gap: don't add a new entry. Use that gap's id in the plan, and update the entry if the audit found more places.

## 5. Record the findings as gaps

Add one entry to `docs/architecture/gaps.md` per remaining finding, in the file's own format. If the file doesn't exist, create it from the [gaps template](../clean-init/templates/gaps.md).

```markdown
### G<n>: <title>

- **Where:** `<path>:<line>`
- **What's wrong:** <one or two lines, with the evidence>
- **Suggested change:** <one or two lines>
- **Area or risk:** <sensitive area, or "low risk">
- **Found:** <YYYY-MM-DD>, audit
```

- Ids are never reused. Each new entry takes the id on the file's `Next id: G<n>` line, and the line goes up by one. If the line is missing, add it, set to one more than the highest id in the file or its history (`git log -p -- docs/architecture/gaps.md`).
- Group findings that one change fixes into one entry, such as four copies of the same helper.
- `gaps.md` is the only existing file the audit changes.

## 6. Write the plan

Write `docs/architecture/audits/<YYYY-MM-DD>-audit.md` (today's date) from [templates/audit-plan.md](templates/audit-plan.md). Its Findings table links each gap id to `../gaps.md`. Follow these rules:

- **Rank** the steps by payoff vs risk: high payoff and low risk first.
- **Each step is behaviour-preserving** and small enough to review in one sitting. Split anything bigger.
- **Tests first.** For a step that touches code without tests, add a characterisation-test step just before it that pins current behaviour. Set `Tests first:` to that step.
- **Sensitive steps.** Match each step's files against the "Sensitive areas" paths in `AGENTS.md`. Set `Sensitive: <areas>` and note that the step goes through `clean-safeguard`. Otherwise use `Sensitive: none`.
- **Gaps.** Each step names the gaps it fixes under `Findings:`, and deletes their entries from `gaps.md` when it's done.
- **Baselines.** Each step lists the native-baseline entries it removes. The final step deletes them, so the baselines shrink.
- Every new gap is addressed by a step, or listed under `Deferred` in the Summary with the reason.
- Keep the step syntax as in the template: `### Step N: <title>`, the fields, and `- [ ]` items, so superpowers' executing skills and `clean-work` can carry it out.

## 7. Hand off, without editing code

- Tell the human the plan's path, the new gap ids, the top 3 findings and the number of steps.
- Offer to carry out the plan:
  - **With superpowers:** don't start a second planning process. Carry the plan out with superpowers' executing skills: its steps are checkbox-compatible, and the audit file is the plan.
  - **Without superpowers:** run the steps one at a time with `clean-work`, sensitive steps through `clean-safeguard`.
- Start only when the human says so. Until then, change nothing but `gaps.md` and the plan file.
