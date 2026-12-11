# mcp-starter

Two minimal MCP servers, in TypeScript and Python, with tests and a permissions manifest check, to start your own server from.

Both servers run over stdio, are built on the official MCP SDKs (version 2), and offer the same two example tools. Pick a language, delete the other folder, and replace the example tools with yours.

## What is in the box

- **Two example tools.** `word_count` only reads its input. `save_note` writes a file, with name checks, a length limit and no overwriting.
- **Tool logic apart from the MCP code**, so you can test it without a client.
- **Tests in both languages**, including a round trip in which a real client talks to the server over stdio.
- **A permissions manifest** (`permissions.json`) that states what each tool reads, writes and calls, and a check that fails when it does not match the tools of the server.
- **CI and a release workflow** for GitHub Actions. The release workflow publishes nothing until you add the secrets.

```text
mcp-starter/
├── permissions.json        what each tool reads, writes and calls
├── test-cases.json         cases shared by both test suites
├── typescript/
│   ├── src/
│   │   ├── server.ts             tool registration and stdio
│   │   ├── tools.ts              tool logic
│   │   ├── permissions.ts        manifest comparison
│   │   ├── list-tools.ts         asks the server for its tools
│   │   └── check-permissions.ts  the command that runs the check
│   └── test/
├── python/
│   ├── src/mcp_starter/
│   │   ├── server.py             tool registration and stdio
│   │   ├── tools.py              tool logic
│   │   └── permissions.py        manifest comparison and command
│   └── tests/
├── scripts/                README checker used by CI
└── .github/workflows/      ci.yml and release.yml
```

## Requirements

| Language | Needs |
|---|---|
| TypeScript | Node.js 22 or newer and npm. |
| Python | Python 3.10 or newer. |

CI tests Node.js 22 and 24 on Ubuntu, Windows and macOS, and Python 3.10 and 3.14 on Ubuntu and Windows (and Python 3.14 on macOS).

## Quick start

Get the code:

```bash
git clone https://github.com/malik7mb7/mcp-starter.git
cd mcp-starter
```

Then follow the steps for your language.

### TypeScript

```bash
cd typescript
npm ci
npm test
npm run check:permissions
```

`npm test` builds the project into `dist/` and runs the tests. The server is `dist/src/server.js`.

### Python

On macOS and Linux:

```bash
cd python
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e .
python -m unittest discover -s tests -t .
python -m mcp_starter.permissions
```

On Windows, create the environment with `python -m venv .venv` and activate it with `.venv\Scripts\Activate.ps1` (PowerShell) or `source .venv/Scripts/activate` (Git Bash). The other commands are the same.

Install with `-e` (editable): the permissions check looks for `permissions.json` relative to the source files.

### Expected result

When the permissions check passes, both languages print:

```text
Permissions check passed: 2 tools declared.
```

A server started by hand (`npm start`, or `mcp-starter` in the Python environment) waits for MCP messages on standard input. It is meant to be started by an MCP host.

## Usage

### Connect an MCP host

Many MCP hosts read a JSON configuration with an `mcpServers` object. The file name and its location depend on the host, so see its documentation. Use **absolute paths**, because the host may start the server from any folder. Replace `/path/to/mcp-starter` with the location of your copy.

TypeScript (run `npm run build` or `npm test` first):

```json
{
  "mcpServers": {
    "mcp-starter": {
      "command": "node",
      "args": ["/path/to/mcp-starter/typescript/dist/src/server.js"],
      "env": { "MCP_NOTES_DIR": "/path/to/notes" }
    }
  }
}
```

Python (use the interpreter of the virtual environment):

```json
{
  "mcpServers": {
    "mcp-starter": {
      "command": "/path/to/mcp-starter/python/.venv/bin/python",
      "args": ["-m", "mcp_starter.server"],
      "env": { "MCP_NOTES_DIR": "/path/to/notes" }
    }
  }
}
```

On Windows, the interpreter is `.venv/Scripts/python.exe`. The `env` entry is optional.

### word_count

Counts the words, characters and lines of a text. Called with `{"text": "one\ntwo\n"}`, it returns:

```json
{ "words": 2, "characters": 8, "lines": 2 }
```

- Words are separated by whitespace. The exact set of separators is listed in `tools.ts` and `tools.py`, so that both languages count the same way. U+0085 and U+FEFF are not in that set.
- Characters are Unicode code points, so an emoji such as 👍 counts as one.
- Lines are counted by `\n`. A final newline does not start a new line, and empty text has no lines.

