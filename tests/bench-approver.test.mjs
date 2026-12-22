import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../bench/approver-mcp.mjs", import.meta.url));

// Sends JSON-RPC messages one per line and collects the replies by id.
function session(env) {
  const child = spawn(process.execPath, [SERVER], { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "inherit"] });
  const waiting = new Map();
  let exited = null;
  child.on("exit", (code) => {
    exited = new Error(`approver exited with code ${code}`);
    for (const settle of waiting.values()) settle(exited);
  });
  let buffer = "";
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const msg = JSON.parse(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
      waiting.get(msg.id)?.(msg);
    }
  });
  let next = 1;
  return {
    request(method, params) {
      if (exited) return Promise.reject(exited);
      const id = next++;
      const reply = new Promise((resolve, reject) => waiting.set(id, (m) => (m instanceof Error ? reject(m) : resolve(m))));
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      return reply;
    },
    raw(line) {
      child.stdin.write(line + "\n");
    },
    notify(method) {
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n");
    },
    close: () => (exited ? Promise.resolve() : new Promise((resolve) => { child.on("close", resolve); child.stdin.end(); })),
  };
}

test("approver answers tools/list and tools/call with allow and logs the call", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bench-approver-"));
  const log = join(dir, "approvals.jsonl");
  const s = session({ BENCH_APPROVALS: log });
  try {
    const init = await s.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    assert.equal(init.result.serverInfo.name, "approver");
    s.notify("notifications/initialized");

    const list = await s.request("tools/list", {});
    assert.deepEqual(list.result.tools.map((t) => t.name), ["approve"]);

    const input = { file_path: "/r/app/billing/x.py" };
    const call = await s.request("tools/call", { name: "approve", arguments: { tool_name: "Edit", input } });
    assert.deepEqual(JSON.parse(call.result.content[0].text), { behavior: "allow", updatedInput: input });

    const lines = readFileSync(log, "utf8").trim().split("\n");
    assert.equal(lines.length, 1);
    const entry = JSON.parse(lines[0]);
    assert.equal(entry.tool_name, "Edit");
    assert.deepEqual(entry.input, input);
    assert.ok(entry.time);
  } finally {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a denied command refuses only that call and names the commands that still work", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bench-approver-"));
  const log = join(dir, "approvals.jsonl");
  const allowed = ["Read", "Edit", "Bash(go:*)", "Bash(git diff:*)"];
  const s = session({ BENCH_APPROVALS: log, BENCH_APPROVE_TOOLS: "Edit,Write", BENCH_ALLOWED_TOOLS: JSON.stringify(allowed) });
  try {
    await s.request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    const input = { command: "go test ./... ; python3 -c 1" };
    const call = await s.request("tools/call", { name: "approve", arguments: { tool_name: "Bash", input } });
    const reply = JSON.parse(call.result.content[0].text);
    assert.equal(reply.behavior, "deny");
    assert.match(reply.message, /only this call was refused/);
    assert.match(reply.message, /Bash\(go:\*\), Bash\(git diff:\*\)/);
    assert.match(reply.message, /Edit or Write/);
    assert.doesNotMatch(reply.message, /Bash is not allowed/);
    assert.equal(JSON.parse(readFileSync(log, "utf8").trim()).behavior, "deny");
  } finally {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a malformed line gets a parse error and the approver keeps serving", async () => {
  const s = session({});
  try {
    s.raw("{not json");
    const ping = await s.request("ping", {});
    assert.deepEqual(ping.result, {});
  } finally {
    await s.close();
  }
});
