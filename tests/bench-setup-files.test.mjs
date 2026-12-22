import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { snapshot, changedSince } from "../bench/setup-files.mjs";

const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
};

test("changedSince lists what setup wrote: renames, deletions, odd names, and prep files it changed again", () => {
  const root = mkdtempSync(join(tmpdir(), "bench-setup-"));
  try {
    git(root, "init", "-q");
    git(root, "config", "user.name", "t");
    git(root, "config", "user.email", "t@example.invalid");
    for (const f of ["a.txt", "b.txt", "c.txt", "sp ace.txt", "untouched.txt"]) writeFileSync(join(root, f), `${f}\n`);
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "init");

    // prep dirties a tracked file and leaves an untracked one
    writeFileSync(join(root, "a.txt"), "prep\n");
    writeFileSync(join(root, "prep.log"), "log\n");
    writeFileSync(join(root, "untouched.txt"), "prep only\n");
    const before = snapshot(root);

    // setup
    writeFileSync(join(root, "a.txt"), "prep\nsetup\n");
    mkdirSync(join(root, "dir"));
    writeFileSync(join(root, "dir", "new file.md"), "x\n");
    writeFileSync(join(root, "ü.txt"), "x\n");
    writeFileSync(join(root, "sp ace.txt"), "changed\n");
    git(root, "mv", "c.txt", "d.txt");
    unlinkSync(join(root, "b.txt"));

    assert.deepEqual(changedSince(before, root), ["a.txt", "b.txt", "c.txt", "d.txt", "dir/new file.md", "sp ace.txt", "ü.txt"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
