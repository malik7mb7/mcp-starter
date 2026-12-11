# Changelog

All notable changes to mcp-starter are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-11

### Added

- Two MCP servers over stdio, in TypeScript and Python, on the official SDKs (version 2), with the same two tools: `word_count` and `save_note`.
- Tests for both, including a stdio round trip.
- `permissions.json` and a check in each language that fails when it does not match the tools of the server.
- CI, and a release workflow that publishes nothing without secrets. CI and release jobs stop after 10 minutes, and checkout does not keep the GitHub token in the working copy.
- `save_note` refuses an `MCP_NOTES_DIR` that is not a full path (relative, or starting with `~`), because the host decides the folder the server runs in.
- The TypeScript server reads its version from `package.json`. `npm test` checks that every copy of the version agrees and that the changelog has a dated section for it, and the release workflow stops when the tag does not match the package versions.
- CI runs the TypeScript tests on Ubuntu, Windows and macOS, and the Python tests on Ubuntu and Windows plus Python 3.14 on macOS. Actions use major tags: `actions/checkout@v5`, `actions/setup-node@v5`, `actions/setup-python@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8` and `pypa/gh-action-pypi-publish@release/v1`.
