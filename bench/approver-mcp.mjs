#!/usr/bin/env node
// Plays the human for Claude Code permission prompts in headless benchmark runs.
// A stdio MCP server with one tool, `approve`, passed to `claude -p --permission-prompt-tool mcp__approver__approve`.
// Each call is appended to $BENCH_APPROVALS (JSONL) as {time, tool_name, input, behavior}.
// $BENCH_APPROVE_TOOLS (comma-separated) limits which tools are allowed; others are denied, as they would be
// without a prompt tool, so the arm gets no tool the other arm lacks. Unset: every tool is allowed.
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const LOG = process.env.BENCH_APPROVALS;
const ALLOWED = process.env.BENCH_APPROVE_TOOLS ? process.env.BENCH_APPROVE_TOOLS.split(",").filter(Boolean) : null;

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
  return allow ? { behavior: "allow", updatedInput: input } : { behavior: "deny", message: `${tool_name} is not allowed in this benchmark run.` };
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
  const msg = JSON.parse(line);
  if (msg.id === undefined) return; // notifications need no reply
  try {
    send({ id: msg.id, result: handle(msg) });
  } catch (e) {
    send({ id: msg.id, error: { code: e.code ?? -32603, message: e.message ?? String(e) } });
  }
});
