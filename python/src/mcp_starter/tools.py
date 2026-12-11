"""The logic of the two example tools. No MCP code here, so it is easy to test."""

import logging
import os
import re
import sys
from pathlib import Path
from typing import TypedDict

NOTE_NAME = r"^[a-z0-9][a-z0-9-]{0,63}$"
MAX_NOTE_CHARACTERS = 10_000
# Windows treats these names as devices, whatever the extension.
RESERVED_NAMES = re.compile(r"con|prn|aux|nul|com[0-9]|lpt[0-9]")
# On Windows a full path starts with a drive or a server name, as in the TypeScript server.
WINDOWS_FULL_PATH = re.compile(r"[a-zA-Z]:[\\/]|[\\/]{2}[^\\/]")
# Listed one by one so that the TypeScript server counts words the same way.
WORD = re.compile(r"[^ \t\n\r\f\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+")

logger = logging.getLogger(__name__)


class ToolFailure(Exception):
    """An error whose message is safe and useful to show to the client."""


class WordCount(TypedDict):
    words: int
    characters: int
    lines: int


class SavedNote(TypedDict):
    file: str
    characters: int


def word_count(text: str) -> WordCount:
    breaks = text.count("\n")
    return {
        "words": len(WORD.findall(text)),
        "characters": len(text),
        "lines": breaks if text == "" or text.endswith("\n") else breaks + 1,
    }


def is_full_path(path: "str | os.PathLike[str]", platform: str = sys.platform) -> bool:
    """True for a full path.

    A relative path, or one that starts with "~", would be read against the folder
    the host starts the server in. On Windows a path also needs a drive or a server
    name: "\\notes" depends on the current drive.
    """
    path = os.fspath(path)
    if platform != "win32":
        return path.startswith("/")
    return WINDOWS_FULL_PATH.match(path) is not None


def notes_dir(env: "os._Environ[str] | dict[str, str] | None" = None) -> Path:
    env = os.environ if env is None else env
    return Path(env.get("MCP_NOTES_DIR") or Path.home() / ".mcp-starter" / "notes")


def save_note(name: str, text: str, directory: Path | None = None) -> SavedNote:
    """Write a new note. An existing file is never overwritten."""
    # The name becomes a file name, so check it here too, not only in the input schema.
    # fullmatch, because "$" alone also matches before a final newline.
    if not re.fullmatch(NOTE_NAME, name):
        raise ToolFailure("Use 1 to 64 lowercase letters, digits or dashes, starting with a letter or digit.")
    if RESERVED_NAMES.fullmatch(name):
        raise ToolFailure(f'"{name}" is a reserved name on Windows. Pick another name.')
    directory = notes_dir() if directory is None else directory
    if not is_full_path(directory):
        raise ToolFailure("MCP_NOTES_DIR must be a full path, such as /home/me/notes or C:\\notes.")
    if len(text) > MAX_NOTE_CHARACTERS:
        raise ToolFailure(f"The note is too long: {len(text)} characters, the limit is {MAX_NOTE_CHARACTERS}.")
    file = f"{name}.txt"
    path = directory / file
    exists = f'Note "{name}" already exists. Pick another name.'
    try:
        # Encode before the file is created, so bad text leaves nothing behind.
        data = text.encode("utf-8")
        directory.mkdir(parents=True, exist_ok=True)
        # "x" alone is not enough: on Windows it follows a link that points nowhere
        # and creates its target. lexists sees the link itself, and also a folder.
        if os.path.lexists(path):
            raise ToolFailure(exists)
        # Bytes keep line endings as they were sent.
        with open(path, "xb") as handle:
            handle.write(data)
    except (OSError, UnicodeError) as error:
        # mkdir also raises FileExistsError, so check that the note itself is there.
        if isinstance(error, FileExistsError) and os.path.lexists(path):
            raise ToolFailure(exists) from error
        # The details may hold local paths: keep them in the server log.
        logger.exception("Could not save a note")
        raise ToolFailure("Could not save the note.") from error
    return {"file": file, "characters": len(text)}
