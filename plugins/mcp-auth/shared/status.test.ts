import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMcpList } from "./status.ts";

const OUTPUT = `Checking MCP server health…

claude.ai Claude Docs: https://api.anthropic.com/v1/pages/mcp - ✔ Connected
plugin:context7:context7: https://mcp.context7.com/mcp?client=claude-code-plugin (HTTP) - ! Needs authentication
dokploy-acme: npx -y @dokploy/mcp - ✔ Connected
resend-globex: https://mcp.resend.com/mcp (HTTP) - ✔ Connected
signoz-globex: https://observability.example.com/mcp (HTTP) - ⏸ Pending approval (run \`claude\` to approve)
sentry-acme: https://mcp.sentry.dev/mcp (HTTP) - ✘ Failed to connect
`;

test("every server comes out with its state, and which can sign in again", () => {
  assert.deepEqual(parseMcpList(OUTPUT), [
    { name: "claude.ai Claude Docs", state: "connected", oauth: false },
    { name: "plugin:context7:context7", state: "needsAuth", oauth: true },
    { name: "dokploy-acme", state: "connected", oauth: false },
    { name: "resend-globex", state: "connected", oauth: true },
    { name: "signoz-globex", state: "pendingApproval", oauth: true },
    { name: "sentry-acme", state: "failed", oauth: true },
  ]);
});

test("a stdio command with dashes in it does not move the status", () => {
  assert.deepEqual(parseMcpList("local: node server.js --mode a - b - ! Needs authentication"), [
    { name: "local", state: "needsAuth", oauth: true },
  ]);
});

test("no servers, and lines that aren't servers, report nothing", () => {
  assert.deepEqual(parseMcpList("No MCP servers configured. Use `claude mcp add` to add a server.\n"), []);
  assert.deepEqual(parseMcpList("Checking MCP server health…\n\n"), []);
});
