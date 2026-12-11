# Changelog

All notable changes to mcp-starter are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Two MCP servers over stdio, in TypeScript and Python, on the official SDKs (version 2), with the same two tools: `word_count` and `save_note`.
- Tests for both, including a stdio round trip.
- `permissions.json` and a check in each language that fails when it does not match the tools of the server.
- CI, and a release workflow that publishes nothing without secrets.

### Fixed

- `save_note` refuses an `MCP_NOTES_DIR` that is not a full path. A relative path, or one that starts with `~`, used to put notes in whatever folder the host started the server in.
- CI and release jobs stop after 10 minutes, and checkout no longer keeps the GitHub token in the working copy.
