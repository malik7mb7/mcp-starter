"""Round trip over stdio: a real client talks to the server in a child process."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

from mcp import Client, StdioServerParameters

from .cases import CASES


class ServerTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.dir = Path(temporary.name)
        self.server = StdioServerParameters(
            command=sys.executable,
            args=["-m", "mcp_starter.server"],
            env={"MCP_NOTES_DIR": str(self.dir)},
        )

    async def test_lists_exactly_the_two_tools_with_their_hints(self):
        async with Client(self.server) as client:
            tools = (await client.list_tools()).tools
        self.assertEqual(
            [(tool.name, tool.annotations.read_only_hint) for tool in tools],
            [("word_count", True), ("save_note", False)],
        )

    async def test_word_count_returns_the_shared_cases(self):
        async with Client(self.server) as client:
            for case in CASES["word_count"]:
                expected = {key: case[key] for key in ("words", "characters", "lines")}
                result = await client.call_tool("word_count", {"text": case["text"]})
                self.assertEqual(result.structured_content, expected, repr(case["text"]))
                self.assertEqual(json.loads(result.content[0].text), expected)

    async def test_save_note_writes_into_the_folder_and_refuses_a_second_write(self):
        async with Client(self.server) as client:
            first = await client.call_tool("save_note", {"name": "hello", "text": "Hello"})
            second = await client.call_tool("save_note", {"name": "hello", "text": "Again"})
        self.assertEqual(first.structured_content, {"file": "hello.txt", "characters": 5})
        self.assertEqual((self.dir / "hello.txt").read_text(encoding="utf-8"), "Hello")
        self.assertTrue(second.is_error)
        self.assertIn('Note "hello" already exists. Pick another name.', second.content[0].text)

    async def test_save_note_rejects_a_path_as_a_name(self):
        async with Client(self.server) as client:
            result = await client.call_tool("save_note", {"name": "../escape", "text": "x"})
        self.assertTrue(result.is_error)
        self.assertFalse((self.dir.parent / "escape.txt").exists())

    async def test_save_note_refuses_a_notes_folder_that_is_not_a_full_path(self):
        # The host decides the working folder, so a relative folder would land anywhere.
        cwd = tempfile.TemporaryDirectory()
        self.addCleanup(cwd.cleanup)
        server = StdioServerParameters(
            command=sys.executable,
            args=["-m", "mcp_starter.server"],
            env={"MCP_NOTES_DIR": "~/notes"},
            cwd=cwd.name,
        )
        async with Client(server) as client:
            result = await client.call_tool("save_note", {"name": "lost", "text": "x"})
        self.assertTrue(result.is_error)
        self.assertEqual(
            result.content[0].text,
            "Error executing tool save_note: MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\\notes.",
        )
        self.assertEqual(list(Path(cwd.name).iterdir()), [])

    async def test_a_missing_argument_is_an_error_result_and_the_server_stays_up(self):
        async with Client(self.server) as client:
            result = await client.call_tool("word_count", {})
            self.assertTrue(result.is_error)
            self.assertFalse((await client.call_tool("word_count", {"text": "still here"})).is_error)


if __name__ == "__main__":
    unittest.main()
