#!/usr/bin/env node
// MCP server over stdio. stdout carries the protocol: log with console.error only.

import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";

import { MAX_NOTE_CHARACTERS, NOTE_NAME, saveNote, wordCount } from "./tools.js";

// One source for the version: package.json, which npm always packs. This file runs as dist/src/server.js.
const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };

function createServer(): McpServer {
  const server = new McpServer({ name: "mcp-starter", version });

  // Every tool registered here must also be listed in ../permissions.json.
  server.registerTool(
    "word_count",
    {
      description: "Count the words, characters and lines of a text.",
      inputSchema: z.object({ text: z.string() }),
      outputSchema: z.object({ words: z.int(), characters: z.int(), lines: z.int() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ text }) => result(wordCount(text)),
  );

  server.registerTool(
    "save_note",
    {
      description: "Save a new text note. It never overwrites an existing note.",
      inputSchema: z.object({
        name: z.string().regex(NOTE_NAME).describe("File name without extension: lowercase letters, digits and dashes"),
        text: z.string().describe(`The note, up to ${MAX_NOTE_CHARACTERS} characters`),
      }),
      outputSchema: z.object({ file: z.string(), characters: z.int() }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    async ({ name, text }) => result(await saveNote(name, text)),
  );

  return server;
}

// A thrown error becomes a result with isError: true, so tools only return on success.
function result<T extends Record<string, unknown>>(data: T) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
}

serveStdio(createServer);
