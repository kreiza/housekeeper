---
name: clean-init
description: Use when the user says "set up housekeeper", or asks to add housekeeper to a repository, re-run setup after the stack, components or sensitive areas changed, update the conventions files from newer packs, or migrate a repo set up with housekeeper 1.x (it has a `.housekeeper/` folder). Reads the repo, then proposes plain docs, reviewer agents, Claude Code ask rules and pre-commit checks, file by file, and writes them after one approval.
---

# clean-init

Set up housekeeper in this repository: plain docs that describe how the code is built, a reviewer agent per sensitive area, Claude Code ask rules for those paths, and the project's checks on every commit. Nothing runs from the plugin and nothing generates application code.

**Propose first, write after approval.** Steps 1 to 6 only read. Before the human approves, write nothing inside the repo.

**Everything extends what the repo has.** For each file the proposal says **create** (a new file), **extend** (add sections to the existing file, in its style) or **link** (an existing doc already covers it; the `AGENTS.md` Map and the reviewers point to it). When the repo already has a doc on a topic, extend or link it: never a parallel file, and never a doc that contradicts it.

## What gets written

| File | From |
|---|---|
| `AGENTS.md`, the section between the housekeeper markers | [templates/agents-section.md](templates/agents-section.md) |
| `CLAUDE.md`, `GEMINI.md`: `@AGENTS.md` as the first line | |
| `docs/architecture/overview.md` | [templates/overview.md](templates/overview.md) |
| `docs/architecture/<component>.md`, one doc per component | [templates/component.md](templates/component.md) |
| `docs/architecture/security.md`, if the repo has secrets, users or trust boundaries | [templates/security.md](templates/security.md) |
| `docs/architecture/testing.md` | [templates/testing.md](templates/testing.md) |
| `docs/architecture/gaps.md` | [templates/gaps.md](templates/gaps.md) |
| `docs/flows/<flow>.md`, 1 to 3 critical flows in sensitive areas | [templates/flow.md](templates/flow.md) |
| `docs/decisions/NNNN-<title>.md`, only for choices the human made in the proposal | [templates/decision.md](templates/decision.md) |
| `docs/conventions/<pack>.md`: `principles.md`, one per domain pack, one per technology pack | the pack itself |
| `.claude/agents/<area>-reviewer.md`, one per sensitive area | [templates/reviewer-agent.md](templates/reviewer-agent.md) |
| `.claude/agents/architecture-reviewer.md` | [templates/architecture-reviewer.md](templates/architecture-reviewer.md) |
| `.claude/settings.json`: ask rules, merged | [templates/settings.md](templates/settings.md) |
| `.pre-commit-config.yaml` or `.git/hooks/pre-commit` | [templates/pre-commit.md](templates/pre-commit.md) |

Where each pack layer lands, so the file count stays low:
- **Technology packs** (`packs/tech/`) are copied to `docs/conventions/<tech>.md`.
- **Domain packs** (`packs/domains/`) are copied to `docs/conventions/<domain>.md`, and their Structure also shapes `overview.md` and the component docs.
- **`principles`** (`packs/universal/`) is copied to `docs/conventions/principles.md`, and its short form is the `AGENTS.md` Rules.
- **Area packs** (`packs/areas/`) are folded into their reviewer's checklist.

Agents read every file in `docs/conventions/` before they write code, so copy the packs whole: a summary in another doc loses the idioms and anti-patterns that make them work.

`docs/architecture/audits/` is written later by `clean-audit`. Don't create it.

## Steps

### 1. Find what's there

List, without reading the whole repo:
- **Manifests and lockfiles:** `pyproject.toml`, `requirements*.txt`, `package.json` and workspaces, `go.mod`, `Cargo.toml`, `*.csproj`, `*.sln`, `pom.xml`, `build.gradle*`, `CMakeLists.txt`, `platformio.ini`, `project.godot`, `Chart.yaml`, `*.tf`, `Dockerfile` and others at any depth.
- **Existing docs:** `README*`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `SECURITY.md`, everything under `docs/` (architecture notes, ADRs in `docs/adr/` or `doc/decisions/`, review guides such as `docs/billing.md`), and `docs/conventions/` from an earlier run.
- **Agent files:** `AGENTS.md` (with or without the housekeeper markers), `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/`, `.github/copilot-instructions.md`.
- **`.claude/`:** `settings.json`, `settings.local.json` and `agents/`.
- **Pre-commit:** `.pre-commit-config.yaml`, `git config core.hooksPath`, `.git/hooks/pre-commit`, husky, lefthook.
- **CI:** `.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`, and others.

