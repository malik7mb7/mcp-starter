"""MCP server over stdio. stdout carries the protocol: log to stderr only."""

from typing import Annotated

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from . import __version__, tools

mcp = MCPServer("mcp-starter", version=__version__, log_level="WARNING")


# Every tool registered here must also be listed in ../permissions.json.
@mcp.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
def word_count(text: str) -> tools.WordCount:
    """Count the words, characters and lines of a text."""
    return tools.word_count(text)


@mcp.tool(annotations=ToolAnnotations(read_only_hint=False, destructive_hint=False, open_world_hint=False))
def save_note(
    name: Annotated[
        str,
        Field(pattern=tools.NOTE_NAME, description="File name without extension: lowercase letters, digits and dashes"),
    ],
    text: Annotated[str, Field(description=f"The note, up to {tools.MAX_NOTE_CHARACTERS} characters")],
) -> tools.SavedNote:
    """Save a new text note. It never overwrites an existing note."""
    try:
        return tools.save_note(name, text)
    except tools.ToolFailure as error:
        # The SDK shows the message of a ToolError and hides other exceptions.
        raise ToolError(str(error)) from error


def main() -> None:
    mcp.run("stdio")


if __name__ == "__main__":
    main()
