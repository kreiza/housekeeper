import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { validateSkills } from "../scripts/skills-check.mjs";
import { loadPacks, validatePacks } from "../scripts/packs.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = join(root, "scripts/cli.mjs");
let dir;

function skill(name, fm, body = "body\n", dirName = name) {
  mkdirSync(join(dir, dirName), { recursive: true });
  writeFileSync(join(dir, dirName, "SKILL.md"), `---\n${fm.replace("{name}", name)}\n---\n${body}`);
}
const GOOD = "name: {name}\ndescription: Use when testing";

before(() => {
  dir = mkdtempSync(join(tmpdir(), "skills-"));
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("repo skills and packs validate", () => {
  assert.deepEqual(validateSkills(join(root, "plugins/housekeeper/skills")), []);
  assert.deepEqual(validatePacks(loadPacks(join(root, "plugins/housekeeper/skills/clean-init/packs"))), []);
});

test("valid skill passes; dir without SKILL.md is skipped", () => {
  skill("ok", GOOD);
  mkdirSync(join(dir, "scripts-only/scripts"), { recursive: true });
  assert.deepEqual(validateSkills(dir), []);
});

test("name must equal dir name", () => {
  skill("wrong", "name: other\ndescription: Use when x", "b\n", "dirname");
  assert.ok(validateSkills(dir).some((e) => e.includes("name must equal")));
});

test("description must start with Use when and be <= 1024 chars", () => {
  skill("bad-desc", "name: bad-desc\ndescription: Does things");
  skill("long-desc", `name: long-desc\ndescription: Use when ${"x".repeat(1100)}`);
  const errs = validateSkills(dir);
  assert.ok(errs.some((e) => e.includes("bad-desc") && e.includes("Use when")));
  assert.ok(errs.some((e) => e.includes("long-desc") && e.includes("1024")));
});

test("body over 300 lines fails", () => {
  skill("big", GOOD, "line\n".repeat(301));
  assert.ok(validateSkills(dir).some((e) => e.includes("big") && e.includes("300")));
});

test("broken relative links fail, existing and external pass", () => {
  skill("links", GOOD, "[a](./missing.md) [b](templates/nope.md) [c](https://x.dev) [d](#h) [e](./here.md)\n");
  writeFileSync(join(dir, "links", "here.md"), "x");
  const errs = validateSkills(dir).filter((e) => e.includes("links/"));
  assert.equal(errs.length, 2);
  assert.ok(errs.some((e) => e.includes("./missing.md")));
  assert.ok(errs.some((e) => e.includes("templates/nope.md")));
});

test("cli check-skills: exit 1 on errors, 0 when clean, 2 on missing dir", () => {
  const run = (d) => spawnSync("node", [cli, "check-skills", d], { encoding: "utf8" });
  assert.equal(run(dir).status, 1);
  assert.equal(run(join(root, "plugins/housekeeper/skills")).status, 0);
  const r = run(join(dir, "nope"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no such directory: /);
});

test("cli check-packs exits 2 on missing dir", () => {
  const r = spawnSync("node", [cli, "check-packs", join(dir, "nope")], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no such directory: /);
});

const initText = readFileSync(join(root, "plugins/housekeeper/skills/clean-init/SKILL.md"), "utf8");
const initFront = initText.match(/^---\n([\s\S]*?)\n---\n/)[1];
const initBody = initText.slice(initText.indexOf("\n---\n", 4) + 5);
// The migration step: from its heading to the next step heading.
const migration = (initBody.match(/^### \d+\. Migrating from 1\.x[\s\S]*?(?=^### |(?![\s\S]))/m) || [""])[0];

test("clean-init: no 1.2 machinery", () => {
  assert.doesNotMatch(initText, /cli\.mjs|\.housekeeper\/bin|ratchet|run-checks|safeguards\.json(?! .*migrat)/);
  assert.ok(migration, "has a Migrating from 1.x step");
  assert.ok(!initBody.replace(migration, "").includes(".housekeeper/"), ".housekeeper/ appears outside the migration step");
});

test("clean-init: extends existing docs", () => {
  for (const word of ["create", "extend", "link"]) assert.match(initBody, new RegExp(`\\b${word}\\b`));
  assert.ok(initBody.includes("never a parallel file"));
});

test("clean-init: merges settings", () => {
  assert.match(initBody, /merge[\s\S]{0,200}\.claude\/settings\.json|\.claude\/settings\.json[\s\S]{0,200}merge/i);
  assert.ok(initBody.includes("never replace"));
});

test("clean-init: migration falls back to changed files when the tool has no native baseline", () => {
  assert.ok(migration.includes("changed files"));
  assert.ok(migration.includes("gaps.md"));
});

test("clean-init: one component doc per component, monorepo-aware", () => {
  assert.ok(initBody.includes("one doc per component"));
  assert.ok(initBody.includes("each component's own stack"));
});

test("clean-init: description triggers on set up housekeeper", () => {
  const description = initFront.match(/^description: (.*)$/m)[1];
  assert.ok(description.startsWith('Use when the user says "set up housekeeper"'));
  assert.ok(description.length <= 1024);
  assert.match(description, /re-run/i);
  assert.match(description, /pack/);
  assert.ok(description.includes(".housekeeper/"));
});

test("clean-init: migration copies technology, domain and principles packs, folds area packs, maps replacement packs", () => {
  assert.match(migration, /Technology, domain, `principles` and `clean-research` packs become `docs\/conventions\/<id>\.md`/);
  assert.match(migration, /Area packs fold into their reviewers/);
  assert.match(migration, /`replaces: <tech>`[\s\S]*docs\/conventions\/<tech>\.md/);
});

test("clean-init: proposal lists domain packs and gives every choice a default", () => {
  const proposal = initBody.match(/^### 6\.[\s\S]*?(?=^### 7\.)/m)[0];
  assert.match(proposal, /\*\*Stack and packs:\*\* first the domain pack for each component/);
  assert.ok((proposal.match(/Default/gi) || []).length >= 5);
  assert.match(initBody, /Write what was approved without asking again/);
});

test("clean-init: a check clean today gets no gap", () => {
  assert.match(initBody, /Clean today: it runs on all files, with no baseline and no gap/);
});

const skillsDir = join(root, "plugins/housekeeper/skills");
const readSkill = (name) => readFileSync(join(skillsDir, name, "SKILL.md"), "utf8");
const bodyOf = (text) => text.slice(text.indexOf("\n---\n", 4) + 5);
const descriptionOf = (text) => text.match(/^description: (.*)$/m)[1];
const workText = readSkill("clean-work");
// clean-work's first step: from its heading to the next step heading.
const workFirstStep = (bodyOf(workText).match(/^## 1\.[\s\S]*?(?=^## 2\.)/m) || [""])[0];
const auditFirstStep = (bodyOf(readSkill("clean-audit")).match(/^## 1\.[\s\S]*?(?=^## 2\.)/m) || [""])[0];
const MACHINERY = /\.housekeeper\b|cli\.mjs|ratchet|run-checks|safeguards\.json|checks\.json|profile\.md|project profile|approve --|docs\/housekeeper\//;

test("no skill references 1.2 machinery", () => {
  const skills = readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.ok(workFirstStep.includes(".housekeeper/"), "clean-work's first step offers the migration");
  for (const name of skills) {
    let text = readSkill(name);
    // The two places allowed to name the 1.x layout: clean-init's migration (and its trigger) and clean-work's first step.
    if (name === "clean-init") text = bodyOf(text).replace(migration, "");
    if (name === "clean-work") text = text.replace(workFirstStep, "");
    if (name === "clean-audit") text = text.replace(auditFirstStep, "");
    assert.doesNotMatch(text, MACHINERY, `${name}/SKILL.md`);
    const templates = join(skillsDir, name, "templates");
    if (!existsSync(templates)) continue;
    for (const f of readdirSync(templates)) assert.doesNotMatch(readFileSync(join(templates, f), "utf8"), MACHINERY, `${name}/templates/${f}`);
  }
});

test("using-housekeeper is gone and nothing links to it", () => {
  assert.ok(!existsSync(join(skillsDir, "using-housekeeper")));
  const r = spawnSync("git", ["grep", "-n", "using-housekeeper", "--", "plugins/"], { cwd: root, encoding: "utf8" });
  assert.equal(r.stdout, "");
  assert.equal(r.status, 1, "git grep exits 1 when nothing matches");
});

test("clean-safeguard names the reviewer subagent and the three verdicts", () => {
  const text = readSkill("clean-safeguard");
  assert.ok(text.includes("`<area>-reviewer`"));
  assert.match(text, /subagent/);
  for (const v of ["`Verdict: OK`", "`Verdict: OK with notes`", "`Verdict: BLOCK`"]) assert.ok(text.includes(v), v);
  assert.match(text, /about 30 (changed )?lines/);
  assert.match(text, /plan or the diff/);
  assert.match(text, /without subagents[\s\S]{0,300}\.claude\/agents\/<area>-reviewer\.md/i);
  assert.match(text, /don't ask again[\s\S]{0,200}session/);
  assert.match(text, /Sensitive areas/);
});

test("clean-audit writes gaps and checks decisions first", () => {
  const body = bodyOf(readSkill("clean-audit"));
  const decisions = body.search(/^## \d+\. Check each finding against the decisions/m);
  const gaps = body.search(/^## \d+\. Record the findings as gaps/m);
  assert.ok(decisions > 0 && gaps > decisions, "decisions step comes before the gaps step");
  assert.ok(body.includes("docs/architecture/gaps.md"));
  assert.match(body, /\*\*Found:\*\* <YYYY-MM-DD>, audit/);
  assert.ok(body.includes("docs/architecture/audits/<YYYY-MM-DD>-audit.md"));
  assert.match(body, /never edits code/);
  const template = readFileSync(join(skillsDir, "clean-audit/templates/audit-plan.md"), "utf8");
  assert.ok(template.includes("](../gaps.md)"), "the plan links gap ids to ../gaps.md");
  assert.ok(!template.includes("../../architecture/"));
});

test("clean-work updates docs and gaps in the same change", () => {
  const body = bodyOf(workText);
  assert.match(workFirstStep, /`clean-init`/);
  assert.match(workFirstStep, /stop/i);
  assert.ok(body.includes('"Where things live"'));
  assert.ok(body.includes("`Reusing <x> (<path>)`"));
  assert.ok(body.includes("`No existing <x>; adding <y> in <path> because <reason>`"));
  assert.ok(body.includes("pre-commit run --files <changed files>"));
  assert.match(body, /Checks section/);
  assert.match(body, /same change/);
  assert.match(body, /`AGENTS\.md` Stack/);
  assert.match(body, /\*\*Found:\*\* <YYYY-MM-DD>, work/);
  assert.match(body, /[Dd]elete the gap entries the change fixes/);
  assert.ok(body.includes('`Docs: <files updated>` or `Docs: no change`'));
  assert.match(body, /`clean-safeguard`/);
});

test("clean-research writes a conventions file and its Stack line", () => {
  const body = bodyOf(readSkill("clean-research"));
  assert.ok(body.includes("docs/conventions/<tech>.md"));
  assert.ok(body.includes('<!-- housekeeper pack <id>, versions "<range>", checked <YYYY-MM-DD> -->'));
  assert.match(body, /`AGENTS\.md` Stack/);
  for (const h of ["## Idioms", "## LLM anti-patterns", "## When not to", "## Checks"]) assert.ok(body.includes(h), h);
});

test("work, safeguard, audit and research skills use neutral wording", () => {
  const WEB = /\b(routers?|controllers?|endpoints?|route handlers?|request handlers?|alembic|fastapi|sqlalchemy|django|service layer|repository layer|ORM models?)\b|Depends\(|repositories\//i;
  for (const name of ["clean-work", "clean-safeguard", "clean-audit", "clean-research"]) {
    const files = [join(skillsDir, name, "SKILL.md")];
    const templates = join(skillsDir, name, "templates");
    if (existsSync(templates)) for (const f of readdirSync(templates)) files.push(join(templates, f));
    for (const file of files) {
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        if (!line.includes("<!-- neutral-ok -->")) assert.doesNotMatch(line, WEB, `${file}:${i + 1}`);
      });
    }
  }
});

test("review fixes: no automatic architecture-reviewer, conditional diff re-review, Next id, clean tree, unenforced warning", () => {
  const work = bodyOf(workText), safeguard = bodyOf(readSkill("clean-safeguard")), audit = bodyOf(readSkill("clean-audit"));
  assert.ok(!work.includes("architecture-reviewer") && !safeguard.includes("architecture-reviewer"), "no automatic architecture-reviewer runs");
  assert.match(safeguard, /If the final diff departs from the reviewed plan/);
  assert.match(workFirstStep, /not enforced until they migrate/);
  for (const t of [work, audit]) assert.ok(t.includes("`Next id: G<n>`"));
  assert.match(readFileSync(join(skillsDir, "clean-init/templates/gaps.md"), "utf8"), /^Next id: G\d+$/m);
  assert.match(audit, /working tree has any changes, stop and ask the human to commit or stash/);
});

test("clean-init: setup records existing placement debt as gaps, never as a decision on its own", () => {
  const sorting = (initBody.match(/^7\. \*\*Sort each place the code differs from a pack:\*\*[\s\S]*?(?=^### )/m) || [""])[0];
  assert.ok(sorting, "step 3.7 exists");
  assert.match(sorting, /Setup describes existing code; it never approves it\./);
  assert.match(sorting, /\*\*Placement debt\*\*[^\n]*always becomes `gaps\.md` entries/);
  assert.match(sorting, /Never write one on your own initiative/);
  assert.match(sorting, /quote the line[^\n]*exact condition|exact condition[^\n]*quote the line/i);
  assert.match(sorting, /only for a choice the human makes in the proposal/);
  assert.doesNotMatch(sorting, /covers the case \(quote the line\) or the human says it is deliberate\. Then propose a decision record/);
  const proposal = initBody.match(/^### 6\.[\s\S]*?(?=^### 7\.)/m)[0];
  const debtItem = proposal.match(/^5\. \*\*Debt and decisions:\*\*.*$/m)[0];
  assert.match(debtItem, /Accepting the defaults writes no decision records/);
});

test("clean-work adds tests the testing doc describes, and self-reviews them", () => {
  const body = bodyOf(workText);
  const step4 = body.match(/^## 4\.[\s\S]*?(?=^## 5\.)/m)[0];
  assert.match(step4, /`docs\/architecture\/testing\.md`/);
  for (const c of ["not found", "not allowed", "empty or invalid input", "repeated"]) assert.ok(step4.includes(c), c);
  const step6 = body.match(/^## 6\.[\s\S]*?(?=^## 7\.)/m)[0];
  assert.match(step6, /^\s+- \*\*Tests:\*\*/m);
});

test("clean-init review round 1: scoped layer skipping, per-kind defaults, keep-as-convention exception", () => {
  const sorting = initBody.match(/^7\. \*\*Sort each place the code differs from a pack:\*\*[\s\S]*?(?=^### )/m)[0];
  assert.match(sorting, /A Relax line whose condition the code doesn't meet can't turn placement debt into a convention/);
  assert.doesNotMatch(sorting, /Skipping a layer never moves its work into another one:/);
  assert.match(sorting, /never moves its work into a layer the domain Structure keeps it out of/);
  assert.match(sorting, /always becomes `gaps\.md` entries, unless the human answers "keep this as a convention"/);
  assert.doesNotMatch(sorting, /unless the human explicitly chose it/);
  const debtItem = initBody.match(/^5\. \*\*Debt and decisions:\*\*.*$/m)[0];
  assert.match(debtItem, /placement debt: "new code follows the pack \*\*\(default\)\*\*/i);
  assert.match(debtItem, /consistency debt: "keep the project's style \*\*\(default\)\*\*/i);
  assert.match(debtItem, /Accepting the defaults writes no decision records/);
});

test("clean-work checks reused code against the task's edge cases", () => {
  const body = bodyOf(workText);
  const step3 = body.match(/^## 3\.[\s\S]*?(?=^## 4\.)/m)[0];
  assert.match(step3, /copying code copies its bugs/i);
  for (const c of ["zero or empty", "not found", "not allowed"]) assert.ok(step3.includes(c), c);
  assert.match(step3, /fix it in the shared place[\s\S]{0,120}gap[\s\S]{0,60}guard/);
  const step6 = body.match(/^## 6\.[\s\S]*?(?=^## 7\.)/m)[0];
  assert.match(step6, /\*\*Duplication:\*\*[^\n]*reused code[^\n]*edge cases/);
});

test("a change to a function an area names, or a new check of that kind, runs the reviewer", () => {
  const work = bodyOf(workText), safeguard = bodyOf(readSkill("clean-safeguard"));
  const plan = work.match(/^## 2\.[\s\S]*?(?=^## 3\.)/m)[0];
  const find = safeguard.match(/^## 1\.[\s\S]*?(?=^## 2\.)/m)[0];
  assert.match(plan, /adds or alters a function[^\n]*Sensitive areas/);
  assert.match(plan, /new instance of the same kind of check/);
  assert.match(plan, /reviewer on the plan or diff/);
  assert.match(plan, /ask[^\n]*(prompts|rules)[^\n]*paths/i);
  assert.match(find, /\*\*alters\*\* a function[^\n]*Sensitive areas[^\n]*approval in step 4/);
  assert.match(find, /only \*\*adds\*\* another check[^\n]*no approval[^\n]*step 5/);
  assert.match(find, /ask rules/i);
  assert.doesNotMatch(work, /Only the paths count/);
  assert.doesNotMatch(safeguard, /Only path matches count/);
});

test("clean-work: modelling on a sibling copies its bugs too", () => {
  const body = bodyOf(workText);
  const step3 = body.match(/^## 3\.[\s\S]*?(?=^## 4\.)/m)[0];
  assert.match(step3, /model on a sibling \(a handler, a command, a migration, a scene script\)/);
  const step6 = body.match(/^## 6\.[\s\S]*?(?=^## 7\.)/m)[0];
  assert.match(step6, /\*\*Duplication:\*\*[^\n]*code you modelled on/);
});

test("clean-audit offers the 1.x migration first", () => {
  assert.match(auditFirstStep, /`\.housekeeper\/` exists[^\n]*`clean-init`/);
});

test("clean-init: plain hook runs changed-files checks on staged files, and a re-run merges", () => {
  assert.match(initBody, /staged-files form/);
  assert.doesNotMatch(initBody, /replace what's between them/);
  assert.match(initBody, /If `AGENTS\.md` has the markers, merge into the section between them/);
});

test("clean-work reads every conventions file before code; clean-init copies principles and domain packs", () => {
  const work = readFileSync(join(root, "plugins/housekeeper/skills/clean-work/SKILL.md"), "utf8");
  assert.match(work, /read \*\*every\*\* file in `docs\/conventions\/`/);
  assert.match(initBody, /`principles`\*\* \(`packs\/universal\/`\) is copied to `docs\/conventions\/principles\.md`/);
  assert.match(initBody, /\*\*Domain packs\*\* \(`packs\/domains\/`\) are copied to `docs\/conventions\/<domain>\.md`/);
  assert.match(initBody, /git check-ignore/);
});

test("clean-work: conventions read one file at a time; extraction keeps callers' behaviour", () => {
  const work = readFileSync(join(root, "plugins/housekeeper/skills/clean-work/SKILL.md"), "utf8");
  assert.match(work, /each with its own Read call/);
  assert.match(work, /Don't `cat` them all at once/);
  assert.match(work, /callers you switch to the helper behave exactly as before/);
  assert.match(initBody, /Never call an inline copy "the one to follow"/);
});
