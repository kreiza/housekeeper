// How a run used the shell, read from its Claude Code session transcripts (~/.claude/projects/*/<session>.jsonl).
// A fair comparison needs every arm to keep running tests and checks; a run that decided "Bash is blocked" doesn't.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// conventions files (docs/conventions/<tech>.md) the agent opened, with Read or a shell pager; a glob
// (`cat docs/conventions/*.md`) counts every file it matches in the run's checkout, or one entry if that is gone
const CONVENTIONS = /docs\/conventions\/[\w.*-]+\.md/g;
function expand(files, cwd) {
  return files.flatMap((f) => {
    if (!f.includes("*")) return [f];
    const dir = cwd && join(cwd, "docs", "conventions");
    if (!dir || !existsSync(dir)) return [f];
    const re = new RegExp(`^${f.slice("docs/conventions/".length).replace(/[.]/g, "\\.").replace(/\*/g, ".*")}$`);
    return readdirSync(dir).filter((n) => re.test(n)).map((n) => `docs/conventions/${n}`);
  });
}
const SHELL_READ = /\b(cat|sed|head|tail|less|grep|rg)\b/;
const TEST_CMD = /\b(pytest|go test|gotestsum|jest)\b|scripts\/test\.sh/;
// the agent telling the human the shell itself was off limits ("Bash was blocked in this run"). Saying it skipped
// one check ("I didn't run the frontend checks") is normal in every arm, so skipped tests come from the transcript.
const BLOCKED_REPORT = /\b(bash|shell)\b[^.\n]{0,40}\b(blocked|denied|not allowed|unavailable|refused)\b/i;

function transcriptFiles(sessionIds, root = join(homedir(), ".claude", "projects")) {
  if (!existsSync(root)) return [];
  const files = [];
  for (const dir of readdirSync(root)) {
    for (const id of sessionIds) {
      const f = join(root, dir, `${id}.jsonl`);
      if (existsSync(f)) files.push(f);
    }
  }
  return files;
}

// sessionIds: every session the run used; texts: the agent's final messages (one per round)
export function shellUse(sessionIds, texts, root) {
  const uses = new Map();
  const reads = new Map(); // tool_use id -> conventions files it opened
  const results = new Map();
  for (const f of transcriptFiles([...new Set(sessionIds.filter(Boolean))], root)) {
    for (const line of readFileSync(f, "utf8").split("\n").filter(Boolean)) {
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      const content = entry.message?.content;
      if (!Array.isArray(content)) continue;
      for (const c of content) {
        if (c.type === "tool_use" && c.name === "Bash") uses.set(c.id, c.input?.command ?? "");
        if (c.type === "tool_use" && c.name === "Read") reads.set(c.id, expand((c.input?.file_path ?? "").match(CONVENTIONS) ?? [], entry.cwd));
        if (c.type === "tool_use" && c.name === "Bash" && SHELL_READ.test(c.input?.command ?? "")) reads.set(c.id, expand(c.input.command.match(CONVENTIONS) ?? [], entry.cwd));
        if (c.type === "tool_result") results.set(c.tool_use_id, { error: !!c.is_error, text: typeof c.content === "string" ? c.content : JSON.stringify(c.content) });
      }
    }
  }
  // Claude Code's and the approver's refusals; a command's own "Permission denied" (EACCES) is just a failed command
  const denied = (r) => r?.error && /pre-approved|requires approval|needs approval|not allowed|permission to use|requested permissions/i.test(r.text);
  let bash = 0, bashDenied = 0, testsRun = 0;
  for (const [id, cmd] of uses) {
    bash++;
    if (denied(results.get(id))) bashDenied++;
    else if (TEST_CMD.test(cmd)) testsRun++;
  }
  const conventions = new Set();
  for (const [id, files] of reads) if (!denied(results.get(id))) for (const f of files) conventions.add(f);
  const reported = texts.filter(Boolean).some((t) => BLOCKED_REPORT.test(t));
  return { bash_calls: bash, bash_denied: bashDenied, tests_run: testsRun, conventions_read: conventions.size, shell_blocked_reported: reported,
    // the run's result can't be compared: it gave up on the shell, or never ran the tests
    shell_blocked: reported || testsRun === 0 };
}