If the repo was set up with housekeeper 1.x, step 8 applies. An empty repo skips steps 3 to 5: propose components from the domain and technology packs, marked "proposed, no code yet".

### 2. Detect the stack

1. Read [packs/INDEX.md](packs/INDEX.md). Each row gives a pack's id, layer, version range and how to detect it: which files to open, and which strings or paths to look for.
2. Match the manifests from step 1 against it. Read the lockfile for exact versions.
3. For each technology pack that matches, record the project's version and whether it is inside the pack's range.
4. For a technology with no pack, or a version outside the range, load `clean-research`. It drafts the conventions file outside the repo; nothing is written here until step 7. List only real stack choices: languages, frameworks, data and validation libraries, build, delivery and infrastructure tools. Skip small utilities.
5. **Domain packs** are suggestions; the human confirms. Weak signals need a question, not an assumption:
   - a lone notebook is not a data pipeline;
   - a command-line library used only by a helper script, or only as a dev dependency, is not a CLI product. Check the manifest's entry points;
   - `library-sdk` has no detection: propose it when the repo publishes a package other code imports.
6. **Area packs** are suggested by their paths. Step 4 decides the real ones.
7. **Monorepo or polyglot repo:** record each component's own stack, and its version, per component. Two components may use different versions of the same technology.

### 3. Find the components

