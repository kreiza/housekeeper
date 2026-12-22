import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, openSync, readSync, closeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const pluginDir = join(root, "plugins/housekeeper");
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}
const files = () => walk(pluginDir).map((f) => relative(pluginDir, f).split(sep).join("/"));

test("plugin holds only Markdown, plugin.json and LICENSE", () => {
  const stray = files().filter((f) => !/\.md$/.test(f) && f !== ".claude-plugin/plugin.json" && f !== "LICENSE");
  assert.deepEqual(stray, []);
});

test("no hooks folder and no shebang files", () => {
  assert.equal(existsSync(join(pluginDir, "hooks")), false);
  const shebang = files().filter((f) => {
    const fd = openSync(join(pluginDir, f), "r");
    const buf = Buffer.alloc(2);
    readSync(fd, buf, 0, 2, 0);
    closeSync(fd);
    return buf.toString() === "#!";
  });
  assert.deepEqual(shebang, []);
});

test("plugin.json and marketplace versions match package.json", () => {
  const pkg = readJson("package.json");
  const plugin = readJson("plugins/housekeeper/.claude-plugin/plugin.json");
  const marketplace = readJson(".claude-plugin/marketplace.json");
  assert.equal(plugin.name, "housekeeper");
  assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
  assert.equal(plugin.version, pkg.version);
  const entry = marketplace.plugins.find((p) => p.name === "housekeeper" && p.source === "./plugins/housekeeper");
  assert.ok(entry, "marketplace lists the plugin");
  assert.equal(entry.version, pkg.version);
});

test("package.json has no dependencies and targets node >= 18", () => {
  const pkg = readJson("package.json");
  assert.ok(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0);
  assert.ok(!pkg.devDependencies || Object.keys(pkg.devDependencies).length === 0);
  assert.equal(pkg.engines.node, ">=18");
});
