# Gaps

Known debt and planned changes. One entry per gap.

- Add a gap when you notice debt outside the task's scope. Don't fix it in that change.
- Delete the entry in the change that fixes it.
- Before proposing a fix, check `docs/decisions/`: a deliberate choice is not a gap.
- Ids are never reused. A new gap takes the id on the `Next id` line, and that line goes up by one in the same change.

Next id: G2

<!-- Entry format below. Setup records the debt it found; clean-audit adds its findings. Examples of gaps: storage calls in the input-handling layer, near-duplicate helpers that could be merged, a function that could shrink, a rule copied in three places. Set `Next id` to one more than the last entry setup wrote (`G1` if it wrote none). Delete this hint and the example entry. -->

### G<n>: <title>

- **Where:** `<path>`, `<path>:<line>`
- **What's wrong:** <one or two lines>
- **Suggested change:** <what to do, in one or two lines>
- **Area or risk:** <sensitive area id, or "low risk">
- **Found:** <YYYY-MM-DD>, <setup | audit | work>

### G1: Price rounding copied in three places

- **Where:** `src/cart/total.ts:40`, `src/invoice/render.ts:12`, `src/export/csv.ts:88`
- **What's wrong:** each rounds on its own, and the export rounds half-up while the others round half-even.
- **Suggested change:** one `roundMoney` in `src/money/`, called by all three.
- **Area or risk:** billing
- **Found:** 2026-12-22, setup
