"""Build Python edition inputs directly from the reviewed priority solutions.

Changes are recorded as byte edits so all untouched source remains reviewable
in its original file. Never consult a reference run or a translator.
"""
import ast
import hashlib
import json
import runpy
import sys
from pathlib import Path


HERE = Path(__file__).resolve().parent
READER = runpy.run_path(str(HERE / "controlled-python.py"))
ROOT = READER["ROOT"]
EXAMPLES = ROOT / "examples/rosetta"
OUTPUT = EXAMPLES / "priority/python-editions.jsonl"
LIBRARY = json.loads((ROOT / "data/runtime/runtime-operations.json").read_text())["python@2"]
OPERATIONS = {
    "ut_scalar_length": "TextLength", "ut_scalar_compare": "TextCompare",
    "ut_scalar_at": "TextItem", "ut_scalar_characters": "TextCharacters",
    "ut_scalar_slice": "TextSlice", "ut_format_integer_radix": "FormatIntegerRadix",
    "ut_parse_integer_radix": "ParseIntegerRadix",
}


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def concatenation(node, segment):
    parts = []
    for part in node.values:
        if isinstance(part, ast.Constant):
            parts.append(json.dumps(part.value, ensure_ascii=False))
        elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and not part.format_spec:
            value = segment(part.value)
            parts.append(f"str({value})")
        else:
            raise READER["Unsupported"](part)
    return "(" + " + ".join(parts) + ")"


def port(source, legacy):
    """Apply changes only to complete AST nodes, preserving comments and indentation."""
    tree = ast.parse(source)
    data = source.encode()
    offsets = [0]
    for line in data.splitlines(keepends=True):
        offsets.append(offsets[-1] + len(line))
    edits = []
    imports = set()

    def bounds(node):
        return (offsets[node.lineno - 1] + node.col_offset,
                offsets[node.end_lineno - 1] + node.end_col_offset)

    def segment(node):
        start, end = bounds(node)
        return data[start:end].decode()

    def replace(node, text):
        edits.append([*bounds(node), text])

    def visit(node):
        if isinstance(node, ast.JoinedStr):
            replace(node, concatenation(node, segment))
            return
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            value = segment(node)
            if "_" in value:
                replace(node, value.replace("_", ""))
        if legacy:
            if isinstance(node, ast.FunctionDef) and node.name in OPERATIONS:
                expected = ast.parse(READER["HELPERS"][node.name][1]).body[0]
                if ast.dump(node) != ast.dump(expected):
                    raise READER["Unsupported"](node)
                helper = LIBRARY[OPERATIONS[node.name]].replace("@NAME@", node.name)
                if helper != segment(node):
                    replace(node, helper)
                return
            if isinstance(node, ast.arg) and node.annotation:
                # The input line in page 9863 has a plain string type. Reject
                # arbitrary expressions, whose evaluation may be observable.
                if not isinstance(node.annotation, ast.Name) or node.annotation.id != "str":
                    raise READER["Unsupported"](node)
                replace(node, node.arg)
                return
            if isinstance(node, ast.Name) and not node.id.isascii():
                # Python 2 has ASCII identifiers. Keep the reversible code points.
                replace(node, "utid_" + "_".join(f"{ord(c):x}" for c in node.id))
            if (isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
                    and node.func.id == "print" and node.keywords):
                if (len(node.keywords) != 1 or node.keywords[0].arg != "end"
                        or ast.literal_eval(node.keywords[0].value) != "" or len(node.args) != 1):
                    raise READER["Unsupported"](node)
                imports.add("import sys\n")
                replace(node, "sys.stdout.write(str(" + segment(node.args[0]) + "))")
                return
        for child in ast.iter_child_nodes(node):
            visit(child)

    visit(tree)
    if imports:
        edits.insert(0, [0, 0, "".join(sorted(imports))])
    edits.sort(key=lambda edit: edit[:2])
    for start, end, text in reversed(edits):
        data = data[:start] + text.encode() + data[end:]
    if legacy and not data.isascii():
        header = "# -*- coding: utf-8 -*-\n"
        data = header.encode() + data
        edits.insert(0, [0, 0, header])
    return edits, data.decode()


def editions(source):
    current = digest(source)
    for version in (12, 13):
        ast.parse(source, feature_version=(3, version))
    old, older = port(source, False)
    ast.parse(older, feature_version=(3, 5))
    # Python 2 lacks nonlocal. The same fixture-only state expansion used
    # for controlled sentences makes the saved state explicit in the caller.
    tree = ast.parse(older)
    legacy = older
    if any(isinstance(n, ast.Nonlocal) for n in ast.walk(tree)):
        tree = ast.fix_missing_locations(READER["ExplicitStorage"]().visit(tree))
        legacy = ast.unparse(tree) + "\n"
    edits, python2 = port(legacy, True)
    if legacy != older:
        edits = [[0, len(older.encode()), python2]]
    return {"pythonSha256": current, "py35": old, "sha35": digest(older),
            "py27": edits, "sha27": digest(python2)}


def main():
    rows = []
    for path in sorted(EXAMPLES.glob("*.json"), key=lambda file: int(file.stem)):
        test = json.loads(path.read_text(encoding="utf-8"))
        if test.get("scope") != "priority":
            continue
        row = {"pageid": int(path.stem), "revision": test["revision"], **editions(test["sources"]["python"])}
        rows.append(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    output = "".join(rows).encode()
    if sys.argv[1:] == ["--check"]:
        if OUTPUT.read_bytes() != output:
            raise SystemExit("Regenerate the Python edition examples")
    elif not sys.argv[1:]:
        OUTPUT.write_bytes(output)
    else:
        raise SystemExit("Expected no arguments or --check")
    print(f"{len(rows)} priority pages, {4 * len(rows)} Python edition inputs")


if __name__ == "__main__":
    main()
