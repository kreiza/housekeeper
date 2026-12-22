---
name: clean-safeguard
description: Use when a plan or change touches a path or function listed under "Sensitive areas" in AGENTS.md, or adds another check of the kind an area holds, or Claude Code asked before an edit to such a path - runs the area's reviewer agent on the plan or the diff, shows its verdict, and gets the human's approval of the plan before any edit
---

# clean-safeguard

Sensitive areas, such as billing, auth, a firmware update path, save-game migration or deploy config, get a review by the area's reviewer agent, then the human approves the plan. In Claude Code, the `ask` rules in `.claude/settings.json` then prompt the human on each edit to those paths. Run commands from the repository root.

## 1. Find the areas

- For each file the plan creates or edits, match its path against the "Sensitive areas" section of `AGENTS.md`. Each line gives an area's paths, the sensitive functions in mixed files, its reviewer (`<area>-reviewer`, in `.claude/agents/<area>-reviewer.md`) and its flow doc.
- A change that **alters** a function an area's line in "Sensitive areas" names counts like a path match: run steps 2 to 5, including the human's approval in step 4. Only paths get Claude Code's ask rules.
- A change that only **adds** another check of the kind an area holds (such as another ownership check), without altering a named function, gets the area's reviewer on the plan or diff, but no approval: run steps 2 and 3, then go to step 5.
- A change that merely sounds related to an area is not in it.
- No match of either kind: stop here and continue with `clean-work`.
- The human already approved, in this session, a plan that lists these areas and these files: don't review or ask again. Continue with step 5.
- An area with no reviewer file: tell the human, and suggest re-running `clean-init`. Go on only if they say so.

## 2. Run the reviewer

Give the reviewer the plan or the diff itself, never a summary of it. A reviewer given neither reports that and returns `Verdict: BLOCK`.

- **What it reviews:** the plan. For a small change, under about 30 changed lines, the proposed diff instead: write it out as text in the prompt, before editing any file.
- **With subagents** (Claude Code's Agent tool): start `<area>-reviewer` as a subagent, one per area, in parallel when there are several. In its prompt put the plan or the diff, the files it touches, and the area's flow doc. It reads the rest from its own "Read first" list: the flow doc, `docs/architecture/security.md`, the project's review docs and `docs/decisions/`.
- **Without subagents:** read `.claude/agents/<area>-reviewer.md` and apply it yourself, as a separate pass. Read everything its "Read first" lists, then answer every checklist item one by one, from the files, not from memory. Write the result in the reviewer's output format, ending with its verdict line.

The reviewer's last line is its verdict: `Verdict: OK`, `Verdict: OK with notes` or `Verdict: BLOCK`. Show the human the findings and that line as they are.

## 3. Act on the verdict

- **`Verdict: OK`:** go to step 4, or to step 5 for a change that only adds a check.
- **`Verdict: OK with notes`:** fix the notes that are cheap to fix in the plan. List the rest as open findings in step 4, or in your report for a change that only adds a check.
- **`Verdict: BLOCK`:** stop. No edits in the area. Fix the plan for each blocking finding, then run the reviewer again. Repeat until the verdict is no longer `BLOCK`.
  - If you think a blocking finding is wrong, or you can't fix it, show it to the human. Only the human can override a `BLOCK`, and only by saying so in chat.
  - If the finding is about a choice the team made on purpose, suggest a decision record in `docs/decisions/`, so the next review doesn't raise it again.

## 4. Ask the human to approve the plan

Send one message, then wait for an explicit yes:

```
Sensitive change: approval needed
Areas: <area> (<files>), <area> (<files>)
Plan: <plan path, or "below">
Review (<area>-reviewer): Verdict: <verdict>
  <findings, as the reviewer wrote them>
Open findings: <none | list>
```

- **In Claude Code**, after the approval, each edit to a sensitive path still prompts. The human answers each prompt; "Yes, and don't ask again" lets that kind of edit through until the session ends. Expect the prompts.
- **In other agents**, nothing prompts. The human's yes in chat is the gate: keep to the files the plan lists.
- If the human says no, or declines an edit prompt, stop and ask what to change.

## 5. Work, then review the diff

- Do the work with `clean-work` steps 4, 6 and 7.
- Edit only the sensitive files the approved plan lists (the reviewed plan, for a change that only adds a check). Another file in an area, or a different approach, goes back to step 1 for it.
- If the final diff departs from the reviewed plan (other files, another approach, or new sensitive paths), run the reviewer again on it (`git diff` of the area's files) before saying the change is done. A `BLOCK` means fix and review again. Otherwise the plan's review stands. Put the final verdict line in your report.

## Never work around a safeguard

- Never write a sensitive file another way after a refused or declined edit: no shell redirect, script, copy or rename. Bash can still write these paths, so the reviewer and the human's approval are what protect them.
- Never edit `.claude/settings.json` to remove or loosen an `ask` or `deny` rule, and never edit a reviewer file to get a better verdict. If a rule or a checklist item is wrong, tell the human.

## With superpowers

The superpowers plan already gets the human's approval.

- When writing the plan, run the reviewer on it (step 2), with the plan file's path and the tasks that touch the area. Put the areas, their files and each reviewer's findings and verdict into the plan.
- If the plan the human approved lists the areas with their verdicts, that approval is step 4: don't ask a second time.
- If a task needs an area the approved plan didn't list, run steps 1 to 4 for it.
