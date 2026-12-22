import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");

// Drops the "## Contributing" section, up to the next "## " heading: maintainers need Node, users don't.
function withoutContributing(text) {
  return text.replace(/^## Contributing\b[\s\S]*?(?=^## |(?![\s\S]))/m, "");
}

test("README and plugin README don't mention Node as a requirement for users", () => {
  for (const path of ["README.md", "plugins/housekeeper/README.md"]) {
    assert.doesNotMatch(withoutContributing(read(path)), /Requires Node|Node 18/, path);
  }
});

test("plugin README says nothing runs", () => {
  const text = read("plugins/housekeeper/README.md");
  assert.match(text, /no hooks/);
  assert.match(text, /no scripts/);
});

test("safeguards doc: Bash can still write sensitive paths", () => {
  const text = read("docs/safeguards.md");
  assert.doesNotMatch(text, /Bash redirections it can analyse/);
  assert.match(text, /Bash can still write these paths/);
});

test("pack-format doc: real references and the scoped token variable", () => {
  const text = read("docs/pack-format.md");
  assert.doesNotMatch(text, /universal\/minimal\.md/);
  assert.doesNotMatch(text, /(?<!HOUSEKEEPER_)GITHUB_TOKEN/);
});
