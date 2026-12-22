import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const templates = fileURLToPath(new URL("../plugins/housekeeper/skills/clean-init/templates/", import.meta.url));
const read = (name) => readFileSync(join(templates, name), "utf8");

test("agents-section.md is <= 60 lines and has both markers", () => {
  const text = read("agents-section.md");
  assert.ok(text.replace(/\n$/, "").split("\n").length <= 60);
  assert.ok(text.includes("<!-- housekeeper:start -->"));
  assert.ok(text.includes("<!-- housekeeper:end -->"));
});

test("no CI pipeline template ships", () => {
  assert.equal(existsSync(join(templates, "github-workflow.yml")), false);
});
