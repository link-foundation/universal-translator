"""Identify differences from the Python scanner in tree-sitter-python."""

from importlib.metadata import version
import json
from pathlib import Path

from tree_sitter import Language, Parser
import tree_sitter_python

fixtures = Path(__file__).resolve().parents[2] / "data/grammars/python/scanner-samples.json"
parser = Parser(Language(tree_sitter_python.language()))
kinds = {"string_start", "string_end", "escape_sequence", "escape_interpolation",
         "string_content", "interpolation", "comment"}


def spans(node):
    if node.type in kinds:
        yield [node.type, node.text.decode("utf-8")]
    for child in node.named_children:
        yield from spans(child)


for case in json.loads(fixtures.read_text(encoding="utf-8")):
    root = parser.parse(case["source"].encode("utf-8")).root_node
    expected = [span for span in case.get("spans", []) if span[0] in kinds]
    observed = list(spans(root)) if not root.has_error else []
    print(json.dumps({
        "feature": case["feature"],
        "parser": version("tree-sitter-python"),
        "accepted": not root.has_error,
        "expected": case["ok"],
        "spans": observed,
        "exacts": observed == expected,
    }))
