import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as {
  files: string[];
  bin: Record<string, string>;
  dependencies: Record<string, string>;
};

test("every published file imports only published files and runtime dependencies", () => {
  for (const file of Object.values(pkg.bin)) assert.ok(pkg.files.includes(file), file);
  for (const file of pkg.files) {
    const code = readFileSync(new URL(file, root), "utf8");
    for (const [, from] of code.matchAll(/(?:\bfrom|\bimport\()\s*["']([^"']+)["']/g)) {
      if (from.startsWith("node:")) continue;
      if (from.startsWith(".")) {
        assert.ok(pkg.files.includes(posix.join(posix.dirname(file), from)), `${file} imports ${from}`);
      } else {
        const name = from.split("/").slice(0, from.startsWith("@") ? 2 : 1).join("/");
        assert.ok(Object.hasOwn(pkg.dependencies, name), `${file} imports ${name}`);
      }
    }
  }
});