1. **Find the components:** entry points (`main` files, binaries, console scripts, app or engine project files), build targets, workspace members and top-level packages. A small repo may have one.
2. **For each component, read a sample:** its 2 to 3 most-referenced files, plus one test. Count every kind of reference that points at a file or module: imports, `#include` lines, module declarations, scene and resource references, build-file entries. Don't read the whole repo.
3. **Use the domain pack's `## Structure` as vocabulary:** a web service, a game, a CLI, firmware and a pipeline each name their layers differently. The code wins when they disagree; describe what the code does, in the project's own names.
4. **Record, per component:** its layers or modules and their paths, what each may depend on, the conventions a newcomer would get wrong, and the idioms it relies on most.
5. **Record what to reuse:** shared modules, helpers, base types, data models, validators and validation types, error types and test fixtures, with paths. These become "Where things live" in `overview.md`, and the ones new work is most likely to re-invent become the `AGENTS.md` Reuse map. Search for `common`, `core`, `shared`, `utils`, `base`, `errors` and the most-imported modules. Note blocks that sibling functions repeat inline (the same lookup, ownership check or response mapping in several handlers or commands): name it in the Reuse map as a block to extract, `<file>:<function>` has it: new code moves it into one helper rather than copying it. Never call an inline copy "the one to follow". Record the repetition as a gap.
6. **Boundary lint:** if the domain pack has `## Enforcing the structure`, take the rule for this component's language. It goes into the component doc's "Enforced by" line, and into pre-commit if the human agrees.
7. **Sort each place the code differs from a pack:**
   - **Convention:** a deliberate choice the pack doesn't warn against, such as naming, folder layout, error shape or the lint tool. The project wins; it goes into the component doc's Conventions.
   - **Debt:** the code does what a pack's `## LLM anti-patterns` lists, or what its Structure says must not happen. Setup describes existing code; it never approves it. Never record debt as a convention by default, even when the whole codebase does it.
   - **Placement debt** (work in the wrong layer, such as storage calls in input-handling code, game rules inside rendering code, or file and network I/O inside a CLI's core logic; also deprecated APIs, missing transactions or cleanup) always becomes `gaps.md` entries, unless the human answers "keep this as a convention" (then a decision record, and no gap). The default is "new code follows the pack": each new instance deepens the problem. `clean-audit` plans the clean-up.
   - **Consistency debt** (a codebase-wide style the pack would do differently: naming, the error type, an older but supported API style): recommend keeping it, and changing it project-wide through `clean-audit`. One feature in a second style makes the codebase less consistent, not cleaner. Say which kind each item is.
   - **`## Relax` lines:** a Relax line applies only when the code meets its exact condition. Quote the line, then check the condition against the code: "calls one storage function" is not "queries the database inline", and "a thin input handler" is not "a handler holding the rules". A Relax line whose condition the code doesn't meet can't turn placement debt into a convention.
   - **Decision records** are only for a choice the human makes in the proposal: they answer "keep this as a convention" for an item. Never write one on your own initiative: a record that permits debt exists only because the human chose it.
   - **A missing layer isn't debt; a layer doing another's job is.** If the codebase consistently skips an optional layer, that is a convention, and new code follows it. But skipping a layer never moves its work into a layer the domain Structure keeps it out of (storage calls into input-handling code, rules into rendering code, I/O into a CLI's core logic): that is placement debt. Where a Relax line's exact condition holds, its work may sit where that line says.

### 4. Find the sensitive code

1. Start from the area packs' `## Sensitive paths` hints and the project's own review docs (`docs/billing.md`, `security.md`, a review checklist in `CONTRIBUTING.md`). Then confirm against the code itself. Examples of areas: billing in a web service, save-game migration in a game, the firmware update path on a device, deploy manifests, auth.
2. **A project review doc is the primary brief.** When a doc and an area pack cover the same area, make one area: the reviewer reads the doc first, and drops the pack items the doc contradicts. A doc with no matching pack becomes a custom area named after it.
3. **Scope each area to the code that implements the concern, not the code that uses it.** Test: a bug in this file alone could break the concern. For billing, the money calculation, charging and invoicing, not every screen that shows a price. For auth, the credential, token and permission checks, not every caller that receives a user.
   - Mixed files stay out. A file that holds one sensitive function among ordinary code is not part of the area; name that function in the reviewer's checklist and on the area's line in the `AGENTS.md` Sensitive areas instead. A change to it gets the review, but no ask rule.
   - Data model files aren't `migrations`: that area is the migration scripts and their config.
   - Aim for a few files per area. More than about 10, or a file most features touch, means it's too broad: narrow it.
4. **Dry-run each glob** against `git ls-files`, and keep the matched files and the count per glob for the proposal. In a monorepo, write the globs from the repo root, so sensitive paths in every component become ask rules.
5. **Flows:** pick the 1 to 3 flows the sensitive code lives on (an order lifecycle, a login session, a firmware update, a save-file migration). Draft their states, transitions and invariants from the code.
6. **Secrets:** note the files agents must never read, such as `.env` files, production credentials and signing keys. They go into `security.md`, and step 6 offers deny rules for them.

### 5. Find the checks

1. **What the repo already runs:** its pre-commit hooks, lint and type-check configs, test commands (`Makefile`, `justfile`, `package.json` scripts, the build tool), and its CI jobs. These are the starting set.
2. **What the packs add:** each technology pack's `## Checks` gives pre-commit entries, the tool config, and an **Existing violations** line: the tool's own baseline, or changed files only with a gap entry for the rest. Adapt commands to the project's runner (`uv run`, `npx`, `./gradlew`, `cargo`).
3. **Lint rules follow the project's own config.** Keep its rule selection. Add only rules that catch a pack's `## LLM anti-patterns` or a bug class. Don't add style families the project hasn't adopted: agents rewrite working code into denser forms to satisfy them, and readability gets worse.
4. **Tests on commit** only if the human wants them there. Otherwise they stay a command in the `AGENTS.md` Checks section.
5. Note which tools would be new dev dependencies.

### 6. Write one proposal, then wait

Send a single message with these parts, then stop until the human approves or edits. Give every open choice a recommended default, marked **(default)**, so "approved" means the defaults:

1. **Files:** a table with one row per file: the path, **create**, **extend** or **link**, and one line on why. Existing docs keep their path. Example rows:

   | File | Action | Why |
   |---|---|---|
   | `docs/architecture.md` | extend: add "Where things live" | the repo's architecture doc; never a parallel file |
   | `SECURITY.md` | link | already covers secrets and reporting |
   | `docs/adr/` | extend | decisions go into the existing ADRs, in their format |
   | `docs/architecture/game.md` | create | the one component, from the `game` Structure |

2. **Stack and packs:** first the domain pack for each component, with the signal that suggested it, and the question from step 2.5 for a weak signal. Then each technology with the project's version, the pack's range and its conventions file. In a monorepo, group them under each component's own stack. Name each `clean-research` draft, with its key rules and sources.
3. **Components:** for each, its layers with paths and allowed dependencies, its conventions, and the boundary lint if there is one.
4. **Where things live:** the shared code to reuse, with paths, and which entries go into the `AGENTS.md` Reuse map.
5. **Debt and decisions:** each debt item with its pack rule, a file or two as evidence, placement or consistency, and its question. For placement debt: "new code follows the pack **(default)**, or keep this as a convention?". For consistency debt: "keep the project's style **(default)**, and change it project-wide through `clean-audit` later?"; the style goes into the component doc's Conventions. Accepting the defaults writes no decision records: propose one only for a placement item the human answers "keep this as a convention", one line each.
6. **Sensitive areas:** per area, its globs with the matched files and counts, its reviewer, its flow docs, and the named functions of mixed files that go on its `AGENTS.md` line, and one line per entry on why it's critical. Default: keep every proposed area.
7. **Ask rules:** the `Edit(/<pattern>)` rules, merged into `.claude/settings.json`. Optional **deny rules** for the secret files from step 4: `Read(/<path>)` and `Edit(/<path>)` in `permissions.deny`, approved per path. Default: on for the `.env*` files found in the repo, off for everything else.
8. **Checks:** each check, its command, how existing violations are handled, and new dev dependencies. Default for tests: on commit only if the repo already runs them there. Then **where they run**; the human picks one:
   - the pre-commit framework (`.pre-commit-config.yaml`);
   - a plain git hook, respecting `core.hooksPath` and any existing hook;
   - a CI step;
   - none: the commands stay in `AGENTS.md`.
   Default: the pre-commit framework if `.pre-commit-config.yaml` exists, otherwise a plain git hook.

Apply the human's edits, and re-send only the parts that changed.

### 7. Write after approval

Write what was approved without asking again. Show the diff of each existing file as you write it, and list new files in step 9. If a file would differ from the approved proposal (a file not in the table, a rule or section that changed), stop and ask before writing it.

1. **Conventions:** write `docs/conventions/principles.md`, then one file for each approved domain pack and technology pack. The first line is the header, then the pack body without its frontmatter:
   `<!-- housekeeper pack <id>, versions "<range>", checked <YYYY-MM-DD> -->`
   The range and date come from the pack's frontmatter; for a pack without them (principles, domain packs), write `<!-- housekeeper pack <id> -->`. `clean-research` drafts go to the same place, with the same header.
2. **Docs:** fill `overview.md`, one doc per component, `security.md`, `testing.md`, `gaps.md`, the flow docs and the decision records from their templates. Use the project's names, and delete every `<!-- -->` hint. To **extend**, add the missing sections to the existing doc in its style. To **link**, write nothing and point the Map at it.
   - Debt the human agreed to track becomes `gaps.md` entries, found by `setup`.
   - Flow docs are drafts: ask the human to correct them, because reviewers rely on them.
3. **Reviewers:** one `.claude/agents/<area>-reviewer.md` per approved area. Its checklist is the area pack's review brief, rewritten with this project's paths, flows and names. Its "Read first" lists the flow docs, `security.md` and the project's review docs. Then `.claude/agents/architecture-reviewer.md`, with this project's component docs. Keep an existing agent file with the same name; the Files table says whether to extend or link it.
4. **Settings:** merge the ask rules into `.claude/settings.json` as [templates/settings.md](templates/settings.md) says. Read the file, keep every existing key, append only rules that aren't there, and never replace it. Merge approved deny rules into `permissions.deny` the same way.
5. **Checks:** write the pre-commit config or git hook per [templates/pre-commit.md](templates/pre-commit.md). Merge each tool's config into the project's existing config file (extend its rule selection, keep its ignores). Add the boundary lint rule where approved, and record it in the component doc. For a CI step, show the commands to add to the pipeline the repo uses; edit a pipeline file only if the human asks.
6. **Existing violations:** run each new check once on the whole repo.
   - Clean today: it runs on all files, with no baseline and no gap.
   - Violations, and the pack names a native baseline: create the baseline now.
   - Violations, and no native baseline: the check runs on changed files only, and one gap per tool records the count of existing violations. In a plain git hook, use the template's staged-files form for it.
   - Never delete rules silently to get a green run.
7. **`AGENTS.md`:** fill [templates/agents-section.md](templates/agents-section.md), at most 120 lines, aiming for 100. The Rules come from `principles` and the project's own rules. The Map lists the docs and reviewers that exist, including the ones you linked. The Reuse map lists at most 15 entries from step 2.5. The Stack lists each technology, its version and its conventions file. If `AGENTS.md` has the markers, merge into the section between them: keep what the team wrote there, as in "Re-running setup"; if it exists without them, append the section; otherwise create it.
8. **`CLAUDE.md` and `GEMINI.md`:** add `@AGENTS.md` as the first line if it is missing, creating the file if needed. Codex, Cursor and Copilot read `AGENTS.md` directly. Agents other than Claude Code ignore `.claude/settings.json`; for them the reviewers and the `AGENTS.md` rules carry the safeguard.
9. **Ignored files:** run `git check-ignore` on every file you wrote. If `.gitignore` hides any (often `.claude/`), tell the human: teammates won't get those reviewers or ask rules. Offer to add exceptions such as `!.claude/agents/` and `!.claude/settings.json`.

### 8. Migrating from 1.x

If `.housekeeper/` exists, the repo was set up with housekeeper 1.x. Read every file in it, and propose the conversion inside the step 6 proposal, as rows in the Files table:

- profile.md migrates into the new docs: its reuse map becomes "Where things live" in `overview.md`, its layers become the component docs, its conventions go into the component docs' Conventions, and its packs table becomes the `AGENTS.md` Stack.
- safeguards.json migrates into ask rules and reviewers: each area's `paths` become `Edit(/<pattern>)` rules, and each area gets a reviewer. A project doc in its `brief` (such as `docs/billing.md`) stays where it is and is linked from the reviewer's "Read first"; a brief under `.housekeeper/packs/` is folded into the checklist.
- checks.json migrates into pre-commit hooks, one per check. Each baseline under `.housekeeper/baselines/` moves to the tool's native baseline where its pack names one. Where the old baseline holds violations and the tool has no native baseline, the hook runs on changed files only, and one entry per tool goes into `gaps.md` with the count of existing violations. An empty baseline means the check runs on all files. That keeps commits from being wedged by old violations.
- The packs folder migrates by layer, as in "Where each pack layer lands". Technology, domain, `principles` and `clean-research` packs become `docs/conventions/<id>.md`, with the header line built from their frontmatter. Area packs fold into their reviewers.
  - A replacement pack (frontmatter `replaces: <tech>`, such as a pack for an older major version) becomes `docs/conventions/<tech>.md`, named after the technology it replaces. Its header records its own id and range.
  - Where the plugin's pack has a newer `checked` date, show the diff and offer the plugin's copy. Researched packs move as they are.
- Remove the 1.x leftovers: the housekeeper hook entry in `.pre-commit-config.yaml` or `.git/hooks/pre-commit` that calls a script under `.housekeeper/`, the `.housekeeper/` lines in `.gitignore`, and the old section between the `AGENTS.md` markers, which the new section replaces.
- Propose deleting `.housekeeper/`. Delete it (`git rm -r .housekeeper`) only after the human approves, and only after the new files are written.

### 9. Report the result

- Show `git status --short`, with one line on the purpose of each new or changed file.
- List what the human still has to do: run `pre-commit install` once if they chose the framework, correct the flow docs, review the gaps.
- Commit only if the human agrees. Stage the files by name, not `git add -A`, with the message `chore: set up housekeeper`.

## Re-running setup

Run the same steps against what exists, and propose only the changes:

- **Pack updates:** for each `docs/conventions/<tech>.md`, read its header line. If the project's version has left the recorded range, or the plugin's pack has a newer `checked` date or a different range, show the diff and offer the update. Files from `clean-research` have no plugin pack: offer `clean-research` again only when the version moved out of their range. For a header without a range (principles, domain packs), offer the update when the plugin's pack body differs.
- **New technologies, components or areas** get the same treatment as a first run: a new conventions file, a new component doc, a new reviewer and new ask rules.
- **Docs the team has edited win.** Extend them; never rewrite a section the human wrote.
- **Settings:** add new ask rules by merging. Never remove a rule the human added.
