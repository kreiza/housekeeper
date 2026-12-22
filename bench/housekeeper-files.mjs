// Housekeeper 1.3's own files in a repo (the spec's list). Runs keep them out of diff.patch and save them in
// docs.patch; the judge never sees them. Changes to them are scored separately, as "docs kept current".
export const HOUSEKEEPER_FILES = ["AGENTS.md", "CLAUDE.md", "GEMINI.md", "docs/architecture/", "docs/flows/", "docs/decisions/",
  "docs/conventions/", ".claude/", ".pre-commit-config.yaml"];
