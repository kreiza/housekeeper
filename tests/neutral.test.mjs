import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { findWebTerms, neutralScope } from "../scripts/neutral.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const plugin = join(root, "plugins/housekeeper");

test("flags web terms with line numbers", () => {
  assert.deepEqual(findWebTerms("a\nput it in the router\n"), [{ line: 2, term: "router" }]);
});

test("ignores git repository and lines marked neutral-ok", () => {
  assert.deepEqual(findWebTerms("clone the repository"), []);
  assert.deepEqual(findWebTerms("routers, scenes or commands <!-- neutral-ok -->"), []);
});

test("matches case-insensitively, word-bounded, including multi-word and punctuation terms", () => {
  assert.deepEqual(
    findWebTerms("FastAPI app\nuse Depends(get_db)\nthe Service Layer\nsrc/repositories/x\nORM model here\nendpointless"),
    [
      { line: 1, term: "FastAPI" },
      { line: 2, term: "Depends(" },
      { line: 3, term: "Service Layer" },
      { line: 4, term: "repositories/" },
      { line: 5, term: "ORM model" },
    ],
  );
});

test("skips frontmatter detect and applies values, but lints other frontmatter keys", () => {
  const text = [
    "---",
    "id: x",
    'applies: ["**/routers/**"]',
    "detect:",
    '  paths: ["**/alembic/**"]',
    "  contains: [fastapi]",
    "summary: a router pack",
    "---",
    "body",
  ].join("\n");
  assert.deepEqual(findWebTerms(text), [{ line: 7, term: "router" }]);
});

test("skips backticked globs under Sensitive paths, but lints prose there and elsewhere", () => {
  const text = [
    "## Review brief",
    "- `**/alembic/**`",
    "## Sensitive paths",
    "- `**/alembic/**`, `**/migrations/**` (Python)",
    "- `**/controllers/**` (each controller)",
    "Put it in the router.",
  ].join("\n");
  assert.deepEqual(findWebTerms(text), [
    { line: 2, term: "alembic" },
    { line: 5, term: "controller" },
    { line: 6, term: "router" },
  ]);
});

test("scope covers skills, templates, universal, area and language packs only", () => {
  const files = neutralScope(plugin).map((f) => relative(plugin, f));
  assert.ok(files.includes("skills/clean-work/SKILL.md"));
  assert.ok(files.includes("skills/clean-audit/templates/audit-plan.md"));
  assert.ok(files.includes("skills/clean-init/packs/universal/principles.md"));
  assert.ok(files.includes("skills/clean-init/packs/areas/billing.md"));
  assert.ok(files.includes("skills/clean-init/packs/tech/python.md"));
  assert.ok(!files.includes("skills/clean-init/packs/tech/fastapi.md"));
  assert.ok(!files.some((f) => f.includes("/domains/") || f.endsWith("INDEX.md")));
});

test("plugin passes check-neutral", () => {
  const hits = neutralScope(plugin).flatMap((f) =>
    findWebTerms(readFileSync(f, "utf8")).map((h) => `${relative(plugin, f)}:${h.line}: ${h.term}`),
  );
  assert.deepEqual(hits, []);
});

test("check-neutral CLI exits 1 with file:line on a hit, 0 on the real plugin", () => {
  const cli = join(root, "scripts/cli.mjs");
  const dir = mkdtempSync(join(tmpdir(), "neutral-"));
  try {
    mkdirSync(join(dir, "skills/s"), { recursive: true });
    writeFileSync(join(dir, "skills/s/SKILL.md"), "x\nadd an endpoint\n");
    const bad = spawnSync(process.execPath, [cli, "check-neutral", dir], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /SKILL\.md:2: "endpoint"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(spawnSync(process.execPath, [cli, "check-neutral", plugin], { encoding: "utf8" }).status, 0);
});
