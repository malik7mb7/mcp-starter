// The logic of the two example tools. No MCP code here, so it is easy to test.

import { lstat, mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, posix } from "node:path";

export const NOTE_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const MAX_NOTE_CHARACTERS = 10_000;
// Windows treats these names as devices, whatever the extension.
const RESERVED_NAMES = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;
// Listed one by one so that the Python server counts words the same way.
const WORD = /[^ \t\n\r\f\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;

/** An error whose message is safe and useful to show to the client. */
export class ToolFailure extends Error {}

export function wordCount(text: string): { words: number; characters: number; lines: number } {
  const breaks = text.split("\n").length - 1;
  return {
    words: text.match(WORD)?.length ?? 0,
    characters: [...text].length,
    lines: text === "" || text.endsWith("\n") ? breaks : breaks + 1,
  };
}

/**
 * True for a full path. A relative path, or one that starts with "~", would be read
 * against the folder the host starts the server in. On Windows a path also needs a
 * drive or a server name, as in Python: "\notes" depends on the current drive.
 */
export function isFullPath(path: string, platform: NodeJS.Platform = process.platform): boolean {
  if (platform !== "win32") return posix.isAbsolute(path);
  return /^([a-zA-Z]:[\\/]|[\\/]{2}[^\\/])/.test(path);
}

export function notesDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.MCP_NOTES_DIR || join(homedir(), ".mcp-starter", "notes");
}

/** Write a new note. An existing file is never overwritten. */
export async function saveNote(name: string, text: string, dir = notesDir()): Promise<{ file: string; characters: number }> {
  // The name becomes a file name, so check it here too, not only in the input schema.
  if (!NOTE_NAME.test(name)) throw new ToolFailure("Use 1 to 64 lowercase letters, digits or dashes, starting with a letter or digit.");
  if (RESERVED_NAMES.test(name)) throw new ToolFailure(`"${name}" is a reserved name on Windows. Pick another name.`);
  if (!isFullPath(dir)) throw new ToolFailure("MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\\notes.");
  const characters = [...text].length;
  if (characters > MAX_NOTE_CHARACTERS) {
    throw new ToolFailure(`The note is too long: ${characters} characters, the limit is ${MAX_NOTE_CHARACTERS}.`);
  }
  // Half of a surrogate pair is not text. Node.js would silently replace it with U+FFFD.
  if (!text.isWellFormed()) throw new ToolFailure("Could not save the note.");
  const file = `${name}.txt`;
  const path = join(dir, file);
  const exists = new ToolFailure(`Note "${name}" already exists. Pick another name.`);
  try {
    await mkdir(dir, { recursive: true });
    // "wx" alone is not enough: on Windows it follows a link that points nowhere
    // and creates its target. lstat sees the link itself, and also a folder.
    if (await isTaken(path)) throw exists;
    await writeFile(path, text, { flag: "wx" });
  } catch (error) {
    if (error === exists) throw error;
    const { code, syscall } = error as NodeJS.ErrnoException;
    if (code === "EEXIST" && syscall === "open") throw exists;
    // The details may hold local paths: keep them in the server log.
    console.error(error);
    throw new ToolFailure("Could not save the note.");
  }
  return { file, characters };
}

async function isTaken(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}