### save_note

Saves a new text file. Called with `{"name": "shopping-list", "text": "milk\nbread\n"}`, it returns:

```json
{ "file": "shopping-list.txt", "characters": 11 }
```

| Behaviour | Rule |
|---|---|
| Folder | `MCP_NOTES_DIR` if it is set and not empty, otherwise `~/.mcp-starter/notes`. It is created when missing. `MCP_NOTES_DIR` must be a full path: a relative path, or one that starts with `~`, is refused, because the host decides the folder the server runs in. On Windows the path must start with a drive (`C:\`) or a server name (`\\server\share`). |
| Name | 1 to 64 lowercase letters, digits or dashes, starting with a letter or digit. No extension; `.txt` is added. |
| Reserved names | `con`, `prn`, `aux`, `nul`, `com0` to `com9` and `lpt0` to `lpt9` are rejected on every system. |
| Overwriting | Never. Anything already at that path (a file, a folder or a link) is reported as an existing note and left as it is. |
| Length | Up to 10,000 characters (Unicode code points). |

A rejected call returns a result with `isError: true` and a message. From the TypeScript server:

```text
Note "shopping-list" already exists. Pick another name.
"con" is a reserved name on Windows. Pick another name.
MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\notes.
The note is too long: 10001 characters, the limit is 10000.
```

The Python server returns the same messages after the prefix `Error executing tool save_note: `. When the disk fails, the client only gets `Could not save the note.` and the details, which may contain local paths, go to the server log on standard error.

### Input validation errors

The SDK checks the arguments against the input schema before your code runs. The two SDKs word these errors differently. For the name `My Note`, TypeScript returns:

```text
Input validation error: Invalid arguments for tool save_note: name: Invalid string: must match pattern /^[a-z0-9][a-z0-9-]{0,63}$/
```

Python returns:

```text
Error executing tool save_note: 1 validation error for save_noteArguments
name
  String should match pattern '^[a-z0-9][a-z0-9-]{0,63}$' [type=string_pattern_mismatch, input_value='My Note', input_type=str]
    For further information visit https://errors.pydantic.dev/2.14/v/string_pattern_mismatch
```

An unknown tool name differs too. The TypeScript server answers with a protocol error (`-32602`, `Tool no_such_tool not found`). The Python server answers with an error result (`Unknown tool: no_such_tool`).

## Add a tool

This example adds `reverse_text`. Follow the part for your language.

### 1. Register the tool

TypeScript, in `typescript/src/server.ts`, inside `createServer()` before `return server;`:

```ts
server.registerTool(
  "reverse_text",
  {
    description: "Reverse the characters of a text.",
    inputSchema: z.object({ text: z.string() }),
    outputSchema: z.object({ reversed: z.string() }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ text }) => result({ reversed: [...text].reverse().join("") }),
);
```

Python, in `python/src/mcp_starter/server.py`, above `def main()`:

```python
@mcp.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
def reverse_text(text: str) -> dict[str, str]:
    """Reverse the characters of a text."""
    return {"reversed": text[::-1]}
```

For anything larger, put the logic in `tools.ts` or `tools.py` and keep the server file to registration. These rules apply:

- Standard output carries the protocol. Log with `console.error` in TypeScript, or to standard error in Python.
- To show an error message to the client, throw an `Error` in TypeScript, or raise `ToolError` in Python (see `save_note`).
- The TypeScript SDK sends the message of **every** thrown error to the client. System errors often contain local paths, so catch them, log the details to standard error and throw your own message, as `saveNote` does. The Python SDK hides the message of any exception that is not a `ToolError`.

### 2. Run the check

Run `npm run check:permissions` or `python -m mcp_starter.permissions`. The tool is not in the manifest yet, so the check fails with exit code 1:

```text
Tool "reverse_text" is not in the manifest.
```

### 3. Declare it in permissions.json

Add an entry under `tools`. Each of the three keys is a list of short descriptions, and `[]` means nothing.

```json
"reverse_text": {
  "reads": [],
  "writes": [],
  "calls": []
}
```

The check now prints `Permissions check passed: 3 tools declared.`

### 4. Update the tests

One test in each language lists the expected tools with their `readOnlyHint`, so it now fails. Add your tool to that list in `typescript/test/server.test.ts` or `python/tests/test_server.py`, then add tests for what the tool does.

### What the check reports

The check starts the server over stdio, asks for its tool list and compares it with the manifest. It prints one line per problem, for example:

```text
Tool "save_note" is not in the manifest.
Tool "word_count": "reads" must be a list of non-empty strings ([] for nothing).
The manifest lists "old_tool", but the server has no such tool.
```

| Exit code | Meaning |
|---|---|
| 0 | The manifest matches. |
| 1 | There are problems, listed on standard error. |
| 2 | The check could not run, for example because the manifest is missing, is not valid JSON or repeats a key, or because the server did not start. |

To check another file, pass its path: `npm run check:permissions -- /path/to/permissions.json` or `python -m mcp_starter.permissions /path/to/permissions.json`.

## Keep one language

Each language is self-contained in its folder. Both use `permissions.json` and `test-cases.json` at the root, so keep those.

| To remove | TypeScript | Python |
|---|---|---|
| Folder | `typescript/` | `python/` |
| Job in `ci.yml` | `typescript` | `python` |
| Publish job in `release.yml` | `publish-npm` | `publish-pypi` |
| Step in the `build` job of `release.yml` | `actions/setup-node` | `actions/setup-python` |
| Step in the `build` job | `npm ci && npm pack` | `python -m pip install build && python -m build` |
| Step in the `build` job | upload of `npm-package` | upload of `python-package` |

Keep the `repository` job in `ci.yml` in both cases. It uses Node.js to test the README checker in `scripts/` and to check this README, and does not depend on either language folder. Then remove the mentions of the other language from the README, `CONTRIBUTING.md` and the comment at the top of `release.yml`.

## Make it yours

Replace the name `mcp-starter` and the author with your own:

- `typescript/package.json` (`name`, `bin`, `author`) and `typescript/src/server.ts` (server name). The server reads its version from `typescript/package.json`.
- `python/pyproject.toml` (`name`, `authors`, `urls`, `scripts`), `python/src/mcp_starter/server.py` (server name) and `__init__.py` (version).
- The default notes folder in `tools.ts` or `tools.py`, and its description in `permissions.json`.
- The root `package.json`, `.github/FUNDING.yml`, the issue templates, `SECURITY.md` and `CHANGELOG.md`.
- Add your copyright line to the `LICENSE` files, and keep the existing notice as the MIT license requires.

## Publish

Pushing a tag such as `v0.1.0` starts `release.yml`. It is configured to run CI, build both packages, and publish each one only if its secret is set. Without the secret, the publish job prints a notice and publishes nothing.

Before you add a secret:

1. Rename the package (`name` in `typescript/package.json` or `python/pyproject.toml`) to a name you can publish. After renaming the npm package, run `npm install` to update the lock file.
2. For npm, remove `"private": true` from `typescript/package.json`.
3. For PyPI, remove the `Private :: Do Not Upload` classifier from `python/pyproject.toml`.
4. Set the version in the package files and in `CHANGELOG.md`. The tag does not change it: the release workflow stops when the tag does not match the version in `typescript/package.json` and `python/pyproject.toml`, and `npm test` checks that every copy of the version agrees.
5. Add the repository secret `NPM_TOKEN` or `PYPI_API_TOKEN`.

See also [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md).

## Limits

- **The manifest is a declaration, not a sandbox.** The check compares tool names and the shape of each entry. It does not verify or enforce what the code actually reads, writes or calls.
- **Tools only.** Resources and prompts are not included and not checked.
- **Only listed tools.** The check starts the server with its own environment and sees only what the server then lists. A tool that is registered only when a variable is set is missed if that variable is not set during the check (in CI, for example), and so is a tool that depends on what the client supports.
- **Stdio only.** There is no HTTP transport, authentication or hosting.
- **Differences between the SDKs.** Input validation errors and unknown tool names are reported differently, as shown above.
- **Lone surrogates.** The Python server (with `mcp` 2.3.0) never answers a request whose text contains half of a surrogate pair, such as `"\ud800"`, so the client waits until it times out. Later requests are answered. The TypeScript server answers: `word_count` counts the text and `save_note` refuses it.

## Contributing

Bug reports and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you start, and see [CHANGELOG.md](CHANGELOG.md) for changes. For security problems, follow [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).

Made by [malik7mb7](https://malik7mb7.com/en/).
