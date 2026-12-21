"""Check the reviewed Python call arguments against parsed native XML."""

import ast
import json
from pathlib import Path
from subprocess import check_output
import sys
import xml.etree.ElementTree as ET


def check():
    fixture = Path(__file__).resolve().parents[2] / "examples/rosetta/1606.json"
    contract = json.loads(fixture.read_text(encoding="utf-8"))
    source = contract["sources"]["python"]
    calls = [
        node.value.args[0]
        for node in ast.parse(source).body
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Call)
    ]
    actual = check_output([sys.executable, "-I", "-X", "utf8", "-c", source])
    assert actual == contract["runs"][0]["stdout"].encode("utf-8")
    documents = actual.strip().split(b"\n")
    assert len(calls) == len(documents) == 4
    for call, data in zip(calls, documents):
        assert call.func.id == "remarks"
        names, notes = map(ast.literal_eval, call.args)
        root = ET.fromstring(data)
        assert root.tag == "CharacterRemarks" and not root.attrib
        assert len(names) == len(notes) == len(root)
        for child, name, note in zip(root, names, notes):
            assert child.tag == "Character" and len(child) == 0
            assert child.attrib == {"name": name}
            assert (child.text or "") == note
        print(f"Verified {len(root)} name and remark pairs")


if __name__ == "__main__":
    check()
