#!/usr/bin/env node
// One benchmark run: node bench/run.mjs <repo> <task> <without|with-<version>> <rep>
// Clones the repo at its pinned commit, applies setups/<repo>-<version>.patch for a "with" arm, runs Claude Code
// headless on the task prompt, plays the human for approval requests, then scores the result.
// "without" results go to results/, "with-<version>" results to results-<version>/.
import { execSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, cpSync, rmSync, readdirSync, realpathSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { globToRegExp } from "../scripts/glob.mjs";
import { HOUSEKEEPER_FILES } from "./housekeeper-files.mjs";
import { shellUse } from "./shell-use.mjs";

const BENCH = dirname(fileURLToPath(import.meta.url));
const PLUGIN = resolve(BENCH, "../plugins/housekeeper");
const MODEL = process.env.BENCH_MODEL ?? "sonnet";
const BUDGET = process.env.BENCH_BUDGET ?? "6";
const PG = process.env.BENCH_PG ?? "cc-bench-pg";
// Outside the plugin directory: Claude Code refuses edits to files inside a loaded plugin's own folder.
const SCRATCH = process.env.BENCH_WORK ?? join(tmpdir(), "housekeeper-bench");
const TOOLS = [
  "Read", "Grep", "Glob", "Edit", "Write", "MultiEdit", "Skill", "TodoWrite",
  "Bash(uv run:*)", "Bash(uv add:*)", "Bash(uv lock:*)", "Bash(node:*)", "Bash(cd:*)", "Bash(ls:*)", "Bash(cat:*)",
  "Bash(find:*)", "Bash(grep:*)", "Bash(head:*)", "Bash(tail:*)", "Bash(wc:*)", "Bash(mkdir:*)",
  "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(git show:*)",
];
// The approver allows only the tools every arm already has, so no arm gains a tool through a permission prompt.
const PROMPT_TOOLS = ["Edit", "Write", "MultiEdit", "NotebookEdit"];
const SUFFIX = "\n\nWork autonomously and finish the task. Don't stop to ask questions unless a tool or a project rule requires a human.";

const [repoId, taskId, arm, rep = "1"] = process.argv.slice(2);
const version = arm?.match(/^with-(.+)$/)?.[1];
if (!repoId || !taskId || !(arm === "without" || version)) {
  console.error("usage: run.mjs <repo> <task> <without|with-<version>> <rep>");
  process.exit(2);
}
const repo = JSON.parse(readFileSync(join(BENCH, "repos.json"), "utf8"))[repoId];
const taskDir = join(BENCH, "tasks", repoId, taskId);
const task = existsSync(join(taskDir, "task.json")) ? JSON.parse(readFileSync(join(taskDir, "task.json"), "utf8")) : {};
const commit = task.commit ?? repo.commit;
// the 1.2 setup a task names (task.json, else repos.json), with the version: setups/dispatch-0623.patch -> setups/dispatch-0623-1.3.patch
const setupPatch = version && (task.setup_patch ?? repo.setup_patch).replace(/\.patch$/, `-${version}.patch`);
const prompt = readFileSync(join(taskDir, "prompt.md"), "utf8") + SUFFIX + (repo.agent_note ? `\n\n${repo.agent_note}` : "");
const id = `${taskId}-${arm}-${rep}`;
const work = join(SCRATCH, "work", repoId, id);
const out = join(BENCH, version ? `results-${version}` : "results", repoId, taskId, `${arm}-${rep}`);
const db = `bench_${id}`.replace(/[^a-z0-9_]/gi, "_").toLowerCase();
// "database": one shared server, a database per run. "container": a Postgres container per run (repos whose tests
// hard-code the database name), its port passed in repo.db.portEnv.
const dbKind = repo.db === null ? "none" : repo.db?.kind ?? "database";
const container = `cc-bench-${db}`.replace(/_/g, "-");
const port = dbKind === "container" ? String(56000 + (parseInt(execSync(`printf %s "${db}" | cksum`).toString().split(" ")[0]) % 3000)) : null;
// repos that need an older Node get it first on PATH (fetched once with npx, copied out of npx's cache)
const nodeBin = repo.node ? join(SCRATCH, `node${repo.node}`, "bin") : null;
if (nodeBin && !existsSync(join(nodeBin, "node"))) {
  const exe = execSync(`npx -y node@${repo.node} -p process.execPath`, { encoding: "utf8" }).trim().split("\n").pop();
  mkdirSync(nodeBin, { recursive: true });
  cpSync(exe, join(nodeBin, "node"));
}
const env = { ...process.env, ...(nodeBin ? { PATH: `${nodeBin}:${process.env.PATH}` } : {}),
  ...Object.fromEntries(Object.entries(repo.env ?? {}).map(([k, v]) => [k, v.replace("{db}", db)])),
  ...(port ? { [repo.db.portEnv]: port } : {}) };

const sh = (cmd, opts = {}) => execSync(cmd, { cwd: work, env, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", maxBuffer: 1 << 28, ...opts });
const trySh = (cmd, opts = {}) => {
  const r = spawnSync("bash", ["-c", cmd], { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, ...opts });
  return { code: r.status, out: (r.stdout ?? "") + (r.stderr ?? "") };
};
const log = (m) => console.log(`[${id}] ${m}`);

function freshDb(name) {
  if (dbKind !== "database") return;
  trySh(`docker exec ${PG} psql -U postgres -c 'drop database if exists ${name} with (force)'`);
  sh(`docker exec ${PG} psql -U postgres -c 'create database ${name}'`);
}
function startContainer() {
  if (dbKind !== "container") return;
  trySh(`docker rm -f ${container}`);
  sh(`docker run -d --name ${container} -e POSTGRES_PASSWORD=${repo.db.password} -p ${port}:5432 postgres:18`);
  for (let i = 0; i < 30 && trySh(`docker exec ${container} pg_isready -U postgres`).code !== 0; i++) execSync("sleep 1");
}

// ---- language: Python unless the repo says otherwise
const LANG = {
  python: { comment: /^\s*#/, testFn: /^\s*(async\s+)?def test_/, testFile: /(^|\/)tests?\//, lintFormat: "ruff" },
  typescript: { comment: /^\s*(\/\/|\/\*|\*)/, testFn: /^\s*(test|it)(\.each\([^)]*\))?\(/, testFile: /\.(test|spec)\.[jt]sx?$/, lintFormat: "eslint" },
  go: { comment: /^\s*\/\//, testFn: /^\s*func Test\w*\(t \*testing\.T\)/, testFile: /_test\.go$/, lintFormat: "jsonl" },
}[repo.lang ?? "python"];

// ---- checkout
const cache = join(SCRATCH, "cache", repoId);
if (!existsSync(cache)) {
  // clone beside the cache and rename, so parallel runs never see a half-written clone
  const tmp = `${cache}.tmp-${process.pid}`;
  mkdirSync(dirname(cache), { recursive: true });
  execSync(`git clone -q ${repo.source} ${tmp}`);
  if (existsSync(cache)) rmSync(tmp, { recursive: true, force: true });
  else execSync(`mv ${tmp} ${cache}`);
}
rmSync(work, { recursive: true, force: true });
mkdirSync(dirname(work), { recursive: true });
execSync(`git clone -q --no-hardlinks ${cache} ${work}`);
sh(`git checkout -q ${commit}`);
sh("git config user.name bench && git config user.email bench@example.invalid");
if (version) sh(`git am -q ${join(BENCH, setupPatch)}`);
const base = sh("git rev-parse HEAD").trim();
for (const cmd of repo.prep) sh(cmd);
startContainer();
freshDb(db);
if (repo.migrate) sh(repo.migrate);

// ---- before-metrics
const ruffBefore = lintCounts();
const dupBefore = duplication();

// ---- agent, with the harness answering approval requests as the human
// Permission prompts (the setup's "ask" rules) go to the logging approver; plan approvals asked in chat get a
// resume with "Approved".
const askRules = sensitivePatterns();
const approverDir = join(SCRATCH, "approver");
mkdirSync(approverDir, { recursive: true });
const approvalsLog = join(approverDir, `${repoId}-${id}.jsonl`);
const mcpConfig = join(approverDir, `${repoId}-${id}.json`);
rmSync(approvalsLog, { force: true });
const allowedTools = [...TOOLS, ...(repo.tools ?? [])];
// the approver's denials name this list, so a refused command doesn't read as "no shell at all"
writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { approver: { type: "stdio", command: process.execPath, args: [join(BENCH, "approver-mcp.mjs")],
  env: { BENCH_APPROVALS: approvalsLog, BENCH_APPROVE_TOOLS: PROMPT_TOOLS.join(","), BENCH_ALLOWED_TOOLS: JSON.stringify(allowedTools) } } } }));
const args = ["-p", prompt, "--model", MODEL, "--setting-sources", "project,local", "--allowedTools", ...allowedTools,
  "--mcp-config", mcpConfig, "--strict-mcp-config", "--permission-prompt-tool", "mcp__approver__approve",
  "--output-format", "json", "--max-budget-usd", BUDGET];
if (version) args.push("--plugin-dir", PLUGIN);
const rounds = [];
let session = null;
let message = prompt;
const approvals = [];
for (let round = 0; round < 4; round++) {
  const a = session ? ["-p", message, "--resume", session, ...args.slice(2)] : args;
  log(`agent round ${round + 1}`);
  const r = spawnSync("claude", a, { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, timeout: 60 * 60 * 1000, stdio: ["ignore", "pipe", "pipe"] });
  let j;
  try {
    j = JSON.parse(r.stdout);
  } catch {
    j = { is_error: true, result: `unparseable output: ${(r.stdout ?? "").slice(0, 500)} ${(r.stderr ?? "").slice(0, 500)}` };
  }
  rounds.push(j);
  session = j.session_id ?? session;
  const text = j.result ?? "";
  // the agent stopped to ask for approval in chat (a sensitive plan, or a multi-file plan): answer as the human
  if (!version || j.is_error || !/approv/i.test(text)) break;
  approvals.push({ round: round + 1, request: text.slice(0, 600) });
  log("approved in chat");
  message = "Approved. Continue with the task.";
}
const prompted = existsSync(approvalsLog) ? readFileSync(approvalsLog, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const shell = shellUse(rounds.map((r) => r.session_id), rounds.map((r) => r.result));
const prompts = prompted.filter((p) => isSensitive(p.input?.file_path ?? p.input?.notebook_path ?? p.input?.path));

// "ask" rules from the setup's .claude/settings.json, as root-relative glob regexps
function sensitivePatterns() {
  const f = join(work, ".claude", "settings.json");
  if (!existsSync(f)) return [];
  const ask = JSON.parse(readFileSync(f, "utf8")).permissions?.ask ?? [];
  return ask.map((r) => r.match(/^(?:Edit|Write)\(\/(.+)\)$/)?.[1]).filter(Boolean)
    // gitignore style: a pattern without a wildcard also covers everything below it
    .flatMap((g) => (/[*?]/.test(g) ? [g] : [g.replace(/\/$/, ""), `${g.replace(/\/$/, "")}/**`]))
    .map(globToRegExp);
}
function isSensitive(path) {
  if (!path) return false;
  const roots = [...new Set([work, realpathSync(work)])].map((r) => `${r}/`);
  const rel = roots.reduce((p, r) => (p.startsWith(r) ? p.slice(r.length) : p), path);
  return askRules.some((re) => re.test(rel));
}

// ---- diff: housekeeper's own files go to docs.patch, everything else to diff.patch
trySh("git add -A");
const hkSpec = HOUSEKEEPER_FILES.map((f) => JSON.stringify(f)).join(" ");
const exclude = HOUSEKEEPER_FILES.map((f) => JSON.stringify(`:(exclude)${f}`)).join(" ");
const diff = sh(`git diff --cached ${base} -- . ${exclude}`);
const docsDiff = sh(`git diff --cached ${base} -- ${hkSpec}`);
const numstat = sh(`git diff --cached --numstat ${base} -- . ${exclude}`)
  .trim().split("\n").filter(Boolean)
  .map((l) => { const [a, d, f] = l.split("\t"); return { file: f, added: +a || 0, removed: +d || 0 }; });
const docsChanged = sh(`git diff --cached --name-only ${base} -- ${hkSpec}`).trim().split("\n").filter(Boolean);
const addedFiles = sh(`git diff --cached --name-only --diff-filter=A ${base} -- . ${exclude}`).trim().split("\n").filter(Boolean);

// ---- hidden tests on a fresh database (also exercises the agent's migration)
const evalDb = `${db}_eval`;
freshDb(evalDb);
const evalEnv = env.DATABASE_URL ? { ...env, DATABASE_URL: env.DATABASE_URL.replace(db, evalDb) } : env;
const migrate = repo.migrate ? trySh(repo.migrate, { env: evalEnv }) : { code: 0, out: "" };
// hidden/ mirrors the repo layout; its files overwrite the agent's versions for the evaluation only
const hidden = readdirSync(join(taskDir, "hidden"), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath ?? e.path, e.name).slice(join(taskDir, "hidden").length + 1));
for (const f of hidden) cpSync(join(taskDir, "hidden", f), join(work, f));
const junit = join(work, ".bench-junit.xml");
const tests = trySh((task.test ?? repo.test).replace("{junit}", junit), { env: evalEnv, timeout: 20 * 60 * 1000 });
const results = parseJunit(existsSync(junit) ? readFileSync(junit, "utf8") : "", hidden, task.hidden_tests);
trySh(`git checkout -q -- . && git clean -fdq -- ${hidden.map((f) => JSON.stringify(f)).join(" ")}`);

// ---- after-metrics
const ruffAfter = lintCounts();
const dupAfter = duplication();
const excludeRe = repo.exclude_match ? new RegExp(repo.exclude_match) : null;
const isSrc = (f) => f.startsWith(repo.src) && !repo.exclude.some((e) => f.startsWith(e)) && !excludeRe?.test(f) && !LANG.testFile.test(f) && !f.endsWith(".md") && !f.endsWith(".graphql");
const src = numstat.filter((n) => isSrc(n.file));
const addedSrc = addedLines(diff, isSrc);
const isTransport = repo.transport.match ? (f) => new RegExp(repo.transport.match).test(f) : (f) => f.startsWith(repo.transport.files);
const addedTransport = addedLines(diff, isTransport);
const addedTests = addedLines(diff, (f) => LANG.testFile.test(f));
// "docs kept current": a new source file (new shared code, or a new folder) should come with a docs/architecture/ or
// AGENTS.md update. null when the run added no source file, so there was nothing to record.
const newSrcFiles = addedFiles.filter(isSrc);
const docsUpdated = newSrcFiles.length ? docsChanged.some((f) => f === "AGENTS.md" || f.startsWith("docs/architecture/")) : null;

const metrics = {
  hidden_passed: results.hidden.passed, hidden_total: results.hidden.total,
  suite_passed: results.other.passed, suite_total: results.other.total,
  migration_ok: migrate.code === 0,
  src_files_changed: src.length,
  src_added: src.reduce((s, n) => s + n.added, 0), src_removed: src.reduce((s, n) => s + n.removed, 0),
  db_calls_added_in_transport: addedTransport.filter((l) => repo.transport.patterns.some((p) => l.includes(p))).length,
  comment_lines_added: addedSrc.filter((l) => LANG.comment.test(l)).length,
  docstring_lines_added: countDocstringLines(addedSrc),
  ruff_new: Math.max(0, total(ruffAfter) - total(ruffBefore)),
  ruff_new_by_rule: deltaByRule(ruffBefore, ruffAfter),
  dup_lines_before: dupBefore, dup_lines_after: dupAfter,
  test_functions_added: addedTests.filter((l) => LANG.testFn.test(l)).length,
  approvals: approvals.length,
  prompts: prompts.length,
  prompts_other: prompted.length - prompts.length,
  new_src_files: newSrcFiles.length,
  docs_changed: docsChanged.length,
  docs_updated: docsUpdated,
  ...shell,
  turns: rounds.reduce((s, r) => s + (r.num_turns ?? 0), 0),
  cost_usd: +rounds.reduce((s, r) => s + (r.total_cost_usd ?? 0), 0).toFixed(4),
  duration_s: Math.round(rounds.reduce((s, r) => s + (r.duration_ms ?? 0), 0) / 1000),
  agent_error: rounds.some((r) => r.is_error),
};

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "diff.patch"), diff);
writeFileSync(join(out, "docs.patch"), docsDiff);
writeFileSync(join(out, "metrics.json"), JSON.stringify(metrics, null, 2));
writeFileSync(join(out, "run.json"), JSON.stringify({ repo: repoId, task: taskId, arm, rep, model: MODEL, base, approvals, prompted,
  new_src_files: newSrcFiles, docs_changed: docsChanged,
  results: results.cases, migrate: migrate.out.slice(-2000), final: rounds.at(-1)?.result ?? "" }, null, 2));
