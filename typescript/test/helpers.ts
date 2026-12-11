import { readFileSync } from "node:fs";

export const cases: {
  word_count: { text: string; words: number; characters: number; lines: number }[];
  bad_note_names: string[];
  good_note_names: string[];
  full_paths: Record<"posix" | "win32", string[]>;
  partial_paths: Record<"posix" | "win32", string[]>;
} = JSON.parse(readFileSync(new URL("../../../test-cases.json", import.meta.url), "utf8"));
