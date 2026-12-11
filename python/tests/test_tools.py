import os
import tempfile
import unittest
from pathlib import Path

from mcp_starter.tools import MAX_NOTE_CHARACTERS, ToolFailure, is_full_path, notes_dir, save_note, word_count

from .cases import CASES


class ToolsTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.dir = Path(temporary.name)

    def test_word_count_matches_the_shared_cases(self):
        for case in CASES["word_count"]:
            expected = {key: case[key] for key in ("words", "characters", "lines")}
            self.assertEqual(word_count(case["text"]), expected, repr(case["text"]))

    def test_notes_dir_uses_the_variable_else_the_home_directory(self):
        self.assertEqual(notes_dir({"MCP_NOTES_DIR": "somewhere"}), Path("somewhere"))
        fallback = Path.home() / ".mcp-starter" / "notes"
        self.assertEqual(notes_dir({}), fallback)
        self.assertEqual(notes_dir({"MCP_NOTES_DIR": ""}), fallback)

    def test_is_full_path_matches_the_shared_cases_for_each_system(self):
        for platform, system in (("posix", "linux"), ("win32", "win32")):
            for path in CASES["full_paths"][platform]:
                with self.subTest(platform=platform, path=path):
                    self.assertTrue(is_full_path(path, system))
            for path in CASES["partial_paths"][platform]:
                with self.subTest(platform=platform, path=path):
                    self.assertFalse(is_full_path(path, system))

    def test_save_note_refuses_a_folder_that_is_not_a_full_path_and_writes_nothing(self):
        for partial in ("rel-notes-py", "~/rel-notes-py"):
            with self.subTest(partial=partial), self.assertRaisesRegex(
                ToolFailure, r"^MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\\notes\.$"
            ):
                save_note("note", "x", Path(partial))
        self.assertFalse(os.path.lexists("rel-notes-py"))
        self.assertFalse(os.path.lexists("~"))

    def test_save_note_creates_the_folder_and_writes_the_exact_text(self):
        notes = self.dir / "new" / "folder"
        self.assertEqual(save_note("first", "سطر\nsecond\n", notes), {"file": "first.txt", "characters": 11})
        self.assertEqual((notes / "first.txt").read_bytes(), "سطر\nsecond\n".encode("utf-8"))

    def test_save_note_never_overwrites(self):
        save_note("kept", "old", self.dir)
        with self.assertRaisesRegex(ToolFailure, '^Note "kept" already exists. Pick another name.$'):
            save_note("kept", "new", self.dir)
        self.assertEqual((self.dir / "kept.txt").read_text(encoding="utf-8"), "old")

    def test_save_note_does_not_write_through_a_link_that_points_nowhere(self):
        notes = self.dir / "linked"
        outside = self.dir / "outside.txt"
        notes.mkdir()
        try:
            (notes / "trap.txt").symlink_to(outside)
        except OSError:
            # Windows needs Developer Mode or administrator rights to create links.
            self.skipTest("symbolic links cannot be created here")
        with self.assertRaisesRegex(ToolFailure, '^Note "trap" already exists. Pick another name.$'):
            save_note("trap", "x", notes)
        self.assertFalse(outside.exists())

    def test_save_note_reports_a_folder_at_the_note_path_as_an_existing_note(self):
        (self.dir / "folder.txt").mkdir()
        with self.assertRaisesRegex(ToolFailure, '^Note "folder" already exists. Pick another name.$'):
            save_note("folder", "x", self.dir)

    def test_save_note_rejects_unsafe_names_and_writes_nothing(self):
        notes = self.dir / "bad-names"
        for name in CASES["bad_note_names"]:
            with self.subTest(name=name), self.assertRaises(ToolFailure):
                save_note(name, "x", notes)
        self.assertFalse(notes.exists())

    def test_save_note_accepts_safe_names(self):
        for name in CASES["good_note_names"]:
            self.assertEqual(save_note(name, "x", self.dir)["file"], f"{name}.txt")

    def test_save_note_enforces_the_limit(self):
        save_note("full", "👍" * MAX_NOTE_CHARACTERS, self.dir)
        with self.assertRaisesRegex(ToolFailure, "too long: 10001 characters"):
            save_note("over", "x" * (MAX_NOTE_CHARACTERS + 1), self.dir)

    def test_save_note_hides_local_paths_when_the_disk_fails(self):
        blocker = self.dir / "a-file"
        blocker.write_text("")
        with self.assertLogs("mcp_starter.tools", "ERROR"):
            with self.assertRaisesRegex(ToolFailure, "^Could not save the note.$"):
                save_note("note", "x", blocker)

    def test_save_note_leaves_no_file_for_text_that_is_not_unicode(self):
        with self.assertLogs("mcp_starter.tools", "ERROR"), self.assertRaises(ToolFailure):
            save_note("broken", "\ud800", self.dir)
        self.assertFalse((self.dir / "broken.txt").exists())


if __name__ == "__main__":
    unittest.main()
