// Which files a setup run wrote, so make-setup.sh commits those and not what prep left behind.
// usage: node setup-files.mjs snapshot <file>   (before setup: record every dirty or untracked path and its content)
//        node setup-files.mjs changed <file>    (after setup: print the paths setup changed, NUL-separated)
// A prep-dirtied file counts only if setup changed it again; it is then committed with prep's change included.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

// Paths from `git status -z`: NUL-separated, never quoted; a rename or copy carries its source path next.
function dirtyPaths(cwd) {
  const r = spawnSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git status failed: ${r.stderr}`);
  const parts = r.stdout.split("\0").filter(Boolean);
  const paths = [];
  for (let i = 0; i < parts.length; i++) {
    const [xy, path] = [parts[i].slice(0, 2), parts[i].slice(3)];
    paths.push(path);
    if (/[RC]/.test(xy)) paths.push(parts[++i]);
  }
  return paths;
}

const contentOf = (cwd, path) => {
  const abs = join(cwd, path);
  return existsSync(abs) ? createHash("sha1").update(readFileSync(abs)).digest("hex") : null;
};

export function snapshot(cwd) {
  return Object.fromEntries(dirtyPaths(cwd).map((p) => [p, contentOf(cwd, p)]));
}

export function changedSince(before, cwd) {
  const now = [...new Set(dirtyPaths(cwd))];
  return now.filter((p) => !(p in before) || before[p] !== contentOf(cwd, p)).sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, file] = process.argv.slice(2);
  if (cmd === "snapshot") writeFileSync(file, JSON.stringify(snapshot(process.cwd())));
  else if (cmd === "changed") process.stdout.write(changedSince(JSON.parse(readFileSync(file, "utf8")), process.cwd()).map((p) => `${p}\0`).join(""));
  else {
    console.error("usage: setup-files.mjs snapshot|changed <file>");
    process.exit(2);
  }
}
