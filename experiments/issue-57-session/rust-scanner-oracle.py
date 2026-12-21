"""Run the pinned Rust cases with tree-sitter-rust 0.24.2."""
import json
from pathlib import Path
from importlib.metadata import version

import tree_sitter_rust
from tree_sitter import Language, Parser

cases = Path(__file__).parents[2] / "data/grammars/rust/scanner-samples.json"
parser = Parser(Language(tree_sitter_rust.language()))
print(version("tree-sitter"), version("tree-sitter-rust"))
for case in json.loads(cases.read_text()):
    program = case["source"].replace("@", "#" * case.get("hashes", 0))
    tree = parser.parse(program.encode()).root_node
    accepted = not tree.has_error
    print(case["feature"], "expected", case["ok"], "parsed", accepted)
    if accepted != case["ok"]:
        print(tree)
