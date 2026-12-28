import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { shellUse } from "../bench/shell-use.mjs";

function transcript(root, id, calls) {
  const dir = join(root, "-tmp-work");
  mkdirSync(dir, { recursive: true });
  const lines = calls.flatMap(([cmd, result, error], i) => [
    { message: { content: [{ type: "tool_use", id: `t${i}`, name: "Bash", input: { command: cmd } }] } },
    { message: { content: [{ type: "tool_result", tool_use_id: `t${i}`, is_error: error, content: result }] } },
  ]);
  writeFileSync(join(dir, `${id}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n"));
}

test("shellUse counts tests run and denials, and flags a run that gave up on the shell", () => {
  const root = mkdtempSync(join(tmpdir(), "bench-shell-"));
  try {
    transcript(root, "s1", [
      ["cd backend && uv run pytest -q", "5 passed", false],
      ["python3 - <<EOF", "This command isn't pre-approved in this run, so only this call was refused.", true],
    ]);
    assert.deepEqual(shellUse(["s1"], ["Done. I didn't run the frontend checks."], root),
      { bash_calls: 2, bash_denied: 1, tests_run: 1, conventions_read: 0, shell_blocked_reported: false, shell_blocked: false });

    transcript(root, "s2", [["go vet ./... ; echo ok", "The following part requires approval: echo ok", true]]);
    const gaveUp = shellUse(["s2"], ["Bash was blocked in this run, so none of the checks have run."], root);
    assert.equal(gaveUp.tests_run, 0);
    assert.equal(gaveUp.shell_blocked_reported, true);
    assert.equal(gaveUp.shell_blocked, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a filesystem 'Permission denied' is a failed command, not a Bash denial", () => {
  const root = mkdtempSync(join(tmpdir(), "bench-shell-"));
  try {
    transcript(root, "s3", [
      ["cat /root/secret", "cat: /root/secret: Permission denied", true],
      ["ls", "Permission to use Bash with command ls has been denied.", true],
    ]);
    const r = shellUse(["s3"], [""], root);
    assert.equal(r.bash_calls, 2);
    assert.equal(r.bash_denied, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("conventions_read counts distinct conventions files opened with Read or a shell pager, not refused ones", () => {
  const root = mkdtempSync(join(tmpdir(), "bench-shell-"));
  try {
    const dir = join(root, "-tmp-work");
    mkdirSync(dir, { recursive: true });
    const use = (id, name, input) => ({ message: { content: [{ type: "tool_use", id, name, input }] } });
    const res = (id, error, content) => ({ message: { content: [{ type: "tool_result", tool_use_id: id, is_error: error, content }] } });
    const lines = [
      use("a", "Read", { file_path: "/w/repo/docs/conventions/go.md" }), res("a", false, "..."),
      use("b", "Bash", { command: "cat docs/conventions/go.md docs/conventions/principles.md" }), res("b", false, "..."),
      use("c", "Bash", { command: "sed -n 1,40p docs/conventions/gorm.md; echo" }), res("c", true, "The following part requires approval: echo"),
      use("d", "Read", { file_path: "/w/repo/docs/architecture/overview.md" }), res("d", false, "..."),
    ];
    writeFileSync(join(dir, "s4.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n"));
    assert.equal(shellUse(["s4"], [""], root).conventions_read, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("conventions_read expands a glob against the run's checkout", () => {
  const root = mkdtempSync(join(tmpdir(), "bench-shell-"));
  try {
    const dir = join(root, "-tmp-work");
    const cwd = join(root, "checkout");
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(cwd, "docs", "conventions"), { recursive: true });
    for (const n of ["go.md", "gorm.md", "principles.md"]) writeFileSync(join(cwd, "docs", "conventions", n), "");
    const lines = [
      { cwd, message: { content: [{ type: "tool_use", id: "a", name: "Bash", input: { command: "cat docs/conventions/*.md | head -400" } }] } },
      { cwd, message: { content: [{ type: "tool_result", tool_use_id: "a", is_error: false, content: "..." }] } },
    ];
    writeFileSync(join(dir, "s5.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n"));
    assert.equal(shellUse(["s5"], [""], root).conventions_read, 3);
    rmSync(cwd, { recursive: true, force: true });
    assert.equal(shellUse(["s5"], [""], root).conventions_read, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
