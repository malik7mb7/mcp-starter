import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { listToolNames } from "../src/list-tools.js";
import { checkPermissions, parseManifest } from "../src/permissions.js";

const empty = { reads: [], writes: [], calls: [] };
const dir = mkdtempSync(join(tmpdir(), "mcp-starter-"));
after(() => rmSync(dir, { recursive: true, force: true }));

function runCheck(path?: string) {
  const script = fileURLToPath(new URL("../src/check-permissions.js", import.meta.url));
  return spawnSync(process.execPath, path ? [script, path] : [script], { encoding: "utf8" });
}

function manifestFile(name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

test("a matching manifest has no problems", () => {
  assert.deepEqual(checkPermissions({ tools: { a: empty } }, ["a"]), []);
});

test("a tool missing from the manifest is a problem, also for built-in object names", () => {
  assert.deepEqual(checkPermissions({ tools: {} }, ["a", "constructor"]), [
    'Tool "a" is not in the manifest.',
    'Tool "constructor" is not in the manifest.',
  ]);
});

test("a manifest entry without a tool is a problem", () => {
  assert.deepEqual(checkPermissions({ tools: { gone: empty } }, []), [
    'The manifest lists "gone", but the server has no such tool.',
  ]);
});

test("bad entries and manifests are problems", () => {
  for (const manifest of [null, [], {}, { tools: [] }]) {
    assert.deepEqual(checkPermissions(manifest, ["a"]), ['The manifest needs a "tools" object.']);
  }
  assert.deepEqual(checkPermissions({ tools: { a: null } }, ["a"]), ['Tool "a": the entry must be an object.']);
  const problems = checkPermissions({ tools: { a: { reads: "all", writes: [""], write: [] } } }, ["a"]);
  assert.equal(problems.length, 4);
  assert.match(problems[3], /unknown key "write"/);
});

test("white space of either language does not describe anything", () => {
  for (const blank of [" ", "\u0085", "\ufeff"]) {
    assert.equal(checkPermissions({ tools: { a: { ...empty, reads: [blank] } } }, ["a"]).length, 1, JSON.stringify(blank));
  }
});

test("parseManifest rejects a repeated key", () => {
  const repeated = ['{"tools":{"a":{},"a":{}}}', '{"tools":{},"tools":{}}', '{"a":[{"b":1,"\\u0062" : 2}]}'];
  for (const text of repeated) assert.throws(() => parseManifest(text), /repeats the key/, text);
  const fine = '{"a":{"a":"}","b":["a","a"]},"b":[{"a":1},{"a":"{~~"x~~":"}]}'.replaceAll("~~", String.fromCharCode(92));
  assert.deepEqual(parseManifest(fine), JSON.parse(fine));
});

test("the check sees a tool that needs an environment variable", async (t) => {
  const server = fileURLToPath(new URL("./env-server.js", import.meta.url));
  assert.deepEqual(await listToolNames(server), ["always"]);
  process.env.MCP_STARTER_EXTRA = "1";
  t.after(() => delete process.env.MCP_STARTER_EXTRA);
  assert.deepEqual(await listToolNames(server), ["always", "extra"]);
});

test("the repository manifest passes against the running server", () => {
  const run = runCheck();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^Permissions check passed: \d+ tools declared\./);
});

test("the command exits 1 when a tool is missing", () => {
  const run = runCheck(manifestFile("missing.json", JSON.stringify({ tools: { word_count: empty } })));
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Tool "save_note" is not in the manifest\./);
});

test("the command exits 2 when the manifest cannot be read", () => {
  for (const path of [join(dir, "no-such-file.json"), manifestFile("broken.json", "{")]) {
    const run = runCheck(path);
    assert.equal(run.status, 2);
    assert.match(run.stderr, /could not run/);
  }
});
