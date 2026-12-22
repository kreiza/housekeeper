# Audit: <project> (<YYYY-MM-DD>)

> Written by `clean-audit` to `docs/architecture/audits/`. No code was changed. Each finding is a gap entry in `docs/architecture/gaps.md` (`Found: <YYYY-MM-DD>, audit`); this plan links them by id. To carry out the plan, use superpowers' executing skills if present, otherwise `clean-work`, one step at a time. Steps marked `Sensitive:` go through `clean-safeguard` first. Delete each gap entry in the step that fixes it.

## Summary

- **Scope:** <components and paths reviewed, e.g. `src/billing/`, `src/sync/`>, and what was skipped.
- **Checks:** the result of `pre-commit run --all-files` (or the checks in `AGENTS.md`), and the known findings left in native baselines (`<n>` entries across `<baseline files>`).
- **Top problems:** 2–4 lines, the biggest payoff first.
- **Findings:** <n> new gaps: <n> layering, <n> idiom, <n> duplication, …
- **Dropped:** findings that a decision in `docs/decisions/` makes deliberate, each with the decision (e.g. `entry setup stays in one file: 0002`).
- **Deferred:** gaps no step addresses, each with the reason (e.g. `G7: needs a product decision`).

## Findings

Each id is a gap entry in [gaps.md](../gaps.md). Category is one of `layering`, `idiom`, `duplication`, `over-abstraction`, `under-abstraction`, `comments`, `dead-code`, `safety`.

| id | category | location | evidence | suggested fix |
|---|---|---|---|---|
| [G4](../gaps.md) | layering | `src/billing/refund_command.py:42` | builds the storage query and checks the balance itself, where the component doc puts both in the billing core | Move the query to the storage module and the balance rule to the billing core |
| [G5](../gaps.md) | duplication | `src/cart/total.ts:40`, `src/export/csv.ts:88` | two price-rounding helpers with different rounding modes | One `roundMoney` in `src/money/`, called by both |

## Plan

Steps are ranked by payoff vs risk, highest payoff for the lowest risk first. Each one is behaviour-preserving and small enough for one review.

### Step 1: Pin current refund behaviour with characterisation tests

- **Findings:** G4
- **Risk:** low (adds tests only)
- **Sensitive:** none (test files only)
- **Tests first:** this step adds them

**Changes:**
- [ ] Add `tests/test_refunds_characterisation.py`, covering full, partial and over-refund requests as they behave today
- [ ] Run the tests and confirm they pass against unchanged code

**Verify:**
- [ ] `<test command>` passes
- [ ] The checks in `AGENTS.md` pass (`pre-commit run --all-files`, or the listed commands)

**Baseline entries removed:** none

### Step 2: Move the refund query and balance rule into their layers

- **Findings:** G4
- **Risk:** medium (moves money logic; covered by the Step 1 tests)
- **Sensitive:** billing (run `clean-safeguard` before this step)
- **Tests first:** Step 1

**Changes:**
- [ ] Add `get_invoice_for_update` to the storage module named in the component doc
- [ ] Add `refund` with the balance rule to the billing core
- [ ] Reduce the command to parse input, call `refund`, format the result
- [ ] Delete G4 from `docs/architecture/gaps.md`

**Verify:**
- [ ] Step 1 tests pass unchanged
- [ ] The checks in `AGENTS.md` pass (`pre-commit run --all-files`, or the listed commands)

**Baseline entries removed:** the boundary-lint entry for `src/billing/refund_command.py`, if the component doc's lint rule has one

### Step N: Shrink the native baselines

- **Findings:** all fixed above
- **Risk:** low
- **Sensitive:** none
- **Tests first:** n/a

**Changes:**
- [ ] Delete the native-baseline entries the plan fixed (lint suppression files, frozen-rule stores, ignore lists)
- [ ] Confirm every gap fixed above is gone from `gaps.md`

**Verify:**
- [ ] The checks in `AGENTS.md` pass, and the baselines are smaller than at the start of the audit

**Baseline entries removed:** every entry listed in the steps above
