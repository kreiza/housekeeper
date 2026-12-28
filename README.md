# housekeeper

**Your AI agent writes code that works. housekeeper makes it write code that belongs in your project.**

[![Release](https://img.shields.io/github/v/release/kreiza/housekeeper?label=release&color=0969da)](https://github.com/kreiza/housekeeper/releases)
[![CI](https://github.com/kreiza/housekeeper/actions/workflows/ci.yml/badge.svg)](https://github.com/kreiza/housekeeper/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/kreiza/housekeeper?color=0969da)](LICENSE)
![Works with](https://img.shields.io/badge/works%20with-Claude%20Code%20·%20Codex%20·%20Cursor%20·%20Gemini%20·%20Copilot-555)

I built a billing platform with an AI agent. The tests passed, the endpoints worked, and every bit of logic lived in the router files. There were no `Depends()`, no repositories, and comments narrating nearly every line. The agent hadn't broken a single textbook principle. It had just never looked at how FastAPI, or my project, wanted things done.

housekeeper is the colleague who *has* looked. It writes down how your project is built, in plain docs your team can read too, turns the rules it can into checks that fail on commit, and puts a reviewer on the code where a mistake costs money. It's all Markdown: the plugin ships no hooks and no scripts, and needs no runtime.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/benchmark-dark.svg">
    <img alt="Blind judge preferences with and without housekeeper: overall 21 to 6, reuse 13 to 1, fit 15 to 4, simplicity 12 to 2, readability 14 to 3, correctness 6 to 4, tests 9 to 10." src="assets/benchmark-light.svg" width="720">
  </picture>
  <br>
  <sub>housekeeper 1.3. Blind A/B on 5 open-source repos (Python, Go, TypeScript; from starter apps to a 300k-line platform), 30 pairs. Same model, same prompt.<br>
  An AI judge saw both diffs without knowing which was which. <a href="bench/results-1.3/REPORT.md">Full report</a> (1.2 scored 22–6: <a href="bench/results/REPORT.md">report</a>).</sub>
</p>

Read the bottom two rows too: housekeeper barely changes whether the code is *correct*, and the tests are a wash. What it changes is where the code goes and what it reuses. It isn't free: 1.3 cost about 2.6× as much per task as plain Claude (1.2 was 1.6×), mostly reading docs and running reviews before writing.

## Same task, same model, real output

From the 1.2 benchmark. The task was "let users filter items by tag" in the [FastAPI full-stack template](https://github.com/fastapi/full-stack-fastapi-template). Both snippets are trimmed and reflowed to fit; the logic is untouched.

**Without housekeeper**, the query is built inside the route, with a comment and its own tag normalisation:

```python
@router.get("/", response_model=ItemsPublic)
def read_items(session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100,
               tag: Annotated[str | None, Query(pattern=r"^[^\x00]*$")] = None) -> Any:
    filters: list[ColumnElement[bool]] = []
    if not current_user.is_superuser:
        filters.append(col(Item.owner_id) == current_user.id)
    if tag is not None:
        # Normalize the same way as stored tags
        filters.append(col(Item.tags).contains([tag.strip().lower()]))

    count = session.exec(select(func.count()).select_from(Item).where(*filters)).one()
    statement = select(Item).where(*filters).order_by(col(Item.created_at).desc()).offset(skip).limit(limit)
    items = session.exec(statement).all()
    ...
```

**With housekeeper**, the route stays a route. The query goes into `crud.py`, where the project keeps its queries, and validation goes into a `Tag` type:

```python
@router.get("/", response_model=ItemsPublic)
def read_items(session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100,
               tag: Tag | None = None) -> Any:
    items, count = crud.get_items(
        session=session,
        owner_id=None if current_user.is_superuser else current_user.id,
        tag=tag, skip=skip, limit=limit,
    )
    return ItemsPublic(data=[ItemPublic.model_validate(i) for i in items], count=count)
```

Across three runs each, the plain agent added database calls to routes every time, and the housekeeper agent never did.

## Install

**Claude Code**

```
/plugin marketplace add kreiza/housekeeper
/plugin install housekeeper@housekeeper
```

**Codex, Cursor, Gemini CLI, Copilot**

```bash
npx skills add kreiza/housekeeper -a codex   # or -a cursor, -a gemini, -a copilot
```

Then, in any repo, say *"set up housekeeper"*. There's no runtime to install: the plugin is skills, packs and templates, all Markdown. The checks it sets up use your project's own linters, through [pre-commit](https://pre-commit.com) or a plain git hook. (`skills` CLI flags vary between versions; check `npx skills --help`.)

## How it works

**It starts with a proposal, not a lecture.** Say *"set up housekeeper"* and the agent reads your repo: the stack and its versions, the components and how each one is layered, and where the money and passwords live. It comes back with one proposal, file by file: which docs it will create, which of your existing docs it will extend or just link, the conventions for your stack, the checks and the areas it wants to guard. Nothing is written until you say yes. If your project does something unusual on purpose, that becomes the rule, with a decision record when it would otherwise look like debt. If it does something unusual by accident, that's written down as a gap, not as a convention to copy.

**What you get is documentation, not a tool install.** `AGENTS.md` becomes a short index (rules, a map of the docs, the stack, the sensitive areas, the checks) that every major agent reads. Behind it sit plain docs a new teammate would want anyway: an overview with a "Where things live" table, one doc per component (the layers of a web service, the scenes and systems of a game, the commands and core of a CLI, the drivers and update path of firmware), the flows sensitive code lives on, known debt in `gaps.md`, and your stack's conventions in `docs/conventions/`. If you already have an architecture doc or ADRs, setup adds to them instead of starting a parallel set.

**Then you just work.** Before writing anything, the agent looks for code that already does it. New code goes in the layer its component doc says, using the framework's real idioms. Checks run on commit through pre-commit or a plain git hook, using each tool's own baseline or changed files only, so a messy repo isn't blocked on day one. It just stops getting messier. Debt the agent notices outside the task goes into `gaps.md` instead of a surprise refactor. When the work is done, the agent updates the docs in the same change, so the next task starts from a map that's still true.

**Touch billing, and it stops to ask.** Each sensitive area (billing, auth, migrations, deploys, personal data, a firmware update path, save-game migration) gets its own reviewer agent. Before a change there, the reviewer reads the plan against the area's checklist and your flow docs, and you approve the plan. If you already have `docs/billing.md` or `security.md`, the reviewer reads those first. In Claude Code, `ask` rules in `.claude/settings.json` make Claude Code itself prompt you on every edit to those paths, so the agent can't just say it asked.

**And when you're ready to clean up.** Say *"audit this codebase"* to get a ranked list of what an agent without judgement left behind: work in the wrong layer, near-duplicate helpers, abstractions nobody needed, comments narrating the code. Findings go into `gaps.md`, checked against your decision records first, and you get a step-by-step plan. Nothing is edited until you approve it.

<details>
<summary>Everything setup can write</summary>

```
AGENTS.md                          short index, in a marked housekeeper section
CLAUDE.md, GEMINI.md               "@AGENTS.md" pointer
docs/architecture/overview.md      components, data flow, where things live
docs/architecture/<component>.md   layers and conventions per component
docs/architecture/security.md      trust boundaries and secrets, if there are any
docs/architecture/testing.md       how to test, what not to mock
docs/architecture/gaps.md          known debt
docs/flows/<flow>.md               1 to 3 flows the sensitive code lives on
docs/decisions/NNNN-<title>.md     deliberate choices that look wrong
docs/conventions/<tech>.md         your stack's packs, with their versions
.claude/agents/*-reviewer.md       one per sensitive area, plus architecture
.claude/settings.json              ask rules, merged into what's there
.pre-commit-config.yaml            or a plain .git/hooks/pre-commit
```

Each row is proposed as create, extend or link, and only when it applies.
</details>

## What's inside

Five short skills (`clean-init`, `clean-work`, `clean-safeguard`, `clean-audit`, `clean-research`), 45 packs and the templates for the docs above. Guidance is stacked in four layers: universal principles, then your **domain**, then your **technologies** (with version ranges), then your **sensitive areas**. Principles, your domain packs and your technology packs are copied into your repo under `docs/conventions/`, and agents read them before writing code. Area packs become the reviewers' checklists. Your project's own conventions beat all four.

<details>
<summary>All packs</summary>

- **Domains:** backend service, frontend app, library/SDK, CLI tool, data pipeline, game, embedded, infrastructure.
- **Languages:** Python, TypeScript/JS, Go, Java, Kotlin, Rust, C#.
- **Frameworks and data:** FastAPI, Django, Flask, Express, NestJS, Spring Boot, ASP.NET Core, Go HTTP, React, Next.js, Vue, SQLAlchemy, Pydantic, Prisma, JPA/Hibernate, EF Core, PostgreSQL.
- **DevOps:** Docker and Compose, Kubernetes, Helm, Terraform/OpenTofu, GitHub Actions, GitLab CI, Ansible.
- **Sensitive areas:** billing, auth, migrations, deploy, personal data.

Version ranges are in [docs/coverage.md](docs/coverage.md).
</details>

No pack for your stack, or your version is outside a pack's range? The agent researches the official docs once and commits a conventions file for your project. Re-running setup offers updates when the plugin's packs move on.

## Works with superpowers

housekeeper doesn't plan. [superpowers](https://github.com/obra/superpowers) does that very well. housekeeper feeds superpowers your project's rules through `AGENTS.md` and its skills, so the plans follow your layers and reuse what exists. Audit plans are handed to superpowers to carry out.

## What it won't do

- **Make the model smarter.** Correctness was close to a wash in the benchmark. housekeeper changes where code goes, not whether it works.
- **Enforce safeguards outside Claude Code.** Other agents get the skills, the docs, the reviewer checklists and the checks, but nothing prompts them before an edit: the approval step there is a strongly worded instruction.
- **Stop a determined script.** Claude Code's ask rules cover its edit tools, not every shell command that could write a file. The reviewer and your approval of the plan are the backstop.
- **Rewrite your codebase uninvited.** The audit writes a plan, and you decide what runs.
- **Come free.** In 1.3 it cost about 2.6× per task. Most of it goes on looking before writing, and on reviews when sensitive code is involved.

<details>
<summary>Agent support</summary>

| Agent | Support |
|---|---|
| Claude Code | Full: skills, reviewer subagents, ask rules that Claude Code enforces, tested |
| Codex, Cursor, Gemini CLI, Copilot | Skills, `AGENTS.md`, the docs and checks. Reviewers run as checklists; safeguards are instructions, not enforced |
| Others reading `SKILL.md` or `AGENTS.md` | Best effort |
</details>

<details>
<summary>Updating</summary>

**Claude Code:** run these, then restart Claude Code.

```
/plugin marketplace update housekeeper
/plugin update housekeeper@housekeeper
```

**Other agents:** `npx skills update`.

**Your repos** keep their own docs, reviewers and conventions files, so teammates and other agents work without the plugin. Updating the plugin doesn't change them. Re-run *"set up housekeeper"* to see which conventions files are behind the plugin's packs, and approve each update.

**Coming from 1.x?** 1.3 drops the `.housekeeper/` folder, the hooks and the Node requirement. Say *"set up housekeeper"*, or just start a task: `clean-work` notices `.housekeeper/` and offers the migration first. The proposal shows how the profile, safeguards, checks and packs map onto the new docs, ask rules, reviewers and pre-commit hooks, file by file. Nothing is deleted before you approve, and `.housekeeper/` goes only after the new files are written. Until you migrate, the old sensitive areas aren't guarded. See [CHANGELOG.md](CHANGELOG.md).
</details>

## Docs

- [Safeguards and approval](docs/safeguards.md): reviewers, ask rules, how approval works, known limits.
- [Coverage and freshness](docs/coverage.md): pack versions and how packs stay current.
- [Pack format](docs/pack-format.md): how to write or fix a pack.
- [Benchmark](bench/README.md): the harness, tasks and every run, so you can check my numbers.

## Contributing

The most useful contribution is a pack for a stack you know well. A pack is a short Markdown file. Read [docs/pack-format.md](docs/pack-format.md), then run the maintainer checks (Node 18 or newer, no npm dependencies; the plugin itself needs neither):

```bash
npm test && npm run check-packs && npm run check-skills && npm run check-neutral && npm run check-index
```

`check-neutral` keeps the shared skills, templates and general packs free of one architecture's vocabulary, so a game or a firmware project isn't told about routers. `check-index` makes sure `packs/INDEX.md` matches the packs; regenerate it with `node scripts/cli.mjs index plugins/housekeeper/skills/clean-init/packs > plugins/housekeeper/skills/clean-init/packs/INDEX.md`.

## License

MIT. The benchmark in `bench/` includes material from other open-source projects under their own licenses; see [bench/THIRD_PARTY_NOTICES.md](bench/THIRD_PARTY_NOTICES.md).
