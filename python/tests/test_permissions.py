import asyncio
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from mcp_starter.permissions import check_permissions, describe, list_tool_names, parse_manifest

EMPTY = {"reads": [], "writes": [], "calls": []}


def run_check(*args):
    command = [sys.executable, "-m", "mcp_starter.permissions", *args]
    return subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=60)


class PermissionsTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.dir = Path(temporary.name)

    def manifest_file(self, name, content):
        path = self.dir / name
        path.write_text(content, encoding="utf-8")
        return str(path)

    def test_a_matching_manifest_has_no_problems(self):
        self.assertEqual(check_permissions({"tools": {"a": EMPTY}}, ["a"]), [])

    def test_a_tool_missing_from_the_manifest_is_a_problem(self):
        self.assertEqual(check_permissions({"tools": {}}, ["a"]), ['Tool "a" is not in the manifest.'])

    def test_a_manifest_entry_without_a_tool_is_a_problem(self):
        self.assertEqual(
            check_permissions({"tools": {"gone": EMPTY}}, []),
            ['The manifest lists "gone", but the server has no such tool.'],
        )

    def test_bad_entries_and_manifests_are_problems(self):
        for manifest in (None, [], {}, {"tools": []}):
            self.assertEqual(check_permissions(manifest, ["a"]), ['The manifest needs a "tools" object.'])
        self.assertEqual(check_permissions({"tools": {"a": None}}, ["a"]), ['Tool "a": the entry must be an object.'])
        problems = check_permissions({"tools": {"a": {"reads": "all", "writes": [""], "write": []}}}, ["a"])
        self.assertEqual(len(problems), 4)
        self.assertIn('unknown key "write"', problems[3])

    def test_white_space_of_either_language_does_not_describe_anything(self):
        for blank in (" ", "\u0085", "\ufeff"):
            entry = {**EMPTY, "reads": [blank]}
            self.assertEqual(len(check_permissions({"tools": {"a": entry}}, ["a"])), 1, repr(blank))

    def test_parse_manifest_rejects_a_repeated_key(self):
        for text in ('{"tools":{"a":{},"a":{}}}', '{"tools":{},"tools":{}}', '{"a":[{"b":1,"\\u0062" : 2}]}'):
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, "repeats the key"):
                parse_manifest(text)
        fine = '{"a":{"a":"}","b":["a","a"]},"b":[{"a":1},{"a":2}]}'
        self.assertEqual(parse_manifest(fine), json.loads(fine))

    def test_the_check_sees_a_tool_that_needs_an_environment_variable(self):
        server = [str(Path(__file__).with_name("env_server.py"))]
        with mock.patch.dict(os.environ):
            os.environ.pop("MCP_STARTER_EXTRA", None)
            self.assertEqual(asyncio.run(list_tool_names(server)), ["always"])
            os.environ["MCP_STARTER_EXTRA"] = "1"
            self.assertEqual(asyncio.run(list_tool_names(server)), ["always", "extra"])

    def test_a_server_that_cannot_start_is_reported_by_the_inner_error(self):
        with self.assertRaises(Exception) as caught:
            asyncio.run(list_tool_names(["-c", "raise SystemExit(3)"]))
        self.assertEqual(describe(caught.exception), "MCPError: Connection closed")

    def test_the_repository_manifest_passes_against_the_running_server(self):
        run = run_check()
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertRegex(run.stdout, r"^Permissions check passed: \d+ tools declared\.")

    def test_the_command_exits_1_when_a_tool_is_missing(self):
        run = run_check(self.manifest_file("missing.json", json.dumps({"tools": {"word_count": EMPTY}})))
        self.assertEqual(run.returncode, 1)
        self.assertIn('Tool "save_note" is not in the manifest.', run.stderr)

    def test_the_command_exits_2_when_the_manifest_cannot_be_read(self):
        for path in (str(self.dir / "no-such-file.json"), self.manifest_file("broken.json", "{")):
            run = run_check(path)
            self.assertEqual(run.returncode, 2)
            self.assertIn("could not run", run.stderr)


if __name__ == "__main__":
    unittest.main()
