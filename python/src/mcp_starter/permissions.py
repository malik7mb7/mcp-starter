"""Compare the permissions manifest with the tools the server really offers.

Usage: python -m mcp_starter.permissions [path/to/permissions.json]
"""

import asyncio
import json
import os
import re
import sys
from collections.abc import Sequence
from pathlib import Path

from mcp import Client, StdioServerParameters

KEYS = ("reads", "writes", "calls")
# A character that is not white space. Listed because strip() in Python and
# trim() in JavaScript disagree, and both checks must give the same answer.
VISIBLE = re.compile(r"[^ \t\n\r\f\v\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]")
# Right for a source checkout, where this file is python/src/mcp_starter/permissions.py.
DEFAULT_MANIFEST = Path(__file__).resolve().parents[3] / "permissions.json"


def parse_manifest(text: str) -> object:
    """Parse the manifest. A repeated key is an error: json would keep only the last one."""

    def unique(pairs: list[tuple[str, object]]) -> dict[str, object]:
        result: dict[str, object] = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f'The manifest repeats the key "{key}".')
            result[key] = value
        return result

    return json.loads(text, object_pairs_hook=unique)


def check_permissions(manifest: object, tool_names: Sequence[str]) -> list[str]:
    """Return one line per problem. An empty list means the manifest matches."""
    if not isinstance(manifest, dict) or not isinstance(manifest.get("tools"), dict):
        return ['The manifest needs a "tools" object.']
    declared: dict[str, object] = manifest["tools"]
    problems = [f'Tool "{name}" is not in the manifest.' for name in tool_names if name not in declared]
    for name, entry in declared.items():
        if name not in tool_names:
            problems.append(f'The manifest lists "{name}", but the server has no such tool.')
        if not isinstance(entry, dict):
            problems.append(f'Tool "{name}": the entry must be an object.')
            continue
        for key in KEYS:
            items = entry.get(key)
            if not isinstance(items, list) or not all(isinstance(item, str) and VISIBLE.search(item) for item in items):
                problems.append(f'Tool "{name}": "{key}" must be a list of non-empty strings ([] for nothing).')
        problems.extend(f'Tool "{name}": unknown key "{key}".' for key in entry if key not in KEYS)
    return problems


async def list_tool_names(args: Sequence[str] = ("-m", "mcp_starter.server")) -> list[str]:
    """Start the server over stdio and collect every page of its tool list."""
    # By default the SDK passes only a few variables, which would hide a tool
    # that the server registers when a variable is set.
    server = StdioServerParameters(command=sys.executable, args=list(args), env=dict(os.environ))
    names: list[str] = []
    async with Client(server) as client:
        cursor = None
        while True:
            page = await client.list_tools(cursor=cursor)
            names.extend(tool.name for tool in page.tools)
            cursor = page.next_cursor
            if cursor is None:
                return names


def describe(error: BaseException) -> str:
    """The SDK wraps errors in exception groups: report the one inside."""
    while inner := getattr(error, "exceptions", None):
        error = inner[0]
    return f"{type(error).__name__}: {error}"


def main(argv: Sequence[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    path = Path(args[0]) if args else DEFAULT_MANIFEST
    try:
        manifest = parse_manifest(path.read_text(encoding="utf-8"))
        names = asyncio.run(list_tool_names())
    except Exception as error:
        print(f"Permissions check could not run: {describe(error)}", file=sys.stderr)
        return 2
    problems = check_permissions(manifest, names)
    for problem in problems:
        print(problem, file=sys.stderr)
    if problems:
        return 1
    print(f"Permissions check passed: {len(names)} tools declared.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
