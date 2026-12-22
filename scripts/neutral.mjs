// Neutral-wording lint: shared skills, templates and packs must not lean on web-architecture vocabulary.
// Every line is linted, fenced code blocks included, so pack authors reword examples rather than add markers.
// Detection data is skipped: frontmatter `detect:` and `applies:` values, and backticked globs in the
// list items under a `## Sensitive paths` heading (the prose around those globs is still linted).
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter } from "./frontmatter.mjs";

// Word-bounded and case-insensitive. Plain "repository" (a git repository) is deliberately not listed.
const TERMS = [
  String.raw`routers?`,
  String.raw`controllers?`,
  String.raw`endpoints?`,
  String.raw`route handlers?`,
  String.raw`request handlers?`,
  String.raw`alembic`,
  String.raw`fastapi`,
  String.raw`sqlalchemy`,
  String.raw`django`,
  String.raw`Depends\(`,
  String.raw`service layer`,
  String.raw`repository layer`,
  String.raw`repositories/`,
  String.raw`ORM models?`,
];
// \b only works next to word characters, so terms ending in "(" or "/" get no trailing boundary.
const bounded = (t) => (/(\\\(|\/)$/.test(t) ? String.raw`\b${t}` : String.raw`\b${t}\b`);
const PATTERN = new RegExp(TERMS.map(bounded).join("|"), "gi");
export const NEUTRAL_OK = "<!-- neutral-ok -->";

export function findWebTerms(text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  let frontmatter = lines[0]?.trim() === "---";
  let detectionKey = false; // inside a frontmatter `detect:` or `applies:` entry
  let sensitivePaths = false;
  lines.forEach((line, i) => {
    if (frontmatter) {
      if (i > 0 && line.trim() === "---") {
        frontmatter = false;
        return;
      }
      if (/^\S/.test(line)) detectionKey = /^(detect|applies):/.test(line);
      if (detectionKey) return;
    } else if (/^##\s/.test(line)) {
      sensitivePaths = /^##\s+Sensitive paths\s*$/i.test(line);
    }
    if (line.includes(NEUTRAL_OK)) return;
    const linted = sensitivePaths && /^\s*[-*]\s/.test(line) ? line.replace(/`[^`]*`/g, "") : line;
    for (const m of linted.matchAll(PATTERN)) hits.push({ line: i + 1, term: m[0] });
  });
  return hits;
}

const md = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => join(dir, f)) : []);

// Files the lint covers: every SKILL.md and skill template, universal and area packs, and language packs.
export function neutralScope(pluginDir) {
  const skillsDir = join(pluginDir, "skills");
  const files = [];
  for (const skill of readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const skillFile = join(skillsDir, skill, "SKILL.md");
    if (existsSync(skillFile)) files.push(skillFile);
    files.push(...md(join(skillsDir, skill, "templates")));
    const packs = join(skillsDir, skill, "packs");
    files.push(...md(join(packs, "universal")), ...md(join(packs, "areas")));
    files.push(...md(join(packs, "tech")).filter((f) => parseFrontmatter(readFileSync(f, "utf8")).data.kind === "language"));
  }
  return files;
}
