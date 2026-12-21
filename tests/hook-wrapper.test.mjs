import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const wrapper = fileURLToPath(new URL("../plugins/housekeeper/hooks/run-hook.sh", import.meta.url));
let base, withNode, noNode, repo, plain;

// A PATH holding only the tools the wrapper may use, plus node in one variant.
function binDir(name, tools) {
  const d = join(base, name);
  mkdirSync(d);
  for (const t of tools) symlinkSync(execFileSync("sh", ["-c", `command -v ${t}`], { encoding: "utf8" }).trim(), join(d, t));
  return d;
}

before(() => {
  base = mkdtempSync(join(tmpdir(), "hk-wrap-"));
  noNode = binDir("bin-nonode", ["sh", "cat", "dirname"]);
  withNode = binDir("bin-node", ["sh", "cat", "dirname", "node"]);
  repo = join(base, "repo");
  mkdirSync(join(repo, ".housekeeper"), { recursive: true });
  writeFileSync(join(repo, ".housekeeper", "safeguards.json"), JSON.stringify({ areas: [] }));
  plain = join(base, "plain");
  mkdirSync(plain);
});
after(() => rmSync(base, { recursive: true, force: true }));

const run = (path, cwd, event, input = {}) =>
  spawnSync("/bin/sh", [wrapper, event], { cwd, env: { PATH: path }, input: JSON.stringify({ cwd, ...input }), encoding: "utf8" });

test("with node, the wrapper runs the hook", () => {
  const r = run(withNode, repo, "session-start");
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /uses housekeeper/);
});

test("without node, session start in a housekeeper repo warns the user and the agent", () => {
  const r = run(noNode, repo, "session-start");
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.match(out.systemMessage, /Node 18\+ isn't installed/);
  assert.match(out.systemMessage, /safeguards and checks are OFF/);
  assert.equal(out.hookSpecificOutput.hookEventName, "SessionStart");
  assert.match(out.hookSpecificOutput.additionalContext, /Tell the user/);
});

test("without node, a subfolder of a housekeeper repo still warns", () => {
  const sub = join(repo, "app", "deep");
  mkdirSync(sub, { recursive: true });
  assert.match(JSON.parse(run(noNode, sub, "session-start").stdout).systemMessage, /OFF/);
});

test("without node, nothing is printed outside a housekeeper repo", () => {
  const r = run(noNode, plain, "session-start");
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("without node, tool calls pass through silently", () => {
  const r = run(noNode, repo, "pre-tool-use", { tool_name: "Edit", tool_input: { file_path: join(repo, "a.py") } });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});

test("hooks.json runs every hook through the wrapper", () => {
  const cfg = JSON.parse(readFileSync(join(dirname(wrapper), "hooks.json"), "utf8"));
  const cmds = Object.values(cfg.hooks).flatMap((groups) => groups.flatMap((g) => g.hooks.map((h) => h.command)));
  assert.ok(cmds.length >= 2);
  for (const c of cmds) assert.match(c, /^sh "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/run-hook\.sh" (session-start|pre-tool-use)$/);
});
