"""Check the Julia cases with tree-sitter-julia 0.23.1."""
import json
from pathlib import Path
from importlib.metadata import version

import tree_sitter_julia
from tree_sitter import Language, Parser


def spans(node):
    if node.type in {"block_comment", "line_comment", "content", "string_interpolation",
                     "escape_sequence", "prefixed_string_literal", "prefixed_command_literal"}:
        yield [node.type, node.text.decode()]
    for child in node.named_children:
        yield from spans(child)


cases = Path(__file__).parents[2] / "data/grammars/julia/scanner-samples.json"
parser = Parser(Language(tree_sitter_julia.language()))
print(version("tree-sitter"), version("tree-sitter-julia"))
for case in json.loads(cases.read_text()):
    tree = parser.parse(case["source"].encode()).root_node
    accepted = not tree.has_error
    observed = list(spans(tree)) if accepted else []
    print(case["feature"], accepted, observed)
    assert accepted == case["ok"], tree
    assert observed == case.get("spans", []), tree
