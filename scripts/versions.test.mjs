// Every copy of the version number must agree, and the release must be in the changelog.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// A project that keeps only one language deletes the other folder, so missing files are skipped.
const has = (path) => existsSync(new URL(`../${path}`, import.meta.url));
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
const version = JSON.parse(read("package.json")).version;

test("the TypeScript and Python packages have the version of the repository", () => {
  for (const file of ["typescript/package.json", "typescript/package-lock.json"]) {
    if (has(file)) assert.equal(JSON.parse(read(file)).version, version, file);
  }
  if (has("python")) {
    assert.match(read("python/pyproject.toml"), new RegExp(`^version = "${version}"$`, "m"), "python/pyproject.toml");
    assert.match(read("python/src/mcp_starter/__init__.py"), new RegExp(`^__version__ = "${version}"$`, "m"), "__init__.py");
  }
});

test("the servers take their version from the package, not from a second copy", () => {
  if (has("typescript")) assert.doesNotMatch(read("typescript/src/server.ts"), /version:\s*["']\d/);
  if (has("python")) assert.match(read("python/src/mcp_starter/server.py"), /version=__version__/);
});

test("the changelog has a dated section for this version", () => {
  assert.match(read("CHANGELOG.md"), new RegExp(`^## \\[${version.replace(/\./g, "\\.")}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m"));
});
