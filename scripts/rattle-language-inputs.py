"""Read the pinned Rattle program_test rules as data, without executing Bazel."""
import ast
import json
import sys
from pathlib import Path

SUITES = ("tests/language", "tests/first_programs")
RULES = {"program_test", "rattle_library"}
# See tests/defs.bzl and bazel/rules.bzl. Keep proof settings separate from execution.
FIELDS = {"name", "root", "output", "const_eval", "status", "interpret",
          "crate_env", "deps", "uses_core", "proved", "unproved", "sliced",
          "needs_type_depth", "optimize_too"}
IGNORED = {"srcs", "threads", "large", "visibility"}


def value(node, bindings):
    if isinstance(node, ast.Name):
        return bindings[node.id]
    if ast.unparse(node) == "src.removesuffix('.rt')":
        return bindings["src"].removesuffix(".rt")
    return ast.literal_eval(node)


def targets(node, directory, bindings):
    # Two rules enumerate files, three others vary the proof mode and name.
    if isinstance(node, ast.ListComp):
        call = node.elt
        if not isinstance(call, ast.Call) or ast.unparse(call.func) not in RULES:
            return
        generator, = node.generators
        if generator.ifs:
            raise ValueError(f"Unexpected filter in {directory}")
        if ast.unparse(generator.iter) == "glob(['*.rt'])":
            for path in sorted(directory.glob("*.rt")):
                yield call, dict(bindings, src=path.name)
        elif ast.unparse(generator.target) == "(name, proved)":
            for name, proved in ast.literal_eval(generator.iter):
                yield call, dict(bindings, name=name, proved=proved)
        else:
            raise ValueError(f"Unknown test generator in {directory}")
    elif isinstance(node, ast.Call) and ast.unparse(node.func) in RULES:
        yield node, bindings


def rules(file, root):
    package = str(file.parent.relative_to(root))
    bindings = {"PANICKED": 132, "OVERFLOWED": 133}
    for stmt in ast.parse(file.read_text()).body:
        if isinstance(stmt, ast.Assign):
            key, = stmt.targets
            bindings[key.id] = ast.literal_eval(stmt.value)
        if not isinstance(stmt, ast.Expr):
            continue
        for call, scope in targets(stmt.value, file.parent, bindings):
            rule = {"package": package, "binary": call.func.id == "program_test"}
            for kw in call.keywords:
                if kw.arg in FIELDS:
                    rule[kw.arg] = value(kw.value, scope)
                elif kw.arg not in IGNORED:
                    raise ValueError(f"Unknown {package} argument {kw.arg}")
            yield rule


def inventory(root):
    for file in sorted((root / "library").glob("*/BUILD.bazel")):
        yield from rules(file, root)
    for suite in SUITES:
        for file in sorted((root / suite).rglob("BUILD.bazel")):
            yield from rules(file, root)


if __name__ == "__main__":
    json.dump(list(inventory(Path(sys.argv[1]))), sys.stdout)
