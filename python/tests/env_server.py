"""Test server with one tool that exists only when MCP_STARTER_EXTRA is set."""

import os

from mcp.server import MCPServer

mcp = MCPServer("env-server", log_level="WARNING")


@mcp.tool()
def always() -> str:
    return ""


if os.environ.get("MCP_STARTER_EXTRA"):

    @mcp.tool()
    def extra() -> str:
        return ""


mcp.run("stdio")
