// Start the server over stdio, ask for its tools, and check them against the manifest.
// Usage: node dist/src/check-permissions.js [path/to/permissions.json]

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { listToolNames } from "./list-tools.js";
import { checkPermissions, parseManifest } from "./permissions.js";

const path = process.argv[2] ?? fileURLToPath(new URL("../../../permissions.json", import.meta.url));

try {
  const manifest = parseManifest(await readFile(path, "utf8"));
  const names = await listToolNames(fileURLToPath(new URL("./server.js", import.meta.url)));
  const problems = checkPermissions(manifest, names);
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`Permissions check passed: ${names.length} tools declared.`);
} catch (error) {
  console.error(`Permissions check could not run: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 2;
}
