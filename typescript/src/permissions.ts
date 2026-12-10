// Compare the permissions manifest with the tools the server really offers.

const KEYS = ["reads", "writes", "calls"];
// A character that is not white space. Listed because trim() in JavaScript and
// strip() in Python disagree, and both checks must give the same answer.
const VISIBLE = /[^ \t\n\r\f\v\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/;

/** Parse the manifest. A repeated key is an error: JSON.parse would keep only the last one. */
export function parseManifest(text: string): unknown {
  const manifest: unknown = JSON.parse(text);
  // The text is valid JSON here, so only strings and braces need to be followed.
  const objects: Set<string>[] = [];
  for (const [token, string, colon] of text.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}]/g)) {
    if (token === "{") objects.push(new Set());
    else if (token === "}") objects.pop();
    else if (colon) {
      const key = JSON.parse(string) as string;
      const keys = objects[objects.length - 1];
      if (keys.has(key)) throw new Error(`The manifest repeats the key "${key}".`);
      keys.add(key);
    }
  }
  return manifest;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Return one line per problem. An empty list means the manifest matches. */
export function checkPermissions(manifest: unknown, toolNames: string[]): string[] {
  if (!isObject(manifest) || !isObject(manifest.tools)) return ['The manifest needs a "tools" object.'];
  const tools = manifest.tools;
  const problems: string[] = [];
  for (const name of toolNames) {
    if (!Object.hasOwn(tools, name)) problems.push(`Tool "${name}" is not in the manifest.`);
  }
  for (const [name, entry] of Object.entries(tools)) {
    if (!toolNames.includes(name)) problems.push(`The manifest lists "${name}", but the server has no such tool.`);
    if (!isObject(entry)) {
      problems.push(`Tool "${name}": the entry must be an object.`);
      continue;
    }
    for (const key of KEYS) {
      const list = entry[key];
      if (!Array.isArray(list) || !list.every((item) => typeof item === "string" && VISIBLE.test(item))) {
        problems.push(`Tool "${name}": "${key}" must be a list of non-empty strings ([] for nothing).`);
      }
    }
    for (const key of Object.keys(entry)) {
      if (!KEYS.includes(key)) problems.push(`Tool "${name}": unknown key "${key}".`);
    }
  }
  return problems;
}
