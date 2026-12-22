import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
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

test("clean-init: migration copies only technology packs, folds the rest, maps replacement packs", () => {
  assert.match(migration, /Technology packs and `clean-research` packs become `docs\/conventions\/<id>\.md`/);
  assert.match(migration, /Domain packs fold/);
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
