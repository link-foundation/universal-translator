"""Compare the released MATLAB parser with the pinned syntax examples."""

from importlib.metadata import version
import json
from pathlib import Path

from tree_sitter import Language, Parser
import tree_sitter_matlab

fixtures = Path(__file__).resolve().parents[2] / "data/grammars/matlab/scanner-samples.json"
parser = Parser(Language(tree_sitter_matlab.language()))

for case in json.loads(fixtures.read_text(encoding="utf-8")):
    root = parser.parse(case["source"].encode("utf-8")).root_node
    print(json.dumps({
        "feature": case["feature"],
        "parser": version("tree-sitter-matlab"),
        "accepted": not root.has_error,
        "expected": case["ok"],
        "tree": str(root) if root.has_error == case["ok"] else None,
    }))
