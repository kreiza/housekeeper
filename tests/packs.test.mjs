import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { loadPacks, validatePacks, detectPacks, composeOrder } from "../scripts/packs.mjs";

const fx = (n) => fileURLToPath(new URL(`./fixtures/${n}/`, import.meta.url));
const cli = fileURLToPath(new URL("../scripts/cli.mjs", import.meta.url));
let dir;

const TECH = "## Idioms\nx\n## LLM anti-patterns\nx\n## When not to\nx\n## Checks\nx\n";
const structure = (n) => `## Structure\n\n${Array.from({ length: n }, (_, i) => `- line ${i + 1}`).join("\n")}\n\n`;
const DOMAIN = `## Priorities\nx\n${structure(10)}## Relax\nx\n## LLM anti-patterns\nx\n`;
function pack(name, fm, body) {
  writeFileSync(join(dir, `${name}.md`), `---\nid: ${name}\n${fm}\nsummary: s\n---\n${body}`);
}

before(() => {
  dir = mkdtempSync(join(tmpdir(), "packs-"));
  pack("universal-x", "layer: universal", "## Principles\nx\n## When not to\nx\n");
  pack("python-x", "layer: technology\nkind: language\nversions: 3.x\nupstream: pypi:x\nchecked: 2026-12-20\ndetect:\n  files: [pyproject.toml]", TECH);
  pack(
    "fastapi-x",
    "layer: technology\nkind: framework\nversions: 0.x\nupstream: pypi:x\nchecked: 2026-12-20\nextends: [python-x]\ndetect:\n  files: [pyproject.toml]\n  contains: [FastAPI]",
    TECH,
  );
  pack("billing-x", 'layer: area\ndetect:\n  paths: ["**/billing*"]', "## Review brief\nx\n## Sensitive paths\nx\n");
  pack("vue-x", "layer: technology\nkind: framework\nversions: 3.x\nupstream: pypi:x\nchecked: 2026-12-20\nextends: [python-x]\ndetect:\n  files: [package.json]", TECH);
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("temp packs validate cleanly", () => assert.deepEqual(validatePacks(loadPacks(dir)), []));

test("packs-bad reports each error", () => {
  const errs = validatePacks(loadPacks(fx("packs-bad"))).join("\n");
  assert.match(errs, /missing-checks\.md: missing section "Checks"/);
  assert.match(errs, /bad-extends\.md: extends unknown pack "nope"/);
  assert.match(errs, /file-name\.md: id must equal file name/);
  assert.match(errs, /too-long\.md: exceeds 150 lines/);
});

test("framework needs extends; library may omit", () => {
  const base = { layer: "technology", versions: "1.x", upstream: "pypi:x", checked: "2026-12-20", summary: "s", extends: [], detect: {}, body: TECH, lines: 10 };
  const fw = { ...base, id: "a", kind: "framework", path: "a.md" };
  const lib = { ...base, id: "b", kind: "library", path: "b.md" };
  const errs = validatePacks([fw, lib]);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /^a\.md: .*extends/);
});

test("loadPacks on missing dir returns []", () => assert.deepEqual(loadPacks(join(dir, "nope")), []));

test("detectPacks order and suggested flags", () => {
  const res = detectPacks(fx("fastapi-billing"), loadPacks(dir));
  assert.deepEqual(res.map((r) => r.id), ["universal-x", "python-x", "fastapi-x", "billing-x"]);
  const by = Object.fromEntries(res.map((r) => [r.id, r.suggested]));
  assert.deepEqual(by, { "universal-x": false, "python-x": false, "fastapi-x": false, "billing-x": true });
});

test("composeOrder adds ancestors first", () => {
  const out = composeOrder(loadPacks(dir), ["fastapi-x"]).map((p) => p.id);
  assert.deepEqual(out, ["python-x", "fastapi-x"]);
});

test("cli check-packs", () => {
  const bad = spawnSync("node", [cli, "check-packs", fx("packs-bad")], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /extends unknown pack/);
  const good = spawnSync("node", [cli, "check-packs", dir], { encoding: "utf8" });
  assert.equal(good.status, 0);
  assert.equal(spawnSync("node", [cli, "bogus"], { encoding: "utf8" }).status, 2);
});

test("a researched pack that replaces a plugin pack validates", () => {
  const d = mkdtempSync(join(tmpdir(), "packs-replaces-"));
  try {
    writeFileSync(join(d, "python.md"), `---\nid: python\nlayer: technology\nkind: language\nversions: 3.x\nupstream: pypi:x\nchecked: 2026-12-20\nsummary: s\n---\n${TECH}`);
    writeFileSync(
      join(d, "fastapi-0-75.md"),
      `---\nid: fastapi-0-75\nlayer: technology\nkind: framework\nversions: ">=0.75 <0.76"\nupstream: pypi:x\nchecked: 2026-12-20\nextends: [python]\nreplaces: fastapi\nsummary: s\n---\n${TECH}`,
    );
    assert.deepEqual(validatePacks(loadPacks(d)), []);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("applies: inline list validates on technology; non-list or area use fails", () => {
  const mk = (name, fm, body) => {
    const d = mkdtempSync(join(tmpdir(), "packs-applies-"));
    writeFileSync(join(d, `${name}.md`), `---\nid: ${name}\n${fm}\nsummary: s\n---\n${body}`);
    try {
      return validatePacks(loadPacks(d)).join("\n");
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };
  const tech = "layer: technology\nkind: language\nversions: 3.x\nupstream: pypi:x\nchecked: 2026-12-20\n";
  assert.equal(mk("a-x", `${tech}applies: ["**/*.py"]`, TECH), "");
  assert.match(mk("b-x", `${tech}applies: "**/*.py"`, TECH), /applies/);
  assert.match(mk("c-x", `${tech}applies: []`, TECH), /applies/);
  assert.match(mk("d-x", 'layer: area\napplies: ["**/*.py"]', "## Review brief\nx\n## Sensitive paths\nx\n"), /applies/);
});

test("technology packs need upstream, a real checked date and a parseable versions range", () => {
  const mk = (fm, layer = "technology", body = TECH) => {
    const d = mkdtempSync(join(tmpdir(), "packs-fresh-"));
    writeFileSync(join(d, "t-x.md"), `---\nid: t-x\nlayer: ${layer}\n${fm}\nsummary: s\n---\n${body}`);
    try {
      return validatePacks(loadPacks(d)).join("\n");
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  };
  const kv = { kind: "language", versions: '">=3.10"', upstream: "endoflife:python", checked: "2026-12-20" };
  const fm = (over) => Object.entries({ ...kv, ...over }).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join("\n");
  assert.equal(mk(fm({})), "");
  for (const u of ["npm:@nestjs/core", "pypi:fastapi", "maven:org.hibernate.orm:hibernate-core", "nuget:Microsoft.EntityFrameworkCore", "go:github.com/go-chi/chi/v5", "crates:serde"]) {
    assert.equal(mk(fm({ upstream: u })), "", u);
  }
  assert.match(mk(fm({ upstream: undefined })), /upstream/);
  assert.match(mk(fm({ checked: undefined })), /checked/);
  assert.match(mk(fm({ checked: "2026-13-01" })), /checked/);
  assert.match(mk(fm({ checked: "2026-02-30" })), /checked/);
  assert.match(mk(fm({ versions: '"^1.2"' })), /versions/);
  assert.match(mk(fm({ upstream: '"pip:x"' })), /upstream/);
  assert.match(mk(fm({ upstream: "maven:only-group" })), /upstream/);
  assert.equal(mk("", "domain", DOMAIN), "");
  assert.equal(mk("", "area", "## Review brief\nx\n## Sensitive paths\nx\n"), "");
  assert.equal(mk("", "universal", "## Principles\nx\n## When not to\nx\n"), "");
});

// ---- final review fixes (F5) ----
test("F5: applies items must be non-empty strings", () => {
  const base = { id: "a-x", path: "a-x.md", layer: "technology", kind: "language", versions: "1.x", upstream: "pypi:x", checked: "2026-12-01", summary: "s", extends: [], detect: {}, body: TECH, lines: 10 };
  for (const applies of [[""], ["  "], [3], ["**/*.py", ""]]) {
    assert.match(validatePacks([{ ...base, applies }]).join("\n"), /applies items must be non-empty strings/, JSON.stringify(applies));
  }
  assert.deepEqual(validatePacks([{ ...base, applies: ["**/*.py"] }]), []);
});

test("F5: upstream/checked/versions are only for technology packs", () => {
  const domain = { id: "d-x", path: "d-x.md", layer: "domain", summary: "s", extends: [], detect: {}, body: DOMAIN, lines: 30 };
  assert.deepEqual(validatePacks([domain]), []);
  for (const key of ["upstream", "checked", "versions"]) {
    assert.match(validatePacks([{ ...domain, [key]: "x" }]).join("\n"), new RegExp(`${key} is only allowed on technology packs`));
  }
});

test("F5: checked may not be in the future", () => {
  const base = { id: "a-x", path: "a-x.md", layer: "technology", kind: "language", versions: "1.x", upstream: "pypi:x", summary: "s", extends: [], detect: {}, body: TECH, lines: 10 };
  const now = new Date("2026-12-20T12:00:00Z");
  assert.match(validatePacks([{ ...base, checked: "2027-01-05" }], { now }).join("\n"), /checked "2027-01-05" is in the future/);
  assert.deepEqual(validatePacks([{ ...base, checked: "2026-12-20" }], { now }), []);
  assert.deepEqual(validatePacks([{ ...base, checked: "2026-12-21" }], { now }), [], "one day of slack for time zones");
});

test("tool kind and github upstream are valid; unknown kind is not", () => {
  const base = { layer: "technology", versions: ">=3.14 <5", checked: "2026-12-20", summary: "s", extends: [], detect: {}, body: TECH, lines: 10 };
  const tool = { ...base, id: "t", kind: "tool", upstream: "github:helm/helm", path: "t.md" };
  const bad = { ...base, id: "u", kind: "platform", upstream: "github:helm/helm", path: "u.md" };
  const noRepo = { ...base, id: "v", kind: "tool", upstream: "github:helm", path: "v.md" };
  const errs = validatePacks([tool, bad, noRepo]);
  assert.equal(errs.length, 2, errs.join("\n"));
  assert.match(errs[0], /^u\.md: kind must be one of language, framework, library, tool/);
  assert.match(errs[1], /^v\.md: upstream "github:helm"/);
});

test("domain pack without Structure is rejected", () => {
  const p = { id: "d-x", path: "d-x.md", layer: "domain", summary: "s", extends: [], detect: {}, body: "## Priorities\nx\n## Relax\nx\n## LLM anti-patterns\nx\n", lines: 10 };
  assert.match(validatePacks([p]).join("\n"), /missing section "Structure"/);
});

test("Structure longer than 20 lines is rejected", () => {
  const p = { id: "d-x", path: "d-x.md", layer: "domain", summary: "s", extends: [], detect: {}, lines: 40 };
  const body = (n) => `## Priorities\nx\n${structure(n)}## Relax\nx\n## LLM anti-patterns\nx\n`;
  assert.match(validatePacks([{ ...p, body: body(21) }]).join("\n"), /Structure must be 10–20 lines/);
  assert.match(validatePacks([{ ...p, body: body(9) }]).join("\n"), /Structure must be 10–20 lines/);
  assert.deepEqual(validatePacks([{ ...p, body: body(20) }]), []);
  assert.deepEqual(validatePacks([{ ...p, body: body(10) }]), []);
});

test("loadPacks skips the generated INDEX.md", () => {
  const d = mkdtempSync(join(tmpdir(), "packs-index-"));
  try {
    writeFileSync(join(d, "INDEX.md"), "<!-- generated -->\n| id |\n");
    assert.deepEqual(loadPacks(d), []);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("pack bodies don't reference 1.2 machinery", () => {
  const d = mkdtempSync(join(tmpdir(), "packs-machinery-"));
  try {
    const tech = "layer: technology\nkind: language\nversions: 3.x\nupstream: pypi:x\nchecked: 2026-12-20\n";
    const body = TECH.replace("## Checks\nx\n", "## Checks\nExisting violations go in `.housekeeper/baselines/ruff.json`.\n");
    writeFileSync(join(d, "a-x.md"), `---\nid: a-x\n${tech}summary: s\n---\n${body}`);
    assert.match(validatePacks(loadPacks(d)).join("\n"), /a-x\.md: references removed 1\.2 machinery/);
    const ok = TECH.replace("## Checks\nx\n", "## Checks\nUse the production profile, the restricted profile and `profile: production`.\n");
    writeFileSync(join(d, "a-x.md"), `---\nid: a-x\n${tech}summary: s\n---\n${ok}`);
    assert.deepEqual(validatePacks(loadPacks(d)), []);
    writeFileSync(join(d, "a-x.md"), `---\nid: a-x\n${tech}summary: s\n---\n${TECH.replace("## Checks\nx\n", "## Checks\nRecord why in the profile.\n")}`);
    assert.match(validatePacks(loadPacks(d)).join("\n"), /references removed 1\.2 machinery \("in the profile"\)/);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("every technology pack's Checks has a pre-commit yaml block and an Existing violations line", () => {
  const real = fileURLToPath(new URL("../plugins/housekeeper/skills/clean-init/packs/", import.meta.url));
  const bad = [];
  for (const p of loadPacks(real).filter((p) => p.layer === "technology")) {
    const checks = p.body.split(/^## Checks\s*$/m)[1]?.split(/^## /m)[0] ?? "";
    const yaml = [...checks.matchAll(/^```yaml\n([\s\S]*?)^```/gm)].some((m) => /repos:|- repo:/.test(m[1]));
    const existing = /^\*\*Existing violations:\*\*/m.test(checks);
    if (!yaml || !existing) bad.push(`${p.path}${yaml ? "" : " (no pre-commit yaml)"}${existing ? "" : " (no Existing violations line)"}`);
  }
  assert.deepEqual(bad, []);
});

test("thin-CRUD exceptions still keep storage calls out of the handler", () => {
  const real = fileURLToPath(new URL("../plugins/housekeeper/skills/clean-init/packs/", import.meta.url));
  const bad = [];
  for (const p of loadPacks(real).filter((p) => p.layer === "technology" || p.id === "backend-service")) {
    const prose = p.body.replace(/^```[\s\S]*?^```/gm, "");
    for (const line of prose.split("\n").filter((l) => /thin[- ]crud/i.test(l))) {
      if (!/\bnever\b/i.test(line)) bad.push(`${p.path}: ${line.slice(0, 60)}`);
    }
  }
  assert.deepEqual(bad, []);
  const backend = loadPacks(real).find((p) => p.id === "backend-service");
  assert.match(backend.body, /Thin CRUD may skip the service layer\.\*\*[^\n]*never calls the session, the ORM's query API or SQL itself/);
});

test("thin-CRUD exceptions are recorded in the component doc, not a decision record", () => {
  const real = fileURLToPath(new URL("../plugins/housekeeper/skills/clean-init/packs/", import.meta.url));
  const bad = [];
  for (const p of loadPacks(real)) {
    for (const line of p.body.split("\n").filter((l) => /thin[- ]crud/i.test(l))) {
      if (/decision record|docs\/decisions/i.test(line)) bad.push(`${p.path}: ${line.trim().slice(0, 70)}`);
    }
  }
  assert.deepEqual(bad, []);
});
