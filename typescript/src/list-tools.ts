// Start a server over stdio and ask for its tools.

import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

export async function listToolNames(serverScript: string): Promise<string[]> {
  const client = new Client({ name: "check-permissions", version: "0.1.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [serverScript],
      // By default the SDK passes only a few variables, which would hide a tool
      // that the server registers when a variable is set.
      env: process.env as Record<string, string>,
    }),
  );
  try {
    // Without a cursor, listTools() collects every page.
    return (await client.listTools()).tools.map((tool) => tool.name);
  } finally {
    await client.close();
  }
}
