"""The cases shared with the TypeScript tests."""

import json
from pathlib import Path

CASES = json.loads((Path(__file__).resolve().parents[2] / "test-cases.json").read_text(encoding="utf-8"))