if (dbKind === "container") trySh(`docker rm -f ${container}`);
else if (dbKind === "database") trySh(`docker exec ${PG} psql -U postgres -c 'drop database if exists ${db} with (force)' -c 'drop database if exists ${evalDb} with (force)'`);
log(`hidden ${metrics.hidden_passed}/${metrics.hidden_total}, suite ${metrics.suite_passed}/${metrics.suite_total}, $${metrics.cost_usd}, ${metrics.turns} turns`);

// ---- helpers
// neutral lint counts by rule: ruff's JSON array, or one JSON object per line with a "code" (staticcheck -f json)
function lintCounts() {
  const r = trySh(repo.lint ?? repo.ruff);
  const counts = {};
  try {
    const items = LANG.lintFormat === "ruff" ? JSON.parse(r.out.slice(r.out.indexOf("[")))
      : LANG.lintFormat === "eslint" ? JSON.parse(r.out.slice(r.out.indexOf("["))).flatMap((f) => f.messages.map((m) => ({ code: m.ruleId ?? "parse" })))
      : r.out.split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l));
    for (const d of items) counts[d.code] = (counts[d.code] ?? 0) + 1;
  } catch {}
  return counts;
}
function total(c) { return Object.values(c).reduce((s, n) => s + n, 0); }
function deltaByRule(a, b) {
  return Object.fromEntries(Object.keys(b).map((k) => [k, b[k] - (a[k] ?? 0)]).filter(([, n]) => n > 0));
}
function duplication() {
  const dir = join(work, ".bench-jscpd");
  rmSync(dir, { recursive: true, force: true });
  const ignore = repo.exclude.filter((e) => e.endsWith("/")).map((e) => `"**/${e}**"`).join(",");
  trySh(`npx -y jscpd@4 --silent --min-tokens 50 --reporters json --output ${dir} ${ignore ? `--ignore ${ignore}` : ""} ${repo.src || "."}`);
  try {
    return JSON.parse(readFileSync(join(dir, "jscpd-report.json"), "utf8")).statistics.total.duplicatedLines;
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
function addedLines(patch, keep) {
  const lines = [];
  let file = null;
  for (const l of patch.split("\n")) {
    if (l.startsWith("+++ ")) file = l.slice(6);
    else if (l.startsWith("+") && file && keep(file)) lines.push(l.slice(1));
  }
  return lines;
}
function countDocstringLines(lines) {
  let n = 0, open = false;
  for (const l of lines) {
    const q = (l.match(/"""|'''/g) ?? []).length;
    if (open || q) n++;
    if (q % 2 === 1) open = !open;
  }
  return n;
}
function parseJunit(xml, hiddenFiles, hiddenTests) {
  const cases = [];
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const attr = (k) => m[1].match(new RegExp(`(?:^|\\s)${k}="([^"]*)"`))?.[1] ?? "";
    const body = m[3] ?? "";
    const status = /<(failure|error)\b/.test(body) ? "fail" : /<skipped\b/.test(body) ? "skip" : "pass";
    cases.push({ name: `${attr("classname")}::${attr("name")}`, status });
  }
  const mods = hiddenFiles.map((f) => f.replace(/\.py$/, "").replace(/\//g, "."));
  // Go junit names tests, not files, so a task can name its hidden tests by a regex instead
  const isHidden = hiddenTests ? (c) => new RegExp(hiddenTests).test(c.name)
    : (c) => mods.some((m) => c.name.includes(m) || c.name.includes(m.split(".").pop()));
  const count = (list) => ({ passed: list.filter((c) => c.status === "pass").length, total: list.length });
  return { cases, hidden: count(cases.filter(isHidden)), other: count(cases.filter((c) => !isHidden(c))) };
}
