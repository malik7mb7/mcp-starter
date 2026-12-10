// Test server with one tool that exists only when MCP_STARTER_EXTRA is set.

import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

serveStdio(() => {
  const server = new McpServer({ name: "env-server", version: "0.1.0" });
  server.registerTool("always", {}, async () => ({ content: [] }));
  if (process.env.MCP_STARTER_EXTRA) server.registerTool("extra", {}, async () => ({ content: [] }));
  return server;
});
