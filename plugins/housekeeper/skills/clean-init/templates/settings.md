# `.claude/settings.json`: ask rules for sensitive paths

Claude Code asks the human before each edit to a path that matches a `permissions.ask` rule. One `Edit(...)` rule covers the Edit, Write and NotebookEdit tools. Bash commands and scripts can still write these paths: the reviewer and the human's plan approval are the backstop. "Yes, and don't ask again" lasts until the session ends. In `dontAsk` mode and in headless `claude -p` runs nobody answers the prompt, so the edit is refused. Other agents ignore this file; for them the reviewers and the `AGENTS.md` rules carry the safeguard.

The rule for each sensitive path:

```json
{"permissions": {"ask": ["Edit(/<path pattern>)"]}}
```

- Patterns use gitignore syntax. A leading `/` anchors them to the project root (the directory Claude Code was started in), so `Edit(/src/billing/**)` matches only that folder.
- Write one rule per path in the approved sensitive areas, e.g. `Edit(/src/billing/**)`, `Edit(/firmware/update/**)`, `Edit(/Assets/Scripts/Save/**)`.
- Always anchor with `/`. In ask and deny rules, a bare name matches at any depth, and `dir/**` matches a directory of that name at any depth under the current directory.
- Ask rules beat allow rules: a broad `Edit` allow doesn't skip the prompt.

## Merging

Never replace the file. Read it, and if it doesn't exist start from `{}`.

1. Keep every existing key as it is: `permissions.allow`, `permissions.deny`, `hooks`, `env`, `model` and anything else.
2. Create `permissions` and `permissions.ask` if they are missing.
3. Append each new rule to `permissions.ask` unless the same string is already there. Keep the existing order.
4. Don't move or remove entries, even ones that look like duplicates of the new rules.
5. Write the file back as valid JSON with two-space indentation, and show the human the diff.

If `.claude/settings.local.json` has a conflicting `allow` for the same path, tell the human: ask still wins, but they may want to clean it up.

**Before**, an existing `.claude/settings.json`:

```json
{
  "permissions": {
    "allow": ["Bash(npm test *)", "Bash(git status)"]
  },
  "hooks": {
    "PostToolUse": [
      {"matcher": "Edit", "hooks": [{"type": "command", "command": "./scripts/format-changed.sh"}]}
    ]
  }
}
```

**After** the merge, for sensitive areas `src/billing/` and `firmware/update/`:

```json
{
  "permissions": {
    "allow": ["Bash(npm test *)", "Bash(git status)"],
    "ask": ["Edit(/src/billing/**)", "Edit(/firmware/update/**)"]
  },
  "hooks": {
    "PostToolUse": [
      {"matcher": "Edit", "hooks": [{"type": "command", "command": "./scripts/format-changed.sh"}]}
    ]
  }
}
```
