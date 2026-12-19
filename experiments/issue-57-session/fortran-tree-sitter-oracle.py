"""Compare the released Fortran parser with the pinned syntax examples."""

from importlib.metadata import version
import json
from pathlib import Path

from tree_sitter import Language, Parser
import tree_sitter_fortran

fixtures = Path(__file__).resolve().parents[2] / "data/grammars/fortran/scanner-samples.json"
parser = Parser(Language(tree_sitter_fortran.language()))

for case in json.loads(fixtures.read_text(encoding="utf-8")):
    root = parser.parse(case["source"].encode("utf-8")).root_node
    print(json.dumps({
        "feature": case["feature"],
        "parser": version("tree-sitter-fortran"),
        "accepted": not root.has_error,
        "expected": case["ok"],
        "tree": str(root) if root.has_error == case["ok"] else None,
    }))
