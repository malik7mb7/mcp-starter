// Round trip over stdio: a real client talks to the built server in a child process.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

import { cases } from "./helpers.js";

const client = new Client({ name: "test", version: "0.1.0" });
let dir: string;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), "mcp-starter-"));
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../src/server.js", import.meta.url))],
      env: { MCP_NOTES_DIR: dir },
    }),
  );
});
after(async () => {
  await client.close();
  await rm(dir, { recursive: true, force: true });
});

const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
const textOf = (result: Awaited<ReturnType<typeof call>>) =>
  result.content.map((block) => (block.type === "text" ? block.text : "")).join("");

test("reports the version of package.json as the server version", () => {
  const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };
  assert.deepEqual(client.getServerVersion(), { name: "mcp-starter", version });
});

test("lists exactly the two tools, with their hints", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => [tool.name, tool.annotations?.readOnlyHint]),
    [["word_count", true], ["save_note", false]],
  );
});

test("word_count returns the shared cases", async () => {
  for (const { text, ...expected } of cases.word_count) {
    const result = await call("word_count", { text });
    assert.deepEqual(result.structuredContent, expected, JSON.stringify(text));
    assert.deepEqual(JSON.parse(textOf(result)), expected);
  }
});

test("save_note writes into MCP_NOTES_DIR and refuses a second write", async () => {
  const first = await call("save_note", { name: "hello", text: "Hello" });
  assert.deepEqual(first.structuredContent, { file: "hello.txt", characters: 5 });
  assert.equal(await readFile(join(dir, "hello.txt"), "utf8"), "Hello");

  const second = await call("save_note", { name: "hello", text: "Again" });
  assert.equal(second.isError, true);
  assert.equal(textOf(second), 'Note "hello" already exists. Pick another name.');
});

test("save_note rejects a path as a name", async () => {
  const result = await call("save_note", { name: "../escape", text: "x" });
  assert.equal(result.isError, true);
  await assert.rejects(readFile(join(dir, "..", "escape.txt")), { code: "ENOENT" });
});

test("save_note refuses MCP_NOTES_DIR that is not a full path", async () => {
  // The host decides the working folder, so a relative folder would land anywhere.
  const cwd = await mkdtemp(join(tmpdir(), "mcp-starter-cwd-"));
  const other = new Client({ name: "test", version: "0.1.0" });
  try {
    await other.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL("../src/server.js", import.meta.url))],
        env: { MCP_NOTES_DIR: "~/notes" },
        cwd,
      }),
    );
    const result = await other.callTool({ name: "save_note", arguments: { name: "lost", text: "x" } });
    assert.equal(result.isError, true);
    assert.equal(textOf(result), "MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\\notes.");
    assert.deepEqual(await readdir(cwd), []);
  } finally {
    await other.close();
    await rm(cwd, { recursive: true, force: true });
  }
});

test("a missing argument is an error result, and the server stays up", async () => {
  const result = await call("word_count", {});
  assert.equal(result.isError, true);
  assert.equal((await call("word_count", { text: "still here" })).isError, undefined);
});
