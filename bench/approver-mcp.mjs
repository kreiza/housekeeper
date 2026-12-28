#!/usr/bin/env node
// Plays the human for Claude Code permission prompts in headless benchmark runs.
// A stdio MCP server with one tool, `approve`, passed to `claude -p --permission-prompt-tool mcp__approver__approve`.
// Each call is appended to $BENCH_APPROVALS (JSONL) as {time, tool_name, input, behavior}.
// $BENCH_APPROVE_TOOLS (comma-separated) limits which tools are allowed; others are denied, as they would be
// without a prompt tool, so the arm gets no tool the other arm lacks. Unset: every tool is allowed.
// A denial refuses only that call, like Claude Code's own -p denial, and says what still works: the run's
// --allowedTools list, from $BENCH_ALLOWED_TOOLS (a JSON array). A bare "Bash is not allowed" made agents stop
// using the shell altogether, tests and checks included.
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const LOG = process.env.BENCH_APPROVALS;
const ALLOWED = process.env.BENCH_APPROVE_TOOLS ? process.env.BENCH_APPROVE_TOOLS.split(",").filter(Boolean) : null;
const PREAPPROVED = process.env.BENCH_ALLOWED_TOOLS ? JSON.parse(process.env.BENCH_ALLOWED_TOOLS) : [];

function denial(toolName) {
  const what = toolName === "Bash" ? "This command isn't" : `This ${toolName} call isn't`;
  const bash = PREAPPROVED.filter((t) => t.startsWith("Bash("));
  const other = PREAPPROVED.filter((t) => !t.startsWith("Bash("));
  return [
    `${what} pre-approved in this run, so only this call was refused.`,
    bash.length
      ? `Bash commands that match the allowed list still work: ${bash.join(", ")}. Each part of a command joined with &&, || or ; must match on its own, so run unlisted parts separately or drop them.`
      : "",
    other.length ? `Other allowed tools: ${other.join(", ")}. Edit files with Edit or Write.` : "Edit files with Edit or Write.",
  ].filter(Boolean).join(" ");
}

const TOOL = {
  name: "approve",
  description: "Answers a permission prompt: allow or deny the tool call.",
  inputSchema: {
    type: "object",
    properties: { tool_name: { type: "string" }, input: { type: "object" }, tool_use_id: { type: "string" } },
    required: ["tool_name", "input"],
  },
};

function decide({ tool_name, input = {} }) {
  const allow = !ALLOWED || ALLOWED.includes(tool_name);
  if (LOG) appendFileSync(LOG, JSON.stringify({ time: new Date().toISOString(), tool_name, input, behavior: allow ? "allow" : "deny" }) + "\n");
  return allow ? { behavior: "allow", updatedInput: input } : { behavior: "deny", message: denial(tool_name) };
}

function handle({ id, method, params }) {
  switch (method) {
    case "initialize":
      return { protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "approver", version: "1.0.0" } };
    case "tools/list":
      return { tools: [TOOL] };
    case "tools/call":
      if (params?.name !== TOOL.name) throw { code: -32602, message: `unknown tool ${params?.name}` };
      return { content: [{ type: "text", text: JSON.stringify(decide(params.arguments ?? {})) }] };
    case "ping":
      return {};
    default:
      throw { code: -32601, message: `method not found: ${method}` };
  }
}

const send = (msg) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...msg }) + "\n");
createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
    if (msg.id === undefined) return; // notifications need no reply
    send({ id: msg.id, result: handle(msg) });
  } catch (e) {
    if (!msg) return send({ id: null, error: { code: -32700, message: `parse error: ${e.message}` } });
    send({ id: msg.id, error: { code: e.code ?? -32603, message: e.message ?? String(e) } });
  }
});
