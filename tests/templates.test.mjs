import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const templates = fileURLToPath(new URL("../plugins/housekeeper/skills/clean-init/templates/", import.meta.url));
const read = (name) => readFileSync(join(templates, name), "utf8");
const lines = (text) => text.replace(/\n$/, "").split("\n");

// Fenced blocks with the language and the nearest non-empty line above the fence.
function blocks(text) {
  const out = [];
  const ls = lines(text);
  for (let i = 0; i < ls.length; i++) {
    const open = ls[i].match(/^```(\w*)/);
    if (!open) continue;
    let label = "";
    for (let j = i - 1; j >= 0 && !label; j--) label = ls[j].trim();
    const end = ls.indexOf("```", i + 1);
    if (end < 0) throw new Error(`unclosed fence at line ${i + 1}`);
    out.push({ lang: open[1], label, body: ls.slice(i + 1, end).join("\n") });
    i = end;
  }
  return out;
}

const EXPECTED = [
  "agents-section.md", "overview.md", "component.md", "security.md", "testing.md", "gaps.md",
  "flow.md", "decision.md", "reviewer-agent.md", "architecture-reviewer.md", "settings.md", "pre-commit.md",
];

test("every template exists and is <= 80 lines, except the AGENTS section", () => {
  assert.deepEqual(readdirSync(templates).sort(), [...EXPECTED].sort());
  for (const name of EXPECTED.filter((n) => n !== "agents-section.md")) {
    assert.ok(lines(read(name)).length <= 80, `${name} is over 80 lines`);
  }
});

test("AGENTS section ≤120 lines with headings in order", () => {
  const text = read("agents-section.md");
  assert.ok(lines(text).length <= 120);
  assert.ok(text.startsWith("<!-- housekeeper:start -->"));
  assert.ok(text.trimEnd().endsWith("<!-- housekeeper:end -->"));
  const headings = lines(text).filter((l) => l.startsWith("### "));
  assert.deepEqual(headings, ["### Rules", "### Map", "### Reuse map", "### Stack", "### Sensitive areas", "### Checks", "### Skills"]);
  const rules = text.split("### Rules")[1].split("### Map")[0];
  const items = lines(rules).filter((l) => /^- /.test(l));
  assert.ok(items.length >= 5 && items.length <= 10, `${items.length} rules`);
});

test("reviewer templates: tools Read, Grep, Glob and the verdict line", () => {
  for (const name of ["reviewer-agent.md", "architecture-reviewer.md"]) {
    const text = read(name);
    const front = text.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(front, `${name} starts with frontmatter`);
    assert.match(front[1], /^name: .+$/m);
    assert.match(front[1], /^description: .+$/m);
    assert.match(front[1], /^tools: Read, Grep, Glob$/m);
    const format = text.split("## Output format")[1];
    assert.ok(format, `${name} has an Output format section`);
    const example = blocks(format).find((b) => b.lang === "text");
    assert.ok(example, `${name} has an output example block`);
    const last = example.body.split("\n").filter((l) => l.trim()).at(-1);
    assert.match(last, /^Verdict: (OK|OK with notes|BLOCK)$/);
    assert.ok(!/ask for one/.test(text), `${name} tells a subagent to ask`);
    assert.match(example.body, /\bblocking\b/);
    assert.match(example.body, /\bnon-blocking\b/);
  }
});

test("gaps template has the six fields in order", () => {
  const text = read("gaps.md");
  const fields = ["### G<n>: <title>", "**Where:**", "**What's wrong:**", "**Suggested change:**", "**Area or risk:**", "**Found:**"];
  let at = -1;
  for (const f of fields) {
    const next = text.indexOf(f, at + 1);
    assert.ok(next > at, `${f} missing or out of order`);
    at = next;
  }
});

test("settings template shows a merge that keeps existing keys", () => {
  const json = blocks(read("settings.md")).filter((b) => b.lang === "json");
  const rule = JSON.parse(json[0].body);
  assert.deepEqual(rule, { permissions: { ask: ["Edit(/<path pattern>)"] } });
  const before = JSON.parse(json.find((b) => /^\*\*Before/.test(b.label)).body);
  const after = JSON.parse(json.find((b) => /^\*\*After/.test(b.label)).body);
  assert.ok(before.permissions.allow.length && before.hooks);
  assert.deepEqual(after.permissions.allow, before.permissions.allow);
  assert.deepEqual(after.hooks, before.hooks);
  assert.ok(after.permissions.ask.length > 0);
  assert.ok(after.permissions.ask.every((r) => /^Edit\(\/.+\)$/.test(r)));
});

test("pre-commit template has a yaml and a sh block", () => {
  const bs = blocks(read("pre-commit.md"));
  const yaml = bs.find((b) => b.lang === "yaml");
  const sh = bs.find((b) => b.lang === "sh");
  assert.ok(yaml && /^repos:/m.test(yaml.body));
  assert.ok(sh && sh.body.startsWith("#!/bin/sh\n"));
  assert.match(sh.body, /exit 1/);
});

test("component examples cover three domains side by side", () => {
  const text = read("component.md");
  for (const d of ["backend-service", "game", "cli-tool"]) assert.ok(text.includes(d), `missing ${d}`);
});

test("no CI pipeline template ships", () => {
  assert.equal(existsSync(join(templates, "github-workflow.yml")), false);
});

test("decision template: only for a human's choice; placement debt only when the human kept it", () => {
  const hint = read("decision.md").split("\n")[0];
  assert.match(hint, /only for a choice the human made in the setup proposal or later/i);
  assert.match(hint, /never on your own initiative/i);
  assert.match(hint, /placement debt[^.]*only when the human chose to keep it/i);
  assert.doesNotMatch(hint, /never to permit placement debt/);
});

test("blocks() fails on an unclosed fence instead of looping", () => {
  assert.throws(() => blocks("text\n```sh\necho hi\n"), /unclosed fence at line 2/);
});

test("AGENTS rules and principles: debt listed in gaps.md is not a pattern to follow", () => {
  assert.match(read("agents-section.md"), /existing patterns[^\n]*debt listed in `?docs\/architecture\/gaps\.md`? is not a pattern to follow/i);
  const principles = readFileSync(join(templates, "../packs/universal/principles.md"), "utf8");
  assert.match(principles, /follow the convention[^\n]*debt listed in `?gaps\.md`? is not a pattern to follow/i);
});

const agents = read("agents-section.md");
const section = (name, next) => agents.split(`### ${name}`)[1].split(`### ${next}`)[0];

test("AGENTS rules: patterns scoped to naming, layout, error shape and libraries; a missing check is a bug", () => {
  const rules = section("Rules", "Map");
  assert.match(rules, /patterns for naming, layout, error shape and libraries/);
  assert.match(rules, /A check missing from the code you model on is a bug, not a pattern/);
  assert.match(rules, /At most 10: replace, don't append\./);
  assert.match(rules, /Before editing a sensitive area/);
  assert.doesNotMatch(agents, /Before planning/);
  const principles = readFileSync(join(templates, "../packs/universal/principles.md"), "utf8");
  assert.match(principles, /naming, layout, error shape and libraries/);
  assert.match(principles, /a check missing from the code you model on is a bug, not a (pattern|convention)/i);
});

test("AGENTS sensitive areas name the functions in mixed files; ask prompts stay path-gated", () => {
  const areas = section("Sensitive areas", "Checks");
  assert.match(areas, /^- `<area>`: `<paths>`; functions `<file>:<function>`/m);
  assert.match(areas, /another check of the same kind/);
  assert.match(areas, /each edit to these paths also asks first/);
});

test("AGENTS checks: changed files by default, --all-files only for audits", () => {
  const checks = section("Checks", "Skills");
  assert.doesNotMatch(checks.split("\n").find((l) => l.startsWith("- ")), /--all-files/);
  assert.match(checks, /pre-commit run --files <changed files>/);
});

test("reviewer template: use before editing", () => {
  assert.match(read("reviewer-agent.md"), /^description: .*Use before editing there/m);
});

test("plain git hook has a staged-files form and says when to use it", () => {
  const text = read("pre-commit.md");
  const sh = blocks(text).filter((b) => b.lang === "sh");
  assert.ok(sh.some((b) => b.body.includes("git diff --cached --name-only --diff-filter=ACMR") && /\[ -z "\$files" \] \|\| run /.test(b.body)));
  assert.match(text, /changed files only/);
});

test("AGENTS Reuse map: at most 15 entries, extract instead of copying a sibling's block", () => {
  const text = read("agents-section.md");
  const map = text.split("### Reuse map")[1].split("### Stack")[0];
  assert.match(map, /at most 15 lines/);
  assert.match(map, /extract it into one helper both use instead of copying it/);
});
