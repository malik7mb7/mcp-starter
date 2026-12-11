import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { isFullPath, MAX_NOTE_CHARACTERS, notesDir, saveNote, ToolFailure, wordCount } from "../src/tools.js";
import { cases } from "./helpers.js";

let dir: string;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "mcp-starter-"));
});
after(() => rm(dir, { recursive: true, force: true }));

test("wordCount matches the shared cases", () => {
  for (const { text, ...expected } of cases.word_count) {
    assert.deepEqual(wordCount(text), expected, JSON.stringify(text));
  }
});

test("notesDir uses MCP_NOTES_DIR, else a folder in the home directory", () => {
  assert.equal(notesDir({ MCP_NOTES_DIR: "somewhere" }), "somewhere");
  const fallback = join(homedir(), ".mcp-starter", "notes");
  assert.equal(notesDir({}), fallback);
  assert.equal(notesDir({ MCP_NOTES_DIR: "" }), fallback);
});

test("isFullPath matches the shared cases for each system", () => {
  for (const platform of ["posix", "win32"] as const) {
    const system = platform === "posix" ? "linux" : "win32";
    for (const path of cases.full_paths[platform]) assert.equal(isFullPath(path, system), true, `${platform} ${JSON.stringify(path)}`);
    for (const path of cases.partial_paths[platform]) assert.equal(isFullPath(path, system), false, `${platform} ${JSON.stringify(path)}`);
  }
});

test("saveNote refuses a folder that is not a full path and writes nothing", async () => {
  for (const partial of ["rel-notes-ts", "~/rel-notes-ts"]) {
    await assert.rejects(saveNote("note", "x", partial), new ToolFailure("MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\\notes."));
  }
  assert.equal(existsSync("rel-notes-ts"), false);
  assert.equal(existsSync("~"), false);
});

test("saveNote creates the folder and writes the exact text", async () => {
  const notes = join(dir, "new", "folder");
  assert.deepEqual(await saveNote("first", "سطر\nsecond\n", notes), { file: "first.txt", characters: 11 });
  assert.equal(await readFile(join(notes, "first.txt"), "utf8"), "سطر\nsecond\n");
});

test("saveNote never overwrites", async () => {
  await saveNote("kept", "old", dir);
  await assert.rejects(saveNote("kept", "new", dir), new ToolFailure('Note "kept" already exists. Pick another name.'));
  assert.equal(await readFile(join(dir, "kept.txt"), "utf8"), "old");
});

test("saveNote does not write through a link that points nowhere", async (t) => {
  const notes = join(dir, "linked");
  const outside = join(dir, "outside.txt");
  await mkdir(notes);
  try {
    await symlink(outside, join(notes, "trap.txt"), "file");
  } catch (error) {
    // Windows needs Developer Mode or administrator rights to create links.
    if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
    return t.skip("symbolic links cannot be created here");
  }
  await assert.rejects(saveNote("trap", "x", notes), new ToolFailure('Note "trap" already exists. Pick another name.'));
  await assert.rejects(readFile(outside), { code: "ENOENT" });
});

test("saveNote reports a folder at the note path as an existing note", async () => {
  await mkdir(join(dir, "folder.txt"));
  await assert.rejects(saveNote("folder", "x", dir), new ToolFailure('Note "folder" already exists. Pick another name.'));
});

test("saveNote rejects unsafe names and writes nothing", async () => {
  const notes = join(dir, "bad-names");
  for (const name of cases.bad_note_names) {
    await assert.rejects(saveNote(name, "x", notes), ToolFailure, JSON.stringify(name));
  }
  await assert.rejects(readdir(notes), { code: "ENOENT" });
});

test("saveNote accepts safe names", async () => {
  for (const name of cases.good_note_names) {
    assert.equal((await saveNote(name, "x", join(dir, "good-names"))).file, `${name}.txt`);
  }
});

test("saveNote counts the limit in characters, not UTF-16 units", async () => {
  await saveNote("full", "👍".repeat(MAX_NOTE_CHARACTERS), dir);
  await assert.rejects(saveNote("over", "x".repeat(MAX_NOTE_CHARACTERS + 1), dir), /too long: 10001 characters/);
});

test("saveNote leaves no file for text that is not Unicode", async () => {
  await assert.rejects(saveNote("broken", "\ud800", dir), new ToolFailure("Could not save the note."));
  await assert.rejects(readFile(join(dir, "broken.txt")), { code: "ENOENT" });
});

test("saveNote hides local paths when the disk fails", async (t) => {
  const blocker = join(dir, "a-file");
  await writeFile(blocker, "");
  const log = t.mock.method(console, "error", () => {});
  await assert.rejects(saveNote("note", "x", blocker), new ToolFailure("Could not save the note."));
  assert.equal(log.mock.callCount(), 1);
});
